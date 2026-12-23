import type { FaceLandmarkerOptions } from '@mediapipe/tasks-vision';

export type Delegate = 'GPU' | 'CPU';

/** The same in the worker and on the page: whoever looks, the lips must come out alike. */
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
