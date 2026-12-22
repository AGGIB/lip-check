import { FaceLandmarker, FilesetResolver, type FaceLandmarkerOptions } from '@mediapipe/tasks-vision';
import { cameraFiles } from './cameraFiles';

// Self-hosted runtime + model (copied by scripts/copy-mediapipe.mjs / downloaded into public/models).
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`;

function options(modelAssetBuffer: Uint8Array, delegate: 'GPU' | 'CPU'): FaceLandmarkerOptions {
  return {
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  };
}

/** A fresh landmarker (VIDEO mode needs strictly increasing timestamps, so independent streams need their own). */
export async function createFaceLandmarker(): Promise<FaceLandmarker> {
  const { engineUrl, modelBytes } = await cameraFiles.load();
  const fileset = { ...(await FilesetResolver.forVisionTasks(WASM_PATH)), wasmBinaryPath: engineUrl };
  try {
    return await FaceLandmarker.createFromOptions(fileset, options(modelBytes, 'GPU'));
  } catch {
    // WebGL unavailable (some Android WebViews, headless) — the CPU path is slower but works.
    return FaceLandmarker.createFromOptions(fileset, options(modelBytes, 'CPU'));
  }
}

let shared: Promise<FaceLandmarker> | null = null;

/** The app's single landmarker, created once and reused across screens. */
export function getFaceLandmarker(): Promise<FaceLandmarker> {
  shared ??= createFaceLandmarker().catch((error: unknown) => {
    shared = null; // allow a retry after a transient failure
    throw error;
  });
  return shared;
}
