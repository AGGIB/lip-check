import { clipFileName, pickClipFormat } from './clipFormat';
import { CLIP, clipDuration, clipScenes } from './clipTimeline';
import { drawClipFrame, type ClipContent } from './drawClip';

const BITRATE = 5_000_000;
const CHUNK_MS = 250;
const FONTS = ['800 100px "Unbounded Variable"', '700 100px "Unbounded Variable"', '600 40px "Onest Variable"', '700 40px "Onest Variable"'];

/** Calls `draw` with the elapsed time on every animation frame until `duration` ms have passed. Rejects when aborted. */
function playTimeline(duration: number, signal: AbortSignal, draw: (t: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const tick = (): void => {
      const t = Math.min(performance.now() - start, duration);
      try {
        signal.throwIfAborted();
        draw(t);
      } catch (error: unknown) {
        reject(error);
        return;
      }
      if (t >= duration) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function recordedChunks(recorder: MediaRecorder): { readonly chunks: Blob[]; readonly stopped: Promise<void> } {
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.addEventListener('stop', () => resolve(), { once: true });
    recorder.addEventListener('error', () => reject(new Error('MediaRecorder failed')), { once: true });
  });
  return { chunks, stopped };
}

/**
 * Renders the 9:16 share clip on the device (no upload): plays the timeline on a canvas in real time and records it.
 * Throws when the browser cannot record video; the caller shows a plain message and keeps the challenge link.
 * Abort it when the report closes: its close-ups are freed then and cannot be drawn any more.
 */
export async function renderShareClip(content: ClipContent, signal: AbortSignal, onProgress?: (share: number) => void): Promise<File> {
  if (typeof MediaRecorder === 'undefined') throw new Error('MediaRecorder is not available');
  const format = pickClipFormat((mime) => MediaRecorder.isTypeSupported(mime));
  if (!format) throw new Error('no recordable video format');
  await Promise.all(FONTS.map((f) => document.fonts.load(f)));
  signal.throwIfAborted();

  const canvas = document.createElement('canvas');
  canvas.width = CLIP.width;
  canvas.height = CLIP.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');

  const scenes = clipScenes(content.words.length);
  const duration = clipDuration(scenes);
  const stream = canvas.captureStream(CLIP.fps);
  const recorder = new MediaRecorder(stream, { mimeType: format.mimeType, videoBitsPerSecond: BITRATE });
  const { chunks, stopped } = recordedChunks(recorder);

  try {
    drawClipFrame(ctx, content, scenes, 0);
    recorder.start(CHUNK_MS);
    await playTimeline(duration, signal, (t) => {
      drawClipFrame(ctx, content, scenes, t);
      onProgress?.(t / duration);
    });
    recorder.stop();
    await stopped;
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
  return new File(chunks, clipFileName(content.card.score, format.extension), { type: format.type });
}
