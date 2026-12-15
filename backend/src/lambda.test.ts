import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The real app needs a database, so it is replaced by the test app with
// in-memory fakes. Everything else in lambda.ts runs as it is.
vi.mock('./real-app.js', async () => {
  const { makeTestApp } = await import('./routes/test-fixtures.js');
  const { app } = await makeTestApp();
  return { createRealApp: async () => ({ app, redis: null }) };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// A labelled fake of the event a Lambda Function URL sends (payload format 2.0).
function fakeEvent(
  method: string,
  path: string,
  sourceIp = '203.0.113.7',
  body?: unknown,
): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: '$default',
    rawPath: path,
    rawQueryString: '',
    headers: { 'content-type': 'application/json', host: 'example.test' },
    requestContext: {
      accountId: 'anonymous',
      apiId: 'fake-api',
      domainName: 'example.test',
      domainPrefix: 'fake',
      http: {
        method,
        path,
        protocol: 'HTTP/1.1',
        sourceIp,
        userAgent: 'test',
      },
      requestId: 'fake-request',
      routeKey: '$default',
      stage: '$default',
      time: '15/Dec/2026:10:00:00 +0000',
      timeEpoch: 1797328800000,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    isBase64Encoded: false,
  };
}

// The handler only reads the context to set one flag, so the rest is empty.
const fakeContext = {
  callbackWaitsForEmptyEventLoop: true,
} as Context;

async function loadHandler() {
  vi.stubEnv('DATABASE_URL', 'postgres://user:pass@localhost:5432/example');
  vi.stubEnv('SSM_PREFIX', '');
  const { handler } = await import('./lambda.js');
  return handler;
}

describe('Lambda handler', () => {
  it('starts without SSM_PREFIX and answers GET /health', async () => {
    const handler = await loadHandler();

    const result = await handler(fakeEvent('GET', '/health'), fakeContext);

    expect(result.statusCode).toBe(200);
    expect(JSON.parse(result.body)).toEqual({ status: 'ok' });
  });

  it('answers 404 in the normal error format for an unknown path', async () => {
    const handler = await loadHandler();

    const result = await handler(fakeEvent('GET', '/nothing'), fakeContext);

    expect(result.statusCode).toBe(404);
    expect(JSON.parse(result.body).error.code).toBe('not_found');
  });

  it('sends the CORS header with the origin from FRONTEND_ORIGIN', async () => {
    const handler = await loadHandler();

    const result = await handler(fakeEvent('GET', '/health'), fakeContext);

    expect(result.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('rate limits by the address in the event, not by one shared address', async () => {
    const handler = await loadHandler();
    const post = (ip: string) =>
      handler(
        fakeEvent('POST', '/parse-prompt', ip, { text: '2 days' }),
        fakeContext,
      );

    const statuses: number[] = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await post('198.51.100.1')).statusCode);
    const otherAddress = await post('198.51.100.2');

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(otherAddress.statusCode).toBe(200);
  });
});
