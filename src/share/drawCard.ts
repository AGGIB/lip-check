import { drawLipPrint, lipPrintLines } from '../render/lipPrint';
import { placeMouth } from '../render/lipShapes';
import type { CardContent, CardWord } from './cardContent';

export const CARD = { width: 1080, height: 1350 } as const;
export const CARD_FONTS = ['800 100px "Unbounded Variable"', '600 40px "Onest Variable"', '700 40px "Onest Variable"'] as const;

const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const UI = '"Onest Variable", "Segoe UI", sans-serif';
const INK = '#1C1612';
const PAPER = '#FFFAF4';
const COURSE = { en: '#FF6A13', es: '#FFC21A' } as const;
const M = 64;
const W = CARD.width;
const H = CARD.height;
/** The print lives above this line, the words below it. */
const HORIZON = 846;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, family = DISPLAY): void {
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
  ctx.letterSpacing = family === DISPLAY ? `${(-size * 0.045).toFixed(1)}px` : '0px';
}

function fitted(ctx: CanvasRenderingContext2D, text: string, weight: number, maxSize: number, maxWidth: number, family = DISPLAY): number {
  setFont(ctx, weight, maxSize, family);
  const size = Math.min(maxSize, (maxSize * maxWidth) / Math.max(1, ctx.measureText(text).width));
  setFont(ctx, weight, size, family);
  return size;
}

function marker(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = size * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - size * 0.06, y - size * 0.26);
  ctx.quadraticCurveTo(x + w * 0.5, y - size * 0.44, x + w + size * 0.06, y - size * 0.42);
  ctx.stroke();
  ctx.restore();
}

function check(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.17;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.3);
  ctx.lineTo(x + size * 0.26, y - size * 0.04);
  ctx.lineTo(x + size * 0.78, y - size * 0.62);
  ctx.stroke();
  ctx.restore();
}

/** One word, right-aligned to `right`: "well ✓", or the word struck out with what was heard next to it. */
function drawWord(ctx: CanvasRenderingContext2D, item: CardWord, right: number, y: number, size: number): void {
  setFont(ctx, 700, size, UI);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  if (item.state === 'mistake' && item.heard) {
    const heardW = ctx.measureText(item.heard).width;
    const wordW = ctx.measureText(item.word).width;
    const gap = size * 0.4;
    ctx.fillText(item.heard, right - heardW, y);
    const x = right - heardW - gap - wordW;
    ctx.fillText(item.word, x, y);
    marker(ctx, x, y, wordW, size * 0.9);
    return;
  }
  const mark = item.state === 'clean' ? size * 1.12 : 0;
  const text = item.state === 'almost' ? `${item.word} ~` : item.state === 'unclear' ? `${item.word} ?` : item.word;
  ctx.fillText(text, right - mark - ctx.measureText(text).width, y);
  if (mark > 0) check(ctx, right - size * 0.78, y, size);
}

/**
 * The collectible card. `reveal` 0–1 lets the voice spread from the lips when the card first appears; 1 is the finished
 * card that gets shared.
 */
export function drawCard(ctx: CanvasRenderingContext2D, card: CardContent, reveal = 1): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COURSE[card.course];
  ctx.fillRect(0, 0, W, H);

  // The print: this person's lips, and the word they said running outwards.
  const mouth = placeMouth(card.print.mouth, W / 2, 470, 210);
  const grown = easeOut(reveal);
  const lines = lipPrintLines({ mouth, voice: card.print.voice, inside: 8, outside: Math.max(1, Math.round(26 * grown)), gap: 0.085, swing: 2.1 * grown });
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, HORIZON);
  ctx.clip();
  drawLipPrint(ctx, lines, { line: INK, cavity: INK, teeth: PAPER, tongue: '#FF7A80', width: 5, near: 1, far: 0.75 }, mouth);
  ctx.restore();

  // Header, on plates of the card's own colour so the lines pass behind it.
  setFont(ctx, 700, 34, UI);
  ctx.textAlign = 'left';
  const plate = (x: number, w: number): void => {
    ctx.fillStyle = COURSE[card.course];
    ctx.beginPath();
    ctx.roundRect(x - 22, 40, w + 44, 66, 33);
    ctx.fill();
    ctx.fillStyle = INK;
  };
  plate(M, ctx.measureText(card.brand).width);
  ctx.fillText(card.brand, M, 85);
  const nameW = ctx.measureText(card.courseName).width;
  plate(W - M - nameW, nameW);
  ctx.fillText(card.courseName, W - M - nameW, 85);

  // Who you are.
  ctx.fillStyle = COURSE[card.course];
  ctx.fillRect(0, HORIZON, W, H - HORIZON);
  ctx.fillStyle = INK;
  fitted(ctx, card.headline, 800, 92, W - 2 * M);
  ctx.fillText(card.headline, M, 944);
  if (card.quote) {
    fitted(ctx, card.quote, 600, 44, W - 2 * M, UI);
    ctx.fillText(card.quote, M, 1010);
  }

  // The number and what it is made of.
  const base = 1240;
  const shown = String(Math.round(card.score * easeOut(reveal * 1.2)));
  setFont(ctx, 800, 236);
  let x = M - 10;
  if (card.before !== null) {
    setFont(ctx, 800, 120);
    const old = String(card.before);
    const oldW = ctx.measureText(old).width;
    ctx.fillText(old, x, base);
    marker(ctx, x, base, oldW, 120);
    x += oldW + 44;
    setFont(ctx, 800, 236);
  }
  ctx.fillText(shown, x, base);
  const listed = card.words.slice(0, 5);
  const size = listed.length > 3 ? 36 : 48;
  const step = listed.length > 3 ? 46 : 64;
  listed.forEach((word, i) => drawWord(ctx, word, W - M, base - (listed.length - 1 - i) * step, size));

  setFont(ctx, 600, 32, UI);
  ctx.textAlign = 'left';
  ctx.fillText(card.host, M, 1304);
  ctx.restore();
}

/** Renders the finished card to a PNG, on the device. */
export async function renderCard(card: CardContent): Promise<File> {
  await Promise.all(CARD_FONTS.map((f) => document.fonts.load(f)));
  const canvas = document.createElement('canvas');
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  drawCard(ctx, card);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('the card could not be saved as an image');
  return new File([blob], `lip-check-${card.score}.png`, { type: 'image/png' });
}
