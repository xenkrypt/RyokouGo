import { parsePromptRequestSchema } from '@ryokougo/shared';
import type { FastifyInstance, RouteShorthandOptions } from 'fastify';
import type { Deps } from '../deps.js';
import { readInput } from '../errors.js';

export function registerParsePromptRoute(
  app: FastifyInstance,
  deps: Deps,
  options: RouteShorthandOptions,
): void {
  app.post('/parse-prompt', options, async (request, reply) => {
    const body = readInput(reply, parsePromptRequestSchema, request.body);
    if (!body) return reply;

    return deps.parsePrompt(body.text);
  });
}
