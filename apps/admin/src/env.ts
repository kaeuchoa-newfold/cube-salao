/** Caminho base do painel ('/admin/'), definido pelo `base` do Vite. */
export const BASE = import.meta.env.BASE_URL;

/** Site do cliente: em dev roda em outro servidor; em produção, na raiz do mesmo domínio. */
export const SITE_URL = import.meta.env.VITE_SITE_URL ?? (import.meta.env.DEV ? 'http://localhost:5173' : '/');
