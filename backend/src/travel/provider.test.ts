import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LruCache } from '../cache/lru-cache.js';
import type { RedisLike } from '../cache/redis.js';
import { TravelCache } from '../cache/travel-cache.js';
import { makePlace } from '../solver/test-fixtures.js';
import { estimateTravelMinutes } from './estimate.js';
import { TravelProvider } from './provider.js';

// 0.05 degrees of latitude is 5.5597 km. Transit estimate for that distance:
// 5.5597 * 1.3 / 20 * 60 + 8 = 29.68 minutes. Walking takes much longer.
const a = makePlace({ id: 'a', lat: 35.0, lng: 135.0 });
const b = makePlace({ id: 'b', lat: 35.05, lng: 135.0 });

// Fake fetch for tests. It never touches the network.
function fakeFetch(durations: (number | null)[][]) {
  return vi.fn(
    async () => new Response(JSON.stringify({ durations }), { status: 200 }),
  );
}

function newCache(redis: RedisLike | null = null) {
  return new TravelCache(new LruCache(1000), redis);
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TravelProvider with openrouteservice data', () => {
  it('takes the smaller of the walking time and the transit estimate, rounded up', async () => {
    // a to b: ORS says 601 s = 10.02 min, below transit 29.68, so ceil gives 11.
    // b to a: ORS says 1800 s = 30 min, above transit 29.68, so ceil(29.68) gives 30.
    const fetchImpl = fakeFetch([
      [0, 601],
      [1800, 0],
    ]);
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const times = await provider.getTravelTimes([a, b]);

    expect(times.source).toBe('openrouteservice');
    expect(times.minutes('a', 'b')).toBe(11);
    expect(times.minutes('b', 'a')).toBe(30);
    expect(times.minutes('a', 'a')).toBe(0);
  });

  it('makes one request for the whole matrix', async () => {
    const c = makePlace({ id: 'c', lat: 35.1, lng: 135.0 });
    const fetchImpl = fakeFetch([
      [0, 600, 1200],
      [600, 0, 600],
      [1200, 600, 0],
    ]);
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    await provider.getTravelTimes([a, b, c]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('uses the cache and does not ask again', async () => {
    const fetchImpl = fakeFetch([
      [0, 601],
      [1800, 0],
    ]);
    const cache = newCache();
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache,
      fetchImpl,
    });

    await provider.getTravelTimes([a, b]);
    const second = await provider.getTravelTimes([a, b]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(second.source).toBe('openrouteservice');
    expect(second.minutes('a', 'b')).toBe(11);
  });

  it('uses the estimate for a pair ORS could not route, and says so', async () => {
    const fetchImpl = fakeFetch([
      [0, null],
      [1800, 0],
    ]);
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const times = await provider.getTravelTimes([a, b]);

    expect(times.minutes('a', 'b')).toBe(estimateTravelMinutes(a, b));
    expect(times.minutes('b', 'a')).toBe(30);
    expect(times.source).toBe('estimate');
  });
});

describe('TravelProvider fallbacks', () => {
  it('uses estimates without an API key and makes no request', async () => {
    const fetchImpl = fakeFetch([]);
    const provider = new TravelProvider({ cache: newCache(), fetchImpl });

    const times = await provider.getTravelTimes([a, b]);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(times.source).toBe('estimate');
    expect(times.minutes('a', 'b')).toBe(estimateTravelMinutes(a, b));
    expect(times.minutes('a', 'b')).toBe(30);
  });

  it('uses estimates when the request fails, without throwing', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const times = await provider.getTravelTimes([a, b]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(times.source).toBe('estimate');
    expect(times.minutes('b', 'a')).toBe(estimateTravelMinutes(b, a));
  });

  it('uses estimates when rate limited', async () => {
    const fetchImpl = vi.fn(
      async () => new Response('slow down', { status: 429 }),
    );
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const times = await provider.getTravelTimes([a, b]);

    expect(times.source).toBe('estimate');
  });

  it('does not cache estimates, so ORS is tried again next time', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            durations: [
              [0, 601],
              [1800, 0],
            ],
          }),
        ),
      );
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const first = await provider.getTravelTimes([a, b]);
    const second = await provider.getTravelTimes([a, b]);

    expect(first.source).toBe('estimate');
    expect(second.source).toBe('openrouteservice');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not ask ORS about more than 50 places', async () => {
    const many = Array.from({ length: 51 }, (_, i) =>
      makePlace({ id: `p${i}`, lat: 35 + i / 1000 }),
    );
    const fetchImpl = fakeFetch([]);
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(),
      fetchImpl,
    });

    const times = await provider.getTravelTimes(many);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(times.source).toBe('estimate');
  });

  it('carries on with the memory cache when Redis is down', async () => {
    const brokenRedis: RedisLike = {
      mget: async () => {
        throw new Error('connection refused');
      },
      set: async () => {
        throw new Error('connection refused');
      },
    };
    const fetchImpl = fakeFetch([
      [0, 601],
      [1800, 0],
    ]);
    const provider = new TravelProvider({
      apiKey: 'fake-key',
      cache: newCache(brokenRedis),
      fetchImpl,
    });

    const first = await provider.getTravelTimes([a, b]);
    const second = await provider.getTravelTimes([a, b]);

    expect(first.minutes('a', 'b')).toBe(11);
    expect(second.minutes('a', 'b')).toBe(11);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('handles a single place', async () => {
    const provider = new TravelProvider({ cache: newCache() });
    const times = await provider.getTravelTimes([a]);
    expect(times.minutes('a', 'a')).toBe(0);
  });
});
