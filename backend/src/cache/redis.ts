import { Redis } from 'ioredis';

// The two Redis commands the travel cache uses. Tests pass a fake with this shape.
export interface RedisLike {
  mget(keys: string[]): Promise<(string | null)[]>;
  set(
    key: string,
    value: string,
    mode: 'EX',
    seconds: number,
  ): Promise<unknown>;
}

// Returns null when Redis cannot be reached, so callers can carry on without it.
export async function connectRedis(url: string): Promise<Redis | null> {
  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  // Without a listener, a connection error would crash the process.
  client.on('error', () => {});

  try {
    await client.connect();
    return client;
  } catch {
    console.warn('Redis is not reachable. Using the in-memory cache only.');
    client.disconnect();
    return null;
  }
}
