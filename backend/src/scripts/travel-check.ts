import { pool } from '../db/client.js';
import { loadPlaces } from '../db/load-places.js';
import { loadEnv } from '../env.js';
import { transitMinutes, walkMinutes } from '../travel/estimate.js';
import { distanceKm } from '../travel/haversine.js';
import { fetchWalkingMinutes } from '../travel/ors-client.js';

async function main(): Promise<void> {
  const apiKey = loadEnv().OPENROUTESERVICE_API_KEY;
  if (!apiKey) {
    console.log('OPENROUTESERVICE_API_KEY is not set. Nothing to check.');
    return;
  }

  // Six of the most popular Kyoto places give five consecutive pairs.
  const places = (await loadPlaces('kyoto'))
    .sort((a, b) => b.popularity - a.popularity || a.id.localeCompare(b.id))
    .slice(0, 6);
  if (places.length < 6) {
    throw new Error('Not enough Kyoto places in the database. Run make data.');
  }

  const matrix = await fetchWalkingMinutes(places, apiKey);
  if (!matrix) {
    console.log('The OpenRouteService request failed, see the message above.');
    process.exitCode = 1;
    return;
  }

  console.log(
    'Pair, straight-line km, ORS walking min, estimated walking min, estimated transit min',
  );
  for (let i = 0; i < 5; i++) {
    const from = places[i];
    const to = places[i + 1];
    const distance = distanceKm(from, to);
    const ors = matrix[i][i + 1];
    console.log(
      `${from.name} -> ${to.name}: ${distance.toFixed(2)} km, ` +
        `ORS ${ors === null ? 'no route' : ors.toFixed(1)}, ` +
        `walk ${walkMinutes(distance).toFixed(1)}, ` +
        `transit ${transitMinutes(distance).toFixed(1)}`,
    );
  }
}

try {
  await main();
} catch (error) {
  console.error('travel-check failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
