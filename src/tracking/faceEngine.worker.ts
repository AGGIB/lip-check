import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { FrameAnalyzer } from './frameAnalyzer';
import { landmarkerOptions } from './landmarkerOptions';
import { packPoints } from './packPoints';
import { seesTestFace } from './testFace';
import type { FromWorker, LookRequest, StartRequest, ToWorker } from './workerEngine';

const say = (message: FromWorker, transfer: Transferable[] = []): void => globalThis.postMessage(message, { transfer });
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

type Look = (request: LookRequest) => void;

/** Fails where the page has to look for itself: without WebGL in workers (iOS 16), or with one that cannot see. */
async function open({ loaderUrl, engineUrl, modelBytes, face }: StartRequest): Promise<Look> {
  const screen = new OffscreenCanvas(1, 1);
  screen.addEventListener('webglcontextlost', () => say({ kind: 'lost' }));
  // Not every phone says so by itself, so the worker asks the graphics whenever an answer may mean they are gone.
  const sayIfLost = (): void => {
    if (screen.getContext('webgl2')?.isContextLost()) say({ kind: 'lost' });
  };
  const fileset = { wasmLoaderPath: loaderUrl, wasmBinaryPath: engineUrl };
  const landmarker = await FaceLandmarker.createFromOptions(fileset, { ...landmarkerOptions(modelBytes, 'GPU'), canvas: screen });
  const analyzer = new FrameAnalyzer(new OffscreenCanvas(1, 1));

  if (!seesTestFace(landmarker.detectForVideo(face, 1).faceLandmarks[0])) throw new Error('the worker did not find the test face');
  landmarker.detectForVideo(new ImageData(face.width, face.height), 2); // nobody there: it stops following that face
  face.close();

  return ({ picture, t }) => {
    try {
      const { features, points } = analyzer.analyze(picture, picture.width, picture.height, landmarker.detectForVideo(picture, t));
      if (!points) sayIfLost(); // lost graphics look like a room with nobody in it
      const packed = points && packPoints(points);
      say({ kind: 'seen', t, features, points: packed, picture }, packed ? [picture, packed.buffer] : [picture]);
    } catch (error: unknown) {
      picture.close();
      sayIfLost(); // or MediaPipe breaks on them: the page must hear it before the bad picture, or it takes the worker for a bad place
      say({ kind: 'bad', t, reason: reasonOf(error) });
    }
  };
}

let look: Look | null = null;

globalThis.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.kind === 'start') {
    open(data).then(
      (ready) => {
        look = ready;
        say({ kind: 'ready' });
      },
      (error: unknown) => say({ kind: 'failed', reason: reasonOf(error) }),
    );
    return;
  }
  look?.(data);
};
