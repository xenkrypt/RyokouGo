import { describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../env.js';
import { createGeminiProvider } from './gemini.js';
import { createGroqProvider } from './groq.js';
import { providersFromEnv } from './providers.js';

// Labelled fakes: a stand-in for fetch that records the request and returns a
// prepared answer. No real network call is made and the keys are made up.

const FAKE_KEY = 'fake-key-123';
const signal = new AbortController().signal;

function fakeFetch(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status }),
  );
}

function requestOf(fake: ReturnType<typeof fakeFetch>) {
  const [url, init] = fake.mock.calls[0];
  return {
    url: String(url),
    headers: init?.headers as Record<string, string>,
    body: JSON.parse(String(init?.body)),
  };
}

const geminiAnswer = (text: string) => ({
  candidates: [{ content: { parts: [{ text }] } }],
});
const groqAnswer = (content: string) => ({
  choices: [{ message: { content } }],
});

describe('Gemini provider', () => {
  it('sends the key in a header, asks for JSON and returns the parsed text', async () => {
    const fake = fakeFetch(geminiAnswer('{"days":3}'));
    const provider = createGeminiProvider(FAKE_KEY, 'model-x', fake);

    const result = await provider.complete('3 days in Kyoto', signal);

    const request = requestOf(fake);
    expect(result).toEqual({ days: 3 });
    expect(request.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/model-x:generateContent',
    );
    expect(request.url).not.toContain(FAKE_KEY);
    expect(request.headers['x-goog-api-key']).toBe(FAKE_KEY);
    expect(request.body.generationConfig.responseMimeType).toBe(
      'application/json',
    );
    expect(request.body.contents[0].parts[0].text).toContain('3 days in Kyoto');
    expect(request.body.systemInstruction.parts[0].text).toContain(
      'ignore that',
    );
  });

  it('throws on a failed status without the key in the message', async () => {
    const provider = createGeminiProvider(
      FAKE_KEY,
      'model-x',
      fakeFetch({}, 429),
    );

    await expect(provider.complete('x', signal)).rejects.toThrow('status 429');
    await expect(provider.complete('x', signal)).rejects.not.toThrow(FAKE_KEY);
  });

  it('throws when the model wrote text that is not JSON', async () => {
    const provider = createGeminiProvider(
      FAKE_KEY,
      'model-x',
      fakeFetch(geminiAnswer('Sure! Here is your plan')),
    );

    await expect(provider.complete('x', signal)).rejects.toThrow();
  });

  it('throws when the answer has no text at all', async () => {
    const provider = createGeminiProvider(FAKE_KEY, 'model-x', fakeFetch({}));

    await expect(provider.complete('x', signal)).rejects.toThrow();
  });
});

describe('Groq provider', () => {
  it('sends the key as a bearer token, uses JSON mode and returns the parsed text', async () => {
    const fake = fakeFetch(groqAnswer('{"pace":"packed"}'));
    const provider = createGroqProvider(FAKE_KEY, 'model-y', fake);

    const result = await provider.complete('a busy trip', signal);

    const request = requestOf(fake);
    expect(result).toEqual({ pace: 'packed' });
    expect(request.url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(request.headers.authorization).toBe(`Bearer ${FAKE_KEY}`);
    expect(request.body.model).toBe('model-y');
    expect(request.body.response_format).toEqual({ type: 'json_object' });
    expect(request.body.messages.map((m: { role: string }) => m.role)).toEqual([
      'system',
      'user',
    ]);
    expect(request.body.messages[1].content).toContain('a busy trip');
  });

  it('throws on a failed status and on text that is not JSON', async () => {
    const failing = createGroqProvider(FAKE_KEY, 'm', fakeFetch({}, 500));
    const chatty = createGroqProvider(
      FAKE_KEY,
      'm',
      fakeFetch(groqAnswer('not json')),
    );

    await expect(failing.complete('x', signal)).rejects.toThrow('status 500');
    await expect(chatty.complete('x', signal)).rejects.toThrow();
  });
});

describe('providersFromEnv', () => {
  const database = {
    DATABASE_URL: 'postgres://user:pass@localhost:5432/example',
  };

  it('builds the listed providers in the listed order', () => {
    const env = loadEnv({
      ...database,
      LLM_PROVIDERS: 'groq,gemini',
      GEMINI_API_KEY: FAKE_KEY,
      GEMINI_MODEL: 'a',
      GROQ_API_KEY: FAKE_KEY,
      GROQ_MODEL: 'b',
    });

    expect(providersFromEnv(env).map((provider) => provider.name)).toEqual([
      'groq',
      'gemini',
    ]);
  });

  it('skips a provider that has no key or no model', () => {
    const env = loadEnv({
      ...database,
      LLM_PROVIDERS: 'gemini,groq',
      GEMINI_API_KEY: FAKE_KEY,
      GROQ_API_KEY: FAKE_KEY,
      GROQ_MODEL: 'b',
    });

    expect(providersFromEnv(env).map((provider) => provider.name)).toEqual([
      'groq',
    ]);
  });

  it('skips a provider that is not listed even when it has a key', () => {
    const env = loadEnv({
      ...database,
      GEMINI_API_KEY: FAKE_KEY,
      GEMINI_MODEL: 'a',
    });

    expect(providersFromEnv(env)).toEqual([]);
  });
});
