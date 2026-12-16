import type { IncomingMessage, ServerResponse } from 'node:http';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Ctx {
  req: IncomingMessage;
  res: ServerResponse;
  params: Record<string, string>;
  query: URLSearchParams;
  body: any;
}

type Handler = (ctx: Ctx) => unknown | Promise<unknown>;

interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  handler: Handler;
  guard?: (ctx: Ctx) => void;
}

/** Roteador mínimo, sem dependências, com parâmetros `:nome`. */
export class Router {
  private routes: Route[] = [];
  /** Executado antes de enviar a resposta (ex.: gravar as mudanças no banco). */
  beforeSend?: () => Promise<void>;

  add(method: string, path: string, handler: Handler, guard?: (ctx: Ctx) => void) {
    const keys: string[] = [];
    const pattern = new RegExp(
      '^' +
        path.replace(/:(\w+)/g, (_, k) => {
          keys.push(k);
          return '([^/]+)';
        }) +
        '$',
    );
    this.routes.push({ method, pattern, keys, handler, guard });
  }

  get = (p: string, h: Handler, g?: (ctx: Ctx) => void) => this.add('GET', p, h, g);
  post = (p: string, h: Handler, g?: (ctx: Ctx) => void) => this.add('POST', p, h, g);
  put = (p: string, h: Handler, g?: (ctx: Ctx) => void) => this.add('PUT', p, h, g);
  patch = (p: string, h: Handler, g?: (ctx: Ctx) => void) => this.add('PATCH', p, h, g);
  delete = (p: string, h: Handler, g?: (ctx: Ctx) => void) => this.add('DELETE', p, h, g);

  async handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    try {
      const match = this.routes
        .filter((r) => r.method === req.method)
        .map((r) => ({ r, m: r.pattern.exec(url.pathname) }))
        .find((x) => x.m);
      if (!match) throw new HttpError(404, 'Rota não encontrada');
      const params = Object.fromEntries(match.r.keys.map((k, i) => [k, decodeURIComponent(match.m![i + 1])]));
      const ctx: Ctx = { req, res, params, query: url.searchParams, body: await readBody(req) };
      match.r.guard?.(ctx);
      const result = await match.r.handler(ctx);
      await this.beforeSend?.();
      send(res, result === undefined ? 204 : 200, result);
    } catch (err) {
      // Mudanças feitas antes de um erro também precisam ser gravadas.
      await this.beforeSend?.().catch((e) => console.error('Falha ao gravar após erro:', e));
      if (err instanceof HttpError) send(res, err.status, { error: err.message });
      else {
        console.error(err);
        send(res, 500, { error: 'Erro interno' });
      }
    }
  }
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  if (req.method === 'GET' || req.method === 'DELETE') return undefined;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (!chunks.length) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'JSON inválido');
  }
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(status === 204 ? undefined : JSON.stringify(data));
}

export function required<T>(value: T | undefined | null, message: string): T {
  if (value === undefined || value === null || value === '') throw new HttpError(400, message);
  return value;
}
