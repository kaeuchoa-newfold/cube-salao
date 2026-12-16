import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError, type Ctx } from './http.ts';
import { getSessions, persist } from './store.ts';

const ADMIN_EMAIL = process.env.CUBO_ADMIN_EMAIL ?? 'admin@cubo.com';
const ADMIN_PASSWORD = process.env.CUBO_ADMIN_PASSWORD ?? 'cubo123';
export const usingDefaultCredentials = () => !process.env.CUBO_ADMIN_PASSWORD;

const TTL_MS = 12 * 3600 * 1000;

const same = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

/** Só o hash do token é guardado: um vazamento do banco não entrega sessões válidas. */
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

function tokenOf(ctx: Ctx) {
  return ctx.req.headers.authorization?.replace(/^Bearer /, '');
}

export function login(email: string, password: string) {
  if (!same(email ?? '', ADMIN_EMAIL) || !same(password ?? '', ADMIN_PASSWORD))
    throw new HttpError(401, 'E-mail ou senha incorretos');
  const sessions = getSessions();
  const now = Date.now();
  for (const [h, exp] of sessions) if (exp < now) sessions.delete(h); // limpa expiradas
  const token = randomBytes(24).toString('hex');
  sessions.set(hashOf(token), now + TTL_MS);
  persist();
  return { token, name: 'Administração CUBO', email: ADMIN_EMAIL };
}

export function logout(ctx: Ctx) {
  const token = tokenOf(ctx);
  if (token && getSessions().delete(hashOf(token))) persist();
}

export function requireAdmin(ctx: Ctx) {
  const token = tokenOf(ctx);
  if (!token) throw new HttpError(401, 'Não autenticado');
  const hash = hashOf(token);
  const exp = getSessions().get(hash);
  if (!exp || exp < Date.now()) {
    if (exp && getSessions().delete(hash)) persist();
    throw new HttpError(401, 'Sessão expirada');
  }
}
