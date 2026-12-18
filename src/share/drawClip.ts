import type { ArticulationClass } from '../lips/types';
import { drawMouthFrame, type Rect } from '../render/drawMouthFrame';
import { LIVE_STYLE, scaleStyle } from '../render/drawLips';
import { CROP_SIZE } from '../tracking/mouthCrop';
import type { RecordedFrame } from '../tracking/takeRecorder';
import { CLIP, frameForProgress, sceneAt, type ClipScene } from './clipTimeline';

export type ClipTone = 'good' | 'bad' | 'neutral';

export interface ClipMark {
  readonly wrong: string;
  readonly fix: string;
  readonly rest: string;
}

export interface ClipWord {
  readonly word: string;
  readonly soundLetters: number;
  /** Short localised verdict: "clean", "sounds like V", … */
  readonly verdict: string;
  readonly tone: ClipTone;
  readonly mark: ClipMark | null;
  readonly focus: ArticulationClass | null;
  readonly window: readonly [number, number];
  readonly keyFrameIndex: number;
  readonly frames: readonly RecordedFrame[];
}

export interface ClipLabels {
  readonly title: string;
  readonly tier: string;
  readonly outOf: string;
  readonly cta: string;
  readonly brand: string;
  readonly store: string;
  /** "Word 1 of 3", per word. */
  readonly progress: readonly string[];
}

export interface ClipContent {
  readonly words: readonly ClipWord[];
  readonly score: number;
  readonly labels: ClipLabels;
}

const C = {
  orange: '#FF6A13',
  ink: '#1C1612',
  ink2: '#6E6158',
  paper: '#FFFAF4',
  night: '#15100D',
  night2: '#241B16',
  nightInk: '#F6EEE6',
  nightInk2: '#B9ACA1',
  good: '#0E9F62',
  bad: '#D61F57',
} as const;
const TONE: Readonly<Record<ClipTone, string>> = { good: C.good, bad: C.bad, neutral: C.orange };
const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const UI = '"Onest Variable", "Segoe UI", sans-serif';
const W = CLIP.width;
const H = CLIP.height;
const CROP_RECT: Rect = { x: 40, y: 170, w: 640, h: 427 };
const TITLE_MARK: ClipMark = { wrong: 'V', fix: 'W', rest: 'ELL' };

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
const span = (p: number, from: number, to: number): number => clamp01((p - from) / (to - from));

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, family = DISPLAY): void {
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
}

/** Largest size ≤ maxSize at which `text` fits in maxWidth. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxSize: number, weight = 800): number {
  setFont(ctx, weight, 100);
  const width = ctx.measureText(text).width;
  return width > 0 ? Math.min(maxSize, (maxWidth / width) * 100) : maxSize;
}

function centered(ctx: CanvasRenderingContext2D, text: string, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, W / 2, y);
}

function wrapCentered(ctx: CanvasRenderingContext2D, text: string, y: number, maxWidth: number, lineHeight: number, color: string): void {
  const lines = text.split(' ').reduce<string[]>((acc, word) => {
    const last = acc[acc.length - 1];
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxWidth) return [...acc.slice(0, -1), `${last} ${word}`];
    return [...acc, word];
  }, []);
  lines.forEach((line, i) => centered(ctx, line, y + i * lineHeight, color));
}

function pill(ctx: CanvasRenderingContext2D, rect: Rect): void {
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
}

interface MarkStyle {
  readonly text: string;
  readonly strike: string;
  readonly fix: string;
}

/** The app's teacher mark: wrong letters struck with a marker, the right ones scribbled above. */
function drawCorrection(ctx: CanvasRenderingContext2D, mark: ClipMark, y: number, size: number, style: MarkStyle, strike: number, fix: number): void {
  setFont(ctx, 800, size);
  ctx.textAlign = 'left';
  const wrongW = ctx.measureText(mark.wrong).width;
  const x0 = W / 2 - (wrongW + ctx.measureText(mark.rest).width) / 2;
  ctx.fillStyle = style.text;
  ctx.fillText(mark.wrong, x0, y);
  ctx.fillText(mark.rest, x0 + wrongW, y);
  if (strike > 0) {
    const x1 = x0 - size * 0.08;
    const x2 = x1 + (wrongW + size * 0.16) * strike;
    ctx.strokeStyle = style.strike;
    ctx.lineWidth = size * 0.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y - size * 0.3);
    ctx.lineTo(x2, y - size * 0.3 - size * 0.14 * strike);
    ctx.stroke();
  }
  if (fix <= 0) return;
  ctx.save();
  ctx.translate(x0 + wrongW / 2, y - size * 0.95);
  ctx.rotate(-0.16);
  const scale = 0.6 + 0.4 * easeOut(fix);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp01(fix * 1.5);
  setFont(ctx, 800, size * 0.56);
  ctx.textAlign = 'center';
  ctx.fillStyle = style.fix;
  ctx.fillText(mark.fix, 0, 0);
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, content: ClipContent, p: number): void {
  ctx.fillStyle = C.orange;
  ctx.fillRect(0, 0, W, H);
  const style = { text: C.ink, strike: C.paper, fix: C.paper };
  const size = fitSize(ctx, TITLE_MARK.wrong + TITLE_MARK.rest, 560, 200);
  drawCorrection(ctx, TITLE_MARK, 700, size, style, easeOut(span(p, 0.2, 0.45)), span(p, 0.45, 0.7));
  setFont(ctx, 700, 52);
  wrapCentered(ctx, content.labels.title, 900, 600, 66, C.ink);
  setFont(ctx, 600, 34, UI);
  centered(ctx, content.labels.brand, 1190, C.ink);
}

