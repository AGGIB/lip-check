import type { Sound } from '../drills/drills';
import type { ArticulationClass } from '../lips/types';
import { LIVE_STYLE, scaleStyle, trackedMouth } from '../render/drawLips';
import { closeUpMap, drawMouthFrame, type Rect } from '../render/drawMouthFrame';
import { drawLipPrint, lipPrintLines } from '../render/lipPrint';
import { placeMouth } from '../render/lipShapes';
import { drawnVoice, SPEECH_OF, speakingAt } from '../render/speaking';
import type { VerdictTone } from '../screens/test/verdict';
import type { RecordedFrame } from '../tracking/takeRecorder';
import type { CardContent } from './cardContent';
import { CLIP, frameForProgress, sceneAt, type ClipScene } from './clipTimeline';
import { CARD, drawCard } from './drawCard';

export interface ClipCorrection {
  readonly before: string;
  readonly wrong: string;
  readonly fix: string;
  readonly rest: string;
}

export interface ClipWord {
  readonly word: string;
  /** The judged letters: [start, end). */
  readonly mark: readonly [number, number];
  /** Short localised verdict: "clean", "heard sink", … */
  readonly verdict: string;
  readonly tone: VerdictTone;
  readonly correction: ClipCorrection | null;
  readonly focus: ArticulationClass | null;
  readonly window: readonly [number, number];
  readonly keyFrameIndex: number;
  readonly frames: readonly RecordedFrame[];
  readonly voice: readonly (readonly number[])[];
}

export interface ClipLabels {
  readonly title: string;
  readonly cta: string;
  readonly store: string;
}

export interface ClipContent {
  readonly words: readonly ClipWord[];
  readonly card: CardContent;
  readonly labels: ClipLabels;
  /** The sound the drawn mouth says on the title. */
  readonly lead: Sound;
}

const INK = '#1C1612';
const PAPER = '#FFFAF4';
const NIGHT = '#15100D';
const COURSE = { en: '#FF6A13', es: '#FFC21A' } as const;
const TONE: Readonly<Record<VerdictTone, string>> = { good: '#4FD896', bad: '#FF7DA2', almost: '#FFD257', neutral: PAPER };
const DISPLAY = '"Unbounded Variable", "Arial Black", sans-serif';
const UI = '"Onest Variable", "Segoe UI", sans-serif';
const W = CLIP.width;
const H = CLIP.height;
/** Square window onto the lips; the 3:2 close-up fills it and spills over both sides. */
const LIPS_H = 760;
const LIPS: Rect = { x: (W - LIPS_H * 1.5) / 2, y: 0, w: LIPS_H * 1.5, h: LIPS_H };

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;
const span = (p: number, from: number, to: number): number => clamp01((p - from) / (to - from));

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, family = DISPLAY): void {
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
  ctx.letterSpacing = family === DISPLAY ? `${(-size * 0.045).toFixed(1)}px` : '0px';
}

/** Largest size ≤ maxSize at which `text` fits in maxWidth. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxSize: number): number {
  setFont(ctx, 800, 100);
  const { width } = ctx.measureText(text);
  return width > 0 ? Math.min(maxSize, (maxWidth / width) * 100) : maxSize;
}

/** Left-aligned lines; returns the baseline after the last one. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number): number {
  const lines = text.split(' ').reduce<string[]>((acc, word) => {
    const last = acc[acc.length - 1];
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxWidth) return [...acc.slice(0, -1), `${last} ${word}`];
    return [...acc, word];
  }, []);
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

/** The app's teacher mark: wrong letters struck with a marker, the right ones scribbled above. */
function drawCorrection(ctx: CanvasRenderingContext2D, { before, wrong, fix, rest }: ClipCorrection, x: number, y: number, size: number, strike: number, fixed: number): void {
  setFont(ctx, 800, size);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.fillText(`${before}${wrong}${rest}`, x, y);
  const from = x + ctx.measureText(before).width;
  const width = ctx.measureText(before + wrong).width - ctx.measureText(before).width;
  if (strike > 0) {
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = size * 0.12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from - size * 0.05, y - size * 0.28);
    ctx.lineTo(from - size * 0.05 + (width + size * 0.1) * strike, y - size * 0.28 - size * 0.16 * strike);
    ctx.stroke();
  }
  if (fixed <= 0 || !fix) return;
  ctx.save();
  ctx.translate(from + width / 2, y - size * 0.86);
  ctx.rotate(-0.16);
  const scale = 0.6 + 0.4 * easeOut(fixed);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp01(fixed * 1.5);
  setFont(ctx, 800, size * 0.56);
  ctx.textAlign = 'center';
  ctx.fillStyle = PAPER;
  ctx.fillText(fix, 0, 0);
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, { card, labels, lead }: ClipContent, p: number): void {
  ctx.fillStyle = COURSE[card.course];
  ctx.fillRect(0, 0, W, H);
  const ms = 250 + p * CLIP.titleMs;
  const mouth = placeMouth(speakingAt(SPEECH_OF[lead], ms).mouth, W / 2, 480, 170);
  const voice = Array.from({ length: 24 }, (_, i) => {
    const at = ms - (23 - i) * 40;
    return drawnVoice(at < 0 ? 0 : speakingAt(SPEECH_OF[lead], at).voice, at);
  });
  drawLipPrint(ctx, lipPrintLines({ mouth, voice, inside: 7, outside: 22, gap: 0.1, swing: 1.4 }), { line: INK, cavity: INK, teeth: PAPER, tongue: '#FF7A80', width: 4, near: 1, far: 0.3 }, mouth);
  ctx.fillStyle = COURSE[card.course];
  ctx.fillRect(0, 900, W, H - 900);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  setFont(ctx, 800, 72);
  wrap(ctx, labels.title, 48, 990, W - 96, 76);
  setFont(ctx, 700, 32, UI);
  ctx.fillText(card.brand, 48, 1216);
}

