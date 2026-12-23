import { FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock, type MockInstance } from 'vitest';
import type { Point } from '../lips/types';
import type { CameraFiles } from './cameraFiles';
import { landmarkerOptions } from './landmarkerOptions';
import { unpackPoints } from './packPoints';
import { MOUTH } from './testFace';
import type { FromWorker, ToWorker } from './workerEngine';

type Bitmap = ImageBitmap & { readonly close: Mock<() => void> };
type Say = (message: FromWorker, options?: StructuredSerializeOptions) => void;
type Seen = Extract<FromWorker, { kind: 'seen' }>;

const files: CameraFiles = { engineUrl: 'blob:engine', modelBytes: new Uint8Array([1, 2, 3]) };
const LOADER = 'https://lips.test/mediapipe/wasm/vision_wasm_internal.js';

const bitmap = (width = 720, height = 1280): Bitmap => ({ width, height, close: vi.fn<() => void>() }) as unknown as Bitmap;

/** What MediaPipe finds: 478 points in shares of the picture, with the lips where it saw them. */
const faceAt = (lips: Point): FaceLandmarkerResult => ({
  faceLandmarks: [Array.from({ length: 478 }, (_, i) => ({ x: 0.5, y: 0.5, z: 0, visibility: 0, ...(i === 13 ? lips : {}) }))],
  faceBlendshapes: [],
  facialTransformationMatrixes: [],
});
const nobody: FaceLandmarkerResult = { faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] };

/** A canvas. The one MediaPipe draws on has graphics, and the phone may take them away with or without a word. */
class Paper {
  private lost = false;
  private readonly onLost: (() => void)[] = [];

  addEventListener(type: string, listener: () => void): void {
    if (type === 'webglcontextlost') this.onLost.push(listener);
  }

  getContext(kind: string): unknown {
    return kind === 'webgl2' ? { isContextLost: () => this.lost } : null;
  }

  lose({ told }: { readonly told: boolean }): void {
    this.lost = true;
    if (told) this.onLost.forEach((listener) => listener());
  }
}

/** The empty picture the worker shows MediaPipe so that it forgets the drawn face. */
class Blank {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}

let landmarker: { readonly detectForVideo: Mock<(picture: unknown, t: number) => FaceLandmarkerResult> };
let opening: MockInstance<typeof FaceLandmarker.createFromOptions>;
let postMessage: Mock<Say>;

const answers = (): FromWorker[] => postMessage.mock.calls.map(([message]) => message);
const handedOver = (): Transferable[] => postMessage.mock.calls.flatMap(([, options]) => options?.transfer ?? []);
const tell = (data: ToWorker): void => (globalThis.onmessage as unknown as (event: { data: ToWorker }) => void)({ data });
const screen = (): Paper => opening.mock.calls[0]![1].canvas as unknown as Paper;
const kinds = (said: readonly FromWorker[]): string[] => said.map(({ kind }) => kind);

/** Starts the worker with a drawn face and waits for its answer: `ready`, or `failed` and why. */
function start(drawn = bitmap(256, 256)): Promise<FromWorker> {
  return new Promise((resolve) => {
    postMessage.mockImplementation((message) => {
      if (message.kind === 'ready' || message.kind === 'failed') resolve(message);
    });
    tell({ kind: 'start', ...files, loaderUrl: LOADER, face: drawn });
  });
}

/** Shows the worker one picture, and returns all it said about it. */
function look(picture: Bitmap, t: number): FromWorker[] {
  const before = postMessage.mock.calls.length;
  tell({ kind: 'look', picture, t });
  return answers().slice(before);
}

/** A picture goes back to the page, which closes it, or the worker closes it. One of the two, or it leaks or breaks. */
function fate(picture: Bitmap): string {
  const back = handedOver().includes(picture);
  const closed = picture.close.mock.calls.length > 0;
  if (back && closed) return 'handed back and closed';
  if (back) return 'handed back';
  return closed ? 'closed' : 'leaked';
}

const breaks = (): never => {
  throw new Error('hiccup');
};

