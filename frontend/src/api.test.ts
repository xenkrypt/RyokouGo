import type { TripRequest } from '@ryokougo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getDestinations,
  getPlaces,
  loadItinerary,
  parsePrompt,
  reoptimize,
  saveItinerary,
  solve,
  watchSlowRequests,
} from './api';

// Labelled fake fetch. It answers with the given status and JSON, and never
// touches the network.
function fakeFetch(body: unknown, status = 200) {
  const fake = vi.fn<typeof fetch>(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
      }),
  );
  vi.stubGlobal('fetch', fake);
  return fake;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const request: TripRequest = {
  destinationSlug: 'kyoto',
  days: 1,
  startWeekday: 1,
  startMinute: 540,
  endMinute: 1080,
  interests: [],
  pace: 'normal',
  mustSee: [],
  lockedStops: [],
};
const itinerary = {
  days: [{ day: 1, stops: [] }],
  totalScore: 0,
  totalTravelMinutes: 0,
  dropped: [],
};
const savedId = '6f1c2a52-8f0e-4c8b-9a53-2d7c1e9b4a10';

describe('successful answers', () => {
  it('reads destinations', async () => {
    fakeFetch({
      destinations: [
        {
          slug: 'kyoto',
          name: 'Kyoto',
          country: 'Japan',
          center: { lat: 35, lng: 135 },
          boundingBox: { south: 34, west: 134, north: 36, east: 136 },
          placeCounts: {
            temple_shrine: 1,
            museum: 0,
            park: 0,
            food: 0,
            shopping: 0,
            landmark: 0,
          },
        },
      ],
    });

    const destinations = await getDestinations();

    expect(destinations[0].slug).toBe('kyoto');
    expect(destinations[0].placeCounts.temple_shrine).toBe(1);
  });

  it('asks for the places of one destination', async () => {
    const fake = fakeFetch({ places: [] });

    await getPlaces('kyoto');

    expect(String(fake.mock.calls[0][0])).toBe(
      'http://localhost:3000/places?destination=kyoto',
    );
  });

  it('sends the trip request as JSON and reads the plan', async () => {
    const fake = fakeFetch({ itinerary, travelSource: 'estimate' });

    const result = await solve(request);

    expect(result.travelSource).toBe('estimate');
    const [url, init] = fake.mock.calls[0];
    expect(url).toBe('http://localhost:3000/solve');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(request);
  });

  it('sends a re-optimize body and returns the source of the travel times', async () => {
    const fake = fakeFetch({ itinerary, travelSource: 'openrouteservice' });

    const result = await reoptimize({
      request,
      itinerary,
      lockedPlaceIds: ['a'],
    });

    expect(result.travelSource).toBe('openrouteservice');
    expect(String(fake.mock.calls[0][0])).toBe(
      'http://localhost:3000/reoptimize',
    );
  });

  it('saves a trip and returns its id', async () => {
    fakeFetch({ id: savedId }, 201);
    expect(await saveItinerary({ name: 'Trip', request, itinerary })).toBe(
      savedId,
    );
  });

  it('loads a saved trip', async () => {
    fakeFetch({
      id: savedId,
      name: null,
      destinationSlug: 'kyoto',
      request,
      itinerary,
      createdAt: '2026-12-15T10:00:00.000Z',
    });

    const saved = await loadItinerary(savedId);

    expect(saved?.id).toBe(savedId);
  });

  it('answers null when the saved trip does not exist', async () => {
    fakeFetch(
      { error: { code: 'not_found', message: 'Itinerary not found' } },
      404,
    );
    expect(await loadItinerary(savedId)).toBeNull();
  });
});

describe('answers the app must not trust', () => {
  it('rejects an answer with the wrong shape', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fakeFetch({ destinations: [{ slug: 1 }] });

    await expect(getDestinations()).rejects.toThrow(
      'The server sent an answer this app does not understand.',
    );
  });

  it('rejects a plan whose travel source is unknown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fakeFetch({ itinerary, travelSource: 'magic' });

    await expect(solve(request)).rejects.toThrow('does not understand');
  });

  it('rejects a saved trip with the wrong shape', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fakeFetch({ id: 'not-a-uuid' });

    await expect(loadItinerary(savedId)).rejects.toThrow('does not understand');
  });

  it('rejects a successful answer that is not JSON', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fakeFetch('<html>oops</html>');

    await expect(getPlaces('kyoto')).rejects.toThrow('does not understand');
  });
});

