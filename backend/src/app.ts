import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, {
  type FastifyInstance,
  type RouteShorthandOptions,
} from 'fastify';
import type { Deps } from './deps.js';
import { handleError, sendError } from './errors.js';
import { registerDestinationRoutes } from './routes/destinations.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerItineraryRoutes } from './routes/itineraries.js';
import { registerParsePromptRoute } from './routes/parse-prompt.js';
import { registerSolveRoutes } from './routes/solve.js';

export type AppSettings = {
  frontendOrigin: string;
  // Replaces both request limits. For local load testing.
  rateLimitMax?: number;
  trustProxy?: boolean;
  logger?: boolean;
};

// Requests per minute for each IP address.
const LIMIT_PER_ROUTE = 60;
const LIMIT_PER_HEAVY_ROUTE = 20;
// Every call may cost money at a language model provider.
const LIMIT_PER_PARSE_ROUTE = 5;

const BODY_LIMIT_BYTES = 100 * 1024;

// Creates the app without starting it, so tests can call it with app.inject
// and a later deployment can run it somewhere other than a plain server.
export async function buildApp(
  deps: Deps,
  settings: AppSettings,
): Promise<FastifyInstance> {
  const app = Fastify({
    logger: settings.logger ?? false,
    bodyLimit: BODY_LIMIT_BYTES,
    trustProxy: settings.trustProxy ?? false,
  });

  app.setErrorHandler(handleError);
  app.setNotFoundHandler((request, reply) =>
    sendError(reply, 404, 'not_found', 'Not found'),
  );

  await app.register(cors, { origin: settings.frontendOrigin });
  await app.register(rateLimit, {
    max: settings.rateLimitMax ?? LIMIT_PER_ROUTE,
    timeWindow: '1 minute',
  });

  // Solving costs far more than reading, so these routes get a lower limit.
  // Each of them counts its requests separately.
  const heavyRoute: RouteShorthandOptions = {
    config: {
      rateLimit: {
        max: settings.rateLimitMax ?? LIMIT_PER_HEAVY_ROUTE,
        timeWindow: '1 minute',
      },
    },
  };

  const parseRoute: RouteShorthandOptions = {
    config: {
      rateLimit: {
        max: settings.rateLimitMax ?? LIMIT_PER_PARSE_ROUTE,
        timeWindow: '1 minute',
      },
    },
  };

  registerHealthRoutes(app);
  registerDestinationRoutes(app, deps);
  registerSolveRoutes(app, deps, heavyRoute);
  registerItineraryRoutes(app, deps, heavyRoute);
  registerParsePromptRoute(app, deps, parseRoute);

  return app;
}
