import { FaceLandmarker, FilesetResolver, type FaceLandmarkerOptions } from '@mediapipe/tasks-vision';

// Self-hosted runtime + model (copied by scripts/copy-mediapipe.mjs / downloaded into public/models).
const BASE = import.meta.env.BASE_URL;
const WASM_PATH = `${BASE}mediapipe/wasm`;
const MODEL_PATH = `${BASE}models/face_landmarker.task`;

function options(delegate: 'GPU' | 'CPU'): FaceLandmarkerOptions {
  return {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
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
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  try {
    return await FaceLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    // WebGL unavailable (some Android WebViews, headless) — the CPU path is slower but works.
    return FaceLandmarker.createFromOptions(fileset, options('CPU'));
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
