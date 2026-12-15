import {
  saveItineraryResponseSchema,
  savedItinerarySchema,
  solveResponseSchema,
  type Itinerary,
} from '@ryokougo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { makeRequest } from '../solver/test-fixtures.js';
import { makeTestApp } from './test-fixtures.js';

let closeApp: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await closeApp?.();
});

async function startApp() {
  const { app, store } = await makeTestApp();
  closeApp = () => app.close();
  return { app, store };
}

// A real plan from the solver, so that it is valid for the saving check.
async function solvedPlan(app: Awaited<ReturnType<typeof startApp>>['app']) {
  const response = await app.inject({
    method: 'POST',
    url: '/solve',
    payload: makeRequest(),
  });
  return solveResponseSchema.parse(response.json()).itinerary;
}

describe('POST /itineraries and GET /itineraries/:id', () => {
  it('saves a plan and gives the same data back', async () => {
    const { app, store } = await startApp();
    const request = makeRequest();
    const itinerary = await solvedPlan(app);

    const saveResponse = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { name: 'Day trip', request, itinerary },
    });

    expect(saveResponse.statusCode).toBe(201);
    const { id } = saveItineraryResponseSchema.parse(saveResponse.json());
    expect(store.saved).toHaveLength(1);

    const loadResponse = await app.inject({
      method: 'GET',
      url: `/itineraries/${id}`,
    });

    expect(loadResponse.statusCode).toBe(200);
    const saved = savedItinerarySchema.parse(loadResponse.json());
    expect(saved.id).toBe(id);
    expect(saved.name).toBe('Day trip');
    expect(saved.destinationSlug).toBe('test');
    expect(saved.request).toEqual(request);
    expect(saved.itinerary).toEqual(itinerary);
  });

  it('saves a plan without a name', async () => {
    const { app } = await startApp();
    const itinerary = await solvedPlan(app);

    const saveResponse = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { request: makeRequest(), itinerary },
    });
    const { id } = saveItineraryResponseSchema.parse(saveResponse.json());
    const loaded = await app.inject({
      method: 'GET',
      url: `/itineraries/${id}`,
    });

    expect(loaded.json().name).toBeNull();
  });

  it('refuses to save a plan that breaks the rules, and saves nothing', async () => {
    const { app, store } = await startApp();
    const request = makeRequest();
    const good = await solvedPlan(app);

    const unknownPlace: Itinerary = structuredClone(good);
    unknownPlace.days[0].stops[0].placeId = 'ghost';

    // The day window ends at 1080 (18:00).
    const afterClosingTime: Itinerary = structuredClone(good);
    const lastStop = afterClosingTime.days[0].stops.at(-1)!;
    lastStop.departMinute = 1300;

    for (const itinerary of [unknownPlace, afterClosingTime]) {
      const response = await app.inject({
        method: 'POST',
        url: '/itineraries',
        payload: { request, itinerary },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('invalid_itinerary');
    }
    expect(store.saved).toEqual([]);
  });

  it('saves a plan that lists a dropped must-see place', async () => {
    const { app, store } = await startApp();
    // A one hour window holds one 60 minute visit, so the second must-see is dropped.
    const request = makeRequest({ endMinute: 600, mustSee: ['p1', 'p2'] });
    const solved = await app.inject({
      method: 'POST',
      url: '/solve',
      payload: request,
    });
    const itinerary = solveResponseSchema.parse(solved.json()).itinerary;
    expect(itinerary.dropped).toHaveLength(1);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { request, itinerary },
    });

    expect(response.statusCode).toBe(201);
    expect(store.saved).toHaveLength(1);
  });

  it('refuses a plan whose dropped list holds anything but requested places with short reasons', async () => {
    const { app, store } = await startApp();
    const request = makeRequest({ endMinute: 600, mustSee: ['p1', 'p2'] });
    const solved = await app.inject({
      method: 'POST',
      url: '/solve',
      payload: request,
    });
    const good = solveResponseSchema.parse(solved.json()).itinerary;
    const droppedId = good.dropped[0].placeId;

    const notRequested: Itinerary = structuredClone(good);
    notRequested.dropped = [{ placeId: 'p5', reason: 'closed' }];

    const longReason: Itinerary = structuredClone(good);
    longReason.dropped = [{ placeId: droppedId, reason: 'x'.repeat(101) }];

    const listedTwice: Itinerary = structuredClone(good);
    listedTwice.dropped = [
      { placeId: droppedId, reason: 'closed' },
      { placeId: droppedId, reason: 'closed' },
    ];

    for (const itinerary of [notRequested, longReason, listedTwice]) {
      const response = await app.inject({
        method: 'POST',
        url: '/itineraries',
        payload: { request, itinerary },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('invalid_itinerary');
    }
    expect(store.saved).toEqual([]);
  });

  it('refuses a request that names places outside the destination', async () => {
    const { app, store } = await startApp();
    const itinerary = await solvedPlan(app);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        request: makeRequest({ mustSee: ['x'.repeat(5000)] }),
        itinerary,
      },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('unknown_place');
    expect(response.body.length).toBeLessThan(500);
    expect(store.saved).toEqual([]);
  });

  it('answers 404 when the destination is unknown', async () => {
    const { app, store } = await startApp();
    const itinerary = await solvedPlan(app);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: {
        request: makeRequest({ destinationSlug: 'nowhere' }),
        itinerary,
      },
    });

    expect(response.statusCode).toBe(404);
    expect(store.saved).toEqual([]);
  });

  it('rejects a name that is longer than 80 characters', async () => {
    const { app, store } = await startApp();
    const itinerary = await solvedPlan(app);

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { name: 'a'.repeat(81), request: makeRequest(), itinerary },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.issues[0].path).toBe('name');
    expect(store.saved).toEqual([]);
  });

  it('rejects a body with missing fields', async () => {
    const { app } = await startApp();

    const response = await app.inject({
      method: 'POST',
      url: '/itineraries',
      payload: { name: 'No plan' },
    });

    expect(response.statusCode).toBe(400);
  });

  it('answers 404 for an id that was never saved', async () => {
    const { app } = await startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/itineraries/6f1c2a52-8f0e-4c8b-9a53-2d7c1e9b4a10',
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('not_found');
  });

  it('answers 400 for an id that is not a UUID', async () => {
    const { app } = await startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/itineraries/not-a-uuid',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.issues[0].path).toBe('id');
  });

  it('has no route that lists saved plans', async () => {
    const { app } = await startApp();

    const response = await app.inject({ method: 'GET', url: '/itineraries' });

    expect(response.statusCode).toBe(404);
  });
});
