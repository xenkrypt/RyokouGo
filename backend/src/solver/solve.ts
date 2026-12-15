import type { Itinerary, Place, TripRequest } from '@ryokougo/shared';
import { explainDrop } from './drop-reason.js';
import { placeLockedStops, placeMustSee, placeRemaining } from './insert.js';
import { requireSchedule } from './schedule.js';
import { chooseCandidates, scorePlace } from './score.js';
import { improveDay } from './two-opt.js';
import type { Context, Plan, TravelLookup } from './types.js';

// Pure function: the same request, places and travel times always give the
// same itinerary. The travel lookup has to know every pair of places returned
// by chooseCandidates.
export function solve(
  request: TripRequest,
  places: Place[],
  travel: TravelLookup,
): Itinerary {
  const context: Context = { request, travel };
  const candidates = chooseCandidates(places, request);
  const candidatesById = new Map(candidates.map((place) => [place.id, place]));

  // A place locked to two different days cannot be honoured, so it is dropped.
  const lockedDays = new Map<string, number>();
  const conflictingLocks = new Set<string>();
  for (const { placeId, day } of request.lockedStops) {
    const existingDay = lockedDays.get(placeId);
    if (existingDay !== undefined && existingDay !== day) {
      conflictingLocks.add(placeId);
    } else {
      lockedDays.set(placeId, day);
    }
  }

  const mustSeeIds = new Set(request.mustSee);
  const free = candidates.filter((place) => !lockedDays.has(place.id));
  const mustSee = free.filter((place) => mustSeeIds.has(place.id));
  const others = free.filter((place) => !mustSeeIds.has(place.id));

  const plan: Plan = Array.from({ length: request.days }, () => []);
  const lockedStops = request.lockedStops.flatMap(({ placeId, day }) => {
    const place = candidatesById.get(placeId);
    if (!place || conflictingLocks.has(placeId)) return [];
    return [{ place, dayIndex: day - 1 }];
  });
  placeLockedStops(plan, lockedStops, context);

  placeMustSee(plan, mustSee, context);
  placeRemaining(plan, others, context);

  // Shorter routes can leave room for one more stop, so insert again afterwards.
  const placedLockedIds = new Set(lockedStops.map(({ place }) => place.id));
  plan.forEach((day, dayIndex) => {
    plan[dayIndex] = improveDay(day, dayIndex, placedLockedIds, context);
  });
  placeMustSee(plan, mustSee, context);
  placeRemaining(plan, others, context);

  return buildItinerary(
    plan,
    candidatesById,
    lockedDays,
    conflictingLocks,
    context,
  );
}

function buildItinerary(
  plan: Plan,
  candidatesById: Map<string, Place>,
  lockedDays: Map<string, number>,
  conflictingLocks: Set<string>,
  context: Context,
): Itinerary {
  const { request } = context;
  const placedIds = new Set<string>();
  let totalScore = 0;
  let totalTravelMinutes = 0;

  const days = plan.map((day, dayIndex) => {
    const stops = requireSchedule(day, dayIndex, context).map((stop) => {
      placedIds.add(stop.place.id);
      totalScore += scorePlace(stop.place, request);
      totalTravelMinutes += stop.travelMinutesFromPrevious;
      return {
        placeId: stop.place.id,
        arriveMinute: stop.arriveMinute,
        departMinute: stop.departMinute,
        travelMinutesFromPrevious: stop.travelMinutesFromPrevious,
      };
    });
    return { day: dayIndex + 1, stops };
  });

  const wantedIds = new Set([
    ...request.lockedStops.map((stop) => stop.placeId),
    ...request.mustSee,
  ]);
  const dropped = [...wantedIds]
    .filter((placeId) => !placedIds.has(placeId))
    .map((placeId) => ({
      placeId,
      reason: explainDrop(
        candidatesById.get(placeId),
        lockedDays.get(placeId),
        conflictingLocks.has(placeId),
        context,
      ),
    }));

  return { days, totalScore, totalTravelMinutes, dropped };
}
