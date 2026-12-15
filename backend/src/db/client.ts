import pg from 'pg';
import { loadEnv } from '../env.js';

export const pool = new pg.Pool({ connectionString: loadEnv().DATABASE_URL });

export async function query<Row extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<Row[]> {
  const result = await pool.query<Row>(sql, params);
  return result.rows;
}
