import type { Itinerary, Place, TripRequest } from '@ryokougo/shared';
import { feasibleInsertions } from '../src/solver/insert.js';
import {
  requireSchedule,
  scheduleDay,
  weekdayOfDay,
} from '../src/solver/schedule.js';
import { scorePlace } from '../src/solver/score.js';
import type { Plan, TravelLookup } from '../src/solver/types.js';

// Both baselines build days with the same scheduling code as the solver, so
// they follow exactly the same rules. The benchmark then checks their output
// with validateItinerary as well.

// Small seeded random numbers, so a run can be repeated.
function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

// Puts the places in a random order, then inserts them one at a time at a
// random position where they still fit.
export function randomPlan(
  candidates: Place[],
  request: TripRequest,
  travel: TravelLookup,
  seed: number,
): Plan {
  const random = makeRandom(seed);
  const context = { request, travel };

  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const plan: Plan = Array.from({ length: request.days }, () => []);
  for (const place of shuffled) {
    const options = feasibleInsertions(place, plan, context);
    if (options.length === 0) continue;

    const chosen = options[Math.floor(random() * options.length)];
    plan[chosen.dayIndex].splice(chosen.position, 0, place);
  }
  return plan;
}

// Each day starts with the best scoring place that fits. Then it keeps going
// to the closest place that still fits. When nothing fits, the next day starts.
export function nearestNeighbourPlan(
  candidates: Place[],
  request: TripRequest,
  travel: TravelLookup,
): Plan {
  const remaining = [...candidates].sort(
    (a, b) =>
      scorePlace(b, request) - scorePlace(a, request) ||
      a.id.localeCompare(b.id),
  );
  const plan: Plan = [];

  for (let dayIndex = 0; dayIndex < request.days; dayIndex++) {
    const weekday = weekdayOfDay(request, dayIndex);
    const fits = (day: Place[]) =>
      scheduleDay(day, weekday, request, travel) !== null;
    const day: Place[] = [];

    const first = remaining.find((place) => fits([place]));
    if (first) {
      day.push(first);
      remaining.splice(remaining.indexOf(first), 1);
    }

    while (day.length > 0) {
      const last = day[day.length - 1];
      let nearest: Place | null = null;
      for (const place of remaining) {
        if (!fits([...day, place])) continue;
        // Strictly closer wins, so on a tie the higher scoring place stays.
        if (
          !nearest ||
          travel(last.id, place.id) < travel(last.id, nearest.id)
        ) {
          nearest = place;
        }
      }
      if (!nearest) break;

      day.push(nearest);
      remaining.splice(remaining.indexOf(nearest), 1);
    }
    plan.push(day);
  }
  return plan;
}

// Turns a plan into an itinerary with times, so it can be scored and validated
// the same way as the solver's output.
export function planToItinerary(
  plan: Plan,
  request: TripRequest,
  travel: TravelLookup,
): Itinerary {
  let totalScore = 0;
  let totalTravelMinutes = 0;

  const days = plan.map((places, dayIndex) => {
    const stops = requireSchedule(places, dayIndex, { request, travel }).map(
      (stop) => {
        totalScore += scorePlace(stop.place, request);
        totalTravelMinutes += stop.travelMinutesFromPrevious;
        return {
          placeId: stop.place.id,
          arriveMinute: stop.arriveMinute,
          departMinute: stop.departMinute,
          travelMinutesFromPrevious: stop.travelMinutesFromPrevious,
        };
      },
    );
    return { day: dayIndex + 1, stops };
  });

  return { days, totalScore, totalTravelMinutes, dropped: [] };
}
