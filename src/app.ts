import Fastify, { type FastifyError } from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { routes } from './routes.js';

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export async function buildApp(db: Pool, production: boolean) {
  const app = Fastify({ logger: production, bodyLimit: 4 * 1024 });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const statusCode = error.statusCode ?? 500;
    if (statusCode < 500) return reply.code(statusCode).send({ error: error.message });
    request.log.error(error);
    return reply.code(500).send({ error: 'Internal server error' });
  });
  await app.register(routes, { db, secureCookies: production });
  // Outside production the server may run from src, whose compiled browser scripts are in dist.
  const root = production ? resolve('public') : [...new Set([resolve('public'), resolve('../dist/public')])];
  await app.register(fastifyStatic, { root });
  app.get('/scan', (_request, reply) => reply.sendFile('scan.html'));
  app.get('/admin', (_request, reply) => reply.sendFile('admin.html'));
  return app;
}
