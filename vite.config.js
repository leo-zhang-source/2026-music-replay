import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { directServer } from './tools/direct-server.js';

export default defineConfig({
  base: './',
  plugins: [directServer()],
  server: { port: 5173, strictPort: false, host: '127.0.0.1' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        exhibition: fileURLToPath(new URL('./index.html', import.meta.url)),
        genres: fileURLToPath(new URL('./genres/index.html', import.meta.url)),
      },
    },
  },
});
