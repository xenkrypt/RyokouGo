import type { ParsedConstraints, ParsePromptResponse } from '@ryokougo/shared';
import { cleanModelOutput } from './clean-output.js';
import type { LlmProvider } from './llm-provider.js';
import { parseWithRegex } from './regex-parser.js';

export type PromptParser = (text: string) => Promise<ParsePromptResponse>;

// What is logged about a request. Never the text itself, and never a key.
// The note says why a provider failed. It comes from our own provider code or
// from fetch (for example "Gemini answered with status 503"), so it holds
// neither the text nor a key.
export type ParseLogEntry = {
  textLength: number;
  provider: LlmProvider['name'] | 'regex';
  ok: boolean;
  note?: string;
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

type Answer = { constraints: ParsedConstraints | null; problem?: string };

// A provider fails when it throws, runs out of time, or its answer holds
// nothing that passes the checks. The problem says which of these it was.
async function askProvider(
  provider: LlmProvider,
  text: string,
  timeoutMs: number,
): Promise<Answer> {
  try {
    const raw = await provider.complete(text, AbortSignal.timeout(timeoutMs));
    const constraints = cleanModelOutput(raw);
    if (Object.keys(constraints).length === 0) {
      return { constraints: null, problem: 'no usable fields in the answer' };
    }
    return { constraints };
  } catch (error) {
    const problem = error instanceof Error ? error.message : 'unknown error';
    return { constraints: null, problem };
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

      const answer = await askProvider(provider, text, timeoutMs);
      options.log({
        textLength,
        provider: provider.name,
        ok: answer.constraints !== null,
        note: answer.problem,
      });
      if (answer.constraints) {
        return { constraints: answer.constraints, source: provider.name };
      }
    }

    const constraints = parseWithRegex(text);
    options.log({ textLength, provider: 'regex', ok: true });
    return { constraints, source: 'regex' };
  };
}
