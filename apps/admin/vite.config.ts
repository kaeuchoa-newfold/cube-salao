import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Painel administrativo: privado, porta 5174. Separado do site do cliente.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: { '/api': 'http://localhost:3333' },
  },
});
