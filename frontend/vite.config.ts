import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
const backend = 'http://127.0.0.1:4190';
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: '/spa/',
  build: { outDir: '../public/spa', emptyOutDir: true },
  server: { port: 5173, strictPort: true, proxy: Object.fromEntries(
    ['/api', '/bootstrap', '/login', '/register', '/logout', '/forgot-password', '/reset-password', '/sanctum', '/up'].map(path => [path, {
      target: backend, changeOrigin: true, headers: { origin: backend, referer: backend + '/' },
    }]),
  ) },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts', restoreMocks: true },
});
