/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import host from './vercel.json' with { type: 'json' };

// Production CSP. Everything (wasm runtime, model, fonts) is self-hosted, so 'self' is enough.
// 'wasm-unsafe-eval' is required to instantiate MediaPipe's WebAssembly. Not applied in dev: Vite injects inline scripts.
// The scripts written into index.html itself run by their hashes, and no other script in the page does.
const csp = (inline: readonly string[]): string => [
  "default-src 'self'",
  ["script-src 'self' 'wasm-unsafe-eval'", ...inline].join(' '),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self' blob:", // MediaPipe reads its engine from the bytes src/tracking/cameraFiles.ts has downloaded
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
].join('; ');

const hashOf = (code: string): string => `'sha256-${createHash('sha256').update(code).digest('base64')}'`;

function contentSecurityPolicy(): Plugin {
  return {
    name: 'lipcheck-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => {
        const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code = '']) => hashOf(code));
        return { html, tags: [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp(inline) }, injectTo: 'head-prepend' }] };
      },
    },
  };
}

/** The styles of the first screen travel inside the page: it is painted one round trip earlier, before any code. */
function stylesInPage(): Plugin {
  return {
    name: 'lipcheck-styles-in-page',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html, { bundle = {} }) =>
        html.replace(/ *<link rel="stylesheet"[^>]* href="\/([^"]+)">/g, (link, file: string) => {
          const sheet = bundle[file];
          if (sheet?.type !== 'asset') return link;
          delete bundle[file];
          return `    <style>${String(sheet.source).trim()}</style>`;
        }),
    },
  };
}

/**
 * The code stands behind the page and does not hold it up. A browser that is through with the page knows which part of
 * it the link points at, and paints the sky of that screen at once: see .shell:target.
 */
function codeAfterPage(): Plugin {
  return {
    name: 'lipcheck-code-after-page',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => {
        const [tag] = /\n *<script type="module"[^>]*><\/script>/.exec(html) ?? [];
        if (!tag) throw new Error('no entry script in index.html');
        const code = tag.trim().replace('<script', '<script async fetchpriority="high"');
        return html.replace(tag, '').replace('</body>', `  ${code}\n  </body>`);
      },
    },
  };
}

/**
 * `vite preview` answers with the host's headers, vercel.json, so that what they forbid is forbidden in the tests too.
 * The worker that looks at the face takes its walls from them: the <meta> above does not reach into it.
 */
function headersOfHost(): Plugin {
  return {
    name: 'lipcheck-headers-of-host',
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        for (const { source, headers } of host.headers) {
          if (new RegExp(`^${source}$`).test(request.url ?? '')) headers.forEach(({ key, value }) => response.setHeader(key, value));
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), contentSecurityPolicy(), stylesInPage(), codeAfterPage(), headersOfHost()],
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
        'src/app/glide.ts',
        'src/app/stills.ts',
        'src/analytics/**',
        'src/drills/**',
        'src/tracking/cameraAlreadyAllowed.ts',
        'src/tracking/cameraFiles.ts',
        'src/tracking/cameraSupport.ts',
        'src/tracking/engineKeeper.ts',
        'src/tracking/faceEngine.worker.ts',
        'src/tracking/lipTracker.ts',
        'src/tracking/packPoints.ts',
        'src/tracking/pcmRing.ts',
        'src/tracking/presence.ts',
        'src/tracking/takeRecorder.ts',
        'src/tracking/testFace.ts',
        'src/tracking/workerEngine.ts',
        'src/render/lipView.ts',
        'src/render/lipPrint.ts',
        'src/render/lipShapes.ts',
        'src/render/speaking.ts',
        'src/share/clipTimeline.ts',
        'src/share/clipFormat.ts',
        'src/screens/test/verdict.ts',
        'src/run/runState.ts',
        'src/run/runWords.ts',
        'src/run/airTime.ts',
        'src/run/caption.ts',
        'src/run/catMouth.ts',
        'src/run/art/**',
        'src/run/home/demo.ts',
        'src/run/scene/road.ts',
        'src/run/scene/track.ts',
        'src/run/sun/sunView.ts',
        'src/run/final/entrance.ts',
        'src/run/final/parts.ts',
        'src/run/final/runCard.ts',
        'src/run/final/runPicture.ts',
        'src/run/final/signs.ts',
        'src/run/final/slices.ts',
        'src/run/final/twoLines.ts',
      ],
      exclude: ['**/*.test.ts', '**/*.json', 'src/lips/testing/**', 'src/lips/model.ts', 'src/voice/model.ts', 'src/voice/speaker.ts', 'src/voice/useNativeVoice.ts'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
