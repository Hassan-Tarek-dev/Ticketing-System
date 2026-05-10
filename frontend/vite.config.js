import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api/tickets': { target: 'http://localhost:3001', rewrite: (p) => p.replace('/api/tickets', '') },
      '/api/responses': { target: 'http://localhost:3002', rewrite: (p) => p.replace('/api/responses', '') },
      '/api/notifications': { target: 'http://localhost:3003', rewrite: (p) => p.replace('/api/notifications', '') },
      '/api/stats': { target: 'http://localhost:3004', rewrite: (p) => p.replace('/api/stats', '') },
    },
  },
});
