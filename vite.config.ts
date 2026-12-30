import { defineConfig } from 'vite';
import { previewUpdates } from './scripts/preview-updates/server.mjs';

export default defineConfig({
  base: './',
  plugins: [previewUpdates()],
  server: {
    // Old clients reload after a successful vite-ping upgrade, even without HMR.
    hmr: false,
    ws: false,
    port: 5173,
    strictPort: false,
    watch: {
      ignored: ['**/assets_raw/**'],
    },
  },
  build: {
    rollupOptions: { input: ['index.html', 'first-night.html', 'ui-lab.html', 'marker-lab.html'] },
    target: 'es2022',
  },
});
