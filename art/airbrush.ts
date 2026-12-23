import type { Shape } from './shape';

/** One picture to paint: shapes in their own units, `scale` pixels per unit. */
export interface Job {
  readonly name: string;
  readonly box: readonly [number, number, number, number];
  readonly shapes: readonly Shape[];
  readonly scale: number;
  /** Cut the empty margins off and say where the rest was. */
  readonly trim?: boolean;
  readonly quality?: number;
}

export interface Painted {
  readonly name: string;
  readonly data: string;
  /** What is left after trimming, in units. */
  readonly box: readonly [number, number, number, number];
}

/**
 * Turns flat shapes into soft ones, lit from the upper left like the pictures of the mascot: every shape gets light and
 * shade inside its own outline, a thin darker edge and a little grain. Runs inside a browser page, so it brings
 * everything it needs along.
 */
export async function airbrush(jobs: readonly Job[]): Promise<readonly Painted[]> {
  type Rgb = readonly [number, number, number];
  const sheet = (w: number, h: number): readonly [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    return [canvas, canvas.getContext('2d', { willReadFrequently: true })!];
  };
  const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
  const mix = (a: Rgb, b: Rgb, t: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(' ')})`;
  /** Shade goes towards a warm plum and not to grey, light towards cream. */
  const [SHADE, LIGHT]: readonly [Rgb, Rgb] = [[92, 20, 62], [255, 246, 214]];
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.append(probe);
  const sizeOf = (d: string): number => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    probe.append(path);
    const { width, height } = path.getBBox();
    path.remove();
    return Math.min(width, height);
  };
  const done: Painted[] = [];
  for (const { name, box, shapes, scale, trim = false, quality = 0.9 } of jobs) {
    const [w, h] = [Math.ceil(box[2] * scale), Math.ceil(box[3] * scale)];
    const [out, g] = sheet(w, h);
    const [mask, m] = sheet(w, h);
    const [tone, t] = sheet(w, h);
    const units = (ctx: CanvasRenderingContext2D): void => ctx.setTransform(scale, 0, 0, scale, -box[0] * scale, -box[1] * scale);
    for (const { d, fill, stroke, width = 1, opacity = 1 } of shapes) {
      const path = new Path2D(d);
      const colour = rgb(fill ?? stroke ?? '#000000');
      const thick = fill ? sizeOf(d) : width;
      const soft = Math.min(15, Math.max(0.8, thick * 0.2));
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, w, h);
      units(m);
      m.lineCap = 'round';
      m.lineJoin = 'round';
      m.lineWidth = width;
      m.fillStyle = m.strokeStyle = '#000';
      if (fill) m.fill(path);
      else m.stroke(path);

      t.globalCompositeOperation = 'source-over';
      t.setTransform(1, 0, 0, 1, 0, 0);
      t.fillStyle = mix(colour, colour, 0);
      t.fillRect(0, 0, w, h);
      // The outside of the shape throws a soft shadow (and light) inside it.
      const inner = (tint: string, dx: number, dy: number, blur: number, alpha: number): void => {
        const [hole, k] = sheet(w, h);
        k.fillStyle = tint;
        k.fillRect(0, 0, w, h);
        k.globalCompositeOperation = 'destination-out';
        k.drawImage(mask, 0, 0);
        t.globalAlpha = alpha;
        t.filter = `blur(${blur * scale}px)`;
        t.drawImage(hole, dx * scale, dy * scale);
        t.filter = 'none';
        t.globalAlpha = 1;
      };
      if (thick > 3) {
        inner(mix(colour, SHADE, 0.55), -soft * 0.95, -soft * 1.35, soft * 0.85, 0.72);
        inner(mix(colour, LIGHT, 0.6), soft * 0.55, soft * 0.75, soft * 0.45, 0.42);
      }
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(mask, 0, 0);

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = opacity;
      g.drawImage(tone, 0, 0);
      if (fill && thick > 9 && opacity === 1) {
        units(g);
        g.globalAlpha = 0.6;
        g.lineJoin = 'round';
        g.lineWidth = Math.min(2, thick * 0.03 + 0.8);
        g.strokeStyle = mix(colour, SHADE, 0.6);
        g.stroke(path);
      }
      g.globalAlpha = 1;
    }
    // Grain, as on paper.
    g.setTransform(1, 0, 0, 1, 0, 0);
    const picture = g.getImageData(0, 0, w, h);
    const { data } = picture;
    let [left, top, right, bottom] = [w, h, 0, 0];
    let seed = 7;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      seed = (seed * 16807) % 2147483647;
      const grain = ((seed & 255) / 255 - 0.5) * 9;
      for (let c = 0; c < 3; c += 1) data[i + c] = data[i + c]! + grain;
      if (data[i + 3]! < 8) continue;
      const [x, y] = [(i / 4) % w, Math.floor(i / 4 / w)];
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
    g.putImageData(picture, 0, 0);
    const crop = trim ? [left, top, right - left, bottom - top] as const : [0, 0, w, h] as const;
    const [cut, c] = sheet(crop[2], crop[3]);
    c.drawImage(out, -crop[0], -crop[1]);
    done.push({
      name,
      data: cut.toDataURL('image/webp', quality).split(',')[1]!,
      box: [box[0] + crop[0] / scale, box[1] + crop[1] / scale, crop[2] / scale, crop[3] / scale].map((v) => Math.round(v * 10) / 10) as unknown as Painted['box'],
    });
  }
  probe.remove();
  return done;
}
