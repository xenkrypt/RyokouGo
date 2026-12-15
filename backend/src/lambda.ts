import awsLambdaFastify from '@fastify/aws-lambda';
import { loadEnv } from './env.js';
import { loadSecretsFromSsm } from './ssm.js';

// This file runs once for each cold start. The app, the database pool and the
// cache are created here, outside the handler, so a warm invocation reuses them.

await loadSecretsFromSsm();
// One invocation uses one connection, and many containers can run at once.
process.env.DB_POOL_MAX ??= '2';

// Loaded only now: the database module reads DATABASE_URL as soon as it is
// imported, and the secrets from SSM have to be in place by then.
const { createRealApp } = await import('./real-app.js');
const { app } = await createRealApp(loadEnv());
await app.ready();

// The rate limit and the travel cache live in memory, so every container has
// its own. Limits are approximate while several containers run.
// The client IP comes from the Lambda event itself, so TRUST_PROXY stays off.
export const handler = awsLambdaFastify(app);
