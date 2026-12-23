import type { Picture } from '../../share/picture';
import { picture as placed } from '../art/worn';
import type { ObstacleId } from '../runWords';
import { drawFlying, drawSitting, flyingFiles, loadImages, sittingFiles, SITTING_SIZE } from './pictures';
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
  readonly quote: string;
  /** Everything he ran into, in that order. None: a clean run. */
  readonly crashes: readonly Crash[];
  /** Sounds he caught, for the picture of a clean run. */
  readonly sounds: readonly string[];
  readonly outOf: string;
  readonly brand: string;
  readonly host: string;
}

type Ctx = CanvasRenderingContext2D;

const [W, H] = [1080, 1350];
const M = 64;
const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const UI = '"Onest Variable", "Segoe UI", sans-serif';
const FONTS = ['800 100px "Unbounded Variable"', '600 40px "Onest Variable"', '700 40px "Onest Variable"'] as const;
const PLUM = '#33193b';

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
const CAT = { x: 148, scale: 1.12 } as const;
/** The road to the right of him. */
const PILE = { x: 610, w: 462 } as const;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
/** Falls, and settles after one small hop. */
function drop(x: number): number {
  const p = clamp01(x);
  if (p < 0.62) return (p / 0.62) ** 2;
  const hop = (p - 0.62) / 0.38;
  return 1 - 0.09 * Math.sin(Math.PI * hop) * (1 - hop * 0.4);
}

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

function drawSky(ctx: Ctx): void {
  const sky = ctx.createLinearGradient(0, 0, 0, 1000);
  [[0, '#fff6de'], [0.3, '#ffe9c4'], [0.62, '#ffd4b0'], [0.86, '#f9bfbf']].forEach(([at, colour]) => sky.addColorStop(at as number, colour as string));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
}

function drawSun(ctx: Ctx, card: RunCardContent, reveal: number): void {
  const { x, y, r, rays } = SUN;
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 208, 110, 0.85)');
  glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.085;
  for (let i = 0; i < rays; i += 1) {
    const angle = (i * 2 * Math.PI) / rays - Math.PI / 2;
    // The rays count: as many are long as there are points
    const long = i < (rays * card.score) / 100;
    const to = r * (1.24 + (long ? 0.26 * easeOut(reveal * 1.4 - (i / rays) * 0.4) : 0));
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
  const shown = String(Math.round(card.score * easeOut(reveal * 1.2)));
  font(ctx, 800, card.score === 100 ? 132 : 164);
  ctx.fillText(shown, x - 4, y + 44);
  font(ctx, 700, 36, UI);
  ctx.fillText(card.outOf, x, y + 98);
}

function drawObstacle(ctx: Ctx, images: ReadonlyMap<string, HTMLImageElement>, { obstacle, sign }: Crash, x: number, scale: number): void {
  const { file, y: top, w, h } = placed(obstacle, scale);
  const image = images.get(file);
  const ground = FEET + 14;
  if (image) ctx.drawImage(image, x - w / 2, ground - 200 * scale + top, w, h);
  const y = ground - 200 * scale + top - 34;
  font(ctx, 800, SIGN_SIZE * Math.min(1, scale));
  const width = ctx.measureText(sign).width + 40;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.05);
  ctx.fillStyle = PLUM;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -46, width, 58, 18);
  ctx.moveTo(-14, 10);
  ctx.lineTo(0, 27);
  ctx.lineTo(14, 10);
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

function drawRunCard(ctx: Ctx, images: ReadonlyMap<string, HTMLImageElement>, card: RunCardContent, reveal: number): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  drawSky(ctx);
  const clouds = images.get('/run/clouds.webp');
  if (clouds) ctx.drawImage(clouds, -160, 40, STRIP_WIDTH * 1.9, 240 * 1.9);
  drawSun(ctx, card, reveal);
  STRIPS.forEach(({ name, bottom, height, from }) => {
    const strip = images.get(`/run/${name}.webp`);
    if (strip) ctx.drawImage(strip, -from * U, FLOOR - (bottom + height) * U, STRIP_WIDTH * U, height * U);
  });

  ctx.fillStyle = PLUM;
  ctx.textAlign = 'left';
  font(ctx, 700, 32, UI);
  ctx.fillText(card.brand, M, 92);
  const lines = twoLines(card.title);
  const size = Math.min(...lines.map((line) => fit(ctx, line, 800, 78, W - 2 * M)));
  font(ctx, 800, size);
  lines.forEach((line, i) => ctx.fillText(line, M, 188 + i * size * 1.12));

  if (card.crashes.length === 0) {
    const fly = easeOut(reveal * 1.2);
    drawFlying(ctx, images, -60 + 90 * fly - 40, 520 + 60 * (1 - fly), 1.02);
    card.sounds.slice(0, SHOWN).forEach((sound, i) => {
      if (reveal > 0.35 + i * 0.15) drawLight(ctx, sound, 700 + i * 130, 960 - i * 70, 56);
    });
  } else {
    const shown = card.crashes.slice(0, SHOWN);
    const scale = [1.4, 1.12, 0.84][shown.length - 1]!;
    shown.forEach((crash, i) => {
      const come = easeOut(reveal * 1.6 - 0.12 * i - 0.1);
      drawObstacle(ctx, images, crash, PILE.x + ((i + 0.5) * PILE.w) / shown.length + 640 * (1 - come), scale);
    });
    const [w, h] = [SITTING_SIZE.w * CAT.scale, SITTING_SIZE.h * CAT.scale];
    const top = FEET + 26 - h;
    ctx.fillStyle = 'rgba(120, 50, 30, 0.26)';
    ctx.beginPath();
    ctx.ellipse(CAT.x + w * 0.5, FEET + 14, w * 0.44 * (0.4 + 0.6 * drop(reveal * 1.5)), 22, 0, 0, 7);
    ctx.fill();
    drawSitting(ctx, images, CAT.x, -h + (top + h) * drop(reveal * 1.5), CAT.scale, card.crashes.map((c) => c.obstacle));
  }
  drawPlate(ctx, card);
  ctx.restore();
}

/** What the accent has done to the cat: the picture on the report, and the one that goes to friends. */
export function runCard(card: RunCardContent): Picture {
  const cat = card.crashes.length === 0 ? flyingFiles : sittingFiles(card.crashes.map((c) => c.obstacle));
  const files = ['/run/clouds.webp', ...STRIPS.map((s) => `/run/${s.name}.webp`), ...card.crashes.map((c) => `/run/${c.obstacle}.webp`), ...cat];
  let images: ReadonlyMap<string, HTMLImageElement> = new Map();
  return {
    width: W,
    height: H,
    fileName: `lip-check-${card.score}.png`,
    load: async () => {
      const text = `${card.title} ${card.persona} ${card.brand} ${card.outOf}`; // letters of another script are a file of their own
      await Promise.allSettled(FONTS.map((f) => document.fonts.load(f, text)));
      const missing = files.filter((file) => !images.has(file)); // sharing tries again what the first look did not get
      images = new Map([...images, ...(await loadImages(missing))]);
    },
    draw: (ctx, reveal) => drawRunCard(ctx, images, card, reveal),
  };
}
