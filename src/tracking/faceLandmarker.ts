import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { cameraFiles } from './cameraFiles';
import { createEngineKeeper, type FaceEngine } from './engineKeeper';
import { gpuWarmUp } from './gpuWarmUp';
import { landmarkerOptions, type Delegate } from './landmarkerOptions';

// Self-hosted runtime + model (copied by scripts/copy-mediapipe.mjs / downloaded into public/models).
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`;

async function createEngine(delegate: Delegate): Promise<FaceEngine> {
  const { engineUrl, modelBytes } = await cameraFiles.load();
  const fileset = { ...(await FilesetResolver.forVisionTasks(WASM_PATH)), wasmBinaryPath: engineUrl };
  const canvas = document.createElement('canvas');
  let lost = false;
  canvas.addEventListener('webglcontextlost', () => (lost = true));
  const landmarker = await FaceLandmarker.createFromOptions(fileset, { ...landmarkerOptions(modelBytes, delegate), canvas });
  return { landmarker, lost: () => lost };
}

/** A fresh landmarker (VIDEO mode needs strictly increasing timestamps, so independent streams need their own). */
export async function createFaceLandmarker(): Promise<FaceLandmarker> {
  return (await createEngine('GPU').catch(() => createEngine('CPU'))).landmarker;
}

export const faceEngine = createEngineKeeper(createEngine, async () => gpuWarmUp.readySoon(await cameraFiles.load()));
