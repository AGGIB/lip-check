import { afterEach, describe, expect, test, vi } from 'vitest';
import { holdVideos } from './stills';

/** A page with these cameras on it. Every canvas that is made writes down what was drawn on it. */
function page(videos: readonly { readonly readyState: number }[]) {
  const cameras = videos.map(({ readyState }, i) => ({
    readyState,
    videoWidth: 720,
    videoHeight: 1280,
    className: `camera-${i}`,
    style: { cssText: `transform: scale(${i + 2});` },
    after: vi.fn(),
  }));
  const stills: { className: string; style: { cssText: string }; width: number; height: number; drawn: unknown[]; remove: () => void }[] = [];
  vi.stubGlobal('document', {
    querySelectorAll: () => cameras,
    createElement: () => {
      const drawn: unknown[] = [];
      const canvas = { className: '', style: { cssText: '' }, width: 0, height: 0, drawn, remove: vi.fn(), getContext: () => ({ drawImage: (source: unknown) => void drawn.push(source) }) };
      stills.push(canvas);
      return canvas;
    },
  });
  return { cameras, stills };
}

afterEach(() => vi.unstubAllGlobals());

describe('holdVideos', () => {
  test('lays the last picture of every camera over it, at the same place', () => {
    const { cameras, stills } = page([{ readyState: 4 }, { readyState: 2 }]);

    holdVideos();

    expect(stills).toHaveLength(2);
    cameras.forEach((camera, i) => {
      const still = stills[i]!;
      expect(still.drawn).toEqual([camera]);
      expect([still.width, still.height]).toEqual([720, 1280]);
      expect([still.className, still.style.cssText]).toEqual([camera.className, camera.style.cssText]);
      expect(camera.after).toHaveBeenCalledWith(still);
    });
  });

  test('has nothing to take away where no camera shows a picture', () => {
    const { cameras, stills } = page([{ readyState: 1 }]);

    expect(holdVideos()).toBeNull();

    expect(stills).toHaveLength(0);
    expect(cameras[0]!.after).not.toHaveBeenCalled();
  });

  test('takes the pictures away when they are no longer needed', () => {
    const { stills } = page([{ readyState: 4 }]);

    const letGo = holdVideos();
    expect(stills[0]!.remove).not.toHaveBeenCalled();
    letGo!();

    expect(stills[0]!.remove).toHaveBeenCalledTimes(1);
  });
});
