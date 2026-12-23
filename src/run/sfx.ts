import { reportError } from '../app/reportError';
import { soundsUntil } from '../voice/speaker';
import type { OutcomeKind } from './runState';
import type { ObstacleId } from './runWords';

/**
 * Short sounds made on the spot, no files. They play only after a verdict: while a word is being said the game is silent,
 * so the microphone never hears it.
 */
let context: AudioContext | null = null;

function output(): AudioContext | null {
  try {
    context ??= new AudioContext();
    if (context.state !== 'running') void context.resume().catch(() => undefined); // silent until the first tap; iOS also interrupts it for a call
    return context;
  } catch (error: unknown) {
    reportError('opening the loudspeaker', error);
    return null;
  }
}

interface Note {
  readonly at: number;
  readonly from: number;
  readonly to?: number;
  readonly length: number;
  readonly gain: number;
  readonly wave?: OscillatorType;
}

function note(ctx: AudioContext, { at, from, to = from, length, gain, wave = 'triangle' }: Note): void {
  const start = ctx.currentTime + at;
  const [osc, amp] = [ctx.createOscillator(), ctx.createGain()];
  osc.type = wave;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

interface Hiss {
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly length: number;
  readonly gain: number;
}

function hiss(ctx: AudioContext, { at, from, to, length, gain }: Hiss): void {
  const start = ctx.currentTime + at;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const [source, filter, amp] = [ctx.createBufferSource(), ctx.createBiquadFilter(), ctx.createGain()];
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

/** A row of clean words climbs a scale that has no wrong notes. */
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568] as const;
const WET: ReadonlySet<ObstacleId> = new Set(['sink', 'whale', 'wet', 'sick', 'jelado', 'vaso', 'caballa']);
/** Whatever a Russian V has turned into flies off with the same sound. */
const BUZZING: ReadonlySet<ObstacleId> = new Set(['vaca', 'vaso', 'volcan']);

const SOUNDS: Readonly<Record<OutcomeKind, (ctx: AudioContext, combo: number, obstacle: ObstacleId) => number>> = {
  fly: (ctx, combo) => {
    const base = SCALE[Math.min(SCALE.length - 1, Math.max(0, combo - 1))]!;
    note(ctx, { at: 0, from: base, length: 0.16, gain: 0.2 });
    note(ctx, { at: 0.09, from: base * 1.5, length: 0.32, gain: 0.2 });
    hiss(ctx, { at: 0, from: 900, to: 3800, length: 0.3, gain: 0.05 });
    note(ctx, { at: 0.54, from: 150, to: 60, length: 0.1, gain: 0.2, wave: 'sine' });
    return 640;
  },
  clip: (ctx) => {
    note(ctx, { at: 0.16, from: 420, to: 210, length: 0.12, gain: 0.26, wave: 'square' });
    note(ctx, { at: 0.3, from: 392, to: 330, length: 0.24, gain: 0.14 });
    return 560;
  },
  crash: (ctx, _combo, obstacle) => {
    note(ctx, { at: 0.14, from: 190, to: 42, length: 0.34, gain: 0.5, wave: 'sine' });
    hiss(ctx, WET.has(obstacle) ? { at: 0.14, from: 2600, to: 320, length: 0.5, gain: 0.34 } : { at: 0.14, from: 900, to: 180, length: 0.24, gain: 0.4 });
    if (BUZZING.has(obstacle)) [176, 187].forEach((from) => note(ctx, { at: 0.3, from, to: from * 1.5, length: 0.56, gain: 0.09, wave: 'sawtooth' }));
    else note(ctx, { at: 0.42, from: 520, to: 130, length: 0.42, gain: 0.12, wave: 'sawtooth' });
    return 860;
  },
  again: (ctx) => {
    note(ctx, { at: 0, from: 330, length: 0.12, gain: 0.12 });
    note(ctx, { at: 0.13, from: 440, length: 0.18, gain: 0.12 });
    return 320;
  },
  late: (ctx) => {
    note(ctx, { at: 0, from: 240, to: 90, length: 0.2, gain: 0.34, wave: 'sine' });
    return 220;
  },
};

/** Android phones can be felt, too. */
const BUZZ: Readonly<Partial<Record<OutcomeKind, readonly number[]>>> = { fly: [18], clip: [30, 40, 30], crash: [70, 40, 120], late: [60] };

export function playOutcome(kind: OutcomeKind, combo: number, obstacle: ObstacleId): void {
  const buzz = BUZZ[kind];
  if (buzz && 'vibrate' in navigator) navigator.vibrate([...buzz]);
  const ctx = output();
  if (!ctx) return;
  soundsUntil(performance.now() + SOUNDS[kind](ctx, combo, obstacle));
}

/** The run is over. */
export function playFinish(clean: boolean): void {
  const ctx = output();
  if (!ctx) return;
  const melody = clean ? [523, 659, 784, 1047] : [523, 659, 587, 784];
  melody.forEach((from, i) => note(ctx, { at: i * 0.12, from, length: i === 3 ? 0.55 : 0.16, gain: 0.18 }));
  soundsUntil(performance.now() + 950);
}

/** Call from a tap: browsers keep a page silent until one. */
export function wakeSound(): void {
  output();
}
