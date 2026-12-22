import { describe, expect, it } from 'vitest';
import type { Point } from '../lips/types';
import { ANCHOR, easeView, lipView, viewMap, viewTransform, wideView } from './lipView';

const video = { w: 1280, h: 720 };
const box = { w: 390, h: 844 };

/** A face whose mouth is `width` px wide, centred at (x, y). Only the corners matter here. */
function face(x: number, y: number, width: number): Point[] {
  const points: Point[] = Array.from({ length: 478 }, () => ({ x, y }));
  points[61] = { x: x - width / 2, y };
  points[291] = { x: x + width / 2, y };
  return points;
}

function corners(view: ReturnType<typeof wideView>): readonly Point[] {
  const map = viewMap(view, box);
  return [map({ x: 0, y: 0 }), map({ x: video.w, y: video.h })];
}

describe('lipView', () => {
  it('puts the mouth at the anchor, mirrored, when there is room around it', () => {
    const view = lipView(face(640, 400, 90), video, box);
    expect(viewMap(view, box)({ x: 640, y: 400 })).toEqual({ x: box.w * ANCHOR.x, y: expect.closeTo(box.h * ANCHOR.y, 5) });
    const right = viewMap(view, box)({ x: 700, y: 400 });
    expect(right.x).toBeLessThan(box.w * ANCHOR.x);
  });

  it('never shows an empty edge, wherever the face is', () => {
    for (const points of [face(60, 40, 80), face(1240, 700, 80), face(640, 360, 20), face(640, 360, 500)]) {
      const [a, b] = corners(lipView(points, video, box));
      expect(b!.x).toBeLessThanOrEqual(0.001);
      expect(a!.x).toBeGreaterThanOrEqual(box.w - 0.001);
      expect(a!.y).toBeLessThanOrEqual(0.001);
      expect(b!.y).toBeGreaterThanOrEqual(box.h * 0.72 - 0.001); // the word panel hides the rest
    }
  });

  it('fills the whole screen when showing the face', () => {
    const [a, b] = corners(wideView(video, box));
    expect([a!.y, b!.y]).toEqual([expect.closeTo(0, 5), expect.closeTo(box.h, 5)]);
  });

  it('stops zooming before the picture falls apart and never zooms out past the full picture', () => {
    const wide = wideView(video, box);
    expect(lipView(face(640, 360, 5), video, box).scale).toBeCloseTo(wide.scale * 2.8);
    expect(lipView(face(640, 360, 600), video, box).scale).toBe(wide.scale);
  });

  it('eases towards the wanted view', () => {
    const [from, to] = [wideView(video, box), lipView(face(640, 400, 60), video, box)];
    const next = easeView(from, to);
    expect(next.scale).toBeGreaterThan(from.scale);
    expect(next.scale).toBeLessThan(to.scale);
    expect(easeView(null, to)).toBe(to);
  });

  it('gives CSS the same mapping as the drawing code', () => {
    const view = lipView(face(500, 380, 80), video, box);
    const [a, , , d, e, f] = /matrix\((.*)\)/.exec(viewTransform(view, box))![1]!.split(',').map(Number);
    const p = { x: 512, y: 390 };
    const mapped = viewMap(view, box)(p);
    expect(a! * p.x + e!).toBeCloseTo(mapped.x, 4);
    expect(d! * p.y + f!).toBeCloseTo(mapped.y, 4);
  });
});
