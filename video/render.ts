import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Writable } from 'node:stream';
import { chromium, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import { DURATION_S, FPS } from './timeline';

/**
 * Renders the launch video: a headless Chrome steps the page (video/index.html) frame by frame with seek(t), each
 * frame is screenshotted and piped to ffmpeg, and the synthesized soundtrack (video/out/music.wav) is muxed in.
 *
 *   node scripts/run-ts.mjs video/audio/music.ts          # soundtrack first
 *   node scripts/run-ts.mjs video/render.ts --lang en     # → video/out/lip-check-launch-en.mp4
 *   node scripts/run-ts.mjs video/render.ts --lang ru --still 1,2.2,9,16   # PNG stills for review
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'video', 'out');
const MUSIC = join(OUT_DIR, 'music.wav');
const SIZE = { width: 1920, height: 1080 } as const;
const PORT = 5198;
const JPEG_QUALITY = 92;
/** x264 quality. 20 keeps type and UI crisp; the halftone shots, where every dot changes at once, stay affordable. */
const VIDEO_CRF = 20;

type Lang = 'en' | 'ru';

interface Options {
  readonly lang: Lang;
  readonly stills: readonly number[] | null;
  readonly from: number;
  readonly to: number;
}

const FLAGS: readonly string[] = ['--lang', '--still', '--from', '--to'];

/** `--flag value` pairs only: an unknown or valueless flag stops the run instead of rendering the wrong thing. */
function readFlags(args: readonly string[]): ReadonlyMap<string, string> {
  const pairs = Array.from({ length: Math.ceil(args.length / 2) }, (_, i) => [args[2 * i], args[2 * i + 1]] as const);
  for (const [flag, value] of pairs) {
    if (flag === undefined || !FLAGS.includes(flag)) throw new Error(`unknown option ${flag}; expected ${FLAGS.join(', ')}`);
    if (value === undefined || value === '' || value.startsWith('--')) throw new Error(`${flag} needs a value`);
  }
  return new Map(pairs as ReadonlyArray<readonly [string, string]>);
}

function parseOptions(args: readonly string[]): Options {
  const flags = readFlags(args);
  const value = (flag: string): string | undefined => flags.get(flag);
  const lang = value('--lang') ?? 'en';
  if (lang !== 'en' && lang !== 'ru') throw new Error(`--lang must be en or ru, got ${lang}`);
  const stillArg = value('--still');
  const stills = stillArg === undefined ? null : stillArg.split(',').map((x) => (x.trim() === '' ? Number.NaN : Number(x)));
  if (stills?.some((t) => !Number.isFinite(t) || t < 0 || t > DURATION_S)) throw new Error(`--still times must be within 0–${DURATION_S} s`);
  const from = Number(value('--from') ?? 0);
  const to = Number(value('--to') ?? DURATION_S);
  if (!(from >= 0 && to <= DURATION_S && from < to)) throw new Error(`--from/--to must satisfy 0 ≤ from < to ≤ ${DURATION_S}`);
  return { lang, stills, from, to };
}

async function openVideoPage(server: ViteDevServer, lang: Lang): Promise<{ page: Page; close: () => Promise<void> }> {
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('dev server has no local URL');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    // Reduced motion: the app's own looping drawings stand still, so a frame depends on nothing but its time.
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
    });
    await page.goto(new URL(`video/index.html?lang=${lang}`, url).href);
    await page.waitForFunction(() => document.body.dataset.ready === 'true' || document.body.dataset.error !== undefined, null, { timeout: 60_000 });
    const failed = await page.evaluate(() => document.body.dataset.error);
    if (failed || errors.length > 0) throw new Error(`video page failed: ${failed ?? errors.join('; ')}`);
    return { page, close: () => browser.close() };
  } catch (error: unknown) {
    await browser.close();
    throw error;
  }
}

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function seek(page: Page, t: number): Promise<void> {
  const seeking = page.evaluate(async (time) => {
    const api = window.launchVideo;
    if (!api) throw new Error('launchVideo API missing');
    await api.seek(time);
  }, t);
  // seek() waits for two animation frames; a throttled tab could hold it forever, so let capture() retry instead.
  await withTimeout(seeking, CAPTURE.timeoutMs, `seek to ${t.toFixed(3)} s`);
}

type Encoder = ChildProcessByStdio<Writable, null, null>;

const CAPTURE = { timeoutMs: 15_000, attempts: 3 } as const;

