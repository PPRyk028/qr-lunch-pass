import test from 'node:test';
import assert from 'node:assert/strict';
import { transaction } from '../src/db.js';

test('failed update transaction rolls back rather than committing an audit-only change', async () => {
  const calls: string[] = [];
  const client = { query: async (sql: string) => { calls.push(sql); if (sql === 'UPDATE') throw new Error('failed'); return { rows: [] }; }, release: (err?: unknown) => calls.push(err ? 'RELEASE_ERR' : 'RELEASE') };
  const db = { connect: async () => client } as any;
  await assert.rejects(transaction(db, async (connection) => { await connection.query('UPDATE'); }), { message: 'failed' });
  assert.deepEqual(calls, ['BEGIN', 'UPDATE', 'ROLLBACK', 'RELEASE']);
});

test('rollback failure preserves the operation error, records the rollback error, and discards the client', async () => {
  const updateError = new Error('update failed');
  const rollbackError = new Error('connection lost');
  const released: unknown[] = [];
  const client = {
    async query(sql: string) {
      if (sql === 'UPDATE') throw updateError;
      if (sql === 'ROLLBACK') throw rollbackError;
      return { rows: [] };
    },
    release(err?: unknown) { released.push(err); }
  };
  const db = { connect: async () => client } as any;
  await assert.rejects(
    transaction(db, async (connection) => { await connection.query('UPDATE'); }),
    (caught: unknown) => {
      assert.equal(caught, updateError);
      assert.equal((caught as { rollbackError?: unknown }).rollbackError, rollbackError);
      return true;
    }
  );
  assert.deepEqual(released, [rollbackError]);
});
