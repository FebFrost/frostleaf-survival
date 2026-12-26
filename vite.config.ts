import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    strictPort: false,
    watch: {
      ignored: ['**/assets_raw/**'],
    },
  },
  build: {
    target: 'es2022',
  },
});
