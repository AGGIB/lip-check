/** Rays of the sun. */
export const COUNT = 28;
/** The canvas is this many times wider than the sun itself. */
const REACH = 2;
const GAP = 1.17;
const WIDTH = 0.095;
const LONGEST = 0.52;
const FAINT = 0.4;

const RAYS = Array.from({ length: COUNT }, (_, i) => {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / COUNT;
  return { i, x: Math.cos(angle), y: Math.sin(angle), stub: i % 2 ? 0.12 : 0.07 };
});

export interface RayLook {
  /** Two colours that take turns. */
  readonly inks: readonly [string, string];
  /** How many of them are lit, from the top clockwise. */
  readonly lit: number;
}

/** Draws all rays with as few strokes as possible: one for every colour. */
export function drawRays(ctx: CanvasRenderingContext2D, size: number, lengths: readonly number[], { inks, lit }: RayLook): void {
  const middle = size / 2;
  const radius = size / REACH / 2;
  const from = radius * GAP;
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineWidth = radius * WIDTH;
  for (const [turn, ink] of inks.entries()) {
    for (const bright of [true, false]) {
      ctx.strokeStyle = ink;
      ctx.globalAlpha = bright ? 1 : FAINT;
      ctx.beginPath();
      for (const { i, x, y, stub } of RAYS) {
        if (i % 2 !== turn || i < lit !== bright) continue;
        const to = from + radius * (stub + LONGEST * (lengths[i] ?? 0));
        ctx.moveTo(middle + from * x, middle + from * y);
        ctx.lineTo(middle + to * x, middle + to * y);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
