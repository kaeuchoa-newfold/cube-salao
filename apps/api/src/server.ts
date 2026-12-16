import { createServer } from 'node:http';
import { Router } from './http.ts';
import { flush, initStore, ping } from './store.ts';
import { publicRoutes } from './routes-public.ts';
import { adminRoutes } from './routes-admin.ts';
import { serveStatic, staticMounts } from './static.ts';
import { usingDefaultCredentials } from './auth.ts';

const PORT = Number(process.env.PORT ?? 3333);
// Sem HOST, o Node escuta em todas as interfaces (IPv6 com fallback para IPv4).
const HOST = process.env.HOST;

console.log(
  `Iniciando CUBO: node ${process.version}, NODE_ENV=${process.env.NODE_ENV ?? '(vazio)'}, PORT=${PORT}, HOST=${HOST || '(todas as interfaces)'}`,
);
try {
  await initStore();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
const router = new Router();
router.beforeSend = flush;
router.get('/api/health', async () => ({ ok: true, storage: await ping() }));
publicRoutes(router);
adminRoutes(router);

const server = createServer((req, res) => {
  const isApi = req.url === '/api' || req.url?.startsWith('/api/');
  if (!isApi && serveStatic(req, res)) return;
  void router.handle(req, res);
});

const onListen = () => {
  console.log(`CUBO ouvindo na porta ${PORT}`);
  for (const m of staticMounts()) {
    console.log(`  ${m.prefix || '/'} → ${m.available ? m.dir : 'build ausente (rode npm run build)'}`);
  }
  if (usingDefaultCredentials()) {
    console.warn('ATENÇÃO: painel com credenciais padrão. Defina CUBO_ADMIN_EMAIL e CUBO_ADMIN_PASSWORD.');
  }
};
if (HOST) server.listen(PORT, HOST, onListen);
else server.listen(PORT, onListen);

// Encerramento limpo quando a plataforma para o container. O log deixa claro,
// nos logs da plataforma, que o processo foi parado de fora (e não terminou sozinho).
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    const uptime = Math.round(process.uptime());
    console.log(`Recebido ${sig} após ${uptime}s no ar; encerrando o servidor.`);
    server.close(() => process.exit(0));
  });
}

process.on('exit', (code) => console.log(`Processo encerrado com código ${code}.`));
