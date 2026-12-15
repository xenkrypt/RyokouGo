import {
  itineraryIdParamsSchema,
  saveItineraryRequestSchema,
  type SaveItineraryResponse,
} from '@ryokougo/shared';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Deps } from '../deps.js';
import { readInput, sendError } from '../errors.js';
import { validateItinerary } from '../solver/validate.js';

// There is no route that lists saved itineraries. There is no login, so a list
// would show every visitor's plans. A plan can only be opened by its id.
export function registerItineraryRoutes(
  app: FastifyInstance,
  deps: Deps,
  heavyRoute: RouteShorthandOptions,
): void {
  app.post('/itineraries', heavyRoute, async (request, reply) => {
    const body = readInput(reply, saveItineraryRequestSchema, request.body);
    if (!body) return reply;

    const places = await deps.getPlaces(body.request.destinationSlug);
    if (!places) {
      return sendError(
        reply,
        404,
        'destination_not_found',
        'Unknown destination',
      );
    }

    const violations = validateItinerary(body.itinerary, places, body.request);
    if (violations.length > 0) {
      const message = `The itinerary is not valid: ${violations.slice(0, 5).join('; ')}`;
      return sendError(reply, 400, 'invalid_itinerary', message.slice(0, 500));
    }

    const id = await deps.saveItinerary({
      name: body.name ?? null,
      request: body.request,
      itinerary: body.itinerary,
    });
    const response: SaveItineraryResponse = { id };
    return reply.code(201).send(response);
  });

  app.get('/itineraries/:id', async (request, reply) => {
    const params = readInput(reply, itineraryIdParamsSchema, request.params);
    if (!params) return reply;

    const saved = await deps.loadItinerary(params.id);
    if (!saved) {
      return sendError(reply, 404, 'not_found', 'Itinerary not found');
    }
    return saved;
  });
}
