import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePlace } from '../solver/test-fixtures.js';
import { fetchWalkingMinutes, MAX_LOCATIONS } from './ors-client.js';

const places = [
  makePlace({ id: 'a', lat: 35.0, lng: 135.0 }),
  makePlace({ id: 'b', lat: 35.1, lng: 135.2 }),
];

// Fake fetch for tests. It never touches the network.
function fakeFetch(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fetchWalkingMinutes', () => {
  it('converts seconds to minutes', async () => {
    const fetchImpl = fakeFetch({
      durations: [
        [0, 600],
        [660, 0],
      ],
    });

    const result = await fetchWalkingMinutes(places, 'fake-key', fetchImpl);

    expect(result).toEqual([
      [0, 10],
      [11, 0],
    ]);
  });

  it('sends longitude first, the key, and the duration metric', async () => {
    const fetchImpl = fakeFetch({
      durations: [
        [0, 1],
        [1, 0],
      ],
    });

    await fetchWalkingMinutes(places, 'fake-key', fetchImpl);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      'https://api.heigit.org/openrouteservice/v2/matrix/foot-walking',
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'fake-key',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      locations: [
        [135.0, 35.0],
        [135.2, 35.1],
      ],
      metrics: ['duration'],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('keeps unroutable pairs as null', async () => {
    const fetchImpl = fakeFetch({
      durations: [
        [0, null],
        [60, 0],
      ],
    });

    const result = await fetchWalkingMinutes(places, 'fake-key', fetchImpl);

    expect(result).toEqual([
      [0, null],
      [1, 0],
    ]);
  });

  it('returns null when the service rate limits', async () => {
    const result = await fetchWalkingMinutes(
      places,
      'fake-key',
      fakeFetch({}, 429),
    );
    expect(result).toBeNull();
  });

  it('returns null when the request fails', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await fetchWalkingMinutes(places, 'fake-key', fetchImpl)).toBeNull();
  });

  it('returns null on a timeout', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('The operation timed out', 'TimeoutError');
    });
    expect(await fetchWalkingMinutes(places, 'fake-key', fetchImpl)).toBeNull();
  });

  it('returns null when the answer has the wrong shape', async () => {
    expect(
      await fetchWalkingMinutes(places, 'fake-key', fakeFetch({ nope: 1 })),
    ).toBeNull();
    expect(
      await fetchWalkingMinutes(
        places,
        'fake-key',
        fakeFetch({ durations: [[0]] }),
      ),
    ).toBeNull();
  });

  it('does not call the service for a single place', async () => {
    const fetchImpl = fakeFetch({});
    expect(
      await fetchWalkingMinutes([places[0]], 'fake-key', fetchImpl),
    ).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not call the service for more than 50 locations', async () => {
    const many = Array.from({ length: MAX_LOCATIONS + 1 }, (_, i) =>
      makePlace({ id: `p${i}` }),
    );
    const fetchImpl = fakeFetch({});

    expect(await fetchWalkingMinutes(many, 'fake-key', fetchImpl)).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
