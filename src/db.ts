import pg, { type Pool, type PoolClient } from 'pg';

export function createDatabase(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required');
  return new pg.Pool({ connectionString });
}

export async function transaction<T>(db: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  let releaseError: Error | boolean | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      releaseError = rollbackError instanceof Error ? rollbackError : true;
      if (error instanceof Error) Object.assign(error, { rollbackError });
    }
    throw error;
  } finally {
    releaseError ? client.release(releaseError) : client.release();
  }
}
