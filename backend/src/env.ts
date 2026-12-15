import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  // Without a key the travel times fall back to estimates.
  OPENROUTESERVICE_API_KEY: z.string().optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // The one website allowed to call the API from a browser.
  FRONTEND_ORIGIN: z.url().default('http://localhost:5173'),
  // Replaces both request limits. For local load testing only.
  RATE_LIMIT_MAX: z.coerce.number().int().positive().optional(),
  // Set to true only behind a proxy you control, so the client IP is read from
  // X-Forwarded-For. Otherwise anyone could fake it and skip the rate limit.
  TRUST_PROXY: z.stringbool().default(false),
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
