import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { manifest: true },
  // Local development only. Production hosting must supply its own API proxy.
  server: {
    proxy: {
      '/api/v1': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
  test: {
    env: { VITE_API_BASE_URL: 'http://frontend.test' },
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    clearMocks: true,
    // Bound concurrent jsdom/coverage processes on local and small CI machines.
    maxWorkers: 2,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**', 'src/vite-env.d.ts'],
      reporter: ['text', 'html', 'lcov'],
    },
  },
});
