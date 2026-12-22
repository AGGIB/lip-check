import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Delegate } from './landmarkerOptions';

export const ENGINE = {
  /** Restarts in a row the app makes on its own. Then the learner is asked first, so a phone that cannot cope never loops. */
  maxRestarts: 3,
  /** An engine that ran this long was fine: what ended it was a locked phone, not a bad GPU. */
  calmMs: 30_000,
} as const;

export interface FaceEngine {
  readonly landmarker: FaceLandmarker;
  /** The phone has taken the graphics away (iOS does it to pages in the background): every later answer would be empty. */
  readonly lost: () => boolean;
}

interface EngineKeeper {
  /** The app's single engine, reused across screens. Never one that has already lost its graphics. */
  readonly get: () => Promise<FaceEngine>;
  /** Drops an engine that broke while running, so `get` makes a new one. False when the learner should be asked first. */
  readonly replaceBroken: () => boolean;
}

interface Held {
  readonly engine: FaceEngine;
  /** Works without the GPU only because the GPU was late. It serves one round: the next asks the GPU again. */
  readonly stopgap: boolean;
}

export function createEngineKeeper(
  create: (delegate: Delegate) => Promise<FaceEngine>,
  gpuReady: () => Promise<boolean>,
  now: () => number = () => performance.now(),
): EngineKeeper {
  let delegate: Delegate = 'GPU';
  let starting: Promise<Held> | null = null;
  let held: Held | null = null;
  let restarts = 0;
  let lastRestart = -Infinity;

  const start = async (): Promise<Held> => {
    if (delegate === 'CPU') return { engine: await create('CPU'), stopgap: false };
    if (!(await gpuReady())) return { engine: await create('CPU'), stopgap: true };
    // WebGL can be unavailable (some Android WebViews, headless): the CPU path is slower but works.
    return { engine: await create('GPU').catch(() => create('CPU')), stopgap: false };
  };

  const drop = (): void => {
    try {
      held?.engine.landmarker.close();
    } catch {
      // a broken engine may fail to close too, and it is thrown away anyway
    }
    held = null;
    starting = null;
  };

  const get = async (): Promise<FaceEngine> => {
    if (held?.stopgap || held?.engine.lost()) drop();
    starting ??= start().then(
      (next) => (held = next),
      (error: unknown) => {
        starting = null; // allow a retry after a transient failure
        throw error;
      },
    );
    return (await starting).engine;
  };

  const replaceBroken = (): boolean => {
    const calm = now() - lastRestart > ENGINE.calmMs;
    restarts = calm ? 1 : restarts + 1;
    lastRestart = now();
    // Losing the graphics is what a locked phone does. Failing with them in place, or losing them again at once, is a bad GPU.
    if (!held?.engine.lost() || restarts > 1) delegate = 'CPU';
    drop();
    return restarts <= ENGINE.maxRestarts;
  };

  return { get, replaceBroken };
}
