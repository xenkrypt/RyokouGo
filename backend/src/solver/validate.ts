import type { Itinerary, Place, TripRequest } from '@ryokougo/shared';
import { PACE_CAPS } from './constants.js';

// Checks an itinerary from its own numbers only and returns the rules it
// breaks. An empty list means the itinerary is valid. It does not use the
// solver's scheduling code on purpose, so it can catch mistakes in it.
export function validateItinerary(
  itinerary: Itinerary,
  places: Place[],
  request: TripRequest,
): string[] {
  const problems: string[] = [];
  const placeById = new Map(places.map((place) => [place.id, place]));
  const dayOfPlace = new Map<string, number>();
  const seenDays = new Set<number>();
  let travelSum = 0;

  for (const day of itinerary.days) {
    if (day.day < 1 || day.day > request.days) {
      problems.push(`day ${day.day} is outside the trip`);
    }
    if (seenDays.has(day.day)) problems.push(`day ${day.day} appears twice`);
    seenDays.add(day.day);

    const weekday = (request.startWeekday + day.day - 1) % 7;
    if (day.stops.length > PACE_CAPS[request.pace]) {
      problems.push(
        `day ${day.day} has more stops than the ${request.pace} pace allows`,
      );
    }

    let spent = 0;
    day.stops.forEach((stop, index) => {
      const label = `day ${day.day}, ${stop.placeId}`;
      travelSum += stop.travelMinutesFromPrevious;

      const place = placeById.get(stop.placeId);
      if (!place) {
        problems.push(`${label}: unknown place`);
        return;
      }
      if (dayOfPlace.has(stop.placeId))
        problems.push(`${label}: visited twice`);
      dayOfPlace.set(stop.placeId, day.day);
      spent += place.costJpy;

      if (index === 0) {
        if (stop.arriveMinute < request.startMinute) {
          problems.push(`${label}: arrives before the day starts`);
        }
        if (stop.travelMinutesFromPrevious !== 0) {
          problems.push(`${label}: first stop has travel time`);
        }
      } else {
        const earliest =
          day.stops[index - 1].departMinute + stop.travelMinutesFromPrevious;
        if (stop.arriveMinute < earliest) {
          problems.push(
            `${label}: arrives before the previous stop plus travel`,
          );
        }
      }
      if (stop.departMinute > request.endMinute) {
        problems.push(`${label}: leaves after the day ends`);
      }

      const fitsAnOpeningInterval = place.openingHours[weekday].some(
        ({ open, close }) => {
          const visitStart = Math.max(stop.arriveMinute, open);
          const visitEnd = visitStart + place.visitMinutes;
          return visitEnd <= close && stop.departMinute >= visitEnd;
        },
      );
      if (!fitsAnOpeningInterval) {
        problems.push(`${label}: visit does not fit its opening hours`);
      }
    });

    if (
      request.budgetPerDayJpy !== undefined &&
      spent > request.budgetPerDayJpy
    ) {
      problems.push(`day ${day.day} costs ${spent}, over the budget`);
    }
  }

  if (travelSum !== itinerary.totalTravelMinutes) {
    problems.push('totalTravelMinutes does not match the stops');
  }

  const droppedIds = new Set(itinerary.dropped.map((item) => item.placeId));
  for (const placeId of droppedIds) {
    if (dayOfPlace.has(placeId)) {
      problems.push(`${placeId} is both in the plan and dropped`);
    }
  }

  for (const lock of request.lockedStops) {
    if (droppedIds.has(lock.placeId)) continue;
    if (dayOfPlace.get(lock.placeId) !== lock.day) {
      problems.push(`${lock.placeId} is not on its locked day ${lock.day}`);
    }
  }
  checkLockedOrder(itinerary, request, problems);

  for (const placeId of request.mustSee) {
    if (!dayOfPlace.has(placeId) && !droppedIds.has(placeId)) {
      problems.push(`must-see ${placeId} is neither planned nor dropped`);
    }
  }

  return problems;
}

function checkLockedOrder(
  itinerary: Itinerary,
  request: TripRequest,
  problems: string[],
): void {
  for (const day of itinerary.days) {
    const wantedOrder = request.lockedStops
      .filter((lock) => lock.day === day.day)
      .map((lock) => lock.placeId);

    const positions = wantedOrder
      .map((placeId) => day.stops.findIndex((stop) => stop.placeId === placeId))
      .filter((position) => position !== -1);

    for (let i = 1; i < positions.length; i++) {
      if (positions[i] < positions[i - 1]) {
        problems.push(`locked stops on day ${day.day} are out of order`);
        return;
      }
    }
  }
}
