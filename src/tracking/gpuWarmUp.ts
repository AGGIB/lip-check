import type { CameraFiles } from './cameraFiles';

export const WARM_UP = {
  /** How long the open camera waits for the GPU before it starts without it. */
  patienceMs: 4000,
  /** A worker that has said nothing for this long never will. */
  giveUpMs: 60_000,
} as const;

export interface WarmUpRequest extends CameraFiles {
  readonly loaderUrl: string;
}

interface GpuWarmUp {
  /** Starts the warm-up, or joins the running one. Never rejects: without it the camera only starts slower. */
  readonly start: (files: CameraFiles) => Promise<void>;
  /** The same, but false when it takes longer than a learner should wait. It then goes on in the background. */
  readonly readySoon: (files: CameraFiles) => Promise<boolean>;
}

/**
 * The first time a phone runs face tracking it has to compile dozens of GPU programs. On an iPhone that froze the page
 * for about five seconds, right after the camera opened. A worker does it instead, while the learner reads the first
 * screen; the browser keeps the compiled programs, so the page itself then starts at once.
 */
export function createGpuWarmUp(makeWorker: () => Worker): GpuWarmUp {
  let warming: Promise<void> | null = null;

  const run = (files: CameraFiles): Promise<void> =>
    new Promise((resolve) => {
      try {
        const worker = makeWorker();
        const finish = (): void => {
          clearTimeout(timer);
          worker.terminate();
          resolve();
        };
        const timer = setTimeout(finish, WARM_UP.giveUpMs);
        worker.onmessage = finish;
        worker.onerror = finish;
        const loaderUrl = new URL(`${import.meta.env.BASE_URL}mediapipe/wasm/vision_wasm_internal.js`, globalThis.location?.href ?? 'http://localhost').href;
        worker.postMessage({ ...files, loaderUrl } satisfies WarmUpRequest);
      } catch {
        resolve(); // no workers here: the camera screen does the work itself
      }
    });

  const start = (files: CameraFiles): Promise<void> => (warming ??= run(files));

  const readySoon = async (files: CameraFiles): Promise<boolean> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), WARM_UP.patienceMs)));
    const ready = await Promise.race([start(files).then(() => true), tooLong]);
    clearTimeout(timer);
    return ready;
  };

  return { start, readySoon };
}

export const gpuWarmUp = createGpuWarmUp(() => new Worker(new URL('./gpuWarmUp.worker.ts', import.meta.url)));
