import type { LipFeatures } from '../lips/types';
import type { CameraFiles } from './cameraFiles';
import type { FaceEngine, Sight } from './faceEngine';
import { unpackPoints } from './packPoints';
import { testPicture } from './testFace';

export const WORKER = {
  /** A worker that has said nothing for this long never will. */
  giveUpMs: 60_000,
} as const;

export interface StartRequest extends CameraFiles {
  readonly kind: 'start';
  readonly loaderUrl: string;
  /** A drawn face the worker has to find before it may look at real ones. */
  readonly face: ImageBitmap;
}

export interface LookRequest {
  readonly kind: 'look';
  readonly picture: ImageBitmap;
  readonly t: number;
}

export type ToWorker = StartRequest | LookRequest;

/** Every `look` gets one `seen` or `bad` with the same `t`. */
export type FromWorker =
  | { readonly kind: 'ready' }
  | { readonly kind: 'failed'; readonly reason: string }
  | { readonly kind: 'seen'; readonly t: number; readonly features: LipFeatures | null; readonly points: Float32Array | null; readonly picture: ImageBitmap }
  | { readonly kind: 'bad'; readonly t: number; readonly reason: string }
  | { readonly kind: 'lost' };

interface Waiting {
  readonly resolve: (seen: Sight) => void;
  readonly reject: (error: Error) => void;
}

function runningEngine(worker: Worker): FaceEngine {
  const waiting = new Map<number, Waiting>();
  let lost = false;
  let closed = false;

  const take = (t: number): Waiting | undefined => {
    const asked = waiting.get(t);
    waiting.delete(t);
    return asked;
  };
  const giveUp = (reason: string): void => {
    waiting.forEach(({ reject }) => reject(new Error(reason)));
    waiting.clear();
  };

  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.kind === 'lost') lost = true;
    if (data.kind === 'bad') take(data.t)?.reject(new Error(data.reason));
    if (data.kind !== 'seen') return;
    const { features, points, picture } = data;
    const { width, height } = picture;
    const asked = take(data.t);
    if (!asked) return picture.close();
    asked.resolve({ features, points: points && unpackPoints(points), picture: { source: picture, width, height, close: () => picture.close() } });
  };
  worker.onerror = ({ message }) => giveUp(`the face worker broke: ${message}`);

  const look = async (video: HTMLVideoElement, t: number): Promise<Sight> => {
    // Not a VideoFrame: on some iPhones it ignores how the camera is turned. This is what a canvas would show.
    const picture = await createImageBitmap(video);
    if (closed) {
      picture.close();
      throw new Error('the face worker was closed');
    }
    return new Promise((resolve, reject) => {
      waiting.set(t, { resolve, reject });
      worker.postMessage({ kind: 'look', picture, t } satisfies LookRequest, [picture]);
    });
  };

  const close = (): void => {
    closed = true;
    worker.terminate();
    giveUp('the face worker was closed');
  };

  return { look, lost: () => lost, close };
}

/**
 * Face tracking in a worker. On a weak phone it takes 35 to 55 ms per picture, and the page would stand still meanwhile.
 * Its start is worse: an iPhone compiles dozens of GPU programs for about five seconds the first time.
 * Rejects where a worker cannot do it: iOS 16 has no WebGL there, and elsewhere its graphics may turn out to be blind.
 */
export function openWorkerEngine(makeWorker: () => Worker, files: CameraFiles): Promise<FaceEngine> {
  return new Promise((resolve, reject) => {
    const worker = makeWorker();
    const refuse = (reason: string): void => {
      clearTimeout(timer);
      worker.terminate();
      reject(new Error(reason));
    };
    const timer = setTimeout(() => refuse('the face worker did not start in time'), WORKER.giveUpMs);
    worker.onerror = ({ message }) => refuse(`the face worker did not start: ${message}`);
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.kind === 'failed') refuse(data.reason);
      if (data.kind !== 'ready') return;
      clearTimeout(timer);
      resolve(runningEngine(worker));
    };
    const loaderUrl = new URL(`${import.meta.env.BASE_URL}mediapipe/wasm/vision_wasm_internal.js`, globalThis.location?.href ?? 'http://localhost').href;
    testPicture().then(
      (face) => worker.postMessage({ kind: 'start', ...files, loaderUrl, face } satisfies StartRequest, [face]),
      (error: unknown) => refuse(String(error)),
    );
  });
}

interface FaceWorker {
  /** Starts the worker while the learner reads the first screen. Once per visit: later the camera decides. */
  readonly warmUp: (files: CameraFiles) => void;
  /** The engine that was started early, or a new one when that has been used up. Whoever takes it closes it. */
  readonly take: (files: CameraFiles) => Promise<FaceEngine>;
}

export function createFaceWorker(makeWorker: () => Worker): FaceWorker {
  let early: Promise<FaceEngine> | null = null;
  let started = false;

  const open = (files: CameraFiles): Promise<FaceEngine> => {
    started = true;
    return openWorkerEngine(makeWorker, files);
  };
  const warmUp = (files: CameraFiles): void => {
    if (started) return;
    early = open(files);
    early.catch(() => undefined); // whoever takes it hears of it
  };
  const take = (files: CameraFiles): Promise<FaceEngine> => {
    const engine = early ?? open(files);
    early = null;
    return engine;
  };
  return { warmUp, take };
}

// Classic, as MediaPipe loads its engine with importScripts, which module workers refuse. Only the build turns the worker and
// its imports into one script, so the worker runs after `vite build` and `vite preview`: under the dev server it cannot read
// its imports, fails to start, and the page looks for itself.
export const faceWorker = createFaceWorker(() => new Worker(new URL('./faceEngine.worker.ts', import.meta.url)));