/** Seeks and screenshots one frame. Headless Chrome occasionally stalls a capture under load: seek again and retry. */
async function capture(page: Page, t: number, type: 'jpeg' | 'png'): Promise<Buffer> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await seek(page, t);
      return await page.screenshot(type === 'jpeg' ? { type, quality: JPEG_QUALITY, timeout: CAPTURE.timeoutMs } : { type, timeout: CAPTURE.timeoutMs });
    } catch (error: unknown) {
      if (attempt >= CAPTURE.attempts) throw error;
      console.warn(`frame at ${t.toFixed(3)} s: capture failed (attempt ${attempt}), retrying: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
    }
  }
}

async function renderStills(page: Page, lang: Lang, times: readonly number[]): Promise<void> {
  const dir = join(OUT_DIR, 'stills');
  await mkdir(dir, { recursive: true });
  for (const t of times) {
    const path = join(dir, `${lang}-${t.toFixed(2).padStart(5, '0')}.png`);
    await writeFile(path, await capture(page, t, 'png'));
    console.log(`still ${path}`);
  }
}

function startEncoder(out: string, audioOffset: number, tail: number): Encoder {
  const args = [
    '-y',
    '-v',
    'error',
    '-f',
    'image2pipe',
    '-framerate',
    String(FPS),
    '-c:v',
    'mjpeg',
    '-i',
    '-',
    '-ss',
    audioOffset.toFixed(3),
    '-i',
    MUSIC,
    '-filter:v',
    `tpad=stop_mode=clone:stop_duration=${tail.toFixed(3)}`,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    String(VIDEO_CRF),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-shortest',
    '-movflags',
    '+faststart',
    out,
  ];
  return spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
}

function write(encoder: Encoder, chunk: Buffer): Promise<void> {
  return new Promise((resolveWrite, reject) => {
    const ok = encoder.stdin.write(chunk, (error) => (error ? reject(error) : undefined));
    if (ok) resolveWrite();
    else encoder.stdin.once('drain', () => resolveWrite());
  });
}

function encoderDone(encoder: Encoder): Promise<void> {
  const done = new Promise<void>((resolveRun, reject) => {
    encoder.on('error', reject);
    encoder.stdin.on('error', reject);
    encoder.on('close', (code) => (code === 0 ? resolveRun() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
  done.catch(() => undefined); // awaited by the caller; this only keeps an early ffmpeg exit from going unhandled
  return done;
}

/** Streams the frames into ffmpeg. Throws if ffmpeg stops early or a frame cannot be captured. */
async function encodeFrames(page: Page, encoder: Encoder, lang: Lang, from: number, to: number): Promise<void> {
  const finished = encoderDone(encoder);
  const stoppedEarly = finished.then(() => Promise.reject(new Error('ffmpeg stopped before the last frame')));
  stoppedEarly.catch(() => undefined);
  const first = Math.round(from * FPS);
  const last = Math.round(to * FPS);
  const started = Date.now();
  for (let frame = first; frame < last; frame += 1) {
    const jpeg = await capture(page, frame / FPS, 'jpeg');
    await Promise.race([write(encoder, jpeg), stoppedEarly]);
    if ((frame - first) % (FPS * 5) === 0) console.log(`${lang}: ${(frame / FPS).toFixed(1)} s (${Math.round((Date.now() - started) / 1000)} s elapsed)`);
  }
  encoder.stdin.end();
  await finished;
}

async function renderVideo(page: Page, lang: Lang, from: number, to: number): Promise<void> {
  await stat(MUSIC).catch(() => {
    throw new Error(`missing ${MUSIC}: run node scripts/run-ts.mjs video/audio/music.ts first`);
  });
  const whole = from === 0 && to === DURATION_S;
  const out = join(OUT_DIR, whole ? `lip-check-launch-${lang}.mp4` : `lip-check-launch-${lang}-${from}-${to}.mp4`);
  // Encoded under a temporary name: an interrupted render never leaves a short video that looks finished.
  const part = out.replace(/\.mp4$/, '.part.mp4');
  // The soundtrack rings out 1.5 s past the last cut; the end card holds for it.
  const tail = to === DURATION_S ? 1.5 : 0;
  const started = Date.now();
  const encoder = startEncoder(part, from, tail);
  try {
    await encodeFrames(page, encoder, lang, from, to);
  } catch (error: unknown) {
    encoder.kill('SIGKILL');
    await rm(part, { force: true });
    throw error;
  }
  await rename(part, out);
  console.log(`${lang}: wrote ${out} in ${Math.round((Date.now() - started) / 1000)} s`);
}

export async function main(args: readonly string[]): Promise<void> {
  const options = parseOptions(args);
  await mkdir(OUT_DIR, { recursive: true });
  // No file watching: an edit in src/ must not reload the page in the middle of a render.
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: PORT, strictPort: false, forwardConsole: false, hmr: false, watch: null } });
  try {
    await server.listen();
    const { page, close } = await openVideoPage(server, options.lang);
    try {
      if (options.stills) await renderStills(page, options.lang, options.stills);
      else await renderVideo(page, options.lang, options.from, options.to);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
}
