import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // GitHub Pages serves the project under /Eva/
  base: process.env.VITE_STATIC_SITE === 'true' ? '/Eva/' : '/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          markdown: ['react-markdown', 'remark-gfm', 'rehype-highlight'],
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
  server: {
    port: 5173,
    // Same-origin API in dev: cookies "just work" and there's no CORS surface.
    proxy: { '/api': { target: 'http://localhost:3001', changeOrigin: false } },
  },
});
