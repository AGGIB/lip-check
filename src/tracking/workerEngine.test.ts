import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraFiles } from './cameraFiles';
import type { FaceEngine } from './faceEngine';
import { packPoints } from './packPoints';
import { VIDEO } from './testing/fakeEngine';
import { createFaceWorker, openWorkerEngine, WORKER, type FromWorker } from './workerEngine';

const files: CameraFiles = { engineUrl: 'blob:engine', modelBytes: new Uint8Array([1, 2, 3]) };

function fakeWorker() {
  const worker = {
    onmessage: null as ((event: MessageEvent<FromWorker>) => void) | null,
    onerror: null as ((event: unknown) => void) | null,
    postMessage: vi.fn(),
    terminate: vi.fn(),
  };
  const says = (message: FromWorker): void => worker.onmessage?.({ data: message } as MessageEvent<FromWorker>);
  return { worker, says, make: vi.fn(() => worker as unknown as Worker) };
}

const bitmap = () => ({ width: 720, height: 1280, close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> };
const settle = async (): Promise<void> => {
  for (let i = 0; i < 9; i += 1) await Promise.resolve();
};

/** Takes any stroke. Whether it looks like a face only a browser can tell. */
class Paper {
  getContext = (): unknown => new Proxy({}, { get: () => () => undefined, set: () => true });
}

const picture = bitmap();
const copy = vi.fn(async (_: unknown) => picture);

async function readyEngine() {
  const fake = fakeWorker();
  const opening = openWorkerEngine(fake.make, files);
  await settle();
  fake.says({ kind: 'ready' });
  return { ...fake, engine: await opening };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('createImageBitmap', copy);
  vi.stubGlobal('OffscreenCanvas', Paper);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('worker engine', () => {
  it('hands the downloaded files and a drawn face to the worker, and opens when it is ready', async () => {
    const { worker, make, says } = fakeWorker();
    const opened = vi.fn();
    const opening = openWorkerEngine(make, files).then(opened);
    await settle();
    expect(copy, 'made the way the pictures of the camera are').toHaveBeenCalledWith(expect.any(Paper));
    const start = { kind: 'start', engineUrl: 'blob:engine', modelBytes: files.modelBytes, face: picture };
    expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining(start), [picture]);
    expect(worker.postMessage.mock.calls[0]?.[0].loaderUrl, 'a worker has no page to be relative to').toMatch(/^https?:.*vision_wasm_internal\.js$/);
    await settle();
    expect(opened).not.toHaveBeenCalled();
    says({ kind: 'ready' });
    await opening;
    expect(opened).toHaveBeenCalledTimes(1);
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it('does not open without workers, without graphics in them, or when the worker breaks or keeps silent', async () => {
    await expect(openWorkerEngine(() => { throw new Error('no workers here'); }, files)).rejects.toThrow('no workers here');

    const old = fakeWorker();
    const refused = openWorkerEngine(old.make, files);
    old.says({ kind: 'failed', reason: 'no WebGL' });
    await expect(refused).rejects.toThrow('no WebGL');
    expect(old.worker.terminate).toHaveBeenCalledTimes(1);

    const broken = fakeWorker();
    const crashed = openWorkerEngine(broken.make, files);
    broken.worker.onerror?.({ message: 'did not load' });
    await expect(crashed).rejects.toThrow('did not load');
    expect(broken.worker.terminate).toHaveBeenCalledTimes(1);

    vi.stubGlobal('OffscreenCanvas', undefined);
    const paperless = fakeWorker();
    await expect(openWorkerEngine(paperless.make, files)).rejects.toThrow('OffscreenCanvas');
    expect(paperless.worker.postMessage).not.toHaveBeenCalled();
    expect(paperless.worker.terminate).toHaveBeenCalledTimes(1);
    vi.stubGlobal('OffscreenCanvas', Paper);

    const silent = fakeWorker();
    const never = expect(openWorkerEngine(silent.make, files)).rejects.toThrow('did not start');
    await vi.advanceTimersByTimeAsync(WORKER.giveUpMs);
    await never;
    expect(silent.worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('gives the worker what the video shows, and returns what it saw together with that very picture', async () => {
    const { engine, worker, says } = await readyEngine();
    const looking = engine.look(VIDEO, 42);
    expect(copy, 'taken at once, before the video moves on').toHaveBeenCalledWith(VIDEO);
    await settle();
    expect(worker.postMessage).toHaveBeenLastCalledWith({ kind: 'look', picture, t: 42 }, [picture]);

    const back = bitmap();
    const features = { mouthWidth: 0.5 } as never;
    says({ kind: 'seen', t: 42, features, points: packPoints([{ x: 1.5, y: 2.5, z: -3 }, { x: 4, y: 5, z: 6 }]), picture: back });
    const seen = await looking;
    expect(seen.features).toBe(features);
    expect(seen.points).toEqual([{ x: 1.5, y: 2.5, z: -3 }, { x: 4, y: 5, z: 6 }]);
    expect(seen.picture).toMatchObject({ source: back, width: 720, height: 1280 });
    expect(back.close).not.toHaveBeenCalled();
    seen.picture.close();
    expect(back.close).toHaveBeenCalledTimes(1);
  });

  it('says that there is no face, and that a picture could not be read', async () => {
    const { engine, says } = await readyEngine();
    const empty = engine.look(VIDEO, 1);
    await settle();
    says({ kind: 'seen', t: 1, features: null, points: null, picture: bitmap() });
    expect(await empty).toMatchObject({ features: null, points: null });

    const bad = engine.look(VIDEO, 2);
    await settle();
    says({ kind: 'bad', t: 2, reason: 'hiccup' });
    await expect(bad).rejects.toThrow('hiccup');
  });

  it('never takes an answer for that of another picture, and lets one go that nobody waits for', async () => {
    const { engine, worker, says } = await readyEngine();
    const broken = engine.look(VIDEO, 1);
    await settle();
    worker.onerror?.({ message: 'out of memory' });
    await expect(broken).rejects.toThrow('out of memory');

    const next = engine.look(VIDEO, 2);
    await settle();
    const [late, right] = [bitmap(), bitmap()];
    says({ kind: 'seen', t: 1, features: null, points: null, picture: late });
    says({ kind: 'seen', t: 2, features: null, points: null, picture: right });
    expect((await next).picture.source).toBe(right);
    expect(late.close).toHaveBeenCalledTimes(1);
  });

  it('knows when the phone has taken the graphics away', async () => {
    const { engine, says } = await readyEngine();
    expect(engine.lost()).toBe(false);
    says({ kind: 'lost' });
    expect(engine.lost()).toBe(true);
  });

  it('tells whoever waits when it is closed', async () => {
    const { engine, worker } = await readyEngine();
    const closed = engine.look(VIDEO, 2);
    await settle();
    engine.close();
    await expect(closed).rejects.toThrow('closed');
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('lets a picture go that was still being taken when the worker was closed', async () => {
    const { engine, worker } = await readyEngine();
    const before = worker.postMessage.mock.calls.length;
    const late = engine.look(VIDEO, 1);
    engine.close();
    await expect(late).rejects.toThrow('closed');
    expect(picture.close).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).toHaveBeenCalledTimes(before);
  });
});

describe('face worker of the app', () => {
  const start = async (says: (message: FromWorker) => void, taken: Promise<FaceEngine>): Promise<FaceEngine> => {
    says({ kind: 'ready' });
    return taken;
  };

  it('starts early once, however many screens ask, and hands that engine to the camera', async () => {
    const { make, says } = fakeWorker();
    const face = createFaceWorker(make);
    face.warmUp(files);
    face.warmUp(files);
    const engine = await start(says, face.take(files));
    expect(engine.lost()).toBe(false);
    face.warmUp(files); // back on the first screen
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('makes a new one when the early one has been used up, or when nobody asked for it early', async () => {
    const { make, says } = fakeWorker();
    const face = createFaceWorker(make);
    const first = await start(says, face.take(files));
    const second = await start(says, face.take(files));
    expect(second).not.toBe(first);
    face.warmUp(files);
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('keeps an early failure for whoever takes the engine', async () => {
    const { make, says } = fakeWorker();
    const face = createFaceWorker(make);
    face.warmUp(files);
    says({ kind: 'failed', reason: 'no WebGL' });
    await settle();
    await expect(face.take(files)).rejects.toThrow('no WebGL');
    expect(make).toHaveBeenCalledTimes(1);
  });
});
