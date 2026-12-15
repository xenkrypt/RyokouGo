import {
  errorResponseSchema,
  solveResponseSchema,
  type Itinerary,
  type TripRequest,
} from '@ryokougo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { makeRequest } from '../solver/test-fixtures.js';
import { validateItinerary } from '../solver/validate.js';
import type { Deps } from '../deps.js';
import { makeTestApp, testPlaces } from './test-fixtures.js';

let closeApp: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await closeApp?.();
});

async function startApp(overrides: Partial<Deps> = {}) {
  const { app } = await makeTestApp(overrides);
  closeApp = () => app.close();
  return app;
}

async function post(
  app: Awaited<ReturnType<typeof startApp>>,
  url: string,
  payload: unknown,
) {
  return app.inject({ method: 'POST', url, payload: payload as object });
}

describe('POST /solve', () => {
  it('returns a valid itinerary and says where travel times came from', async () => {
    const app = await startApp();
    const request = makeRequest();

    const response = await post(app, '/solve', request);

    expect(response.statusCode).toBe(200);
    const body = solveResponseSchema.parse(response.json());
    expect(body.travelSource).toBe('estimate');
    expect(validateItinerary(body.itinerary, testPlaces, request)).toEqual([]);

    // Five places of 60 minutes plus four moves of 10 minutes is 340 minutes,
    // which fits in the 540 minute day and under the normal pace cap of 6.
    expect(body.itinerary.days).toHaveLength(1);
    expect(body.itinerary.days[0].stops).toHaveLength(5);
    expect(body.itinerary.totalTravelMinutes).toBe(40);
    expect(body.itinerary.dropped).toEqual([]);
  });

  it('reports a must-see place that cannot fit instead of hiding it', async () => {
    const app = await startApp();
    // A one hour window cannot hold two 60 minute visits plus the move.
    const request = makeRequest({
      endMinute: 600,
      mustSee: ['p1', 'p2'],
    });

    const response = await post(app, '/solve', request);

    expect(response.statusCode).toBe(200);
    const body = solveResponseSchema.parse(response.json());
    expect(body.itinerary.dropped).toHaveLength(1);
    expect(validateItinerary(body.itinerary, testPlaces, request)).toEqual([]);
  });

  it.each([
    ['zero days', { days: 0 }, 'days'],
    ['six days', { days: 6 }, 'days'],
    ['an unknown category', { interests: ['casino'] }, 'interests.0'],
    ['a weekday above 6', { startWeekday: 7 }, 'startWeekday'],
    ['an end before the start', { endMinute: 100 }, 'endMinute'],
    ['a wrong type', { pace: 3 }, 'pace'],
  ])(
    'rejects %s with 400 and the path of the problem',
    async (_name, change, path) => {
      const app = await startApp();

      const response = await post(app, '/solve', {
        ...makeRequest(),
        ...change,
      });

      expect(response.statusCode).toBe(400);
      const error = errorResponseSchema.parse(response.json()).error;
      expect(error.code).toBe('invalid_request');
      expect(error.issues?.map((issue) => issue.path)).toContain(path);
    },
  );

  it('rejects a body with missing fields', async () => {
    const app = await startApp();

    const response = await post(app, '/solve', {});

    expect(response.statusCode).toBe(400);
    const paths = response
      .json()
      .error.issues.map((issue: { path: string }) => issue.path);
    expect(paths).toContain('destinationSlug');
    expect(paths).toContain('days');
    expect(paths).toContain('startWeekday');
  });

  it('rejects a request without a body', async () => {
    const app = await startApp();

    const response = await app.inject({ method: 'POST', url: '/solve' });

    expect(response.statusCode).toBe(400);
  });

  it('rejects invalid JSON', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'POST',
      url: '/solve',
      headers: { 'content-type': 'application/json' },
      payload: '{"days": ',
    });

    expect(response.statusCode).toBe(400);
    expect(errorResponseSchema.safeParse(response.json()).success).toBe(true);
  });

  it('answers 404 for an unknown destination', async () => {
    const app = await startApp();

    const response = await post(
      app,
      '/solve',
      makeRequest({ destinationSlug: 'nowhere' }),
    );

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('destination_not_found');
  });

  it.each([
    ['a must-see id that does not exist', { mustSee: ['ghost'] }],
    [
      'a locked id that does not exist',
      { lockedStops: [{ placeId: 'ghost', day: 1 }] },
    ],
    // other-1 exists, but in the destination "other".
    ['a must-see place of another destination', { mustSee: ['other-1'] }],
    [
      'a locked place of another destination',
      { lockedStops: [{ placeId: 'other-1', day: 1 }] },
    ],
  ])('rejects %s with 400', async (_name, change) => {
    const app = await startApp();

    const response = await post(app, '/solve', { ...makeRequest(), ...change });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('unknown_place');
  });

  it('returns 500 and no plan when the solver returns an invalid itinerary', async () => {
    const brokenItinerary: Itinerary = {
      days: [
        {
          day: 1,
          stops: [
            {
              placeId: 'not-a-real-place',
              arriveMinute: 540,
              departMinute: 600,
              travelMinutesFromPrevious: 0,
            },
          ],
        },
      ],
      totalScore: 1,
      totalTravelMinutes: 0,
      dropped: [],
    };
    const app = await startApp({ solve: () => brokenItinerary });

    const response = await post(app, '/solve', makeRequest());

    expect(response.statusCode).toBe(500);
    expect(response.json().itinerary).toBeUndefined();
    expect(response.json().error.code).toBe('internal_error');
    expect(response.body).not.toContain('not-a-real-place');
  });
});

