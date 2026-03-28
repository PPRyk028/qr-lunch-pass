import Fastify, { type FastifyError } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import type { Pool } from 'pg';
import { routes } from './routes.js';

export async function buildApp(db: Pool, production: boolean) {
  const app = Fastify({ logger: false, bodyLimit: 4 * 1024 });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const statusCode = error.statusCode ?? 500;
    if (statusCode < 500) return reply.code(statusCode).send({ error: error.message });
    request.log.error(error);
    return reply.code(500).send({ error: 'Internal server error' });
  });
  await app.register(routes, { db, secureCookies: production });
  app.get('/health', async () => ({ status: 'ok' }));
  return app;
}
