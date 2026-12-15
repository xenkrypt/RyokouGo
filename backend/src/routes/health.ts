import type { FastifyInstance } from 'fastify';

// Liveness only. It does not check the database.
export function registerHealthRoutes(app: FastifyInstance): void {
  app.get('/health', async () => ({ status: 'ok' }));
}
