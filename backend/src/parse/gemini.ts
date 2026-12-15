import type { LlmProvider } from './llm-provider.js';
import { SYSTEM_PROMPT, userMessage } from './prompt.js';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

type GeminiAnswer = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

// The whole request format is in this one function, so it is the only place to
// change if Google changes it.
async function askGemini(
  apiKey: string,
  model: string,
  text: string,
  signal: AbortSignal,
  fetchFn: typeof fetch,
): Promise<string> {
  const response = await fetchFn(`${BASE_URL}/${model}:generateContent`, {
    method: 'POST',
    // The key goes in a header, so it cannot end up in a logged URL.
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: userMessage(text) }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Gemini answered with status ${response.status}`);
  }

  const answer = (await response.json()) as GeminiAnswer;
  const parts = answer.candidates?.[0]?.content?.parts ?? [];
  return parts.map((part) => part.text ?? '').join('');
}

export function createGeminiProvider(
  apiKey: string,
  model: string,
  fetchFn: typeof fetch = fetch,
): LlmProvider {
  return {
    name: 'gemini',
    async complete(text, signal) {
      const reply = await askGemini(apiKey, model, text, signal, fetchFn);
      return JSON.parse(reply) as unknown;
    },
  };
}
