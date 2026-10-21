import { buildApp } from './app.js';
import { seedUsers } from './auth.js';
import { createDatabase } from './db.js';

const db = createDatabase();
await seedUsers(db);
const app = await buildApp(db, process.env.NODE_ENV === 'production');
await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' });
