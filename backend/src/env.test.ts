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

describe('loadEnv without Redis', () => {
  it('starts when REDIS_URL is not set or empty', () => {
    const databaseOnly = { DATABASE_URL: validEnv.DATABASE_URL };
    expect(loadEnv(databaseOnly).REDIS_URL).toBeUndefined();
    expect(loadEnv({ ...databaseOnly, REDIS_URL: '' }).REDIS_URL).toBe('');
  });
});

describe('loadEnv for the prompt parser', () => {
  it('uses no providers and a cap of 200 by default', () => {
    const env = loadEnv(validEnv);
    expect(env.LLM_PROVIDERS).toEqual([]);
    expect(env.LLM_DAILY_CAP).toBe(200);
    expect(env.GEMINI_API_KEY).toBeUndefined();
  });

  it('reads the provider list in order and ignores spaces', () => {
    const env = loadEnv({ ...validEnv, LLM_PROVIDERS: ' groq , gemini ' });
    expect(env.LLM_PROVIDERS).toEqual(['groq', 'gemini']);
  });

  it('rejects a provider name that does not exist', () => {
    expect(() => loadEnv({ ...validEnv, LLM_PROVIDERS: 'gemini,gpt' })).toThrow(
      /LLM_PROVIDERS/,
    );
  });

  it('reads the daily cap and rejects a negative one', () => {
    expect(loadEnv({ ...validEnv, LLM_DAILY_CAP: '10' }).LLM_DAILY_CAP).toBe(
      10,
    );
    expect(() => loadEnv({ ...validEnv, LLM_DAILY_CAP: '-1' })).toThrow(
      /LLM_DAILY_CAP/,
    );
  });
});

describe('loadEnv for hosting', () => {
  it('listens on this machine only and opens up to 10 connections by default', () => {
    const env = loadEnv(validEnv);
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.DB_POOL_MAX).toBe(10);
  });

  it('reads the host and the pool size', () => {
    const env = loadEnv({ ...validEnv, HOST: '0.0.0.0', DB_POOL_MAX: '2' });
    expect(env.HOST).toBe('0.0.0.0');
    expect(env.DB_POOL_MAX).toBe(2);
  });
});
