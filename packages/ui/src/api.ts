export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Cliente HTTP mínimo usado pelos dois apps. */
export function createApi(opts: { base?: string; getToken?: () => string | null; onUnauthorized?: () => void } = {}) {
  const base = opts.base ?? '/api';
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = opts.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Sem conexão com o servidor. Verifique sua internet.');
    }
    if (res.status === 401) opts.onUnauthorized?.();
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Sem corpo JSON num 5xx = o proxy do Vite não alcançou a API (ela não está rodando).
      const fallback = res.status >= 500 ? 'API indisponível. Verifique se ela está rodando (npm run dev:api).' : 'Erro inesperado';
      throw new ApiError(res.status, data.error ?? fallback);
    }
    return data as T;
  }
  return {
    get: <T,>(p: string) => request<T>('GET', p),
    post: <T,>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
    put: <T,>(p: string, b: unknown) => request<T>('PUT', p, b),
    patch: <T,>(p: string, b: unknown) => request<T>('PATCH', p, b),
    del: <T,>(p: string) => request<T>('DELETE', p),
  };
}
