import { spawn } from 'node:child_process';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { FPS } from './story/cues';

/**
 * Develops the 3D reel: a headless Chrome draws every picture on the graphics card, ffmpeg makes the film of them.
 *
 *   node scripts/run-ts.mjs video/reel/render.ts --out video/out/oki-reel-ru.mp4 --samples 44 --sound video/out/reel-sound.wav
 *   node scripts/run-ts.mjs video/reel/render.ts --out look.mp4 --samples 8 --from 7 --to 12.5
 *   node scripts/run-ts.mjs video/reel/render.ts --query "scene=film" --still 0,2.7,12 --out look.png
 *
 * The pictures of the phone's screen come first, out of the recorded game:
 *   ffmpeg -t 2.9 -i video/out/oki-run-demo.mp4 -vf scale=640:-2 -q:v 3 video/out/reel-footage/%03d.jpg
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 5198;
const KNOWN = ['--query', '--still', '--samples', '--out', '--from', '--to', '--sound', '--crf'] as const;
const CAPTURE = { timeoutMs: 60_000, attempts: 3 } as const;

function flags(args: readonly string[]): ReadonlyMap<string, string> {
  const pairs = Array.from({ length: Math.ceil(args.length / 2) }, (_, i) => [args[2 * i]!, args[2 * i + 1]] as const);
  for (const [flag, value] of pairs) if (!(KNOWN as readonly string[]).includes(flag) || value === undefined) throw new Error(`cannot read ${flag} ${value ?? ''}; expected ${KNOWN.join(', ')}`);
  return new Map(pairs as readonly (readonly [string, string])[]);
}

function numberOf(given: ReadonlyMap<string, string>, flag: (typeof KNOWN)[number], otherwise: number, least = 0): number {
  const value = Number(given.get(flag) ?? otherwise);
  if (!Number.isFinite(value) || value < least) throw new Error(`${flag} must be a number from ${least} on, not ${given.get(flag)}`);
  return value;
}

type Complaints = () => void;

/** Listens to the page as long as it lives. The returned check throws what the page has complained about so far. */
function complaintsOf(page: Page): Complaints {
  const heard: string[] = [];
  page.on('pageerror', (e) => heard.push(e.message));
  page.on('console', (m) => {
    // three.js tells of a lost graphics card in a plain log line, and then draws nothing any more.
    if (m.type() === 'error' || m.text().includes('Context Lost') || (m.type() === 'warning' && m.text().includes('THREE'))) heard.push(m.text());
  });
  return () => {
    if (heard.length > 0) throw new Error(heard.slice(0, 4).join('\n').slice(0, 3000));
  };
}

async function openFilm(page: Page, url: string, check: Complaints): Promise<void> {
  await page.goto(url);
  await page.waitForFunction(() => document.body.dataset['ready'] || document.body.dataset['error'], null, { timeout: 180_000 });
  const failed = await page.evaluate(() => document.body.dataset['error']);
  if (failed) throw new Error(failed);
  check();
  await page.setViewportSize(await page.evaluate(() => ({ width: window.film!.width, height: window.film!.height })));
}

/** Draws one moment and takes its picture. A capture can stall under load: it is asked again. */
async function capture(page: Page, t: number, samples: number): Promise<Buffer> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await page.evaluate(async ([time, count]) => window.film!.draw(time!, count!), [t, samples] as const);
      return await page.screenshot({ type: 'png', timeout: CAPTURE.timeoutMs });
    } catch (error: unknown) {
      if (attempt >= CAPTURE.attempts) throw error;
      console.warn(`${t.toFixed(3)} s: picture failed (${attempt}), again: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
    }
  }
}

interface Cut {
  readonly out: string;
  readonly from: number;
  readonly to: number;
  readonly samples: number;
  readonly crf: number;
  readonly sound: string | null;
}

async function filmTo({ out, from, to, samples, crf, sound }: Cut, page: Page, check: Complaints): Promise<void> {
  if (to <= from) throw new Error(`nothing to film from ${from} s to ${to} s`);
  if (sound) await stat(sound);
  // Under another name until it is whole: a render that was stopped never looks finished.
  const part = out.replace(/\.mp4$/, '.part.mp4');
  const pictures = ['-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-'];
  const track = sound ? ['-ss', from.toFixed(3), '-i', sound, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '256k'] : [];
  const video = ['-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709'];
  const encoder = spawn('ffmpeg', ['-y', '-v', 'error', ...pictures, ...track, ...video, '-t', (to - from).toFixed(3), '-movflags', '+faststart', part], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise<void>((ok, fail) => {
    encoder.on('error', fail);
    encoder.stdin.on('error', fail);
    encoder.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited with ${code}`))));
  });
  const stopped = done.then(() => Promise.reject(new Error('ffmpeg stopped before the last picture')));
  stopped.catch(() => undefined);
  const [first, last, started] = [Math.round(from * FPS), Math.round(to * FPS), Date.now()];
  try {
    for (let frame = first; frame < last; frame += 1) {
      const png = await capture(page, frame / FPS, samples);
      check();
      const written = new Promise<void>((ok) => (encoder.stdin.write(png) ? ok() : encoder.stdin.once('drain', () => ok())));
      await Promise.race([written, stopped]);
      if ((frame - first) % FPS === 0) console.log(`${(frame / FPS).toFixed(1)} s of the film, ${Math.round((Date.now() - started) / 1000)} s of work`);
    }
    encoder.stdin.end();
    await done;
  } catch (error: unknown) {
    encoder.kill('SIGKILL');
    await rm(part, { force: true });
    throw error;
  }
  await rename(part, out);
  console.log(`${out} in ${Math.round((Date.now() - started) / 1000)} s`);
}

export async function main(args: readonly string[]): Promise<void> {
  const given = flags(args);
  const samples = Math.round(numberOf(given, '--samples', 44, 1));
  const queries = (given.get('--query') ?? 'scene=film').split('|');
  const out = resolve(given.get('--out') ?? join(ROOT, 'video/out/oki-reel.mp4'));
  const moving = out.endsWith('.mp4');
  await mkdir(dirname(out), { recursive: true });
  // Nothing is watched: an edit must not reload the page in the middle of a film.
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: PORT, strictPort: false, hmr: false, watch: null } });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-audio-output'] });
  try {
    let n = 0;
    for (const query of queries) {
      const page = await browser.newPage({ deviceScaleFactor: 1 });
      const check = complaintsOf(page);
      await openFilm(page, new URL(`video/reel/index.html?${query}`, server.resolvedUrls!.local[0]!).href, check);
      if (moving) {
        const whole = await page.evaluate(() => window.film!.duration);
        const cut = { from: numberOf(given, '--from', 0), to: numberOf(given, '--to', whole), crf: numberOf(given, '--crf', 17) };
        await filmTo({ ...cut, out, samples, sound: given.has('--sound') ? resolve(given.get('--sound')!) : null }, page, check);
      } else {
        const times = (given.get('--still') ?? '0').split(',').map(Number);
        for (const t of times) {
          const started = Date.now();
          const shot = await capture(page, t, samples);
          check();
          const path = queries.length * times.length > 1 ? out.replace(/(\.\w+)$/, `-${n}$1`) : out;
          await writeFile(path, shot);
          console.log(`${path} ${Date.now() - started} ms`);
          n += 1;
        }
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
