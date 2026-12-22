import type { FaceLandmarkerOptions } from '@mediapipe/tasks-vision';

export type Delegate = 'GPU' | 'CPU';

/** The warm-up worker must ask for exactly what the camera screen will use, or it compiles the wrong GPU programs. */
export function landmarkerOptions(modelAssetBuffer: Uint8Array, delegate: Delegate): FaceLandmarkerOptions {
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
