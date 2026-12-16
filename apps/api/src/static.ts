import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';

const APPS = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** Builds servidos pela API em produção: o admin em /admin, o site na raiz. */
const MOUNTS = [
  { prefix: '/admin', dir: process.env.CUBO_ADMIN_DIST ?? join(APPS, 'admin/dist') },
  { prefix: '', dir: process.env.CUBO_SITE_DIST ?? join(APPS, 'site/dist') },
];

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

export function staticMounts() {
  return MOUNTS.map((m) => ({ ...m, available: existsSync(join(m.dir, 'index.html')) }));
}

function isFile(p: string) {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

/**
 * Serve os arquivos estáticos e, para rotas das SPAs, o index.html de cada app.
 * Devolve false quando nada foi servido (ex.: build ausente).
 */
export function serveStatic(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    return false;
  }
  // /admin sem barra final: redireciona para os assets relativos resolverem.
  if (pathname === '/admin') {
    res.writeHead(301, { Location: '/admin/' });
    res.end();
    return true;
  }
  const mount = MOUNTS.find((m) => pathname === m.prefix || pathname.startsWith(`${m.prefix}/`));
  if (!mount) return false;
  const root = resolve(mount.dir);
  const rel = normalize(pathname.slice(mount.prefix.length)).replace(/^([/\\])+/, '');
  const target = resolve(root, rel);
  if (target !== root && !target.startsWith(root + sep)) return false; // path traversal

  let file = isFile(target) ? target : null;
  // Rotas da SPA (sem extensão) caem no index.html; arquivos inexistentes com extensão dão 404.
  if (!file && !extname(rel)) file = join(root, 'index.html');
  if (!file || !isFile(file)) return false;

  const isAsset = file.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
  return true;
}
