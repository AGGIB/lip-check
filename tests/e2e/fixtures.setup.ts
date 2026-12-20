import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as setup } from '@playwright/test';
import { encodeWav } from '../../video/audio/wav';
import { FIXTURE_DIR, FIXTURES, ROOT } from './fixtures';

/** The clip the launch video uses; any frontal GRID clip works. */
const KEPT_CLIP = join(ROOT, 'eval/data/keep/s1_srwv3a.mp4');
const STILL_S = 2;
const SAMPLE_RATE = 48_000;
const FETCH_TIMEOUT_MS = 5 * 60_000;
const FFMPEG_TIMEOUT_MS = 2 * 60_000;

function run(command: string, args: readonly string[], timeout: number): string {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout });
  if (result.error) throw new Error(`${command} could not run: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited with ${result.status}:\n${result.stderr}`);
  return result.stdout;
}

/** Fetches one GRID clip when the kept clips are not on disk (fresh clone). */
function fetchClip(): string {
  const out = run('python3', ['-I', join(ROOT, 'eval/grid/fetch_grid.py'), 's1', '1', join(FIXTURE_DIR, 'grid')], FETCH_TIMEOUT_MS);
  const line = out.trim().split('\n').at(-1) ?? '';
  let clip: unknown;
  try {
    clip = JSON.parse(line);
  } catch {
    throw new Error(`fetch_grid.py printed no clip record:\n${out}`);
  }
  if (typeof clip !== 'object' || clip === null || !('mp4' in clip) || typeof clip.mp4 !== 'string') {
    throw new Error(`fetch_grid.py returned no clip:\n${out}`);
  }
  return clip.mp4;
}

/** Writes under a temporary name first: an interrupted build never leaves a truncated fixture that looks done. */
async function replaceWith(path: string, write: (tmp: string) => Promise<void> | void): Promise<void> {
  const tmp = `${path}.part`;
  try {
    await write(tmp);
    await rename(tmp, path);
  } catch (error: unknown) {
    await rm(tmp, { force: true });
    throw error;
  }
}

/** The first frame held still (calibration needs resting lips), then the sentence, as raw YUV for Chrome. */
async function buildFace(): Promise<void> {
  const source = existsSync(KEPT_CLIP) ? KEPT_CLIP : fetchClip();
  await replaceWith(FIXTURES.face, (tmp) => {
    run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vf', `tpad=start_duration=${STILL_S}:start_mode=clone`,
      '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', tmp], FFMPEG_TIMEOUT_MS);
  });
}

/** 1 s quiet, 0.5 s of a buzzy 150 Hz voice-like tone, 1.5 s quiet. */
async function buildVoice(): Promise<void> {
  const samples = Float32Array.from({ length: SAMPLE_RATE * 3 }, (_, i) => {
    const t = i / SAMPLE_RATE;
    if (t < 1 || t >= 1.5) return 0.0005 * Math.sin(i); // a faint floor, like a real room
    const envelope = Math.min(1, (t - 1) / 0.03, (1.5 - t) / 0.05);
    return envelope * 0.5 * (Math.sin(2 * Math.PI * 150 * t) + 0.4 * Math.sin(2 * Math.PI * 450 * t));
  });
  await replaceWith(FIXTURES.voice, (tmp) => writeFile(tmp, encodeWav(samples, samples, SAMPLE_RATE)));
}

// Runs only before the projects that list `fixtures` as a dependency: the others need no camera file.
setup('fake camera and microphone fixtures', async () => {
  setup.setTimeout(FETCH_TIMEOUT_MS + FFMPEG_TIMEOUT_MS);
  await mkdir(FIXTURE_DIR, { recursive: true });
  if (!existsSync(FIXTURES.face)) await buildFace();
  if (!existsSync(FIXTURES.voice)) await buildVoice();
});
