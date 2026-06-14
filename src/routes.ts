import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { currentStaff, passwordMatches, randomToken, type Role, type Staff } from './auth.js';
import { eligibilityStatus, validStudentNumber, type EligibilityRow } from './eligibility.js';

const sessionSeconds = 8 * 60 * 60;

class HttpError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

function body(request: FastifyRequest): Record<string, unknown> {
  return (request.body ?? {}) as Record<string, unknown>;
}

function studentNumber(request: FastifyRequest): string {
  const { studentNumber } = body(request);
  if (!validStudentNumber(studentNumber)) throw new HttpError(400, 'Invalid student number');
  return studentNumber;
}

export async function routes(app: FastifyInstance, { db, secureCookies }: { db: Pool; secureCookies: boolean }) {
  const cookieOptions = { httpOnly: true, secure: secureCookies, sameSite: 'strict', path: '/', maxAge: sessionSeconds } as const;

  function verifyCsrf(request: FastifyRequest) {
    const csrf = request.cookies.csrf;
    if (!csrf || request.headers['x-csrf-token'] !== csrf) throw new HttpError(403, 'Invalid request token');
  }

  async function authorize(request: FastifyRequest, role: Role): Promise<Staff> {
    const staff = await currentStaff(db, request.cookies.session);
    if (!staff || (role === 'admin' && staff.role !== 'admin')) throw new HttpError(401, 'Unauthorised');
    verifyCsrf(request);
    return staff;
  }

  async function findEligibility(studentNumber: string): Promise<EligibilityRow | undefined> {
    const { rows } = await db.query('SELECT eligible, expiry_date::text FROM eligibility WHERE student_number = $1', [studentNumber]);
    return rows[0];
  }

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
  });

  app.post('/api/login', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { username, password } = body(request);
    if (typeof username !== 'string' || typeof password !== 'string' || username.length > 64 || password.length > 256) throw new HttpError(400, 'Invalid credentials');
    const { rows: [user] } = await db.query('SELECT id, role, password_hash FROM staff_users WHERE username = $1', [username]);
    if (!user || !(await passwordMatches(password, user.password_hash))) throw new HttpError(401, 'Invalid credentials');
    const session = randomToken();
    const csrf = randomToken();
    await db.query('INSERT INTO sessions (id, staff_user_id, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))', [session, user.id, sessionSeconds]);
    reply.setCookie('session', session, cookieOptions).setCookie('csrf', csrf, cookieOptions);
    return { role: user.role, csrf };
  });

  app.post('/api/logout', async (request, reply) => {
    if (request.cookies.session) {
      verifyCsrf(request);
      await db.query('DELETE FROM sessions WHERE id = $1', [request.cookies.session]);
    }
    reply.clearCookie('session', cookieOptions).clearCookie('csrf', cookieOptions);
    return { ok: true };
  });

  app.post('/api/verify', { config: { rateLimit: { max: 90, timeWindow: '1 minute' } } }, async (request) => {
    await authorize(request, 'scanner');
    return { status: eligibilityStatus(await findEligibility(studentNumber(request))) };
  });

  app.post('/api/admin/lookup', async (request) => {
    await authorize(request, 'admin');
    const number = studentNumber(request);
    const record = await findEligibility(number);
    return { studentNumber: number, status: eligibilityStatus(record), record: record ?? null };
  });

}
