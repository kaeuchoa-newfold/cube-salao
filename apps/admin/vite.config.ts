import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Painel administrativo: privado, servido em /admin. Em dev roda na porta 5174
// (http://localhost:5174/admin/); em produção a API serve o build no mesmo container.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
    proxy: { '/api': 'http://localhost:3333' },
  },
});
