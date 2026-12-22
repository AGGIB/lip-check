import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import { StrictMode, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '../../src/i18n/I18n';
import '../../src/styles/tokens.css';
import '../../src/styles/global.css';
import { canSpeak } from '../../src/voice/speaker';
import { DURATION_S, FPS } from '../timeline';
import type { Lang } from './copy';
import { loadFootage, type Footage } from './footage';
import { buildSession, FOOTAGE_IDS, type Session } from './session';
import { Video } from './Video';
import './video.css';
import { loadVoice, type Voice } from './voice';

/** The renderer drives the page through this: seek to an exact time, then take a screenshot. */
export interface LaunchVideoApi {
  readonly duration: number;
  readonly fps: number;
  seek(t: number): Promise<void>;
}

declare global {
  interface Window {
    launchVideo?: LaunchVideoApi;
  }
}

const FRAME = { w: 1920, h: 1080 } as const;
/** The app's own canvases (target mouth, close-ups) draw this much finer: the camera pushes in on them. */
const APP_DENSITY = 2;
/** Every face and weight the video uses, Latin and Cyrillic, loaded before the first frame. */
const FONTS = [
  '800 100px "Unbounded Variable"',
  '700 100px "Unbounded Variable"',
  '500 40px "Onest Variable"',
  '600 40px "Onest Variable"',
  '650 40px "Onest Variable"',
  '700 40px "Onest Variable"',
];

/** The clock is outside React so seek() can update it synchronously (flushSync) and know the frame is committed. */
const clock = {
  t: 0,
  listeners: new Set<() => void>(),
};

function setClock(t: number): void {
  clock.t = t;
  clock.listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void): () => void {
  clock.listeners.add(notify);
  return () => clock.listeners.delete(notify);
}

/** The app shows its "hear it" buttons only once the browser has loaded its voices, which takes a moment. */
const VOICES_TIMEOUT_MS = 20_000;
async function nativeVoices(): Promise<void> {
  const deadline = performance.now() + VOICES_TIMEOUT_MS;
  while (!canSpeak('en') && performance.now() < deadline) {
    await new Promise((resolve) => window.setTimeout(resolve, 100));
  }
}

const nextPaint = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function useFit(): number {
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const update = (): void => setFit(Math.min(window.innerWidth / FRAME.w, window.innerHeight / FRAME.h));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return fit;
}

function Root({ lang, session }: { readonly lang: Lang; readonly session: Session }) {
  const t = useSyncExternalStore(subscribe, () => clock.t);
  const fit = useFit();
  return (
    <div className="viewport" style={{ transform: `scale(${fit})` }}>
      <Video t={t} lang={lang} session={session} />
    </div>
  );
}

/** ?play runs the video in real time in a normal browser tab, for review (no sound). */
function play(): void {
  const start = performance.now();
  const tick = (now: number): void => {
    setClock(((now - start) / 1000) % DURATION_S);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function start(): Promise<void> {
  Object.defineProperty(window, 'devicePixelRatio', { value: APP_DENSITY });
  const params = new URLSearchParams(window.location.search);
  const lang: Lang = params.get('lang') === 'ru' ? 'ru' : 'en';
  document.documentElement.lang = lang;
  await Promise.all(FONTS.map((font) => document.fonts.load(font, 'Aa Бб 0')));
  const footage = new Map<string, Footage>(await Promise.all(FOOTAGE_IDS.map(async (id) => [id, await loadFootage(id)] as const)));
  const voice: Voice = await loadVoice('/video/media/white.wav');
  await nativeVoices();
  const session = buildSession(lang, footage, voice);
  const root = document.getElementById('root');
  if (!root) throw new Error('#root missing from video/index.html');
  flushSync(() =>
    createRoot(root).render(
      <StrictMode>
        <I18nProvider>
          <Root lang={lang} session={session} />
        </I18nProvider>
      </StrictMode>,
    ),
  );
  window.launchVideo = {
    duration: DURATION_S,
    fps: FPS,
    async seek(t: number): Promise<void> {
      flushSync(() => setClock(t));
      await nextPaint();
    },
  };
  await nextPaint();
  if (params.has('play')) play();
  document.body.dataset.ready = 'true';
}

start().catch((error: unknown) => {
  document.body.dataset.error = error instanceof Error ? error.message : String(error);
  throw error;
});
