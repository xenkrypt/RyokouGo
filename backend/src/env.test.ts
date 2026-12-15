import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

// Test fixtures: placeholder connection strings, not real credentials.
const validEnv = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/example',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadEnv', () => {
  it('returns the values when they are valid', () => {
    expect(loadEnv(validEnv)).toMatchObject(validEnv);
  });

  it('uses port 3000 and the local frontend when they are not set', () => {
    const env = loadEnv(validEnv);
    expect(env.PORT).toBe(3000);
    expect(env.FRONTEND_ORIGIN).toBe('http://localhost:5173');
    expect(env.RATE_LIMIT_MAX).toBeUndefined();
  });

  it('reads the port, frontend origin and rate limit from text', () => {
    const env = loadEnv({
      ...validEnv,
      PORT: '4000',
      FRONTEND_ORIGIN: 'https://app.example.com',
      RATE_LIMIT_MAX: '500',
    });
    expect(env.PORT).toBe(4000);
    expect(env.FRONTEND_ORIGIN).toBe('https://app.example.com');
    expect(env.RATE_LIMIT_MAX).toBe(500);
  });

  it('does not trust a proxy unless told to', () => {
    expect(loadEnv(validEnv).TRUST_PROXY).toBe(false);
    expect(loadEnv({ ...validEnv, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(
      true,
    );
    expect(() => loadEnv({ ...validEnv, TRUST_PROXY: 'maybe' })).toThrow(
      /TRUST_PROXY/,
    );
  });

  it('rejects a port that is not a valid number', () => {
    expect(() => loadEnv({ ...validEnv, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadEnv({ ...validEnv, PORT: '70000' })).toThrow(/PORT/);
  });

  it('treats the routing API key as optional', () => {
    const env = loadEnv({ ...validEnv, OPENROUTESERVICE_API_KEY: 'fake-key' });
    expect(env.OPENROUTESERVICE_API_KEY).toBe('fake-key');
    expect(loadEnv(validEnv).OPENROUTESERVICE_API_KEY).toBeUndefined();
  });

  it('names the missing variable in the error', () => {
    expect(() => loadEnv({ REDIS_URL: validEnv.REDIS_URL })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects a value that is not a URL', () => {
    expect(() => loadEnv({ ...validEnv, REDIS_URL: 'not a url' })).toThrow(
      /REDIS_URL/,
    );
  });
});
