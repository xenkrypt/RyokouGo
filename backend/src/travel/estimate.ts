import type { Place } from '@ryokougo/shared';
import { distanceKm } from './haversine.js';

// All of these are assumptions, not measured values.
// Streets are longer than the straight line between two points.
const DETOUR_FACTOR = 1.3;
const WALKING_KM_PER_HOUR = 4.5;
const TRANSIT_KM_PER_HOUR = 20;
// Walking to the station, waiting and walking from the station, per transit trip.
const TRANSIT_OVERHEAD_MINUTES = 8;

export function walkMinutes(distance: number): number {
  return ((distance * DETOUR_FACTOR) / WALKING_KM_PER_HOUR) * 60;
}

export function transitMinutes(distance: number): number {
  return (
    ((distance * DETOUR_FACTOR) / TRANSIT_KM_PER_HOUR) * 60 +
    TRANSIT_OVERHEAD_MINUTES
  );
}

// Two different places are always at least one minute apart.
export function toWholeMinutes(minutes: number): number {
  return Math.max(1, Math.ceil(minutes));
}

export function estimateTravelMinutes(from: Place, to: Place): number {
  if (from.id === to.id) return 0;
  const distance = distanceKm(from, to);
  return toWholeMinutes(
    Math.min(walkMinutes(distance), transitMinutes(distance)),
  );
}
