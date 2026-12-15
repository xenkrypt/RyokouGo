import type { TripRequest } from '@ryokougo/shared';
import { LruCache } from '../cache/lru-cache.js';
import { connectRedis } from '../cache/redis.js';
import { TravelCache } from '../cache/travel-cache.js';
import { pool } from '../db/client.js';
import { loadPlaces } from '../db/load-places.js';
import { loadEnv } from '../env.js';
import { chooseCandidates } from '../solver/score.js';
import { solve } from '../solver/solve.js';
import { validateItinerary } from '../solver/validate.js';
import { TravelProvider } from '../travel/provider.js';

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const request: TripRequest = {
  destinationSlug: 'kyoto',
  days: 2,
  startWeekday: 3,
  startMinute: 9 * 60,
  endMinute: 18 * 60,
  interests: ['temple_shrine', 'landmark'],
  pace: 'normal',
  mustSee: [],
  lockedStops: [],
};

function formatTime(minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  const rest = String(minutes % 60).padStart(2, '0');
  return `${hours}:${rest}`;
}

async function main(): Promise<void> {
  const env = loadEnv();
  const places = await loadPlaces(request.destinationSlug);
  if (places.length === 0) {
    throw new Error('No places in the database. Run make data first.');
  }
  const placesById = new Map(places.map((place) => [place.id, place]));

  const redis = env.REDIS_URL ? await connectRedis(env.REDIS_URL) : null;
  try {
    const provider = new TravelProvider({
      apiKey: env.OPENROUTESERVICE_API_KEY || undefined,
      cache: new TravelCache(new LruCache(5000), redis),
    });

    const candidates = chooseCandidates(places, request);
    const travelTimes = await provider.getTravelTimes(candidates);
    const itinerary = solve(request, places, travelTimes.minutes);

    console.log(
      `Kyoto, ${request.days} days, ${formatTime(request.startMinute)} to ${formatTime(request.endMinute)}, ` +
        `${request.pace} pace, interests: ${request.interests.join(', ')}`,
    );
    console.log(
      `Places loaded: ${places.length}, candidates: ${candidates.length}`,
    );
    console.log(`Travel times from: ${travelTimes.source}`);

    let defaultHoursStops = 0;
    let totalStops = 0;
    for (const day of itinerary.days) {
      const weekday = (request.startWeekday + day.day - 1) % 7;
      console.log(`\nDay ${day.day} (${WEEKDAY_NAMES[weekday]})`);
      if (day.stops.length === 0) console.log('  no stops');

      for (const stop of day.stops) {
        const place = placesById.get(stop.placeId);
        if (!place) continue;
        totalStops += 1;
        if (place.hoursAreDefault) defaultHoursStops += 1;

        const wait = stop.departMinute - stop.arriveMinute - place.visitMinutes;
        const notes = [
          `travel ${stop.travelMinutesFromPrevious} min`,
          wait > 0 ? `wait ${wait} min` : null,
          place.hoursAreDefault ? 'default hours' : null,
        ].filter(Boolean);
        console.log(
          `  arrive ${formatTime(stop.arriveMinute)}, leave ${formatTime(stop.departMinute)}  ${place.name} (${place.category})  [${notes.join(', ')}]`,
        );
      }
    }

    console.log(
      `\nStops: ${totalStops}, of which with default opening hours: ${defaultHoursStops}`,
    );
    console.log(
      `Total travel: ${itinerary.totalTravelMinutes} min, score: ${itinerary.totalScore}`,
    );
    console.log(
      `Dropped must-see or locked places: ${itinerary.dropped.length}`,
    );

    const problems = validateItinerary(itinerary, places, request);
    console.log(
      problems.length === 0
        ? '\nValidation: no violations'
        : `\nValidation: ${problems.length} violations\n  ${problems.join('\n  ')}`,
    );
    if (problems.length > 0) process.exitCode = 1;
  } finally {
    await redis?.quit().catch(() => {});
  }
}

try {
  await main();
} catch (error) {
  console.error('solve-demo failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
