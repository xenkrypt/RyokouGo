import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeTestApp } from './test-fixtures.js';

let closeApp: (() => Promise<unknown>) | undefined;

afterEach(async () => {
  await closeApp?.();
});

async function startApp(
  parsePrompt?: Parameters<typeof makeTestApp>[0]['parsePrompt'],
  rateLimitMax?: number,
) {
  const { app } = await makeTestApp(
    parsePrompt ? { parsePrompt } : {},
    rateLimitMax,
  );
  closeApp = () => app.close();
  return app;
}

function post(app: Awaited<ReturnType<typeof startApp>>, payload: unknown) {
  return app.inject({ method: 'POST', url: '/parse-prompt', payload });
}

describe('POST /parse-prompt', () => {
  it('returns the constraints and the source from the parser', async () => {
    const parsePrompt = vi.fn(async () => ({
      constraints: { days: 3 },
      source: 'groq' as const,
    }));
    const app = await startApp(parsePrompt);

    const response = await post(app, { text: '3 days in Kyoto' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      constraints: { days: 3 },
      source: 'groq',
    });
    expect(parsePrompt).toHaveBeenCalledWith('3 days in Kyoto');
  });

  it('refuses empty and blank text without calling the parser', async () => {
    const parsePrompt = vi.fn();
    const app = await startApp(parsePrompt);

    for (const text of ['', '   ']) {
      const response = await post(app, { text });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('invalid_request');
    }
    expect(parsePrompt).not.toHaveBeenCalled();
  });

  it('refuses text over 500 characters and accepts exactly 500', async () => {
    const parsePrompt = vi.fn(async () => ({
      constraints: {},
      source: 'regex' as const,
    }));
    const app = await startApp(parsePrompt);

    expect((await post(app, { text: 'a'.repeat(501) })).statusCode).toBe(400);
    expect((await post(app, { text: 'a'.repeat(500) })).statusCode).toBe(200);
  });

  it('refuses a body without text or with text of the wrong type', async () => {
    const app = await startApp();

    expect((await post(app, {})).statusCode).toBe(400);
    expect((await post(app, { text: 42 })).statusCode).toBe(400);
  });

  it('allows 5 requests a minute for one address and answers 429 after that', async () => {
    const app = await startApp();

    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) {
      statuses.push((await post(app, { text: '2 days' })).statusCode);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429]);
  });

  it('counts its requests apart from the other routes', async () => {
    const app = await startApp();
    for (let i = 0; i < 6; i++) await post(app, { text: '2 days' });

    const response = await app.inject({ method: 'GET', url: '/destinations' });

    expect(response.statusCode).toBe(200);
  });
});
