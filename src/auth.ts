import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Pool } from 'pg';
import { transaction } from './db.js';

const scrypt = promisify(scryptCallback);
export type Role = 'scanner' | 'admin';
export type Staff = { id: string; role: Role };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64) as Buffer;
  return `${salt}:${hash.toString('hex')}`;
}

export async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = await scrypt(password, salt, 64) as Buffer;
  const expectedBuffer = Buffer.from(expected, 'hex');
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

export async function seedUsers(db: Pool): Promise<void> {
  if ((await db.query('SELECT 1 FROM staff_users LIMIT 1')).rows.length) return;
  const env = process.env;
  const accounts = [
    ['admin', env.INITIAL_ADMIN_USERNAME, env.INITIAL_ADMIN_PASSWORD],
    ['scanner', env.INITIAL_SCANNER_USERNAME, env.INITIAL_SCANNER_PASSWORD]
  ] as const;
  if (!accounts.every(([, username, password]) => username && password)) {
    return;
  }
  await transaction(db, async (client) => {
    for (const [role, username, password] of accounts) {
      await client.query('INSERT INTO staff_users (username, password_hash, role) VALUES ($1, $2, $3)', [username, await hashPassword(password!), role]);
    }
  });
}
