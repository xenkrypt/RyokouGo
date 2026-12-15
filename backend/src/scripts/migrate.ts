import { pool } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';

try {
  const applied = await runMigrations();
  console.log(
    applied.length > 0
      ? `Applied migrations: ${applied.join(', ')}`
      : 'No new migrations.',
  );
} catch (error) {
  console.error('Migration failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
