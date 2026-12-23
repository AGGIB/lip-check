import type { Picture } from '../../share/picture';
import { atMost, type ArtStore } from '../art/artStore';
import { STRIP_FILES } from '../art/stageArt';
import { picture as placed } from '../art/worn';
import type { ObstacleId } from '../runWords';
import { art } from '../useArt';
import { arrived, counted, fallen, flown, grown, isLit } from './entrance';
import { drawParts, rehearse, type Part } from './parts';
import { drawFlying, drawSitting, flyingFiles, sittingFiles, SITTING_SIZE, type Images } from './pictures';
import { signPlaces, type Sign } from './signs';
import { slices } from './slices';
import { twoLines } from './twoLines';

export interface Crash {
  readonly obstacle: ObstacleId;
  /** The word on the obstacle. */
  readonly sign: string;
}

export interface RunCardContent {
  readonly score: number;
  /** Two short lines: what my accent has done to the cat. */
  readonly title: string;
  readonly persona: string;
  /** Everything he ran into, in that order. None: a clean run. */
  readonly crashes: readonly Crash[];
  /** Sounds he caught, for the picture of a clean run. */
  readonly sounds: readonly string[];
  readonly outOf: string;
  readonly brand: string;
  readonly host: string;
}

type Ctx = CanvasRenderingContext2D;
type Box = readonly [x: number, y: number, w: number, h: number];

const [W, H] = [1080, 1350];
const M = 64;
const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const UI = '"Onest Variable", "Segoe UI", sans-serif';
const FONTS = ['800 100px "Unbounded Variable"', '600 40px "Onest Variable"', '700 40px "Onest Variable"'] as const;
const PLUM = '#33193b';
/** Longer than that nobody waits for a picture or a font: a card with a gap in it is better than an empty one, and the share sheet only opens soon after the tap. */
const PATIENCE_MS = 3000;

/** Pixels of the card per unit of the stage, and where its lower edge lies. */
const U = 1.95;
const FEET = 1196;
const FLOOR = FEET + 74 * U;
/** How far each strip has moved: a part of the world worth looking at. */
const STRIPS = [
  { name: 'mountains', bottom: 182, height: 210, from: 96 },
  { name: 'hills', bottom: 124, height: 170, from: 212 },
  { name: 'meadow', bottom: 96, height: 86, from: 40 },
  { name: 'road', bottom: -34, height: 150, from: 20 },
] as const;
const STRIP_WIDTH = 1520;
const SUN = { x: 782, y: 520, r: 168, rays: 30 } as const;
/** More of them would hide each other. He wears a piece of every one anyway. */
const SHOWN = 3;
const SIGN_SIZE = 34;
/** Words up to this long stand right above their things. A longer one among them, and they make room for each other. */
const SHORT_SIGN = 5;
const CAT = { x: 148, scale: 1.12 } as const;
/** The road to the right of him. */
const PILE = { x: 610, w: 462 } as const;
/** Where the parts lie in the finished picture, with some air around them. What is cut off lies outside of the card. */
const WORLD_BOX: Box = [0, 560, W, H - 560];
const TITLE_BOX: Box = [0, 40, W, 280];
const SITTING_BOX: Box = [0, 400, 640, 840];
const FLYING_BOX: Box = [0, 490, 740, 720];
const PLATE_BOX: Box = [0, 1236, W, 96];

const HERE = [0, 0] as const;

function font(ctx: Ctx, weight: number, size: number, family = DISPLAY): void {
  ctx.font = `${weight} ${size.toFixed(1)}px ${family}`;
  ctx.letterSpacing = family === DISPLAY ? `${(-size * 0.045).toFixed(1)}px` : '0px';
}

/** The largest size up to `max` at which the text is not wider than `width`. */
function fit(ctx: Ctx, text: string, weight: number, max: number, width: number, family = DISPLAY): number {
  font(ctx, weight, max, family);
  const size = Math.min(max, (max * width) / Math.max(1, ctx.measureText(text).width));
  font(ctx, weight, size, family);
  return size;
}

