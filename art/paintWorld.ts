/** Sprites come from the airbrush: a picture and where its feet are, in pixels per unit `scale`. */
export interface Sprite {
  readonly data: string;
  readonly box: readonly [number, number, number, number];
}

/**
 * Morning in the foothills of Almaty, painted once and shipped as pictures. Every strip repeats without a seam: whatever
 * leaves on the right comes in on the left. Runs inside a browser page.
 */
export async function paintWorld({ sprites, scale }: { readonly sprites: Readonly<Record<string, Sprite>>; readonly scale: number }): Promise<Readonly<Record<string, string>>> {
  const W = 760;
  type Ctx = CanvasRenderingContext2D;
  let seed = 11;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const between = (a: number, b: number): number => a + (b - a) * random();
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const images: Record<string, HTMLImageElement> = {};
  for (const [name, { data }] of Object.entries(sprites)) {
    const image = new Image();
    image.src = `data:image/webp;base64,${data}`;
    await image.decode();
    images[name] = image;
  }
  const strip = (h: number): readonly [HTMLCanvasElement, Ctx] => {
    const canvas = Object.assign(document.createElement('canvas'), { width: W * scale, height: h * scale });
    const g = canvas.getContext('2d')!;
    g.scale(scale, scale);
    return [canvas, g];
  };
  const down = (g: Ctx, from: number, to: number, ...stops: readonly string[]): CanvasGradient => {
    const gradient = g.createLinearGradient(0, from, 0, to);
    stops.forEach((c, i) => gradient.addColorStop(i / (stops.length - 1), c));
    return gradient;
  };
  /** Three times side by side, so that the edges meet. */
  const everywhere = (g: Ctx, draw: () => void): void =>
    [-W, 0, W].forEach((x) => {
      g.save();
      g.translate(x, 0);
      draw();
      g.restore();
    });
  const put = (g: Ctx, name: string, x: number, y: number, k: number, alpha = 1): void => {
    const { box } = sprites[name]!;
    everywhere(g, () => {
      g.globalAlpha = alpha;
      g.drawImage(images[name]!, x + box[0] * k, y + box[1] * k, box[2] * k, box[3] * k);
    });
  };
  /** A soft patch of colour, as from a big round brush. */
  const cloudOf = (g: Ctx, x: number, y: number, rx: number, ry: number, colour: string, alpha: number): void =>
    everywhere(g, () => {
      g.translate(x, y);
      g.scale(1, ry / rx);
      const patch = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      patch.addColorStop(0, colour);
      patch.addColorStop(1, `${colour}00`);
      g.globalAlpha = alpha;
      g.fillStyle = patch;
      g.fillRect(-rx, -rx, rx * 2, rx * 2);
    });
  const out: Record<string, HTMLCanvasElement> = {};

  // --- mountains -------------------------------------------------------------------------------------------------
  {
    const H = 210;
    const [canvas, g] = strip(H);
    const chain = (peaks: readonly (readonly [number, number])[], slope: number, top: string, foot: string, shade: string, snowAt: number): void => {
      type At = readonly [number, number];
      const next = (i: number): At => (i + 1 < peaks.length ? peaks[i + 1]! : [peaks[0]![0] + W, peaks[0]![1]]);
      const valley = (i: number): At => {
        const [[x, y], [nx, ny]] = [peaks[i]!, next(i)];
        const vx = (x + nx) / 2 + (ny - y) / (2 * slope);
        return [vx, y + slope * (vx - x)];
      };
      /** A rough line; its last point is exact. */
      const jag = (from: At, to: At, rough: number): readonly At[] => {
        const steps = Math.max(3, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 9));
        return Array.from({ length: steps }, (_, k) => {
          const t = (k + 1) / steps;
          const wobble = k + 1 === steps ? 0 : between(-rough, rough);
          return [from[0] + (to[0] - from[0]) * t + wobble * 0.5, from[1] + (to[1] - from[1]) * t + wobble] as const;
        });
      };
      const through = (points: readonly At[]): Path2D => {
        const path = new Path2D();
        points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
        path.closePath();
        return path;
      };
      // One period of the ridge, then the same points again on both sides: no seam.
      const ridge = peaks.flatMap((p, i) => [...jag(p, valley(i), 2.4), ...jag(valley(i), next(i), 2.4)]);
      const outline = through([[-W * 1.2, H], ...[-W, 0, W].flatMap((shift) => ridge.map(([x, y]) => [x + shift, y] as const)), [W * 2.2, H]]);
      const faces = peaks.map(([x, y], i) => {
        const v = valley(i);
        return through([[x, y], ...jag([x, y], [x - 10, y + 40], 7), ...jag([x - 10, y + 40], [x + 16, y + 95], 9), [x + 60, H], [v[0], H], v]);
      });
      const caps = peaks.map(([x, y]) => {
        const [depth, w, teeth] = [snowAt, snowAt / slope, 5];
        const zig = Array.from({ length: teeth }, (_, k) => {
          const t = -1 + (2 * (k + 1)) / teeth;
          return [x + t * w, y + depth * (k + 1 === teeth ? 1 : 0.72 + (k % 2 ? 0 : 0.42) + between(-0.08, 0.08))] as const;
        });
        return { lit: through([[x, y], [x - w, y + depth], ...zig]), dark: through([[x, y], [x - 4, y + depth * 0.5], [x + 3, y + depth * 1.3], [x + w, y + depth]]) };
      });
      g.fillStyle = down(g, 10, H, top, foot);
      g.fill(outline);
      g.save();
      g.clip(outline);
      everywhere(g, () => {
        g.filter = `blur(${1.6 * scale}px)`;
        g.fillStyle = shade;
        faces.forEach((f) => g.fill(f));
        g.filter = `blur(${0.5 * scale}px)`;
        g.fillStyle = '#fff6ec';
        caps.forEach(({ lit }) => g.fill(lit));
        g.fillStyle = '#d9c3ee';
        g.filter = `blur(${1.2 * scale}px)`;
        caps.forEach(({ lit, dark }) => {
          g.save();
          g.clip(lit);
          g.fill(dark);
          g.restore();
        });
      });
      g.restore();
    };
    chain([[60, 66], [176, 20], [298, 58], [436, 8], [566, 54], [694, 32]], 0.8, '#b99be4', '#f6c6d2', 'rgba(126, 86, 190, 0.42)', 27);
    // Morning mist between the two chains
    g.fillStyle = down(g, 60, 170, 'rgba(255, 214, 196, 0)', 'rgba(255, 209, 194, 0.7)');
    g.globalCompositeOperation = 'source-atop';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    chain([[20, 110], [142, 96], [254, 118], [376, 90], [506, 114], [628, 94], [742, 118]], 0.58, '#a283d6', '#e9b3cc', 'rgba(108, 70, 170, 0.36)', 8);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = down(g, 110, H, 'rgba(255, 205, 186, 0)', 'rgba(255, 205, 186, 0.9)');
    g.fillRect(0, 0, W, H);
    out.mountains = canvas;
  }

  // --- hills ------------------------------------------------------------------------------------------------------
  {
    const H = 170;
    const [canvas, g] = strip(H);
    const wave = (base: number, parts: readonly (readonly [number, number, number])[]) => (x: number): number => base + parts.reduce((sum, [amp, times, shift]) => sum + amp * Math.sin((2 * Math.PI * times * x) / W + shift), 0);
    const hill = (height: (x: number) => number, ...colours: readonly string[]): void => {
      const path = new Path2D();
      path.moveTo(-10, H);
      for (let x = -10; x <= W + 10; x += 5) path.lineTo(x, height(x));
      path.lineTo(W + 10, H);
      g.save();
      g.fillStyle = down(g, 50, H, ...colours);
      g.fill(path);
      g.clip(path);
      // Light along the crest, patches of grass, soft hollows
      g.lineWidth = 9;
      g.strokeStyle = 'rgba(255, 244, 190, 0.55)';
      g.filter = `blur(${3 * scale}px)`;
      g.stroke(path);
      g.filter = 'none';
      for (let i = 0; i < 16; i += 1) cloudOf(g, between(0, W), between(80, H), between(40, 110), between(8, 20), pick(['#ffffaa', '#4f7d4a', '#6d5aa8']), 0.2);
      g.lineWidth = 0.8;
      for (let i = 0; i < 1500; i += 1) {
        const [x, up] = [between(0, W), between(1.5, 4.5)];
        const y = height(x) + between(1, H - 60) * random();
        g.strokeStyle = pick(['rgba(255, 250, 180, 0.35)', 'rgba(70, 110, 60, 0.28)']);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + between(-1.4, 1.4), y - up);
        g.stroke();
      }
      g.restore();
    };
    const far = wave(76, [[13, 1, 0.4], [7, 2, 2.1], [3, 5, 0]]);
    const near = wave(112, [[9, 1, 3.4], [8, 2, 0.6], [2, 6, 1]]);
    hill(far, '#c9cf94', '#93b27c', '#7ea370');
    const forest: readonly (readonly [number, number])[] = [[96, 5], [560, 6], [700, 3]];
    forest.forEach(([x, count]) => {
      for (let i = 0; i < count; i += 1) {
        const at = x + (i - count / 2) * 15 + between(-4, 4);
        put(g, 'spruce', at, far(at) + between(4, 12), between(0.4, 0.62), 0.92);
      }
    });
    // A little air in front of the trees
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = down(g, 20, 130, 'rgba(255, 214, 190, 0.5)', 'rgba(255, 214, 190, 0.05)');
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    put(g, 'yurt', 300, far(300) + 27, 0.72);
    put(g, 'yurt', 372, far(372) + 24, 0.6);
    hill(near, '#bdd077', '#8fb75c', '#76a550');
    [[34, 0.66], [52, 0.86], [452, 0.8], [472, 0.62], [640, 0.74]].forEach(([x, k]) => put(g, 'spruce', x!, near(x!) + 9, k!));
    out.hills = canvas;
  }

  /** Blades of grass that grow from y. */
  const grass = (g: Ctx, count: number, y: () => number, height: () => number, colours: readonly string[], width = 1.4): void => {
    for (let i = 0; i < count; i += 1) {
      const [x, foot, up, lean] = [between(0, W), y(), height(), between(-5, 5)];
      const [colour, thick] = [pick(colours), between(width * 0.6, width * 1.3)];
      const draw = (): void => {
        g.fillStyle = colour;
        g.beginPath();
        g.moveTo(x - thick, foot);
        g.quadraticCurveTo(x - thick * 0.4 + lean * 0.2, foot - up * 0.6, x + lean, foot - up);
        g.quadraticCurveTo(x + thick * 0.8 + lean * 0.3, foot - up * 0.5, x + thick, foot);
        g.fill();
      };
      draw();
      if (x < 12 || x > W - 12) everywhere(g, draw);
    }
  };
  const daisies = (g: Ctx, count: number, y: () => number, size: number): void => {
    for (let i = 0; i < count; i += 1) {
      const [x, at, r, heart] = [between(8, W - 8), y(), between(size * 0.7, size * 1.2), random() < 0.3];
      g.fillStyle = heart ? '#ffd23d' : '#fffaf0';
      for (let k = 0; k < 6; k += 1) {
        g.beginPath();
        g.ellipse(x + Math.cos(k * 1.05) * r, at + Math.sin(k * 1.05) * r * 0.8, r * 0.62, r * 0.5, k * 1.05, 0, 7);
        g.fill();
      }
      g.fillStyle = heart ? '#e8872a' : '#ffbe2e';
      g.beginPath();
      g.arc(x, at, r * 0.55, 0, 7);
      g.fill();
    }
  };
  const FRESH = ['#8fbb4a', '#a5cb58', '#79a843', '#bfd96c', '#699a3f'];
  const DEEP = ['#5f9440', '#6fa546', '#4f8339', '#86b94f'];

  // --- meadow: the far side of the road ----------------------------------------------------------------------------
  {
    const H = 86;
    const [canvas, g] = strip(H);
    g.fillStyle = down(g, 34, H, '#a9cc5e', '#7dac48');
    g.fillRect(0, 40, W, H - 40);
    grass(g, 900, () => between(40, 52), () => between(8, 17), FRESH);
    for (let i = 0; i < 14; i += 1) cloudOf(g, between(0, W), between(48, 80), between(40, 90), between(6, 12), pick(['#fdffb0', '#47803a']), 0.3);
    [[22, 'tulipRed', 0.46], [40, 'tulipPink', 0.36], [150, 'tulipRed', 0.42], [168, 'tulipYellow', 0.33], [262, 'tulipPink', 0.42], [352, 'tulipRed', 0.46], [370, 'tulipRed', 0.34], [470, 'tulipYellow', 0.4], [560, 'tulipPink', 0.44], [578, 'tulipRed', 0.38], [684, 'tulipRed', 0.44]].forEach(([x, name, k]) => put(g, name as string, x as number, between(50, 58), k as number));
    grass(g, 1300, () => between(52, H + 4), () => between(9, 19), FRESH);
    daisies(g, 46, () => between(48, 78), 1.7);
    out.meadow = canvas;
  }

  // --- the road and the grass on this side of it --------------------------------------------------------------------
  {
    const H = 150;
    const [canvas, g] = strip(H);
    g.fillStyle = down(g, 0, H, '#ffdcae', '#f9c48c', '#eeac73');
    g.fillRect(0, 10, W, H);
    for (let x = 0; x < W; x += 7) {
      // no straight line between the sand and the grass behind it
      g.beginPath();
      g.ellipse(x, 11, 6, between(1, 4), 0, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 26; i += 1) cloudOf(g, between(0, W), between(14, 80), between(30, 100), between(4, 9), pick(['#fff2d0', '#d98f58', '#fff2d0', '#c97c55']), 0.32);
    for (let i = 0; i < 700; i += 1) {
      g.fillStyle = pick(['rgba(160, 92, 50, 0.2)', 'rgba(255, 248, 224, 0.5)']);
      g.beginPath();
      g.ellipse(between(0, W), between(12, 92), between(0.6, 2.2), between(0.4, 1.1), 0, 0, 7);
      g.fill();
    }
    [[70, 30, 7], [212, 62, 9], [298, 24, 5], [420, 50, 8], [530, 28, 6], [642, 68, 10], [716, 36, 5]].forEach(([x, y, r]) => {
      cloudOf(g, x! + 2, y! + r! * 0.55, r! * 1.7, r! * 0.55, '#8a4a2a', 0.5);
      const stone = g.createRadialGradient(x! - r! * 0.4, y! - r! * 0.4, 0, x!, y!, r! * 1.2);
      stone.addColorStop(0, '#fff0dc');
      stone.addColorStop(1, '#c58d6c');
      g.globalAlpha = 1;
      g.fillStyle = stone;
      g.beginPath();
      g.ellipse(x!, y!, r!, r! * 0.66, 0.2, 0, 7);
      g.fill();
    });
    // The far edge: grass hangs over it and throws a shadow
    g.fillStyle = down(g, 10, 24, 'rgba(120, 66, 30, 0.02)', 'rgba(120, 66, 30, 0.3)', 'rgba(120, 66, 30, 0)');
    g.fillRect(0, 10, W, 14);
    grass(g, 1100, () => between(9, 16), () => between(8, 15), FRESH);
    // The near edge
    g.fillStyle = down(g, 92, 118, 'rgba(110, 58, 26, 0)', 'rgba(110, 58, 26, 0.35)');
    g.fillRect(0, 88, W, 30);
    g.fillStyle = down(g, 104, H, '#79ad49', '#5c9240');
    g.fillRect(0, 108, W, H);
    grass(g, 900, () => between(106, 122), () => between(12, 26), DEEP, 2);
    [[60, 'tulipRed', 0.62], [86, 'tulipPink', 0.5], [246, 'tulipYellow', 0.54], [402, 'tulipRed', 0.6], [430, 'tulipRed', 0.46], [610, 'tulipPink', 0.58]].forEach(([x, name, k]) => put(g, name as string, x as number, between(122, 130), k as number));
    grass(g, 1300, () => between(120, H + 8), () => between(14, 28), DEEP, 2.2);
    daisies(g, 26, () => between(114, 142), 2.6);
    out.road = canvas;
  }

  // --- clouds: soft, lit from below by the morning -------------------------------------------------------------------
  {
    const H = 240;
    const [canvas, g] = strip(H);
    const puff = (x: number, y: number, k: number): void => {
      const balls: readonly (readonly [number, number, number])[] = [[-44, 6, 20], [-22, -8, 26], [8, -16, 32], [38, -4, 25], [58, 8, 16], [-4, 8, 28], [26, 10, 24]];
      balls.forEach(([dx, dy, r]) => cloudOf(g, x + dx * k, y + dy * k + 5 * k, r * k * 1.5, r * k * 1.25, '#ffb9a8', 0.5));
      balls.forEach(([dx, dy, r]) => cloudOf(g, x + dx * k, y + dy * k - 2 * k, r * k * 1.35, r * k * 1.15, '#fffdf6', 0.95));
    };
    [[70, 66, 0.72], [330, 44, 0.86], [226, 176, 0.42], [470, 132, 0.6], [610, 60, 0.8], [706, 178, 0.5]].forEach(([x, y, k]) => puff(x!, y!, k!));
    out.clouds = canvas;
  }
  // Clouds have no edges to keep: a quarter of the pixels show the same. Grass hides what a lower quality does to it.
  const half = Object.assign(document.createElement('canvas'), { width: out.clouds.width / 2, height: out.clouds.height / 2 });
  const g = half.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(out.clouds, 0, 0, half.width, half.height);
  const quality = (name: string): number => (name === 'clouds' ? 0.8 : 0.7);
  return Object.fromEntries(Object.entries({ ...out, clouds: half }).map(([name, canvas]) => [name, canvas.toDataURL('image/webp', quality(name)).split(',')[1]!]));
}