describe('POST /reoptimize', () => {
  // Day 1 visits p1 then p2, day 2 visits p3. Only the ids and days of this
  // itinerary are used, so the times are not important.
  const stop = (placeId: string) => ({
    placeId,
    arriveMinute: 540,
    departMinute: 600,
    travelMinutesFromPrevious: 0,
  });
  const oldItinerary: Itinerary = {
    days: [
      { day: 1, stops: [stop('p1'), stop('p2')] },
      { day: 2, stops: [stop('p3')] },
    ],
    totalScore: 0,
    totalTravelMinutes: 0,
    dropped: [],
  };
  const twoDayRequest = makeRequest({ days: 2 });

  function stopIds(itinerary: Itinerary, day: number): string[] {
    return itinerary.days[day - 1].stops.map((s) => s.placeId);
  }

  it('keeps locked places on their days and in itinerary order', async () => {
    const app = await startApp();

    // The ids are listed in reverse on purpose. The itinerary order must win.
    const response = await post(app, '/reoptimize', {
      request: twoDayRequest,
      itinerary: oldItinerary,
      lockedPlaceIds: ['p3', 'p2', 'p1'],
    });

    expect(response.statusCode).toBe(200);
    const body = solveResponseSchema.parse(response.json());
    const day1 = stopIds(body.itinerary, 1);
    const day2 = stopIds(body.itinerary, 2);
    expect(day1).toContain('p1');
    expect(day1).toContain('p2');
    expect(day1.indexOf('p1')).toBeLessThan(day1.indexOf('p2'));
    expect(day2).toContain('p3');

    const lockedRequest: TripRequest = {
      ...twoDayRequest,
      lockedStops: [
        { placeId: 'p1', day: 1 },
        { placeId: 'p2', day: 1 },
        { placeId: 'p3', day: 2 },
      ],
    };
    expect(
      validateItinerary(body.itinerary, testPlaces, lockedRequest),
    ).toEqual([]);
  });

  it('plans the places that are not locked again', async () => {
    const app = await startApp();

    const response = await post(app, '/reoptimize', {
      request: twoDayRequest,
      itinerary: oldItinerary,
      lockedPlaceIds: ['p1'],
    });

    const body = solveResponseSchema.parse(response.json());
    expect(stopIds(body.itinerary, 1)).toContain('p1');
    const planned = body.itinerary.days.flatMap((day) => day.stops).length;
    expect(planned).toBe(5);
  });

  it('keeps locked stops that were already in the request', async () => {
    const app = await startApp();

    const response = await post(app, '/reoptimize', {
      request: { ...twoDayRequest, lockedStops: [{ placeId: 'p5', day: 2 }] },
      itinerary: oldItinerary,
      lockedPlaceIds: ['p1'],
    });

    const body = solveResponseSchema.parse(response.json());
    expect(stopIds(body.itinerary, 1)).toContain('p1');
    expect(stopIds(body.itinerary, 2)).toContain('p5');
  });

  it('rejects a locked id that is not in the itinerary', async () => {
    const app = await startApp();

    const response = await post(app, '/reoptimize', {
      request: twoDayRequest,
      itinerary: oldItinerary,
      lockedPlaceIds: ['p1', 'p4'],
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('invalid_locked_places');
  });

  it('rejects a place locked to a different day than the itinerary has', async () => {
    const app = await startApp();

    const response = await post(app, '/reoptimize', {
      request: { ...twoDayRequest, lockedStops: [{ placeId: 'p1', day: 2 }] },
      itinerary: oldItinerary,
      lockedPlaceIds: ['p1'],
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('invalid_locked_places');
  });

  it('rejects a locked place that is not in the destination', async () => {
    const app = await startApp();
    const itineraryWithGhost: Itinerary = {
      ...oldItinerary,
      days: [{ day: 1, stops: [stop('ghost')] }],
    };

    const response = await post(app, '/reoptimize', {
      request: twoDayRequest,
      itinerary: itineraryWithGhost,
      lockedPlaceIds: ['ghost'],
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('unknown_place');
  });

  it('rejects a body with missing fields', async () => {
    const app = await startApp();

    const response = await post(app, '/reoptimize', {
      request: twoDayRequest,
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('invalid_request');
  });
});
