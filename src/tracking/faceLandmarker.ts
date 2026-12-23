import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { cameraFiles, type CameraFiles } from './cameraFiles';
import { createEngineKeeper } from './engineKeeper';
import type { FaceEngine } from './faceEngine';
import { FrameAnalyzer } from './frameAnalyzer';
import { landmarkerOptions, type Delegate } from './landmarkerOptions';
import { faceWorker } from './workerEngine';

// Self-hosted runtime + model (copied by scripts/copy-mediapipe.mjs / downloaded into public/models).
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`;

const newCanvas = (): HTMLCanvasElement => document.createElement('canvas');

async function openLandmarker({ engineUrl, modelBytes }: CameraFiles, delegate: Delegate, canvas = newCanvas()): Promise<FaceLandmarker> {
  const fileset = { ...(await FilesetResolver.forVisionTasks(WASM_PATH)), wasmBinaryPath: engineUrl };
  return FaceLandmarker.createFromOptions(fileset, { ...landmarkerOptions(modelBytes, delegate), canvas });
}

/** A fresh landmarker (VIDEO mode needs strictly increasing timestamps, so independent streams need their own). */
export async function createFaceLandmarker(): Promise<FaceLandmarker> {
  const files = await cameraFiles.load();
  return openLandmarker(files, 'GPU').catch(() => openLandmarker(files, 'CPU'));
}

/** Looks on the page itself, which stands still meanwhile: for phones where the worker cannot. */
async function openPageEngine(files: CameraFiles, delegate: Delegate): Promise<FaceEngine> {
  const canvas = newCanvas();
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => (lost = true));
  const landmarker = await openLandmarker(files, delegate, canvas);
  const analyzer = new FrameAnalyzer(newCanvas());
  return {
    look: async (video, t) => {
      const { videoWidth: width, videoHeight: height } = video;
      const face = analyzer.analyze(video, width, height, landmarker.detectForVideo(video, t));
      return { ...face, picture: { source: video, width, height, close: () => undefined } };
    },
    lost: () => lost,
    close: () => landmarker.close(),
  };
}

export const faceEngine = createEngineKeeper({ load: cameraFiles.load, worker: faceWorker.take, page: openPageEngine });
