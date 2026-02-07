import { readdir, readFile } from 'node:fs/promises';
import { createDatabase, transaction } from '../src/db.js';

const sqlDir = new URL('../sql/', import.meta.url);
const db = createDatabase();
await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
const applied = new Set((await db.query('SELECT filename FROM schema_migrations')).rows.map((row) => row.filename));
for (const filename of (await readdir(sqlDir)).filter((name) => name.endsWith('.sql')).sort()) {
  if (applied.has(filename)) continue;
  await transaction(db, async (client) => {
    await client.query(await readFile(new URL(filename, sqlDir), 'utf8'));
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
  });
  console.log(`Applied ${filename}`);
}
await db.end();
