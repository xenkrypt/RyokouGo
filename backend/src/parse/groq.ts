import type { LlmProvider } from './llm-provider.js';
import { SYSTEM_PROMPT, userMessage } from './prompt.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

type GroqAnswer = {
  choices?: { message?: { content?: string } }[];
};

// The whole request format is in this one function, so it is the only place to
// change if Groq changes it. JSON mode needs the word JSON in the prompt,
// which the system prompt has.
async function askGroq(
  apiKey: string,
  model: string,
  text: string,
  signal: AbortSignal,
  fetchFn: typeof fetch,
): Promise<string> {
  const response = await fetchFn(GROQ_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage(text) },
      ],
      response_format: { type: 'json_object' },
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Groq answered with status ${response.status}`);
  }

  const answer = (await response.json()) as GroqAnswer;
  return answer.choices?.[0]?.message?.content ?? '';
}

export function createGroqProvider(
  apiKey: string,
  model: string,
  fetchFn: typeof fetch = fetch,
): LlmProvider {
  return {
    name: 'groq',
    async complete(text, signal) {
      const reply = await askGroq(apiKey, model, text, signal, fetchFn);
      return JSON.parse(reply) as unknown;
    },
  };
}
