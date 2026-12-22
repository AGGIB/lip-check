import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { landmarkerOptions } from './landmarkerOptions';
import type { WarmUpRequest } from './gpuWarmUp';

const FRAME = 256;

/** Runs face tracking once on an empty picture: that compiles everything the real one will need. */
async function warmUp({ loaderUrl, engineUrl, modelBytes }: WarmUpRequest): Promise<void> {
  const fileset = { wasmLoaderPath: loaderUrl, wasmBinaryPath: engineUrl };
  const landmarker = await FaceLandmarker.createFromOptions(fileset, { ...landmarkerOptions(modelBytes, 'GPU'), canvas: new OffscreenCanvas(1, 1) });
  const empty = new OffscreenCanvas(FRAME, FRAME);
  empty.getContext('2d')?.fillRect(0, 0, FRAME, FRAME);
  landmarker.detectForVideo(empty, 1);
}

globalThis.onmessage = (event: MessageEvent<WarmUpRequest>) => {
  // Without WebGL in workers (iOS 16) this fails at once, and the camera screen compiles the programs itself.
  warmUp(event.data).then(
    () => globalThis.postMessage('done'),
    () => globalThis.postMessage('failed'),
  );
};
