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
  "connect-src 'self' blob:", // MediaPipe reads its engine from the bytes src/tracking/cameraFiles.ts has downloaded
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
  build: {
    // The first screen must open on any iPhone still in use; the camera test itself needs iOS 16.4 and says so.
    target: ['es2020', 'safari15'],
    // Vite would turn the smallest font file into a data: URL, which the CSP above blocks.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
  test: {
    include: ['src/**/*.test.ts', 'eval/**/*.test.ts', 'video/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: [
        'src/lips/**',
        'src/judge/**',
        'src/voice/**',
        'src/progress/progress.ts',
        'src/share/challenge.ts',
        'src/share/cardContent.ts',
        'src/app/routes.ts',
        'src/app/flowReducer.ts',
        'src/analytics/**',
        'src/drills/**',
        'src/tracking/cameraFiles.ts',
        'src/tracking/takeRecorder.ts',
        'src/tracking/presence.ts',
        'src/tracking/pcmRing.ts',
        'src/render/lipView.ts',
        'src/render/lipPrint.ts',
        'src/render/lipShapes.ts',
        'src/render/speaking.ts',
        'src/share/clipTimeline.ts',
        'src/share/clipFormat.ts',
        'src/screens/test/verdict.ts',
        'src/run/runState.ts',
        'src/run/runWords.ts',
        'src/run/caption.ts',
        'src/run/catMouth.ts',
        'src/run/art/**',
        'src/run/sun/sunView.ts',
        'src/run/final/twoLines.ts',
      ],
      exclude: ['**/*.test.ts', '**/*.json', 'src/lips/testing/**', 'src/lips/model.ts', 'src/voice/model.ts', 'src/voice/speaker.ts', 'src/voice/useNativeVoice.ts'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
