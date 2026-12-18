import { describe, expect, it } from 'vitest';
import { coverTransform } from './cover';

describe('coverTransform', () => {
  it('fills a portrait box with a landscape video, centred', () => {
    // 1280×720 into 400×600: scale = max(400/1280, 600/720) = 0.8333, scaled width 1066.7, offset −333.3
    const { map, scale } = coverTransform(1280, 720, 400, 600, false);
    expect(scale).toBeCloseTo(0.8333, 3);
    const centre = map({ x: 640, y: 360 });
    expect(centre.x).toBeCloseTo(200);
    expect(centre.y).toBeCloseTo(300);
    const corner = map({ x: 0, y: 0 });
    expect(corner.x).toBeCloseTo(-333.33, 1);
    expect(corner.y).toBeCloseTo(0);
  });

  it('mirrors horizontally for the selfie view', () => {
    const { map } = coverTransform(1280, 720, 400, 600, true);
    expect(map({ x: 640, y: 360 }).x).toBeCloseTo(200);
    expect(map({ x: 0, y: 0 }).x).toBeCloseTo(733.33, 1);
  });

  it('never produces NaN while the video size is still unknown', () => {
    const { map, scale } = coverTransform(0, 0, 400, 600, true);
    const p = map({ x: 10, y: 10 });
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(scale)).toBe(true);
  });
});
