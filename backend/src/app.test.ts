import { afterEach, describe, expect, it } from 'vitest';
import { makeRequest } from './solver/test-fixtures.js';
import { buildApp } from './app.js';
import {
  FRONTEND_ORIGIN,
  makeFakeDeps,
  makeTestApp,
} from './routes/test-fixtures.js';
import type { Deps } from './deps.js';

let closeApp: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await closeApp?.();
});

async function startApp(overrides: Partial<Deps> = {}, rateLimitMax?: number) {
  const { app } = await makeTestApp(overrides, rateLimitMax);
  closeApp = () => app.close();
  return app;
}

describe('rate limiting', () => {
  it('answers 429 after the limit from RATE_LIMIT_MAX', async () => {
    const app = await startApp({}, 3);

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const response = await app.inject({
        method: 'GET',
        url: '/destinations',
      });
      statuses.push(response.statusCode);
    }

    expect(statuses).toEqual([200, 200, 200, 429, 429]);
  });

  it('uses the normal error format and tells the client when to retry', async () => {
    const app = await startApp({}, 1);
    await app.inject({ method: 'GET', url: '/destinations' });

    const response = await app.inject({ method: 'GET', url: '/destinations' });

    expect(response.statusCode).toBe(429);
    expect(response.json().error.code).toBe('rate_limited');
    expect(response.headers['retry-after']).toBeDefined();
  });

  it('allows 60 requests a minute on normal routes', async () => {
    const app = await startApp();

    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) {
      const response = await app.inject({ method: 'GET', url: '/health' });
      statuses.push(response.statusCode);
    }

    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
  });

  it('allows only 20 requests a minute on /solve, without blocking other routes', async () => {
    const app = await startApp();

    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      const response = await app.inject({
        method: 'POST',
        url: '/solve',
        payload: makeRequest(),
      });
      statuses.push(response.statusCode);
    }
    const health = await app.inject({ method: 'GET', url: '/health' });

    expect(statuses.slice(0, 20).every((status) => status === 200)).toBe(true);
    expect(statuses[20]).toBe(429);
    expect(health.statusCode).toBe(200);
  });
});

describe('request size', () => {
  it('answers 413 for a body over 100 KB', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'POST',
      url: '/solve',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        ...makeRequest(),
        mustSee: ['x'.repeat(101 * 1024)],
      }),
    });

    expect(response.statusCode).toBe(413);
    expect(response.json().error.code).toBe('payload_too_large');
  });

  it('accepts a body just under the limit', async () => {
    const app = await startApp();

    const response = await app.inject({
      method: 'POST',
      url: '/solve',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({
        ...makeRequest(),
        mustSee: ['x'.repeat(90 * 1024)],
      }),
    });

    // Too big to be useful, but not too big for the server. It fails later,
    // because that place does not exist.
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('unknown_place');
  });
});

describe('error responses', () => {
  it('hide the details of an unexpected failure', async () => {
    const app = await startApp({
      getPlaces: async () => {
        throw new Error('password=hunter2 at /srv/app/db.ts:42');
      },
    });

    const response = await app.inject({
      method: 'POST',
      url: '/solve',
      payload: makeRequest(),
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      error: {
        code: 'internal_error',
        message: 'Something went wrong on the server',
      },
    });
    expect(response.body).not.toContain('hunter2');
    expect(response.body).not.toContain('db.ts');
  });

  it('never contain a stack trace', async () => {
    const app = await startApp({
      getDestinations: async () => {
        throw new Error('boom');
      },
    });

    const responses = [
      await app.inject({ method: 'GET', url: '/destinations' }),
      await app.inject({ method: 'GET', url: '/missing' }),
      await app.inject({
        method: 'POST',
        url: '/solve',
        headers: { 'content-type': 'application/json' },
        payload: '{bad json',
      }),
      await app.inject({ method: 'POST', url: '/solve', payload: {} }),
    ];

    for (const response of responses) {
      expect(response.body).not.toMatch(/\n\s+at /);
      expect(response.body).not.toContain('node_modules');
      expect(response.body).not.toContain('stack');
    }
  });
});

describe('CORS', () => {
  it('only ever names the frontend origin as allowed', async () => {
    const app = await startApp();

    const allowed = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: FRONTEND_ORIGIN },
    });
    const other = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'https://evil.example.com' },
    });

    expect(allowed.headers['access-control-allow-origin']).toBe(
      FRONTEND_ORIGIN,
    );
    // With one configured origin the plugin always answers with that origin.
    // A browser on another site sees a mismatch and blocks the response, so
    // the other site's own origin must never come back.
    expect(other.headers['access-control-allow-origin']).toBe(FRONTEND_ORIGIN);
    expect(other.headers['access-control-allow-origin']).not.toBe(
      'https://evil.example.com',
    );
  });
});

describe('trusting a proxy', () => {
  async function startWithTrustProxy(trustProxy: boolean) {
    const app = await buildApp(makeFakeDeps().deps, {
      frontendOrigin: FRONTEND_ORIGIN,
      rateLimitMax: 1,
      trustProxy,
    });
    closeApp = () => app.close();
    return app;
  }

  const fromAddress = (
    app: Awaited<ReturnType<typeof startWithTrustProxy>>,
    address: string,
  ) =>
    app.inject({
      method: 'GET',
      url: '/destinations',
      headers: { 'x-forwarded-for': address },
    });

  it('ignores X-Forwarded-For by default, so it cannot be used to skip the limit', async () => {
    const app = await startWithTrustProxy(false);

    const first = await fromAddress(app, '10.0.0.1');
    const second = await fromAddress(app, '10.0.0.2');

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(429);
  });

  it('counts each forwarded address separately when told to trust the proxy', async () => {
    const app = await startWithTrustProxy(true);

    const first = await fromAddress(app, '10.0.0.1');
    const other = await fromAddress(app, '10.0.0.2');
    const again = await fromAddress(app, '10.0.0.1');

    expect(first.statusCode).toBe(200);
    expect(other.statusCode).toBe(200);
    expect(again.statusCode).toBe(429);
  });
});
