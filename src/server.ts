import Fastify from 'fastify';
import { seedUsers } from './auth.js';
import { createDatabase } from './db.js';

const db = createDatabase();
await seedUsers(db);
const app = Fastify();
app.get('/health', async () => ({ status: 'ok' }));
await app.listen({ port: Number(process.env.PORT ?? 3000) });
