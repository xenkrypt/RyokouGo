import type { FoundPlace } from './places-provider.js';

// 6 categories x 40 gives at most 240 places per destination.
export const MAX_PER_CATEGORY = 40;
const DUPLICATE_DISTANCE_METERS = 100;

// Stronger first: higher popularity, then places with an English name (more
// useful to a visitor), then places with real opening hours.
// The id is the last tie breaker so the result is the same on every run.
export function sortStrongestFirst(places: FoundPlace[]): FoundPlace[] {
  return [...places].sort((a, b) => {
    if (a.place.popularity !== b.place.popularity) {
      return b.place.popularity - a.place.popularity;
    }
    if (a.hasEnglishName !== b.hasEnglishName) {
      return a.hasEnglishName ? -1 : 1;
    }
    if (a.place.hoursAreDefault !== b.place.hoursAreDefault) {
      return a.place.hoursAreDefault ? 1 : -1;
    }
    return a.place.id.localeCompare(b.place.id);
  });
}

// Expects the list sorted strongest first, so the stronger copy is the one kept.
export function removeDuplicates(places: FoundPlace[]): {
  kept: FoundPlace[];
  removed: number;
} {
  const kept: FoundPlace[] = [];
  for (const candidate of places) {
    const name = candidate.place.name.toLowerCase();
    const isDuplicate = kept.some(
      (other) =>
        other.place.name.toLowerCase() === name &&
        distanceInMeters(candidate, other) <= DUPLICATE_DISTANCE_METERS,
    );
    if (!isDuplicate) kept.push(candidate);
  }
  return { kept, removed: places.length - kept.length };
}

// Expects the list sorted strongest first, so the strongest places survive the cap.
export function capPerCategory(places: FoundPlace[]): {
  kept: FoundPlace[];
  removed: number;
} {
  const counts = new Map<string, number>();
  const kept: FoundPlace[] = [];
  for (const item of places) {
    const count = counts.get(item.place.category) ?? 0;
    if (count >= MAX_PER_CATEGORY) continue;
    counts.set(item.place.category, count + 1);
    kept.push(item);
  }
  return { kept, removed: places.length - kept.length };
}

// Straight-line distance (haversine). Only used to spot duplicates.
function distanceInMeters(a: FoundPlace, b: FoundPlace): number {
  const earthRadius = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const latDiff = toRadians(b.place.lat - a.place.lat);
  const lngDiff = toRadians(b.place.lng - a.place.lng);
  const h =
    Math.sin(latDiff / 2) ** 2 +
    Math.cos(toRadians(a.place.lat)) *
      Math.cos(toRadians(b.place.lat)) *
      Math.sin(lngDiff / 2) ** 2;

  return 2 * earthRadius * Math.asin(Math.sqrt(h));
}
