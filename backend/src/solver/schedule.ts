import type { Place, TripRequest } from '@ryokougo/shared';
import { PACE_CAPS } from './constants.js';
import type { Context, TimedStop, TravelLookup } from './types.js';

// Day 1 falls on request.startWeekday. Weekdays count from 0 = Sunday.
export function weekdayOfDay(request: TripRequest, dayIndex: number): number {
  return (request.startWeekday + dayIndex) % 7;
}

// Returns the timed stops of one day, or null if the day breaks any rule:
// opening hours, day window, budget or pace cap. Every other part of the
// solver asks this function whether a day is allowed.
export function scheduleDay(
  places: Place[],
  weekday: number,
  request: TripRequest,
  travel: TravelLookup,
): TimedStop[] | null {
  if (places.length > PACE_CAPS[request.pace]) return null;

  if (request.budgetPerDayJpy !== undefined) {
    const cost = places.reduce((sum, place) => sum + place.costJpy, 0);
    if (cost > request.budgetPerDayJpy) return null;
  }

  const stops: TimedStop[] = [];
  let clock = request.startMinute;
  let previous: Place | null = null;

  for (const place of places) {
    const travelMinutes = previous ? travel(previous.id, place.id) : 0;
    const arrival = clock + travelMinutes;

    const visitStart = findVisitStart(place, weekday, arrival);
    if (visitStart === null) return null;

    clock = visitStart + place.visitMinutes;
    stops.push({
      place,
      arriveMinute: arrival,
      departMinute: clock,
      travelMinutesFromPrevious: travelMinutes,
    });
    previous = place;
  }

  if (clock > request.endMinute) return null;
  return stops;
}

// Waits until opening if the traveller is early. The visit has to be finished
// by closing time. Real places often let people in shortly before closing, so
// this is stricter than reality.
function findVisitStart(
  place: Place,
  weekday: number,
  arrival: number,
): number | null {
  for (const { open, close } of place.openingHours[weekday]) {
    const start = Math.max(arrival, open);
    if (start + place.visitMinutes <= close) return start;
  }
  return null;
}

// Callers only use this on days that are already known to be valid.
export function requireSchedule(
  places: Place[],
  dayIndex: number,
  context: Context,
): TimedStop[] {
  const weekday = weekdayOfDay(context.request, dayIndex);
  const stops = scheduleDay(places, weekday, context.request, context.travel);
  if (!stops) throw new Error(`Day ${dayIndex + 1} should be valid but is not`);
  return stops;
}

// Time from the start of the day to the last departure.
export function elapsedMinutes(
  stops: TimedStop[],
  startMinute: number,
): number {
  if (stops.length === 0) return 0;
  return stops[stops.length - 1].departMinute - startMinute;
}