describe('error messages', () => {
  it('uses the message of the backend error', async () => {
    fakeFetch(
      {
        error: {
          code: 'destination_not_found',
          message: 'Unknown destination',
        },
      },
      404,
    );
    await expect(solve(request)).rejects.toThrow('Unknown destination');
  });

  it('adds the first problems of a validation error', async () => {
    fakeFetch(
      {
        error: {
          code: 'invalid_request',
          message: 'The request is not valid',
          issues: [
            { path: 'days', message: 'Too big: expected number to be <=5' },
          ],
        },
      },
      400,
    );

    await expect(solve(request)).rejects.toThrow(
      'The request is not valid (days: Too big: expected number to be <=5)',
    );
  });

  it('tells the user to wait after a 429', async () => {
    fakeFetch(
      {
        error: {
          code: 'rate_limited',
          message: 'Too many requests, try again in a minute',
        },
      },
      429,
    );

    await expect(solve(request)).rejects.toThrow(
      'You are sending requests too fast. Wait a minute and try again.',
    );
  });

  it('gives the 429 message even when the body is not JSON', async () => {
    fakeFetch('slow down', 429);
    await expect(getDestinations()).rejects.toThrow(
      'sending requests too fast',
    );
  });

  it('says so when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(getDestinations()).rejects.toThrow(
      'Cannot reach the server. Check that the backend is running.',
    );
    await expect(loadItinerary(savedId)).rejects.toThrow(
      'Cannot reach the server',
    );
  });

  it('falls back to the status when the error body is not the backend format', async () => {
    fakeFetch('<html>Bad gateway</html>', 502);
    await expect(solve(request)).rejects.toThrow(
      'The server answered with status 502.',
    );
  });
});

describe('parsePrompt', () => {
  it('sends the text and reads the constraints and the source', async () => {
    const fake = fakeFetch({ constraints: { days: 3 }, source: 'regex' });

    const result = await parsePrompt('3 days');

    expect(result).toEqual({ constraints: { days: 3 }, source: 'regex' });
    expect(fake.mock.calls[0][0]).toBe('http://localhost:3000/parse-prompt');
    expect(JSON.parse(String(fake.mock.calls[0][1]?.body))).toEqual({
      text: '3 days',
    });
  });

  it('rejects an answer with a value outside the schema', async () => {
    fakeFetch({ constraints: { days: 99 }, source: 'regex' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(parsePrompt('x')).rejects.toThrow('does not understand');
  });

  it('rejects an unknown source', async () => {
    fakeFetch({ constraints: {}, source: 'magic' });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(parsePrompt('x')).rejects.toThrow('does not understand');
  });
});

describe('slow requests', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // A fake fetch that answers after the given time.
  function slowFetch(milliseconds: number) {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) =>
            setTimeout(
              () =>
                resolve(new Response('{"destinations":[]}', { status: 200 })),
              milliseconds,
            ),
          ),
      ),
    );
  }

  it('reports a request that takes more than 3 seconds, and its end', async () => {
    vi.useFakeTimers();
    const changes: number[] = [];
    const stop = watchSlowRequests((change) => changes.push(change));
    slowFetch(4000);

    const pending = getDestinations();
    await vi.advanceTimersByTimeAsync(2900);
    expect(changes).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(changes).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(changes).toEqual([1, -1]);
    stop();
  });

  it('says nothing about a fast request', async () => {
    vi.useFakeTimers();
    const changes: number[] = [];
    const stop = watchSlowRequests((change) => changes.push(change));
    slowFetch(500);

    const pending = getDestinations();
    await vi.advanceTimersByTimeAsync(600);
    await pending;
    await vi.advanceTimersByTimeAsync(5000);

    expect(changes).toEqual([]);
    stop();
  });

  it('also ends the slow report when the request fails', async () => {
    vi.useFakeTimers();
    const changes: number[] = [];
    const stop = watchSlowRequests((change) => changes.push(change));
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((_resolve, reject) =>
            setTimeout(() => reject(new TypeError('Failed to fetch')), 4000),
          ),
      ),
    );

    const pending = getDestinations().catch((error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(4100);

    expect(await pending).toContain('Cannot reach the server');
    expect(changes).toEqual([1, -1]);
    stop();
  });
});
