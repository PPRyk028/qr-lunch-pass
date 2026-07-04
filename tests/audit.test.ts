import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';

test('admin update writes audit changed_by from the authenticated staff identity', async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = {
    async query(sql: string, values?: unknown[]) { calls.push({ sql, values }); return { rows: [] }; },
    release() {}
  };
  const db = {
    async query(sql: string) {
      if (sql.includes('FROM sessions')) return { rows: [{ id: 42, role: 'admin' }] };
      throw new Error(`Unexpected top-level SQL: ${sql}`);
    },
    async connect() { return client; }
  } as any;
  const app = await buildApp(db, false);
  const reply = await app.inject({ method: 'PUT', url: '/api/admin/eligibility', cookies: { session: 's', csrf: 'c' }, headers: { 'x-csrf-token': 'c' }, payload: { studentNumber: '12345', eligible: true, expiryDate: null } });
  assert.equal(reply.statusCode, 200);
  const audit = calls.find((call) => call.sql.includes('INSERT INTO audit_log'))!;
  assert.equal(audit.values?.at(-1), 42);
  assert.equal(calls[0].sql, 'BEGIN');
  assert.ok(calls.some((call) => call.sql.includes('pg_advisory_xact_lock')));
  assert.equal(calls.some((call) => call.sql.includes('FOR UPDATE')), false);
  assert.ok(calls.some((call) => call.sql.includes('INSERT INTO eligibility')));
  assert.equal(calls.at(-1)?.sql, 'COMMIT');
  await app.close();
});
