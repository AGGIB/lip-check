import { vi } from 'vitest';
import type { Point } from '../../lips/types';
import type { FaceEngine, Picture, Sight } from '../faceEngine';

export const VIDEO = { readyState: 4, videoWidth: 720, videoHeight: 1280 } as unknown as HTMLVideoElement;
const FACE: readonly Point[] = [{ x: 1, y: 2, z: 3 }];

export const fakePicture = (): Picture & { readonly close: ReturnType<typeof vi.fn<() => void>> } => ({
  source: {} as ImageBitmap,
  width: 720,
  height: 1280,
  close: vi.fn<() => void>(),
});

export const sight = (face = false): Sight => ({ features: null, points: face ? FACE : null, picture: fakePicture() });

interface FakeEngine extends FaceEngine {
  readonly look: ReturnType<typeof vi.fn<FaceEngine['look']>>;
  readonly close: ReturnType<typeof vi.fn<() => void>>;
  readonly loseGraphics: () => void;
}

/** An engine that answers at once, and sees nobody. */
export function fakeEngine(): FakeEngine {
  let lost = false;
  return {
    look: vi.fn<FaceEngine['look']>(async () => sight()),
    lost: () => lost,
    close: vi.fn<() => void>(),
    loseGraphics: () => void (lost = true),
  };
}
