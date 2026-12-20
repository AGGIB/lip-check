import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { chromium, type Page } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';
import type { EvalClip } from '../src/eval/evalMain';
import { packFeatures, RAW_FIELDS } from './grid/featureCodec';
import { GRID_SOURCE, type GridClip, type GridSpeakerFile } from './grid/dataset';

/**
 * Builds the training set: for each GRID speaker, fetches a few clips (eval/grid/fetch_grid.py), runs the app's own
 * tracking pipeline on every frame in headless Chrome (eval.html), stores the raw lip features in
 * eval/data/grid/<speaker>.json and deletes the video. Disk use stays at one speaker's clips.
 *
 *   node scripts/run-ts.mjs eval/extract.ts --speakers s1,s2 --count 40 [--keep s1/bbaf2n,...]
 *
 * Kept clips are copied to eval/data/keep/ with their landmarks (used by the launch video).
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, 'eval/data/grid');
const KEEP_DIR = join(ROOT, 'eval/data/keep');
const WORK_DIR = join(ROOT, 'eval/data/work');
const FPS = 25;

interface FetchedClip {
  readonly id: string;
  readonly mp4: string;
  readonly align: string;
}

interface Options {
  readonly speakers: readonly string[];
  readonly count: number;
  readonly keep: ReadonlySet<string>;
}

function parseOptions(args: readonly string[]): Options {
  const value = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const speakers = (value('--speakers') ?? '').split(',').filter(Boolean);
  if (speakers.length === 0) throw new Error('pass --speakers s1,s2,...');
  const count = Number(value('--count') ?? '40');
  if (!Number.isInteger(count) || count < 1) throw new Error('--count must be a positive integer');
  return { speakers, count, keep: new Set((value('--keep') ?? '').split(',').filter(Boolean)) };
}

async function* fetchClips(speaker: string, count: number, dir: string): AsyncGenerator<FetchedClip> {
  const child = spawn('python3', ['-I', join(ROOT, 'eval/grid/fetch_grid.py'), speaker, String(count), dir], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const exited = new Promise<number | null>((done) => child.on('close', done));
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      if (line.trim()) yield parseClip(line, speaker);
    }
    const code = await exited;
    if (code !== 0) throw new Error(`fetch_grid.py exited with ${code} for ${speaker}`);
  } finally {
    // The consumer stopped early (an extraction failed): stop downloading into a folder that is being deleted.
    if (child.exitCode === null) child.kill();
  }
}

function parseClip(line: string, speaker: string): FetchedClip {
  try {
    return JSON.parse(line) as FetchedClip;
  } catch {
    throw new Error(`fetch_grid.py printed a line that is not a clip record for ${speaker}: ${line.slice(0, 200)}`);
  }
}

/** Written under a temporary name first: a crash never leaves a truncated file that a rerun would trust. */
async function writeAtomic(path: string, data: string): Promise<void> {
  await writeFile(`${path}.tmp`, data);
  await rename(`${path}.tmp`, path);
}

async function extractClip(page: Page, mp4: string, withPoints: boolean): Promise<EvalClip> {
  const base64 = (await readFile(mp4)).toString('base64');
  return page.evaluate(
    async ({ base64, fps, withPoints }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
      try {
        if (!window.lipEval) throw new Error('eval page did not load');
        return await window.lipEval.extract(url, fps, withPoints);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    { base64, fps: FPS, withPoints },
  );
}

async function processSpeaker(page: Page, speaker: string, options: Options): Promise<void> {
  const out = join(DATA_DIR, `${speaker}.json`);
  if (existsSync(out)) {
    console.log(`${speaker}: already extracted, skipping`);
    return;
  }
  const work = join(WORK_DIR, speaker);
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  const clips: GridClip[] = [];
  const started = Date.now();
  try {
    for await (const fetched of fetchClips(speaker, options.count, work)) {
      const keep = options.keep.has(`${speaker}/${fetched.id}`);
      const clip = await extractClip(page, fetched.mp4, keep);
      const faces = clip.frames.filter((f) => f.features !== null).length;
      clips.push({
        id: fetched.id,
        width: clip.width,
        height: clip.height,
        align: fetched.align,
        frames: clip.frames.map((f) => (f.features ? packFeatures(f.features) : null)),
      });
      if (keep) {
        await mkdir(KEEP_DIR, { recursive: true });
        await copyFile(fetched.mp4, join(KEEP_DIR, `${speaker}_${fetched.id}.mp4`));
        await writeAtomic(join(KEEP_DIR, `${speaker}_${fetched.id}.json`), JSON.stringify({ ...clip, align: fetched.align }));
      }
      await rm(fetched.mp4, { force: true });
      console.log(`${speaker}/${fetched.id}: ${faces}/${clip.frames.length} frames with a face`);
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  const file: GridSpeakerFile = { source: GRID_SOURCE, speaker, fps: FPS, fields: RAW_FIELDS, clips };
  await mkdir(DATA_DIR, { recursive: true });
  await writeAtomic(out, JSON.stringify(file));
  console.log(`${speaker}: ${clips.length} clips in ${Math.round((Date.now() - started) / 1000)} s → ${out}`);
}

async function openEvalPage(server: ViteDevServer): Promise<{ page: Page; close: () => Promise<void> }> {
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error('dev server has no local URL');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(`eval page error: ${e.message}`));
    page.on('console', (m) => {
      // MediaPipe prints its own INFO lines to console.error; only real errors are interesting here.
      if (m.type() === 'error' && !m.text().startsWith('INFO:')) console.error(`eval page: ${m.text()}`);
    });
    await page.goto(new URL('eval.html', url).href);
    await page.waitForFunction(() => window.lipEval !== undefined);
    return { page, close: () => browser.close() };
  } catch (error: unknown) {
    await browser.close();
    throw error;
  }
}

export async function main(args: readonly string[]): Promise<void> {
  const options = parseOptions(args);
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199, strictPort: false, forwardConsole: false } });
  try {
    await server.listen();
    const { page, close } = await openEvalPage(server);
    try {
      for (const speaker of options.speakers) await processSpeaker(page, speaker, options);
    } finally {
      await close();
    }
  } finally {
    await server.close();
  }
}
