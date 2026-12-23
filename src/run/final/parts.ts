type Ctx = CanvasRenderingContext2D;

/** Looks the same from the first frame to the last, so it can be painted once and carried from then on. */
interface StillPart {
  /** Where all of it lies in the finished picture. Whole pixels. */
  readonly box: readonly [x: number, y: number, w: number, h: number];
  readonly paint: (ctx: Ctx) => void;
  /** How far it still is from its place. Null: it has not come yet. */
  readonly way?: (reveal: number) => readonly [dx: number, dy: number] | null;
}

/** Changes its look on the way, so every frame paints it afresh. */
interface LivePart {
  readonly live: (ctx: Ctx, reveal: number) => void;
}

/** A picture that comes in piece by piece, from the back to the front. */
export type Part = StillPart | LivePart;

export function drawParts(ctx: Ctx, parts: readonly Part[], reveal: number): void {
  parts.forEach((part) => {
    if ('live' in part) return part.live(ctx, reveal);
    const way = part.way ? part.way(reveal) : [0, 0];
    if (!way) return undefined;
    ctx.save();
    ctx.translate(way[0], way[1]);
    part.paint(ctx);
    return ctx.restore();
  });
}

function onItsOwnCanvas(part: StillPart): StillPart {
  const [x, y, w, h] = part.box;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext('2d');
  if (!ctx) return part;
  ctx.translate(-x, -y);
  part.paint(ctx);
  return { ...part, paint: (target) => target.drawImage(canvas, x, y) };
}

/** The same parts for many frames in a row: whatever stays the same is painted now. `pause` gives the page a break in between. */
export async function rehearse(parts: readonly Part[], pause: () => Promise<void>): Promise<readonly Part[]> {
  const ready: Part[] = [];
  for (const part of parts) {
    if ('live' in part) {
      ready.push(part);
    } else {
      ready.push(onItsOwnCanvas(part));
      await pause();
    }
  }
  return ready;
}
