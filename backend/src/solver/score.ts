import type { Place, TripRequest } from '@ryokougo/shared';
import { INTEREST_BONUS, MAX_CANDIDATES, MUST_SEE_BONUS } from './constants.js';

function matchesInterests(place: Place, request: TripRequest): boolean {
  if (request.interests.length === 0) return true;
  return request.interests.includes(place.category);
}

export function scorePlace(place: Place, request: TripRequest): number {
  let score = place.popularity;
  if (matchesInterests(place, request)) score += INTEREST_BONUS;
  if (request.mustSee.includes(place.id)) score += MUST_SEE_BONUS;
  return score;
}

// Highest score first. The id breaks ties so the order never changes between runs.
function rankByScore(places: Place[], request: TripRequest): Place[] {
  return places
    .map((place) => ({ place, score: scorePlace(place, request) }))
    .sort((a, b) => b.score - a.score || a.place.id.localeCompare(b.place.id))
    .map((item) => item.place);
}

export function chooseCandidates(
  places: Place[],
  request: TripRequest,
): Place[] {
  const required = new Set([
    ...request.mustSee,
    ...request.lockedStops.map((stop) => stop.placeId),
  ]);

  const inDestination = places.filter(
    (place) => place.destinationSlug === request.destinationSlug,
  );
  const pool = inDestination.filter(
    (place) => matchesInterests(place, request) || required.has(place.id),
  );

  const ranked = rankByScore(pool, request);
  const mustKeep = ranked.filter((place) => required.has(place.id));
  const others = ranked.filter((place) => !required.has(place.id));
  const room = Math.max(0, MAX_CANDIDATES - mustKeep.length);

  return rankByScore([...mustKeep, ...others.slice(0, room)], request);
}
