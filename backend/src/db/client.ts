import pg from 'pg';
import { loadEnv } from '../env.js';

const env = loadEnv();

// A connection string with sslmode=require turns on SSL by itself, which is
// what Neon asks for.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
});

export async function query<Row extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<Row[]> {
  const result = await pool.query<Row>(sql, params);
  return result.rows;
}
