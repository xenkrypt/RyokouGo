import {
  placesQuerySchema,
  type DestinationsResponse,
  type PlacesResponse,
} from '@ryokougo/shared';
import type { FastifyInstance } from 'fastify';
import type { Deps } from '../deps.js';
import { readInput, sendError } from '../errors.js';

export function registerDestinationRoutes(
  app: FastifyInstance,
  deps: Deps,
): void {
  app.get('/destinations', async () => {
    const body: DestinationsResponse = {
      destinations: await deps.getDestinations(),
    };
    return body;
  });

  app.get('/places', async (request, reply) => {
    const query = readInput(reply, placesQuerySchema, request.query);
    if (!query) return reply;

    const places = await deps.getPlaces(query.destination);
    if (!places) {
      return sendError(
        reply,
        404,
        'destination_not_found',
        'Unknown destination',
      );
    }

    const body: PlacesResponse = {
      places: query.category
        ? places.filter((place) => place.category === query.category)
        : places,
    };
    return body;
  });
}
