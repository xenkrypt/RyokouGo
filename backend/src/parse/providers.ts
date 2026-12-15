import type { Env } from '../env.js';
import { createGeminiProvider } from './gemini.js';
import { createGroqProvider } from './groq.js';
import type { LlmProvider } from './llm-provider.js';

// The providers named in LLM_PROVIDERS that have both a key and a model, in
// that order. A named provider with no key or model is skipped, so the
// parser still works with the simple text matching.
export function providersFromEnv(env: Env): LlmProvider[] {
  const providers: LlmProvider[] = [];

  for (const name of env.LLM_PROVIDERS) {
    if (name === 'gemini' && env.GEMINI_API_KEY && env.GEMINI_MODEL) {
      providers.push(
        createGeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL),
      );
    }
    if (name === 'groq' && env.GROQ_API_KEY && env.GROQ_MODEL) {
      providers.push(createGroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL));
    }
  }
  return providers;
}
