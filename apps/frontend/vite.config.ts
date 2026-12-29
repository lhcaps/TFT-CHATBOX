import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  cacheDir: path.resolve(__dirname, '../../.cache/vite'),
  resolve: {
    alias: {
      '~': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('scheduler')) return 'react-vendor';
            return 'ui-vendor';
          }
          if (id.includes('/src/domain/rules/')) {
            return 'domain-rules';
          }
          if (
            id.includes('/src/presentation/shared/ui/') ||
            id.includes('/src/presentation/shared/hooks/useDismissableLayer')
          ) {
            return 'ui-primitives';
          }
          if (
            id.includes('/src/application/demoEngine') ||
            id.includes('/src/application/demoData') ||
            id.includes('/src/presentation/features/codex/')
          ) {
            return 'codex-app';
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
