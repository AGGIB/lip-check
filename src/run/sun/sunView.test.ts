import { describe, expect, test } from 'vitest';
import type { Point } from '../../lips/types';
import { coverView, easeRay, eyesShut, faceView, headTilt, rays, sunTransform } from './sunView';

const video = { w: 1280, h: 720 };

/** A face with the outer eye corners 200 px apart around (x, y). */
function face(x: number, y: number, { tilt = 0, lids = 22 } = {}): readonly Point[] {
  const points: Point[] = Array.from({ length: 478 }, () => ({ x, y: y + 60 }));
  const put = (i: number, dx: number, dy: number): void => {
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    points[i] = { x: x + dx * c - dy * s, y: y + dx * s + dy * c };
  };
  put(33, -100, 0);
  put(263, 100, 0);
  put(61, -50, 130);
  put(291, 50, 130);
  put(159, -60, -lids / 2);
  put(145, -60, lids / 2);
  put(386, 60, -lids / 2);
  put(374, 60, lids / 2);
  return points;
}

describe('the face in the sun', () => {
  test('is centred between the eyes and the mouth and fills the circle', () => {
    const view = faceView(face(640, 300), video, 160);
    expect(view.cx).toBeCloseTo(640, 0);
    expect(view.cy).toBeGreaterThan(320);
    expect(view.cy).toBeLessThan(400);
    expect(200 * view.scale).toBeGreaterThan(160 * 0.35);
    expect(200 * view.scale).toBeLessThan(160 * 0.6);
  });

  test('never shows the edge of the picture', () => {
    const view = faceView(face(120, 60), video, 160);
    expect((view.cx - 80 / view.scale) * 1).toBeGreaterThanOrEqual(-0.01);
    expect((view.cy - 80 / view.scale) * 1).toBeGreaterThanOrEqual(-0.01);
  });

  test('without a face the whole picture covers the circle', () => {
    const { scale } = coverView(video, 160);
    expect(720 * scale).toBeCloseTo(160);
    expect(faceView(null, video, 160)).toEqual(coverView(video, 160));
  });

  test('is mirrored like a selfie', () => {
    expect(sunTransform({ scale: 0.5, cx: 640, cy: 360 }, 160)).toBe('matrix(-0.5, 0, 0, 0.5, 400, -100)');
  });
});

describe('what the cat copies', () => {
  test('tilts his head to the same side as the mirror shows', () => {
    expect(headTilt(face(640, 300))).toBeCloseTo(0);
    expect(headTilt(face(640, 300, { tilt: 0.2 }))).toBeCloseTo(-11.5, 0);
  });

  test('blinks when both eyes are shut', () => {
    expect(eyesShut(face(640, 300))).toBe(false);
    expect(eyesShut(face(640, 300, { lids: 4 }))).toBe(true);
  });
});

describe('rays', () => {
  test('are the same left and right, short in silence and long in a loud voice', () => {
    const quiet = rays(Array.from({ length: 24 }, () => 0), 28);
    const loud = rays(Array.from({ length: 24 }, () => 0.8), 28);
    expect(quiet).toHaveLength(28);
    expect(Math.max(...quiet)).toBe(0);
    expect(Math.min(...loud)).toBeGreaterThan(0.5);
    const voice = rays(Array.from({ length: 24 }, (_, i) => i / 24), 28);
    expect(voice[3]).toBeCloseTo(voice[25]!);
  });
});

describe('a ray of the sun', () => {
  test('is as long after two short frames as after a long one', () => {
    expect(easeRay(easeRay(0, 1, 16), 1, 16)).toBeCloseTo(easeRay(0, 1, 32));
    expect(easeRay(easeRay(1, 0, 16), 0, 16)).toBeCloseTo(easeRay(1, 0, 32));
  });

  test('shoots out faster than it comes back', () => {
    expect(easeRay(0, 1, 33)).toBeGreaterThan(0.6);
    expect(easeRay(1, 0, 33)).toBeGreaterThan(0.7);
  });

  test('comes to rest, so that nothing has to be drawn in the quiet', () => {
    const quiet = Array.from({ length: 60 }).reduce<number>((v) => easeRay(v, 0, 16), 1);
    expect(quiet).toBe(0);
  });
});