/** Everything that stays still behind the rays of the sun. */
function drawSky(ctx: Ctx, images: Images): void {
  const sky = ctx.createLinearGradient(0, 0, 0, 1000);
  [[0, '#fff6de'], [0.3, '#ffe9c4'], [0.62, '#ffd4b0'], [0.86, '#f9bfbf']].forEach(([at, colour]) => sky.addColorStop(at as number, colour as string));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const clouds = images.get('/run/clouds.webp');
  if (clouds) ctx.drawImage(clouds, -160, 40, STRIP_WIDTH * 1.9, 240 * 1.9);
  const { x, y, r } = SUN;
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 208, 110, 0.85)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
}

function drawSun(ctx: Ctx, card: RunCardContent, reveal: number): void {
  const { x, y, r, rays } = SUN;
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.085;
  for (let i = 0; i < rays; i += 1) {
    const angle = (i * 2 * Math.PI) / rays - Math.PI / 2;
    // The rays count: as many are long as there are points
    const long = i < (rays * card.score) / 100;
    const to = r * (1.24 + (long ? 0.26 * grown(reveal, i, rays) : 0));
    ctx.strokeStyle = i % 2 ? '#ffc53a' : '#ff9d1c';
    ctx.globalAlpha = long ? 1 : 0.45;
    ctx.beginPath();
    ctx.moveTo(x + r * 1.14 * Math.cos(angle), y + r * 1.14 * Math.sin(angle));
    ctx.lineTo(x + to * Math.cos(angle), y + to * Math.sin(angle));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffb92e';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = PLUM;
  ctx.textAlign = 'center';
  const shown = String(Math.round(card.score * counted(reveal)));
  font(ctx, 800, card.score === 100 ? 132 : 164);
  ctx.fillText(shown, x - 4, y + 44);
  font(ctx, 700, 36, UI);
  ctx.fillText(card.outOf, x, y + 98);
}

function drawWorld(ctx: Ctx, images: Images): void {
  STRIPS.forEach(({ name, bottom, height, from }) => {
    const strip = images.get(`/run/${name}.webp`);
    if (strip) ctx.drawImage(strip, -from * U, FLOOR - (bottom + height) * U, STRIP_WIDTH * U, height * U);
  });
}

function drawTitle(ctx: Ctx, card: RunCardContent): void {
  ctx.fillStyle = PLUM;
  ctx.textAlign = 'left';
  font(ctx, 700, 32, UI);
  ctx.fillText(card.brand, M, 92);
  const lines = twoLines(card.title);
  const size = Math.min(...lines.map((line) => fit(ctx, line, 800, 78, W - 2 * M)));
  font(ctx, 800, size);
  lines.forEach((line, i) => ctx.fillText(line, M, 188 + i * size * 1.12));
}

interface Pile {
  /** Each in the middle of its place on the road. */
  readonly things: readonly (Crash & { readonly x: number })[];
  readonly scale: number;
  readonly crowded: boolean;
}

function pileOf(crashes: readonly Crash[]): Pile {
  return {
    things: crashes.map((crash, i) => ({ ...crash, x: PILE.x + ((i + 0.5) * PILE.w) / crashes.length })),
    scale: [1.4, 1.12, 0.84][crashes.length - 1]!,
    crowded: crashes.some(({ sign }) => sign.length > SHORT_SIGN),
  };
}

/** The obstacle with its sign, which stands above it. */
function obstacleBox({ things, scale, crowded }: Pile, i: number): Box {
  const { obstacle, x } = things[i]!;
  const { y, w, h } = placed(obstacle, scale);
  const half = Math.ceil(Math.max(w / 2, crowded ? 230 : 170)) + 10;
  const above = crowded ? 260 : 110;
  const top = Math.floor(FEET + 14 - 200 * scale + y);
  return [Math.floor(x) - half, top - above, 2 * half, Math.ceil(h) + above + 10];
}

/** Every sign right above its thing. Sets the font they are written in. */
function signsOf(ctx: Ctx, { things, scale }: Pile): readonly Sign[] {
  font(ctx, 800, SIGN_SIZE * Math.min(1, scale));
  return things.map(({ obstacle, sign, x }) => ({ x, y: FEET + 14 - 200 * scale + placed(obstacle, scale).y - 34, w: ctx.measureText(sign).width + 40 }));
}

function drawObstacle(ctx: Ctx, images: Images, pile: Pile, i: number): void {
  const { scale, crowded } = pile;
  const { obstacle, sign, x } = pile.things[i]!;
  const { file, y: top, w, h } = placed(obstacle, scale);
  const image = images.get(file);
  if (image) ctx.drawImage(image, x - w / 2, FEET + 14 - 200 * scale + top, w, h);
  const signs = signsOf(ctx, pile);
  const [own, place] = [signs[i]!, (crowded ? signPlaces(signs, W) : signs)[i]!];
  // Wherever the sign has gone, its tail points at the thing: from between the round corners.
  const [aside, reach] = [own.x - place.x, place.w / 2 - 34];
  const tail = Math.max(-reach, Math.min(reach, aside));
  ctx.save();
  ctx.translate(place.x, place.y);
  ctx.rotate(-0.05);
  ctx.fillStyle = PLUM;
  ctx.beginPath();
  ctx.roundRect(-place.w / 2, -46, place.w, 58, 18);
  ctx.moveTo(tail - 14, 10);
  ctx.lineTo(aside, 27 + own.y - place.y);
  ctx.lineTo(tail + 14, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText(sign, 0, -5);
  ctx.restore();
}

function drawLight(ctx: Ctx, sound: string, x: number, y: number, r: number): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 1.9);
  glow.addColorStop(0, 'rgba(255, 224, 140, 0.95)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  const ball = ctx.createRadialGradient(x, y, 0, x, y, r);
  [[0.3, '#fff7c9'], [0.62, '#ffe39a'], [1, '#ffb97e']].forEach(([at, colour]) => ball.addColorStop(at as number, colour as string));
  ctx.fillStyle = ball;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#b4530d';
  ctx.textAlign = 'center';
  font(ctx, 800, r * 0.62);
  ctx.fillText(sound, x, y + r * 0.23);
}

function drawPlate(ctx: Ctx, card: RunCardContent): void {
  const [y, h] = [1246, 76];
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(M - 20, y, W - 2 * M + 40, h, h / 2);
  ctx.fill();
  font(ctx, 600, 30, UI);
  const host = ctx.measureText(card.host).width;
  ctx.fillStyle = '#6d5276';
  ctx.textAlign = 'right';
  ctx.fillText(card.host, W - M - 12, y + 48);
  ctx.fillStyle = PLUM;
  ctx.textAlign = 'left';
  fit(ctx, card.persona, 800, 38, W - 2 * M - host - 70);
  ctx.fillText(card.persona, M + 14, y + 51);
}

/** After a run with crashes: he sits there in all he has run into, and it lies next to him. */
function crashParts(images: Images, crashes: readonly Crash[]): readonly Part[] {
  const pile = pileOf(crashes.slice(0, SHOWN));
  const things = pile.things.map((_, i): Part => ({ box: obstacleBox(pile, i), paint: (ctx) => drawObstacle(ctx, images, pile, i), way: (reveal) => [640 * (1 - arrived(reveal, i)), 0] }));
  const [w, h] = [SITTING_SIZE.w * CAT.scale, SITTING_SIZE.h * CAT.scale];
  const top = FEET + 26 - h;
  const shadow: Part = {
    live: (ctx, reveal) => {
      ctx.fillStyle = 'rgba(120, 50, 30, 0.26)';
      ctx.beginPath();
      ctx.ellipse(CAT.x + w * 0.5, FEET + 14, w * 0.44 * (0.4 + 0.6 * fallen(reveal)), 22, 0, 0, 7);
      ctx.fill();
    },
  };
  const cat: Part = {
    box: SITTING_BOX,
    paint: (ctx) => drawSitting(ctx, images, CAT.x, top, CAT.scale, crashes.map((c) => c.obstacle)),
    way: (reveal) => [0, (top + h) * (fallen(reveal) - 1)],
  };
  return [...things, shadow, cat];
}

/** After a clean run: he flies past the sun, after the sounds he has caught. */
function cleanParts(images: Images, sounds: readonly string[]): readonly Part[] {
  const cat: Part = { box: FLYING_BOX, paint: (ctx) => drawFlying(ctx, images, -10, 520, 1.02), way: (reveal) => [90 * (flown(reveal) - 1), 60 * (1 - flown(reveal))] };
  const lights = sounds.slice(0, SHOWN).map((sound, i): Part => {
    const [x, y, r] = [700 + i * 130, 960 - i * 70, 56];
    return { box: [x - 2 * r, y - 2 * r, 4 * r, 4 * r], paint: (ctx) => drawLight(ctx, sound, x, y, r), way: (reveal) => (isLit(reveal, i) ? HERE : null) };
  });
  return [cat, ...lights];
}

/** From the back to the front. */
const cardParts = (images: Images, card: RunCardContent): readonly Part[] => [
  { box: [0, 0, W, H], paint: (ctx) => drawSky(ctx, images) },
  { live: (ctx, reveal) => drawSun(ctx, card, reveal) },
  { box: WORLD_BOX, paint: (ctx) => drawWorld(ctx, images) },
  { box: TITLE_BOX, paint: (ctx) => drawTitle(ctx, card) },
  ...(card.crashes.length === 0 ? cleanParts(images, card.sounds) : crashParts(images, card.crashes)),
  { box: PLATE_BOX, paint: (ctx) => drawPlate(ctx, card) },
];

/** What the accent has done to the cat: the picture on the report, and the one that goes to friends. */
export function runCard(card: RunCardContent, pictures: ArtStore<HTMLImageElement> = art): Picture {
  const cat = card.crashes.length === 0 ? flyingFiles : sittingFiles(card.crashes.map((c) => c.obstacle));
  const files = [...STRIP_FILES, ...card.crashes.map((c) => `/run/${c.obstacle}.webp`), ...cat];
  const text = `${card.title} ${card.persona} ${card.brand} ${card.outOf}`; // letters of another script are a file of their own
  const fonts = (): Promise<unknown> => Promise.allSettled(FONTS.map((f) => document.fonts.load(f, text)));
  const fresh = (): readonly Part[] => cardParts(pictures.get(files), card);
  let layers: readonly Part[] | null = null;
  let rehearsal: Promise<void> | null = null;
  /** The canvas the entrance plays on. */
  let stage: Ctx | null = null;
  return {
    width: W,
    height: H,
    fileName: `lip-check-${card.score}.png`,
    load: async () => void (await Promise.all([atMost(fonts(), PATIENCE_MS), pictures.load(files, PATIENCE_MS)])), // sharing asks again for what did not arrive in time
    isReady: () => pictures.has(files) && FONTS.every((f) => document.fonts.check(f, text)),
    draw: (ctx, reveal) => {
      // The show is over with its last frame on its own canvas, or with any finished picture when no entrance plays.
      // Sharing in the middle of it paints the finished picture on a canvas of its own, and the entrance goes on in its layers.
      if (reveal < 1) stage = ctx;
      else if (stage === ctx || stage === null) [layers, rehearsal, stage] = [null, null, null];
      drawParts(ctx, reveal < 1 ? (layers ?? fresh()) : fresh(), reveal); // the last frame is painted in one go
    },
    rehearse: () => {
      if (rehearsal) return rehearsal;
      const coming = rehearse(fresh(), slices()).then((ready) => {
        if (rehearsal === coming) layers = ready; // a show that is over by now has no use for them
      });
      rehearsal = coming;
      return coming;
    },
  };
}
