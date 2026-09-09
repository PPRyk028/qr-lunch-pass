import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword } from '../src/auth.js';
import { buildApp } from '../src/app.js';

test('successful login removes expired sessions before creating the new session', async () => {
  const calls: string[] = [];
  const db = {
    async query(sql: string) {
      calls.push(sql);
      if (sql.includes('FROM staff_users')) return { rows: [{ id: 1, password_hash: await hashPassword('correct password'), role: 'scanner' }] };
      return { rows: [] };
    },
    async connect() { throw new Error('not used'); }
  } as any;
  const app = await buildApp(db, false);
  const reply = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'staff', password: 'correct password' } });
  assert.equal(reply.statusCode, 200);
  assert.match(String(reply.headers['set-cookie']), /csrf=.*HttpOnly/);
  const deleteIndex = calls.indexOf('DELETE FROM sessions WHERE expires_at <= now()');
  const insertIndex = calls.findIndex((sql) => sql.startsWith('INSERT INTO sessions'));
  assert.notEqual(deleteIndex, -1);
  assert.notEqual(insertIndex, -1);
  assert.ok(deleteIndex < insertIndex);
  await app.close();
});
