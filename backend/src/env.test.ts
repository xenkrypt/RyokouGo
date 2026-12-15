import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

// Test fixtures: placeholder connection strings, not real credentials.
const validEnv = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/example',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadEnv', () => {
  it('returns the values when they are valid', () => {
    expect(loadEnv(validEnv)).toEqual(validEnv);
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
