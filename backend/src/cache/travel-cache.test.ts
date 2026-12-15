import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LruCache } from './lru-cache.js';
import type { RedisLike } from './redis.js';
import { TravelCache } from './travel-cache.js';

// Fakes for tests. Neither one talks to a real Redis.
class FakeRedis implements RedisLike {
  data = new Map<string, string>();
  expiries: number[] = [];
  mgetCalls = 0;

  async mget(keys: string[]) {
    this.mgetCalls++;
    return keys.map((key) => this.data.get(key) ?? null);
  }

  async set(key: string, value: string, _mode: 'EX', seconds: number) {
    this.data.set(key, value);
    this.expiries.push(seconds);
    return 'OK';
  }
}

class BrokenRedis implements RedisLike {
  async mget(): Promise<(string | null)[]> {
    throw new Error('connection refused');
  }

  async set(): Promise<unknown> {
    throw new Error('connection refused');
  }
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TravelCache with a working Redis', () => {
  it('writes to both layers with an expiry', async () => {
    const redis = new FakeRedis();
    const cache = new TravelCache(new LruCache(10), redis);

    await cache.setMany(new Map([['travel:a:b', 12]]));

    expect(redis.data.get('travel:a:b')).toBe('12');
    expect(redis.expiries).toEqual([30 * 24 * 60 * 60]);
    expect((await cache.getMany(['travel:a:b'])).get('travel:a:b')).toBe(12);
  });

  it('answers from memory without asking Redis', async () => {
    const redis = new FakeRedis();
    const cache = new TravelCache(new LruCache(10), redis);
    await cache.setMany(new Map([['k', 5]]));

    await cache.getMany(['k']);

    expect(redis.mgetCalls).toBe(0);
  });

  it('reads from Redis when memory is empty and fills memory', async () => {
    const redis = new FakeRedis();
    redis.data.set('k', '7');
    const cache = new TravelCache(new LruCache(10), redis);

    expect((await cache.getMany(['k'])).get('k')).toBe(7);
    expect((await cache.getMany(['k'])).get('k')).toBe(7);
    expect(redis.mgetCalls).toBe(1);
  });

  it('leaves unknown keys out of the result', async () => {
    const cache = new TravelCache(new LruCache(10), new FakeRedis());
    expect((await cache.getMany(['nothing'])).size).toBe(0);
  });
});

describe('TravelCache when Redis is down', () => {
  it('still works from memory', async () => {
    const cache = new TravelCache(new LruCache(10), new BrokenRedis());

    await cache.setMany(new Map([['k', 9]]));
    const found = await cache.getMany(['k']);

    expect(found.get('k')).toBe(9);
  });

  it('logs the problem only once', async () => {
    const cache = new TravelCache(new LruCache(10), new BrokenRedis());

    await cache.getMany(['x']);
    await cache.getMany(['y']);
    await cache.setMany(new Map([['z', 1]]));

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('works with no Redis at all', async () => {
    const cache = new TravelCache(new LruCache(10), null);

    await cache.setMany(new Map([['k', 3]]));

    expect((await cache.getMany(['k'])).get('k')).toBe(3);
    expect(warn).not.toHaveBeenCalled();
  });
});
