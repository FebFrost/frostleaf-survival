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
    rollupOptions: { input: ['index.html', 'first-night.html'] },
    target: 'es2022',
  },
});
