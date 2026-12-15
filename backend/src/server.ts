import { pool } from './db/client.js';
import { loadEnv } from './env.js';
import { createRealApp } from './real-app.js';

const env = loadEnv();
const { app, redis } = await createRealApp(env);

async function shutDown(): Promise<void> {
  await app.close();
  await pool.end();
  await redis?.quit().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);

// HOST is 127.0.0.1 unless a container sets it to 0.0.0.0.
await app.listen({ port: env.PORT, host: env.HOST });
