import {
  reoptimizeRequestSchema,
  tripRequestSchema,
  type Itinerary,
  type SolveResponse,
  type TripRequest,
} from '@ryokougo/shared';
import type {
  FastifyInstance,
  FastifyReply,
  RouteShorthandOptions,
} from 'fastify';
import type { Deps } from '../deps.js';
import { readInput, sendError } from '../errors.js';
import { chooseCandidates } from '../solver/score.js';
import { validateItinerary } from '../solver/validate.js';

type LockedStop = TripRequest['lockedStops'][number];

// Shared by /solve and /reoptimize. Sends the error reply itself and returns
// null when the trip cannot be planned.
async function solveTrip(
  request: TripRequest,
  deps: Deps,
  reply: FastifyReply,
): Promise<SolveResponse | null> {
  const places = await deps.getPlaces(request.destinationSlug);
  if (!places) {
    sendError(reply, 404, 'destination_not_found', 'Unknown destination');
    return null;
  }

  const knownIds = new Set(places.map((place) => place.id));
  const askedIds = [
    ...request.mustSee,
    ...request.lockedStops.map((stop) => stop.placeId),
  ];
  const unknownIds = askedIds.filter((id) => !knownIds.has(id));
  if (unknownIds.length > 0) {
    sendError(
      reply,
      400,
      'unknown_place',
      `${unknownIds.length} place id(s) are not in this destination, for example "${unknownIds[0].slice(0, 60)}"`,
    );
    return null;
  }

  const candidates = chooseCandidates(places, request);
  const travelTimes = await deps.getTravelTimes(candidates);
  const itinerary = deps.solve(request, places, travelTimes.minutes);

  // The last line of defence: a plan that breaks a rule never leaves the API.
  const violations = validateItinerary(itinerary, places, request);
  if (violations.length > 0) {
    reply.log.error({ violations }, 'solver returned an invalid itinerary');
    sendError(
      reply,
      500,
      'internal_error',
      'Something went wrong on the server',
    );
    return null;
  }

  return { itinerary, travelSource: travelTimes.source };
}

// Turns the places the user wants to keep into locked stops, in the order they
// appear in the itinerary. Returns an error text when that is not possible.
function lockStopsFromItinerary(
  request: TripRequest,
  itinerary: Itinerary,
  lockedPlaceIds: string[],
): LockedStop[] | string {
  const wanted = new Set(lockedPlaceIds);
  const fromItinerary: LockedStop[] = [];
  for (const day of itinerary.days) {
    for (const stop of day.stops) {
      if (wanted.has(stop.placeId)) {
        fromItinerary.push({ placeId: stop.placeId, day: day.day });
      }
    }
  }

  const foundIds = new Set(fromItinerary.map((stop) => stop.placeId));
  const missing = lockedPlaceIds.filter((id) => !foundIds.has(id));
  if (missing.length > 0) {
    return `${missing.length} locked place id(s) are not in the itinerary, for example "${missing[0].slice(0, 60)}"`;
  }

  // Stops already in the request come first, then the ones from the itinerary.
  const merged: LockedStop[] = [];
  const dayByPlace = new Map<string, number>();
  for (const stop of [...request.lockedStops, ...fromItinerary]) {
    const existingDay = dayByPlace.get(stop.placeId);
    if (existingDay === undefined) {
      dayByPlace.set(stop.placeId, stop.day);
      merged.push(stop);
    } else if (existingDay !== stop.day) {
      return `"${stop.placeId.slice(0, 60)}" is locked to two different days`;
    }
  }
  return merged;
}

export function registerSolveRoutes(
  app: FastifyInstance,
  deps: Deps,
  heavyRoute: RouteShorthandOptions,
): void {
  app.post('/solve', heavyRoute, async (request, reply) => {
    const body = readInput(reply, tripRequestSchema, request.body);
    if (!body) return reply;

    const result = await solveTrip(body, deps, reply);
    if (!result) return reply;
    return result;
  });

  app.post('/reoptimize', heavyRoute, async (request, reply) => {
    const body = readInput(reply, reoptimizeRequestSchema, request.body);
    if (!body) return reply;

    const lockedStops = lockStopsFromItinerary(
      body.request,
      body.itinerary,
      body.lockedPlaceIds,
    );
    if (typeof lockedStops === 'string') {
      return sendError(reply, 400, 'invalid_locked_places', lockedStops);
    }

    const result = await solveTrip(
      { ...body.request, lockedStops },
      deps,
      reply,
    );
    if (!result) return reply;
    return result;
  });
}
