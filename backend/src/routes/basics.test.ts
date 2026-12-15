import {
  destinationsResponseSchema,
  errorResponseSchema,
  placesResponseSchema,
} from '@ryokougo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTestApp, otherPlace, testPlaces } from './test-fixtures.js';

let closeApp: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await closeApp?.();
});

async function startApp() {
  const { app } = await makeTestApp();
  closeApp = () => app.close();
  return app;
}

describe('GET /health', () => {
  it('says the server is up', async () => {
    const app = await startApp();

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok' });
  });
});

describe('GET /destinations', () => {
  it('lists destinations with place counts per category', async () => {
    const app = await startApp();

    const response = await app.inject({ method: 'GET', url: '/destinations' });

    expect(response.statusCode).toBe(200);
    const body = destinationsResponseSchema.parse(response.json());
    expect(body.destinations).toHaveLength(1);
    expect(body.destinations[0].slug).toBe('test');
    expect(body.destinations[0].placeCounts.landmark).toBe(5);
  });
});

describe('GET /places', () => {
  it('returns all places of a destination', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/places?destination=test',
    });

    expect(response.statusCode).toBe(200);
    const body = placesResponseSchema.parse(response.json());
    expect(body.places.map((place) => place.id)).toEqual(
      testPlaces.map((place) => place.id),
    );
  });

  it('keeps only the asked category', async () => {
    const app = await startApp();

    const landmarks = await app.inject({
      method: 'GET',
      url: '/places?destination=test&category=landmark',
    });
    const museums = await app.inject({
      method: 'GET',
      url: '/places?destination=test&category=museum',
    });

    expect(landmarks.json().places).toHaveLength(5);
    expect(museums.json().places).toEqual([]);
  });

  it('does not return places of another destination', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/places?destination=other',
    });

    expect(
      response.json().places.map((place: { id: string }) => place.id),
    ).toEqual([otherPlace.id]);
  });

  it('answers 404 for an unknown destination', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'GET',
      url: '/places?destination=nowhere',
    });

    expect(response.statusCode).toBe(404);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe(
      'destination_not_found',
    );
  });

  it('answers 400 when the destination is missing or the category is unknown', async () => {
    const app = await startApp();

    const missing = await app.inject({ method: 'GET', url: '/places' });
    const badCategory = await app.inject({
      method: 'GET',
      url: '/places?destination=test&category=casino',
    });

    expect(missing.statusCode).toBe(400);
    expect(badCategory.statusCode).toBe(400);
    expect(badCategory.json().error.issues[0].path).toBe('category');
  });
});

describe('unknown routes', () => {
  it('answer 404 in the normal error format', async () => {
    const app = await startApp();

    const response = await app.inject({ method: 'GET', url: '/nothing-here' });

    expect(response.statusCode).toBe(404);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe(
      'not_found',
    );
  });
});
