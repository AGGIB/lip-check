/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        eval: resolve(import.meta.dirname, 'eval.html'),
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'eval/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/lips/**', 'src/share/challenge.ts', 'src/app/routes.ts', 'src/app/flowReducer.ts', 'src/analytics/**', 'src/drills/**'],
      exclude: ['**/*.test.ts', '**/*.json'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