function drawPromptWord(ctx: CanvasRenderingContext2D, word: ClipWord, y: number): void {
  const upper = word.word.toUpperCase();
  setFont(ctx, 800, fitSize(ctx, upper, 600, 150));
  ctx.textAlign = 'left';
  const head = upper.slice(0, word.soundLetters);
  const headW = ctx.measureText(head).width;
  const x0 = W / 2 - (headW + ctx.measureText(upper.slice(word.soundLetters)).width) / 2;
  ctx.fillStyle = C.orange;
  ctx.fillText(head, x0, y);
  ctx.fillStyle = C.nightInk;
  ctx.fillText(upper.slice(word.soundLetters), x0 + headW, y);
}

function drawCrop(ctx: CanvasRenderingContext2D, word: ClipWord, p: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(CROP_RECT.x, CROP_RECT.y, CROP_RECT.w, CROP_RECT.h, 36);
  ctx.clip();
  ctx.fillStyle = C.night2;
  ctx.fillRect(CROP_RECT.x, CROP_RECT.y, CROP_RECT.w, CROP_RECT.h);
  const index = frameForProgress(word.window, word.keyFrameIndex, p);
  const frame = index >= 0 ? word.frames[index] : undefined;
  const k = CROP_RECT.w / CROP_SIZE.w;
  if (frame) {
    const judged = p >= CLIP.playShare;
    drawMouthFrame(ctx, frame, CROP_RECT, { overlay: scaleStyle(LIVE_STYLE, k * 0.7), focus: judged ? word.focus : null, focusColor: TONE[word.tone], strokeScale: k });
  }
  ctx.restore();
}

function drawVerdict(ctx: CanvasRenderingContext2D, word: ClipWord, y: number, appear: number): void {
  setFont(ctx, 700, 40, UI);
  const w = ctx.measureText(word.verdict).width + 72;
  const h = 80;
  ctx.save();
  ctx.globalAlpha = appear;
  ctx.translate(W / 2, y);
  ctx.scale(0.9 + 0.1 * appear, 0.9 + 0.1 * appear);
  ctx.fillStyle = TONE[word.tone];
  pill(ctx, { x: -w / 2, y: -h / 2, w, h });
  ctx.fill();
  ctx.fillStyle = word.tone === 'neutral' ? C.ink : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(word.verdict, 0, 3);
  ctx.restore();
}

function drawWord(ctx: CanvasRenderingContext2D, content: ClipContent, index: number, p: number): void {
  const word = content.words[index];
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  if (!word) return;
  setFont(ctx, 600, 34, UI);
  centered(ctx, content.labels.progress[index] ?? '', 120, C.nightInk2);
  drawCrop(ctx, word, p);
  const judgedAt = CLIP.playShare;
  if (p >= judgedAt && word.mark) {
    const size = fitSize(ctx, word.mark.wrong + word.mark.rest, 600, 150);
    const style = { text: C.nightInk, strike: C.bad, fix: C.good };
    drawCorrection(ctx, word.mark, 840, size, style, easeOut(span(p, judgedAt, judgedAt + 0.12)), span(p, judgedAt + 0.1, judgedAt + 0.25));
  } else {
    drawPromptWord(ctx, word, 840);
  }
  if (p >= judgedAt) drawVerdict(ctx, word, 990, easeOut(span(p, judgedAt, judgedAt + 0.15)));
  setFont(ctx, 600, 30, UI);
  centered(ctx, content.labels.brand, 1210, C.nightInk2);
}

function drawScore(ctx: CanvasRenderingContext2D, content: ClipContent, p: number): void {
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  const shown = String(Math.round(content.score * easeOut(span(p, 0.05, 0.45))));
  setFont(ctx, 800, fitSize(ctx, '100', 620, 300));
  centered(ctx, shown, 620, C.ink);
  setFont(ctx, 600, 40, UI);
  centered(ctx, content.labels.outOf, 700, C.ink2);
  setFont(ctx, 700, 54);
  wrapCentered(ctx, content.labels.tier, 820, 640, 64, C.ink);
  ctx.fillStyle = C.orange;
  ctx.fillRect(0, 960, W, H - 960);
  setFont(ctx, 700, 50);
  wrapCentered(ctx, content.labels.cta, 1060, 620, 62, C.ink);
  setFont(ctx, 600, 30, UI);
  centered(ctx, content.labels.store, 1185, C.ink);
  setFont(ctx, 700, 30, UI);
  centered(ctx, content.labels.brand, 1228, C.ink);
}

/** Paints the share clip at time `t` (ms). Pure drawing: the same call renders a preview or a recorded frame. */
export function drawClipFrame(ctx: CanvasRenderingContext2D, content: ClipContent, scenes: readonly ClipScene[], t: number): void {
  const at = sceneAt(scenes, t);
  if (!at) return;
  ctx.textBaseline = 'alphabetic';
  if (at.scene.kind === 'title') drawTitle(ctx, content, at.progress);
  else if (at.scene.kind === 'word') drawWord(ctx, content, at.scene.index, at.progress);
  else drawScore(ctx, content, at.progress);
}
