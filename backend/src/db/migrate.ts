import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pool, query } from './client.js';

const migrationsFolder = path.join(import.meta.dirname, 'migrations');

export async function runMigrations(): Promise<string[]> {
  await query(`
    CREATE TABLE IF NOT EXISTS migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const applied = await query<{ name: string }>('SELECT name FROM migrations');
  const appliedNames = new Set(applied.map((row) => row.name));

  const files = (await readdir(migrationsFolder))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const newlyApplied: string[] = [];
  for (const file of files) {
    if (appliedNames.has(file)) continue;

    const sql = await readFile(path.join(migrationsFolder, file), 'utf8');
    // One transaction per file, so a failing migration leaves nothing half applied.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      newlyApplied.push(file);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  return newlyApplied;
}
