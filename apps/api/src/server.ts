import { createServer } from 'node:http';
import { Router } from './http.ts';
import { load } from './store.ts';
import { publicRoutes } from './routes-public.ts';
import { adminRoutes } from './routes-admin.ts';

const PORT = Number(process.env.PORT ?? 3333);

load();
const router = new Router();
router.get('/api/health', () => ({ ok: true }));
publicRoutes(router);
adminRoutes(router);

createServer((req, res) => void router.handle(req, res)).listen(PORT, () => {
  console.log(`API do CUBO em http://localhost:${PORT}`);
});
