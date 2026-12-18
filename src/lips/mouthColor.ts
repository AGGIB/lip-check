import type { ColorStats, Point } from './types';

/** Minimal ImageData shape so the function is testable without a DOM. */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export type PixelKind = 'teeth' | 'tongue' | 'dark' | 'other';

const DARK_MAX_LIGHTNESS = 0.2;
const TEETH_MIN_LIGHTNESS = 0.55;
const TEETH_MAX_SATURATION = 0.3;
const TEETH_WARM_MAX_SATURATION = 0.5;
const TONGUE_MIN_SATURATION = 0.25;
const TONGUE_LIGHTNESS: readonly [number, number] = [0.2, 0.8];

interface Hsl {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

function toHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/** Rough pixel classes inside an open mouth. Teeth are bright and pale, the tongue is pink-red, the cavity is dark. */
export function classifyPixel(r: number, g: number, b: number): PixelKind {
  const { h, s, l } = toHsl(r, g, b);
  if (l < DARK_MAX_LIGHTNESS) return 'dark';
  const reddish = h >= 330 || h <= 25;
  if (reddish && s >= TONGUE_MIN_SATURATION && l >= TONGUE_LIGHTNESS[0] && l <= TONGUE_LIGHTNESS[1]) return 'tongue';
  const warm = h > 25 && h < 75;
  if (l >= TEETH_MIN_LIGHTNESS && (s <= TEETH_MAX_SATURATION || (warm && s <= TEETH_WARM_MAX_SATURATION))) return 'teeth';
  return 'other';
}

function inside(polygon: readonly Point[], px: number, py: number): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    const crosses = a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x;
    if (crosses) hit = !hit;
  }
  return hit;
}

function clampRange(lo: number, hi: number, limit: number): readonly [number, number] {
  return [Math.max(0, Math.floor(lo)), Math.min(limit - 1, Math.ceil(hi))];
}

/** Fractions of teeth / tongue / dark pixels inside `polygon` (same coordinate space as `img`). */
export function mouthColorStats(img: RgbaImage, polygon: readonly Point[]): ColorStats {
  if (polygon.length < 3) return { teeth: 0, tongue: 0, dark: 0, n: 0 };
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const [x0, x1] = clampRange(Math.min(...xs), Math.max(...xs), img.width);
  const [y0, y1] = clampRange(Math.min(...ys), Math.max(...ys), img.height);
  const counts = { teeth: 0, tongue: 0, dark: 0, other: 0 };
  let n = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!inside(polygon, x + 0.5, y + 0.5)) continue;
      const o = (y * img.width + x) * 4;
      counts[classifyPixel(img.data[o] ?? 0, img.data[o + 1] ?? 0, img.data[o + 2] ?? 0)] += 1;
      n += 1;
    }
  }
  if (n === 0) return { teeth: 0, tongue: 0, dark: 0, n: 0 };
  return { teeth: counts.teeth / n, tongue: counts.tongue / n, dark: counts.dark / n, n };
}
