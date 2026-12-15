import type { Place } from '@ryokougo/shared';
import { scorePlace } from './score.js';
import {
  elapsedMinutes,
  requireSchedule,
  scheduleDay,
  weekdayOfDay,
} from './schedule.js';
import type { Context, Plan } from './types.js';

export type Insertion = {
  dayIndex: number;
  position: number;
  // Travel, waiting and visit time the place adds to the day. Never below 1.
  addedMinutes: number;
};

function isInPlan(plan: Plan, place: Place): boolean {
  return plan.some((day) => day.some((other) => other.id === place.id));
}

function insertAt(plan: Plan, place: Place, insertion: Insertion): void {
  const day = plan[insertion.dayIndex];
  plan[insertion.dayIndex] = [
    ...day.slice(0, insertion.position),
    place,
    ...day.slice(insertion.position),
  ];
}

// Every day and position where the place can go without breaking a rule.
// The benchmark baselines use it too, so all methods share one feasibility check.
export function feasibleInsertions(
  place: Place,
  plan: Plan,
  context: Context,
): Insertion[] {
  const { request, travel } = context;
  const insertions: Insertion[] = [];

  plan.forEach((day, dayIndex) => {
    const weekday = weekdayOfDay(request, dayIndex);
    const timeBefore = elapsedMinutes(
      requireSchedule(day, dayIndex, context),
      request.startMinute,
    );

    for (let position = 0; position <= day.length; position++) {
      const longerDay = [
        ...day.slice(0, position),
        place,
        ...day.slice(position),
      ];
      const stops = scheduleDay(longerDay, weekday, request, travel);
      if (!stops) continue;

      const timeAfter = elapsedMinutes(stops, request.startMinute);
      insertions.push({
        dayIndex,
        position,
        addedMinutes: Math.max(1, timeAfter - timeBefore),
      });
    }
  });
  return insertions;
}

// Locked places go first, each at the end of its own day, in the order given.
// Places that do not fit are skipped here and reported as dropped later.
export function placeLockedStops(
  plan: Plan,
  lockedStops: { place: Place; dayIndex: number }[],
  context: Context,
): void {
  for (const { place, dayIndex } of lockedStops) {
    if (dayIndex < 0 || dayIndex >= plan.length) continue;
    if (isInPlan(plan, place)) continue;

    const longerDay = [...plan[dayIndex], place];
    const weekday = weekdayOfDay(context.request, dayIndex);
    if (scheduleDay(longerDay, weekday, context.request, context.travel)) {
      plan[dayIndex] = longerDay;
    }
  }
}

// Each must-see place goes where it adds the least time.
export function placeMustSee(
  plan: Plan,
  mustSee: Place[],
  context: Context,
): void {
  for (const place of mustSee) {
    if (isInPlan(plan, place)) continue;

    const insertions = feasibleInsertions(place, plan, context);
    if (insertions.length === 0) continue;

    // Insertions are listed by day and position, so on a tie the earlier one wins.
    const best = insertions.reduce((a, b) =>
      b.addedMinutes < a.addedMinutes ? b : a,
    );
    insertAt(plan, place, best);
  }
}

// Repeatedly adds the place with the best score per added minute, until
// nothing else fits.
export function placeRemaining(
  plan: Plan,
  candidates: Place[],
  context: Context,
): void {
  for (;;) {
    let best: { place: Place; insertion: Insertion; value: number } | null =
      null;

    for (const place of candidates) {
      if (isInPlan(plan, place)) continue;

      const score = scorePlace(place, context.request);
      for (const insertion of feasibleInsertions(place, plan, context)) {
        const value = score / insertion.addedMinutes;
        const isBetter =
          best === null ||
          value > best.value ||
          (value === best.value && place.id < best.place.id);
        if (isBetter) best = { place, insertion, value };
      }
    }

    if (best === null) return;
    insertAt(plan, best.place, best.insertion);
  }
}
