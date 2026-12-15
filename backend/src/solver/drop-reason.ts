import type { Place } from '@ryokougo/shared';
import { scheduleDay, weekdayOfDay } from './schedule.js';
import type { Context } from './types.js';

// Explains in plain words why a must-see or locked place is not in the plan.
// lockedDay is 1-based and only set for locked places.
export function explainDrop(
  place: Place | undefined,
  lockedDay: number | undefined,
  hasConflictingLocks: boolean,
  context: Context,
): string {
  const { request, travel } = context;

  if (!place) return 'place not found in this destination';
  if (hasConflictingLocks) return 'locked to more than one day';

  if (lockedDay !== undefined && (lockedDay < 1 || lockedDay > request.days)) {
    return 'locked day is outside the trip';
  }

  const dayIndexes =
    lockedDay === undefined
      ? Array.from({ length: request.days }, (_, index) => index)
      : [lockedDay - 1];

  if (
    request.budgetPerDayJpy !== undefined &&
    place.costJpy > request.budgetPerDayJpy
  ) {
    return 'costs more than the daily budget';
  }

  const weekdays = dayIndexes.map((index) => weekdayOfDay(request, index));
  if (weekdays.every((weekday) => place.openingHours[weekday].length === 0)) {
    return 'closed on every day it could be visited';
  }

  const fitsAlone = weekdays.some(
    (weekday) => scheduleDay([place], weekday, request, travel) !== null,
  );
  if (!fitsAlone) return 'does not fit its opening hours within the day window';

  return 'no room left in the schedule';
}
