import { defineConfig, devices } from '@playwright/test';
import { FIXTURES } from './tests/e2e/fixtures';

/**
 * End-to-end checks in the system Chrome (no browser download). Chrome's fake capture devices stand in for the
 * phone camera: a real GRID face (`grid-face`), Chrome's default test pattern with no face in it (`no-face`), or a
 * blocked permission prompt (`denied`). The camera and mic files are built by tests/e2e/fixtures.setup.ts.
 */
const PORT = 5180;
// A sound output of its own, too: the game hears by the clock of an AudioContext, and that stands still while the computer
// keeps its speakers to itself, on a locked Mac for one.
const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--disable-audio-output'];
const phone = { ...devices['Pixel 7'], locale: 'ru-RU' };

/** A real face in front of the camera, and `voice` over and over in the microphone. */
const onRealFace = (voice: string) => ({
  dependencies: ['fixtures'],
  // Up to four takes per word, each with its own recording and analysis.
  timeout: 300_000,
  use: {
    ...phone,
    permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'],
    launchOptions: {
      args: [
        ...FAKE_MEDIA,
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-video-capture=${FIXTURES.face}`,
        `--use-file-for-fake-audio-capture=${voice}`,
      ],
    },
  },
});

export default defineConfig({
  testDir: 'tests/e2e',
  // One page runs MediaPipe at a time: parallel workers would starve each other of CPU and time out.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'retain-on-failure' },
  // The production build, CSP included, is what learners get, so that is what the tests open.
  webServer: {
    command: `npx vite build --logLevel warn && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // E2E_REUSE=1: a build is being served on this port already, so that parts of the suite can run side by side.
    reuseExistingServer: process.env.E2E_REUSE === '1',
    timeout: 120_000,
  },
  projects: [
    { name: 'fixtures', testMatch: 'fixtures.setup.ts' },
    { name: 'static', testMatch: ['app.spec.ts', 'first-view.spec.ts', 'loading.spec.ts', 'phone.spec.ts'], use: phone },
    { name: 'grid-face', testMatch: ['run.spec.ts', 'flow.spec.ts'], ...onRealFace(FIXTURES.voice) },
    { name: 'grid-face-es', testMatch: 'run-es.spec.ts', ...onRealFace(FIXTURES.voiceEs) },
    {
      name: 'no-face',
      testMatch: 'no-face.spec.ts',
      use: { ...phone, permissions: ['camera', 'microphone'], launchOptions: { args: [...FAKE_MEDIA, '--use-fake-ui-for-media-stream'] } },
    },
    {
      name: 'denied',
      testMatch: 'denied.spec.ts',
      use: { ...phone, launchOptions: { args: [...FAKE_MEDIA, '--deny-permission-prompts'] } },
    },
  ],
});
