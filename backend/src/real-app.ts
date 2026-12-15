import type { FastifyInstance } from 'fastify';
import type { Redis } from 'ioredis';
import { buildApp } from './app.js';
import { LruCache } from './cache/lru-cache.js';
import { connectRedis } from './cache/redis.js';
import { TravelCache } from './cache/travel-cache.js';
import type { Env } from './env.js';
import { createPromptParser } from './parse/prompt-parser.js';
import { providersFromEnv } from './parse/providers.js';
import { createRealDeps } from './real-deps.js';
import { TravelProvider } from './travel/provider.js';

const TRAVEL_CACHE_SIZE = 5000;

// Builds the app with the real database, cache, routing service and models.
// The plain server and the Lambda handler both start from here.
export async function createRealApp(
  env: Env,
): Promise<{ app: FastifyInstance; redis: Redis | null }> {
  // Redis is optional. Without it the cache is the in-memory one only.
  const redis = env.REDIS_URL ? await connectRedis(env.REDIS_URL) : null;
  const travel = new TravelProvider({
    apiKey: env.OPENROUTESERVICE_API_KEY || undefined,
    cache: new TravelCache(new LruCache(TRAVEL_CACHE_SIZE), redis),
  });

  const parsePrompt = createPromptParser({
    providers: providersFromEnv(env),
    dailyCap: env.LLM_DAILY_CAP,
    // Plain JSON lines. The entries hold no user text and no keys.
    log: (entry) =>
      console.log(JSON.stringify({ msg: 'parse-prompt', ...entry })),
  });

  const app = await buildApp(createRealDeps(travel, parsePrompt), {
    frontendOrigin: env.FRONTEND_ORIGIN,
    rateLimitMax: env.RATE_LIMIT_MAX,
    trustProxy: env.TRUST_PROXY,
    logger: true,
  });
  return { app, redis };
}
