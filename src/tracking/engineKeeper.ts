import { reportError } from '../app/reportError';
import type { CameraFiles } from './cameraFiles';
import type { FaceEngine } from './faceEngine';
import type { Delegate } from './landmarkerOptions';

export const ENGINE = {
  /** Restarts in a row the app makes on its own. Then the learner is asked first, so a phone that cannot cope never loops. */
  maxRestarts: 3,
  /** An engine that ran this long was fine: what ended it was a locked phone, not a bad GPU. */
  calmMs: 30_000,
  /** How long the open camera waits for the worker before it starts without the GPU. */
  patienceMs: 4000,
} as const;

/** Where the engine can work, best first: the page never stands still, it does while the GPU looks, or it does for longer. */
const PLACES = ['worker', 'page', 'processor'] as const;

interface Makers {
  readonly load: () => Promise<CameraFiles>;
  readonly worker: (files: CameraFiles) => Promise<FaceEngine>;
  readonly page: (files: CameraFiles, delegate: Delegate) => Promise<FaceEngine>;
}

interface EngineKeeper {
  /** The app's single engine, reused across screens. Never one that has already lost its graphics. */
  readonly get: () => Promise<FaceEngine>;
  /** Drops an engine that broke while running, so `get` makes a new one. False when the learner should be asked first. */
  readonly replaceBroken: () => boolean;
}

interface Held {
  readonly engine: FaceEngine;
  /** Works without the GPU only because the worker was late. It serves one round: the next asks the worker again. */
  readonly stopgap: boolean;
}

/** Null when it takes longer than a learner should wait. It then goes on in the background. */
async function soon(coming: Promise<FaceEngine>): Promise<FaceEngine | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ENGINE.patienceMs)));
  try {
    return await Promise.race([coming, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

export function createEngineKeeper({ load, worker, page }: Makers, now: () => number = () => performance.now()): EngineKeeper {
  /** The best place that works on this phone, as far as we know. */
  let at = 0;
  /** The worker's engine while it is still getting ready. */
  let coming: Promise<FaceEngine> | null = null;
  let starting: Promise<Held> | null = null;
  let held: Held | null = null;
  let restarts = 0;
  let lastRestart = -Infinity;

  /** Gives up the worker that is still getting ready. It closes once it is: else it keeps its graphics and its model for the visit. */
  const forget = (): void => {
    void coming?.then((engine) => engine.close(), () => undefined); // if it fails instead, nobody is waiting to hear it
    coming = null;
  };

  const fromWorker = async (files: CameraFiles): Promise<Held> => {
    let engine = await soon((coming ??= worker(files)));
    if (engine?.lost()) {
      engine.close(); // the phone was locked on the first screen
      engine = await soon((coming = worker(files)));
    }
    if (!engine) return { engine: await page(files, 'CPU'), stopgap: true };
    coming = null;
    return { engine, stopgap: false };
  };

  const open = async (place: (typeof PLACES)[number], files: CameraFiles): Promise<Held> => {
    if (place === 'worker') return fromWorker(files);
    return { engine: await page(files, place === 'page' ? 'GPU' : 'CPU'), stopgap: false };
  };

  const start = async (): Promise<Held> => {
    const files = await load();
    let failure: unknown;
    for (const place of PLACES.slice(at)) {
      try {
        const next = await open(place, files);
        at = PLACES.indexOf(place);
        if (at > 0) forget(); // the worker is out, also when the stopgap failed while it was late
        return next;
      } catch (error: unknown) {
        reportError(`starting face tracking (${place})`, error);
        failure = error;
      }
    }
    forget(); // nothing works right now, so nothing is ruled out: without a network, for one, everything fails
    throw failure;
  };

  const drop = (): void => {
    try {
      held?.engine.close();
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
    // Losing the graphics is what a locked phone does. Failing with them in place, or losing them again at once, is a bad place.
    const bad = !held?.engine.lost() || restarts > 1;
    if (bad && !held?.stopgap) at = Math.min(at + 1, PLACES.length - 1);
    drop();
    return restarts <= ENGINE.maxRestarts;
  };

  return { get, replaceBroken };
}
