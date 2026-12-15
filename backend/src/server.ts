import { buildApp } from './app.js';
import { LruCache } from './cache/lru-cache.js';
import { connectRedis } from './cache/redis.js';
import { TravelCache } from './cache/travel-cache.js';
import { pool } from './db/client.js';
import { loadEnv } from './env.js';
import { createRealDeps } from './real-deps.js';
import { TravelProvider } from './travel/provider.js';

const TRAVEL_CACHE_SIZE = 5000;

const env = loadEnv();
const redis = await connectRedis(env.REDIS_URL);
const travel = new TravelProvider({
  apiKey: env.OPENROUTESERVICE_API_KEY || undefined,
  cache: new TravelCache(new LruCache(TRAVEL_CACHE_SIZE), redis),
});

const app = await buildApp(createRealDeps(travel), {
  frontendOrigin: env.FRONTEND_ORIGIN,
  rateLimitMax: env.RATE_LIMIT_MAX,
  trustProxy: env.TRUST_PROXY,
  logger: true,
});

async function shutDown(): Promise<void> {
  await app.close();
  await pool.end();
  await redis?.quit().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);

// Listens on this machine only. A container will need 0.0.0.0 later.
await app.listen({ port: env.PORT, host: '127.0.0.1' });
