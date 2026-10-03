import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';

function fakeDb(row: unknown, role: 'scanner' | 'admin' = 'scanner') {
  const sessions = new Set(['s']);
  return {
    async query(sql: string, values?: unknown[]) {
      if (sql.startsWith('SELECT') && sql.includes('FROM sessions')) {
        return { rows: sessions.has(String(values?.[0])) ? [{ id: 7, role }] : [] };
      }
      if (sql.startsWith('DELETE FROM sessions')) {
        sessions.delete(String(values?.[0]));
        return { rows: [] };
      }
      if (sql.includes('FROM eligibility')) return { rows: row ? [row] : [] };
      throw new Error(`Unexpected SQL: ${sql}`);
    },
    async connect() { throw new Error('not used'); }
  } as any;
}

const auth = { cookies: { session: 's', csrf: 'c' }, headers: { 'x-csrf-token': 'c' } };

test('verification returns the minimum correct status payload', async () => {
  for (const [row, status] of [[{ eligible: true, expiry_date: null }, 'eligible'], [{ eligible: false, expiry_date: null }, 'not_eligible'], [{ eligible: true, expiry_date: '2000-01-01' }, 'expired'], [undefined, 'unknown']] as const) {
    const app = await buildApp(fakeDb(row), false);
    const reply = await app.inject({ method: 'POST', url: '/api/verify', ...auth, payload: { studentNumber: '12345' } });
    assert.equal(reply.statusCode, 200);
    assert.deepEqual(reply.json(), { status });
    assert.equal(reply.headers['cache-control'], 'no-store');
    await app.close();
  }
});

test('malformed input including year-zero expiry and unauthorised admin access are rejected', async () => {
  const scannerApp = await buildApp(fakeDb(undefined), false);
  const bad = await scannerApp.inject({ method: 'POST', url: '/api/verify', ...auth, payload: { studentNumber: 'not-a-number' } });
  assert.equal(bad.statusCode, 400);
  assert.deepEqual(bad.json(), { error: 'Invalid student number' });
  const denied = await scannerApp.inject({ method: 'POST', url: '/api/admin/lookup', payload: { studentNumber: '12345' } });
  assert.equal(denied.statusCode, 401);
  const scannerMutation = await scannerApp.inject({ method: 'PUT', url: '/api/admin/eligibility', ...auth, payload: { studentNumber: '12345', eligible: true, expiryDate: null } });
  assert.equal(scannerMutation.statusCode, 401);
  await scannerApp.close();

  const adminApp = await buildApp(fakeDb(undefined, 'admin'), false);
  const yearZero = await adminApp.inject({ method: 'PUT', url: '/api/admin/eligibility', ...auth, payload: { studentNumber: '12345', eligible: true, expiryDate: '0000-01-01' } });
  assert.equal(yearZero.statusCode, 400);
  assert.deepEqual(yearZero.json(), { error: 'Invalid eligibility update' });
  await adminApp.close();
});

test('requests without a CSRF token are rejected even when neither cookie nor header is present', async () => {
  const app = await buildApp(fakeDb(undefined), false);
  const reply = await app.inject({ method: 'POST', url: '/api/verify', cookies: { session: 's' }, payload: { studentNumber: '12345' } });
  assert.equal(reply.statusCode, 403);
  await app.close();
});

test('logout requires CSRF for live sessions, revokes the session, and succeeds idempotently on retry', async () => {
  const app = await buildApp(fakeDb(undefined), false);
  const missingCsrf = await app.inject({ method: 'POST', url: '/api/logout', cookies: { session: 's', csrf: 'c' }, payload: {} });
  assert.equal(missingCsrf.statusCode, 403);
  const stillLive = await app.inject({ method: 'POST', url: '/api/verify', ...auth, payload: { studentNumber: '12345' } });
  assert.equal(stillLive.statusCode, 200);

  const reply = await app.inject({ method: 'POST', url: '/api/logout', ...auth, payload: {} });
  assert.equal(reply.statusCode, 200);
  assert.match(String(reply.headers['set-cookie']), /session=;/);
  const afterLogout = await app.inject({ method: 'POST', url: '/api/verify', ...auth, payload: { studentNumber: '12345' } });
  assert.equal(afterLogout.statusCode, 401);

  // If the first logout response was lost in transit, retrying with the already-ended session succeeds and clears cookies.
  const retry = await app.inject({ method: 'POST', url: '/api/logout', ...auth, payload: {} });
  assert.equal(retry.statusCode, 200);
  assert.match(String(retry.headers['set-cookie']), /session=;/);
  assert.match(String(retry.headers['set-cookie']), /csrf=;/);
  await app.close();
});

test('client errors keep their status instead of becoming 500s', async () => {
  const app = await buildApp(fakeDb(undefined), false);
  const malformed = await app.inject({ method: 'POST', url: '/api/verify', ...auth, headers: { ...auth.headers, 'content-type': 'application/json' }, payload: '{bad' });
  assert.equal(malformed.statusCode, 400);
  assert.equal(malformed.headers['cache-control'], 'no-store');
  const logins = [];
  for (let i = 0; i < 9; i++) logins.push(await app.inject({ method: 'POST', url: '/api/login', payload: {} }));
  assert.deepEqual(logins.map((reply) => reply.statusCode), [...Array(8).fill(400), 429]);
  await app.close();
});

test('unexpected failures return a generic 500', async () => {
  const db = { async query() { throw new Error('connection details'); } } as any;
  const app = await buildApp(db, false);
  const reply = await app.inject({ method: 'POST', url: '/api/verify', ...auth, payload: { studentNumber: '12345' } });
  assert.equal(reply.statusCode, 500);
  assert.deepEqual(reply.json(), { error: 'Internal server error' });
  await app.close();
});