function drawLips(ctx: CanvasRenderingContext2D, word: ClipWord, p: number, accent: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, LIPS_H);
  ctx.clip();
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, W, LIPS_H);
  const index = frameForProgress(word.window, word.keyFrameIndex, p);
  const frame = index >= 0 ? word.frames[index] : undefined;
  if (frame) {
    const judged = p >= CLIP.playShare;
    drawMouthFrame(ctx, frame, LIPS, { overlay: scaleStyle(LIVE_STYLE, 1.8), focus: judged ? word.focus : null, focusColor: TONE[word.tone], strokeScale: 2 });
    const mouth = !judged && frame.points && frame.cropBox ? trackedMouth(frame.points, closeUpMap(frame.cropBox, LIPS)) : null;
    if (mouth && word.voice.length > 0) {
      const heard = word.voice.slice(0, Math.max(1, Math.round((word.voice.length * p) / CLIP.playShare)));
      const { ripples } = lipPrintLines({ mouth, voice: heard, inside: 0, outside: 9, gap: 0.11, swing: 2 });
      drawLipPrint(ctx, { lips: [], ripples }, { line: accent, cavity: 'transparent', teeth: PAPER, tongue: PAPER, width: 4.5, near: 1, far: 0.15 });
    }
  }
  ctx.restore();
}

function drawWord(ctx: CanvasRenderingContext2D, content: ClipContent, index: number, p: number): void {
  const word = content.words[index];
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, W, H);
  if (!word) return;
  const accent = COURSE[content.card.course];
  drawLips(ctx, word, p, accent);

  const judgedAt = CLIP.playShare;
  const upper = word.word.toUpperCase();
  ctx.textAlign = 'left';
  if (p < judgedAt) {
    const [from, to] = word.mark;
    setFont(ctx, 800, fitSize(ctx, upper, W - 96, 190));
    ctx.fillStyle = PAPER;
    ctx.fillText(upper, 44, 990);
    const start = ctx.measureText(upper.slice(0, from)).width;
    ctx.fillStyle = accent;
    ctx.fillText(upper.slice(from, to), 44 + start, 990);
  } else {
    // The verdict floods the lower half with its colour.
    const flood = easeOut(span(p, judgedAt, judgedAt + 0.12));
    ctx.fillStyle = TONE[word.tone];
    ctx.fillRect(0, H - (H - LIPS_H) * flood, W, (H - LIPS_H) * flood);
    ctx.fillStyle = INK;
    if (word.correction) {
      const { before, wrong, rest } = word.correction;
      const size = fitSize(ctx, before + wrong + rest, W - 96, 180);
      drawCorrection(ctx, word.correction, 44, 1010, size, easeOut(span(p, judgedAt + 0.08, judgedAt + 0.18)), span(p, judgedAt + 0.16, judgedAt + 0.28));
    } else {
      setFont(ctx, 800, fitSize(ctx, upper, W - 96, 180));
      ctx.fillText(upper, 44, 1010);
    }
    setFont(ctx, 700, 48, UI);
    ctx.fillText(word.verdict, 48, 1096);
  }
  ctx.fillStyle = p < judgedAt ? PAPER : INK;
  setFont(ctx, 700, 32, UI);
  ctx.fillText(content.card.brand, 48, 1216);
}

function drawScore(ctx: CanvasRenderingContext2D, { card, labels }: ClipContent, p: number): void {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const k = 624 / CARD.width;
  ctx.save();
  ctx.translate((W - CARD.width * k) / 2, 110 + 30 * (1 - easeOut(span(p, 0, 0.2))));
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.roundRect(0, 0, CARD.width, CARD.height, 56);
  ctx.clip();
  drawCard(ctx, card, span(p, 0, 0.45));
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.textAlign = 'left';
  setFont(ctx, 800, fitSize(ctx, labels.cta, W - 96, 60));
  ctx.fillText(labels.cta, 48, 1030);
  setFont(ctx, 600, 32, UI);
  ctx.fillText(card.host, 48, 1096);
  ctx.fillText(labels.store, 48, 1146);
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
