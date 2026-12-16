import { randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError, type Ctx } from './http.ts';

const ADMIN_EMAIL = process.env.CUBO_ADMIN_EMAIL ?? 'admin@cubo.com';
const ADMIN_PASSWORD = process.env.CUBO_ADMIN_PASSWORD ?? 'cubo123';
export const usingDefaultCredentials = () => !process.env.CUBO_ADMIN_PASSWORD;

const TTL_MS = 12 * 3600 * 1000;
const sessions = new Map<string, number>();

const same = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

export function login(email: string, password: string) {
  if (!same(email ?? '', ADMIN_EMAIL) || !same(password ?? '', ADMIN_PASSWORD))
    throw new HttpError(401, 'E-mail ou senha incorretos');
  const token = randomBytes(24).toString('hex');
  sessions.set(token, Date.now() + TTL_MS);
  return { token, name: 'Administração CUBO', email: ADMIN_EMAIL };
}

export function logout(ctx: Ctx) {
  sessions.delete(tokenOf(ctx) ?? '');
}

function tokenOf(ctx: Ctx) {
  return ctx.req.headers.authorization?.replace(/^Bearer /, '');
}

export function requireAdmin(ctx: Ctx) {
  const token = tokenOf(ctx);
  const exp = token ? sessions.get(token) : undefined;
  if (!token) throw new HttpError(401, 'Não autenticado');
  if (!exp || exp < Date.now()) throw new HttpError(401, 'Sessão expirada');
}
