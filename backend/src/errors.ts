import type { ErrorResponse } from '@ryokougo/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

export function sendError(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  issues?: { path: string; message: string }[],
): FastifyReply {
  const body: ErrorResponse = { error: { code, message } };
  if (issues) body.error.issues = issues;
  return reply.code(status).send(body);
}

// Checks a body, query or path parameter. On failure it sends the 400 reply
// itself and returns null, so the route only has to stop.
export function readInput<Output>(
  reply: FastifyReply,
  schema: z.ZodType<Output>,
  input: unknown,
): Output | null {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
  sendError(reply, 400, 'invalid_request', 'The request is not valid', issues);
  return null;
}

// Fixed texts, so nothing from inside the server can leak through an error.
const CLIENT_ERRORS: Record<number, { code: string; message: string }> = {
  400: { code: 'bad_request', message: 'The request could not be read' },
  404: { code: 'not_found', message: 'Not found' },
  413: { code: 'payload_too_large', message: 'The request body is too large' },
  415: {
    code: 'unsupported_media_type',
    message: 'Send the body as application/json',
  },
  429: {
    code: 'rate_limited',
    message: 'Too many requests, try again in a minute',
  },
};

// Handles everything that was not already answered by a route: malformed JSON,
// a body that is too large, rate limiting and unexpected failures.
export function handleError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  const status = error.statusCode ?? 500;

  if (status >= 400 && status < 500) {
    const known = CLIENT_ERRORS[status] ?? CLIENT_ERRORS[400];
    return sendError(reply, status, known.code, known.message);
  }

  request.log.error(error);
  return sendError(
    reply,
    500,
    'internal_error',
    'Something went wrong on the server',
  );
}
