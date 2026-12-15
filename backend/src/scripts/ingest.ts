import type { Destination } from '@ryokougo/shared';
import { pool } from '../db/client.js';
import { runMigrations } from '../db/migrate.js';
import { replacePlaces, saveDestination } from '../db/save.js';
import { destinations } from '../places/destinations.js';
import { OsmProvider } from '../places/osm-provider.js';
import type { FetchReport } from '../places/places-provider.js';
import { sleep } from '../places/sleep.js';

const WAIT_BETWEEN_DESTINATIONS_MS = 15_000;

function printReport(destination: Destination, report: FetchReport): void {
  const droppedLines = Object.entries(report.dropped)
    .map(([reason, count]) => `    ${reason}: ${count}`)
    .join('\n');

  console.log(`\n${destination.name}`);
  console.log(`  source: ${report.fromCache ? 'local cache' : 'Overpass API'}`);
  console.log(`  fetched from Overpass: ${report.fetched}`);
  console.log(`  kept: ${report.kept}`);
  console.log(`  dropped:\n${droppedLines}`);
  if (report.invalidDetails.length > 0) {
    console.log(
      `  first validation errors: ${report.invalidDetails.join(' | ')}`,
    );
  }
  console.log(
    `  kept places with unparsed opening_hours: ${report.unparsedHours.length}`,
  );
}

async function main(): Promise<void> {
  const applied = await runMigrations();
  console.log(`Migrations applied: ${applied.length}`);

  const provider = new OsmProvider();

  for (const [index, destination] of destinations.entries()) {
    await saveDestination(destination);

    const { places, report } = await provider.fetchPlaces(destination);
    printReport(destination, report);

    await replacePlaces(destination.slug, places);
    console.log(`  saved to database: ${places.length}`);

    const isLast = index === destinations.length - 1;
    if (!report.fromCache && !isLast) {
      console.log('Waiting before the next Overpass request.');
      await sleep(WAIT_BETWEEN_DESTINATIONS_MS);
    }
  }
}

try {
  await main();
} catch (error) {
  console.error('\nIngest stopped:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
