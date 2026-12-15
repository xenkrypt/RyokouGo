import type { Place } from '@ryokougo/shared';
import { MAX_TWO_OPT_PASSES } from './constants.js';
import { scheduleDay, weekdayOfDay } from './schedule.js';
import type { Context } from './types.js';

export function travelTotal(day: Place[], context: Context): number {
  let total = 0;
  for (let i = 1; i < day.length; i++) {
    total += context.travel(day[i - 1].id, day[i].id);
  }
  return total;
}

// Reverses parts of the day's route while that saves travel time and the day
// stays valid. Locked places keep their order: a reversal is skipped if it
// would flip two of them.
export function improveDay(
  day: Place[],
  dayIndex: number,
  lockedIds: Set<string>,
  context: Context,
): Place[] {
  let current = day;
  for (let pass = 0; pass < MAX_TWO_OPT_PASSES; pass++) {
    const better = findShorterOrder(current, dayIndex, lockedIds, context);
    if (!better) break;
    current = better;
  }
  return current;
}

function findShorterOrder(
  day: Place[],
  dayIndex: number,
  lockedIds: Set<string>,
  context: Context,
): Place[] | null {
  const { request, travel } = context;
  const weekday = weekdayOfDay(request, dayIndex);
  const currentTravel = travelTotal(day, context);

  for (let start = 0; start < day.length - 1; start++) {
    for (let end = start + 1; end < day.length; end++) {
      const segment = day.slice(start, end + 1);
      const lockedInSegment = segment.filter((place) =>
        lockedIds.has(place.id),
      );
      if (lockedInSegment.length >= 2) continue;

      const candidate = [
        ...day.slice(0, start),
        ...segment.reverse(),
        ...day.slice(end + 1),
      ];
      if (travelTotal(candidate, context) >= currentTravel) continue;
      if (!scheduleDay(candidate, weekday, request, travel)) continue;
      return candidate;
    }
  }
  return null;
}
