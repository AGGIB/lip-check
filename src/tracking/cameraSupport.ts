/**
 * What stops the camera test before it starts. `outdated`: the system is too old to run face tracking (iOS before 16.4).
 * `hidden`: the page sits inside another app that keeps the camera from it.
 */
export type MissingSupport = 'outdated' | 'hidden';

interface Browser {
  readonly mediaDevices: MediaDevices | undefined;
  readonly validate: (module: Uint8Array<ArrayBuffer>) => boolean;
}

/** The smallest WebAssembly module with a vector instruction: the face tracking engine is full of them. */
const VECTOR_MODULE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

const thisBrowser = (): Browser => ({
  mediaDevices: navigator.mediaDevices as MediaDevices | undefined, // absent in some in-app browsers, whatever the types say
  validate: (module) => typeof WebAssembly === 'object' && WebAssembly.validate(module),
});

export function cameraSupport({ mediaDevices, validate }: Browser = thisBrowser()): MissingSupport | null {
  if (!validate(VECTOR_MODULE)) return 'outdated';
  return typeof mediaDevices?.getUserMedia === 'function' ? null : 'hidden';
}
