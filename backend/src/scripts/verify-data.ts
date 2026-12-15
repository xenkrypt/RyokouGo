import { categorySchema } from '@ryokougo/shared';
import { pool, query } from '../db/client.js';

type Count = { value: string; count: number };

async function countBy(column: string, slug: string): Promise<Count[]> {
  return query<Count>(
    `SELECT ${column}::text AS value, count(*)::int AS count
     FROM places
     WHERE destination_slug = $1
     GROUP BY ${column}
     ORDER BY ${column}`,
    [slug],
  );
}

function format(rows: Count[], keys: string[]): string {
  return keys
    .map((key) => {
      const row = rows.find((candidate) => candidate.value === key);
      return `${key}: ${row?.count ?? 0}`;
    })
    .join(', ');
}

try {
  const found = await query<{ slug: string; name: string }>(
    'SELECT slug, name FROM destinations ORDER BY slug',
  );
  if (found.length === 0) {
    console.log('No destinations in the database. Run make data first.');
  }

  for (const destination of found) {
    const byCategory = await countBy('category', destination.slug);
    const byHours = await countBy('hours_are_default', destination.slug);
    const byPopularity = await countBy('popularity', destination.slug);
    const total = byCategory.reduce((sum, row) => sum + row.count, 0);

    console.log(`\n${destination.name}: ${total} places`);
    console.log(`  categories: ${format(byCategory, categorySchema.options)}`);
    const realHours = byHours.find((row) => row.value === 'false')?.count ?? 0;
    const defaultHours =
      byHours.find((row) => row.value === 'true')?.count ?? 0;
    console.log(`  opening hours: real ${realHours}, default ${defaultHours}`);
    console.log(
      `  popularity: ${format(byPopularity, ['1', '2', '3', '4', '5'])}`,
    );
  }
} catch (error) {
  console.error('verify-data failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
