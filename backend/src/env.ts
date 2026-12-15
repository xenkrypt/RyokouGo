import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.url(),
  // Without it the travel cache lives in memory only. An empty value counts as unset.
  REDIS_URL: z.url().or(z.literal('')).optional(),
  // Without a key the travel times fall back to estimates.
  OPENROUTESERVICE_API_KEY: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // A container has to listen on 0.0.0.0 to be reachable from outside.
  HOST: z.string().min(1).default('127.0.0.1'),
  // Most connections the database pool opens. The Lambda build sets this to 2.
  DB_POOL_MAX: z.coerce.number().int().positive().default(10),
  // The one website allowed to call the API from a browser.
  FRONTEND_ORIGIN: z.url().default('http://localhost:5173'),
  // Replaces both request limits. For local load testing only.
  RATE_LIMIT_MAX: z.coerce.number().int().positive().optional(),
  // Set to true only behind a proxy you control, so the client IP is read from
  // X-Forwarded-For. Otherwise anyone could fake it and skip the rate limit.
  TRUST_PROXY: z.stringbool().default(false),

  // The optional prompt parser. Names are in the order they are tried.
  // An empty list means the simple text matching is used on its own.
  LLM_PROVIDERS: z
    .string()
    .default('')
    .transform((list) =>
      list
        .split(',')
        .map((name) => name.trim())
        .filter((name) => name !== ''),
    )
    .pipe(z.array(z.enum(['gemini', 'groq']))),
  // Model names change often, so they are not written in the code.
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  // Most provider calls a day for this server instance.
  LLM_DAILY_CAP: z.coerce.number().int().min(0).default(200),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  return result.data;
}