beforeEach(async () => {
  landmarker = { detectForVideo: vi.fn<(picture: unknown, t: number) => FaceLandmarkerResult>(() => faceAt(MOUTH)) };
  opening = vi.spyOn(FaceLandmarker, 'createFromOptions').mockResolvedValue(landmarker as unknown as FaceLandmarker);
  postMessage = vi.fn<Say>();
  vi.stubGlobal('postMessage', postMessage);
  vi.stubGlobal('OffscreenCanvas', Paper);
  vi.stubGlobal('ImageData', Blank);
  vi.stubGlobal('onmessage', null);
  vi.resetModules();
  await import('./faceEngine.worker'); // a new worker for every test: it keeps what it has opened
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('face worker', () => {
  it('opens MediaPipe on its own GPU, and is ready once it finds the drawn face where it was drawn', async () => {
    const drawn = bitmap(256, 256);
    expect(await start(drawn)).toEqual({ kind: 'ready' });
    expect(opening).toHaveBeenCalledWith(
      { wasmLoaderPath: LOADER, wasmBinaryPath: files.engineUrl },
      { ...landmarkerOptions(files.modelBytes, 'GPU'), canvas: expect.any(Paper) },
    );
    expect(landmarker.detectForVideo.mock.calls, 'then nobody, so that it does not follow the drawn face into the camera').toEqual([
      [drawn, 1],
      [new Blank(256, 256), 2],
    ]);
    expect(drawn.close).toHaveBeenCalledTimes(1);
  });

  it('is not ready where its graphics are missing, blind or see nonsense, so that the page looks instead', async () => {
    opening.mockRejectedValueOnce(new Error('no WebGL in workers'));
    expect(await start()).toEqual({ kind: 'failed', reason: 'no WebGL in workers' });

    landmarker.detectForVideo.mockReturnValueOnce(nobody);
    expect(await start()).toEqual({ kind: 'failed', reason: expect.stringContaining('test face') });

    landmarker.detectForVideo.mockReturnValueOnce(faceAt({ x: 0.1, y: 0.9 }));
    expect(await start()).toEqual({ kind: 'failed', reason: expect.stringContaining('test face') });
    expect(answers()).not.toContainEqual({ kind: 'ready' });
  });

  it('answers every picture once, and hands it back to the page or closes it', async () => {
    await start();
    const [someone, empty, unreadable] = [bitmap(), bitmap(), bitmap()];
    landmarker.detectForVideo.mockReturnValueOnce(faceAt(MOUTH)).mockReturnValueOnce(nobody).mockImplementationOnce(breaks);

    const fromSomeone = look(someone, 10);
    expect(fromSomeone).toMatchObject([{ kind: 'seen', t: 10, picture: someone }]);
    expect(look(empty, 11)).toEqual([{ kind: 'seen', t: 11, features: null, points: null, picture: empty }]);
    expect(look(unreadable, 12)).toEqual([{ kind: 'bad', t: 12, reason: 'hiccup' }]);
    expect([someone, empty, unreadable].map(fate)).toEqual(['handed back', 'handed back', 'closed']);

    const { points } = fromSomeone[0] as Seen;
    expect(unpackPoints(points!)[13], 'in the pixels of that picture').toEqual({ x: MOUTH.x * 720, y: MOUTH.y * 1280, z: 0 });
    expect(handedOver(), 'without a copy').toContain(points!.buffer);
  });
});

describe('face worker, when the phone takes the graphics away', () => {
  it('tells the page at once when the phone says so', async () => {
    await start();
    screen().lose({ told: true });
    expect(answers().at(-1)).toEqual({ kind: 'lost' });
  });

  it('finds out by itself when the phone keeps quiet, from a picture in which MediaPipe sees nobody', async () => {
    await start();
    screen().lose({ told: false });
    landmarker.detectForVideo.mockReturnValueOnce(nobody);
    expect(kinds(look(bitmap(), 10))).toEqual(['lost', 'seen']);
  });

  it('finds out by itself when MediaPipe breaks instead, and says so before the bad picture', async () => {
    await start();
    screen().lose({ told: false });
    landmarker.detectForVideo.mockImplementationOnce(breaks);
    const picture = bitmap();
    expect(kinds(look(picture, 10)), 'else the page blames the worker and leaves it for the visit').toEqual(['lost', 'bad']);
    expect(fate(picture)).toBe('closed');
  });

  it('raises no alarm over an empty room or a bad picture while the graphics are in place', async () => {
    await start();
    landmarker.detectForVideo.mockReturnValueOnce(nobody).mockImplementationOnce(breaks);
    expect(kinds([...look(bitmap(), 10), ...look(bitmap(), 11)])).toEqual(['seen', 'bad']);
  });
});
