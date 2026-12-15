import type { ParsedConstraints, ParsePromptResponse } from '@ryokougo/shared';
import { cleanModelOutput } from './clean-output.js';
import type { LlmProvider } from './llm-provider.js';
import { parseWithRegex } from './regex-parser.js';

export type PromptParser = (text: string) => Promise<ParsePromptResponse>;

// What is logged about a request. Never the text itself, and never a key.
export type ParseLogEntry = {
  textLength: number;
  provider: LlmProvider['name'] | 'regex';
  ok: boolean;
  note?: 'daily cap reached';
};

type Options = {
  providers: LlmProvider[];
  dailyCap: number;
  log: (entry: ParseLogEntry) => void;
  timeoutMs?: number;
  // Only tests change this, to cross midnight without waiting.
  now?: () => Date;
};

const DEFAULT_TIMEOUT_MS = 8000;

// Counts provider calls for the current day. It lives in this server's memory,
// so every server instance (and every Lambda container) counts on its own and a
// restart starts again at zero. The real protection against a large bill is
// the quota set at the provider.
function createDailyCounter(now: () => Date) {
  let day = '';
  let calls = 0;

  return {
    calls(): number {
      const today = now().toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        calls = 0;
      }
      return calls;
    },
    add(): void {
      calls += 1;
    },
  };
}

// A provider fails when it throws, runs out of time, or its answer holds
// nothing that passes the checks. Returns null for all of those.
async function askProvider(
  provider: LlmProvider,
  text: string,
  timeoutMs: number,
): Promise<ParsedConstraints | null> {
  try {
    const raw = await provider.complete(text, AbortSignal.timeout(timeoutMs));
    const constraints = cleanModelOutput(raw);
    return Object.keys(constraints).length > 0 ? constraints : null;
  } catch {
    return null;
  }
}

export function createPromptParser(options: Options): PromptParser {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const counter = createDailyCounter(options.now ?? (() => new Date()));

  return async (text) => {
    const textLength = text.length;

    for (const provider of options.providers) {
      if (counter.calls() >= options.dailyCap) {
        options.log({
          textLength,
          provider: provider.name,
          ok: false,
          note: 'daily cap reached',
        });
        break;
      }
      counter.add();

      const constraints = await askProvider(provider, text, timeoutMs);
      options.log({
        textLength,
        provider: provider.name,
        ok: constraints !== null,
      });
      if (constraints) return { constraints, source: provider.name };
    }

    const constraints = parseWithRegex(text);
    options.log({ textLength, provider: 'regex', ok: true });
    return { constraints, source: 'regex' };
  };
}
