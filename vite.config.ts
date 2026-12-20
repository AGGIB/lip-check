/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Production CSP. Everything (wasm runtime, model, fonts) is self-hosted, so 'self' is enough.
// 'wasm-unsafe-eval' is required to instantiate MediaPipe's WebAssembly. Not applied in dev: Vite injects inline scripts.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'lipcheck-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  };
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  // eval.html (feature extraction for training) is served by the dev server only and never shipped.
  build: { target: 'es2022' },
  test: {
    include: ['src/**/*.test.ts', 'eval/**/*.test.ts', 'video/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: [
        'src/lips/**',
        'src/share/challenge.ts',
        'src/app/routes.ts',
        'src/app/flowReducer.ts',
        'src/analytics/**',
        'src/drills/**',
        'src/tracking/takeRecorder.ts',
        'src/tracking/presence.ts',
        'src/render/cover.ts',
        'src/share/clipTimeline.ts',
        'src/share/clipFormat.ts',
        'src/screens/test/verdict.ts',
      ],
      exclude: ['**/*.test.ts', '**/*.json', 'src/lips/testing/**', 'src/lips/model.ts'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
