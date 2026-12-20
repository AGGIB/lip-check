import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { ACCENTS, BAR_S, BEAT_S, DURATION_S, SCENES } from '../timeline';
import {
  bass,
  Bus,
  chord,
  clap,
  hat,
  impact,
  kick,
  master,
  pad,
  reverb,
  riser,
  rng,
  SAMPLE_RATE,
  whoosh,
} from './synth';
import { encodeWav } from './wav';

/**
 * The launch soundtrack, written to video/out/music.wav:  node scripts/run-ts.mjs video/audio/music.ts
 * A minor, i–VI–III–VII, 120 BPM. Sections follow the picture's scenes (video/timeline.ts).
 */

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../..');
const OUT = join(ROOT, 'video/out/music.wav');
const TAIL_S = 1.5;

interface ChordSpec {
  readonly root: number;
  readonly notes: readonly number[];
}

/** Am – F – C – G */
const PROGRESSION: readonly ChordSpec[] = [
  { root: 55, notes: [220, 261.63, 329.63] },
  { root: 43.65, notes: [174.61, 220, 261.63] },
  { root: 65.41, notes: [261.63, 329.63, 392] },
  { root: 49, notes: [196, 246.94, 293.66] },
];

const chordAt = (t: number): ChordSpec => PROGRESSION[Math.floor(t / BAR_S) % PROGRESSION.length] ?? PROGRESSION[0]!;

const GROOVE = { from: 8, to: 32 } as const;
const BREAKDOWN = { from: 32, to: 36 } as const;
const ARP_FROM = 20;

function beatsBetween(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let t = from; t < to - 1e-9; t += step) out.push(Math.round(t * 1000) / 1000);
  return out;
}

function drums(bus: Bus, send: Bus, rand: () => number): number[] {
  const kicks = [
    ...beatsBetween(4, 8, BEAT_S * 2), // half-time in the build
    ...beatsBetween(GROOVE.from, GROOVE.to, BEAT_S),
    ACCENTS.finale,
  ];
  for (const t of kicks) bus.add(t, kick(), 0.95);
  for (const t of beatsBetween(GROOVE.from + BEAT_S, GROOVE.to, BEAT_S * 2)) {
    const c = clap(rand);
    bus.add(t, c, 0.42);
    send.add(t, c, 0.25);
  }
  for (const t of beatsBetween(0.5, GROOVE.to, BEAT_S / 2)) {
    const offBeat = Math.abs((t / BEAT_S) % 1 - 0.5) < 1e-6;
    const inIntro = t < GROOVE.from;
    bus.add(t, hat(rand, offBeat && !inIntro), inIntro ? 0.1 : offBeat ? 0.16 : 0.12, offBeat ? 0.3 : -0.3);
  }
  // snare roll into the logo hit
  beatsBetween(7, 8, BEAT_S / 4).forEach((t, i) => bus.add(t, clap(rand), 0.08 + i * 0.03, 0.1));
  return kicks;
}

function harmony(bus: Bus, send: Bus): void {
  for (const t of beatsBetween(0, 8, BAR_S)) {
    const p = pad(chordAt(t).notes, BAR_S + 0.4);
    bus.add(t, p, 0.22);
    send.add(t, p, 0.2);
  }
  for (const t of beatsBetween(4, GROOVE.to, BEAT_S / 2)) {
    if (t < 6) continue; // bass enters a bar into the build
    bus.add(t, bass(chordAt(t).root, BEAT_S / 2 - 0.02), 0.42);
  }
  for (const t of beatsBetween(GROOVE.from, GROOVE.to, BEAT_S)) {
    const stab = chord(chordAt(t).notes.map((f) => f * 2), 0.35, 2600, 0.12);
    bus.add(t + BEAT_S / 2, stab, 0.24, 0.15);
    send.add(t + BEAT_S / 2, stab, 0.12);
  }
  for (const [i, t] of beatsBetween(ARP_FROM, GROOVE.to, BEAT_S / 4).entries()) {
    const notes = chordAt(t).notes;
    const f = (notes[i % notes.length] ?? 220) * 4;
    bus.add(t, chord([f], 0.12, 3500, 0.05), 0.07, i % 2 === 0 ? -0.5 : 0.5);
  }
  for (const t of beatsBetween(BREAKDOWN.from, BREAKDOWN.to, BAR_S)) {
    const p = pad(chordAt(t).notes, BAR_S + 0.6);
    bus.add(t, p, 0.26);
    send.add(t, p, 0.3);
  }
  const finalChord = chord([110, 220, 261.63, 329.63, 440], DURATION_S - ACCENTS.finale + TAIL_S, 1800, 2.2);
  bus.add(ACCENTS.finale, finalChord, 0.32);
  send.add(ACCENTS.finale, finalChord, 0.3);
}

function effects(bus: Bus, send: Bus, rand: () => number): void {
  bus.add(6, riser(2, rand), 0.3);
  bus.add(34, riser(2, rand), 0.26);
  for (const at of [ACCENTS.reveal, ACCENTS.finale]) {
    const hit = impact(rand);
    bus.add(at, hit, 0.85);
    send.add(at, hit, 0.35);
  }
  // the "vell" moment: a short hit and a stuttered stab
  bus.add(ACCENTS.glitch, impact(rand).slice(0, Math.round(0.5 * SAMPLE_RATE)), 0.55);
  for (let i = 0; i < 4; i += 1) bus.add(ACCENTS.glitch + i * 0.0625, chord([440, 466.16], 0.05, 4000, 0.02), 0.12);
  for (const s of SCENES.slice(1)) {
    if (s.start === ACCENTS.reveal || s.start === ACCENTS.finale) continue;
    bus.add(s.start - 0.35, whoosh(0.5, rand), 0.22, 0);
  }
}

/** Ducks the music under every kick, so the low end breathes (sidechain). */
function duck(kicks: readonly number[]): (t: number) => number {
  const sorted = [...kicks].sort((a, b) => a - b);
  return (t) => {
    let last = -Infinity;
    for (const k of sorted) {
      if (k > t) break;
      last = k;
    }
    return 1 - 0.55 * Math.exp(-(t - last) / 0.11);
  };
}

export function renderSoundtrack(): Bus {
  const seconds = DURATION_S + TAIL_S;
  const rand = rng(20261218);
  const drumBus = new Bus(seconds);
  const musicBus = new Bus(seconds);
  const send = new Bus(seconds);
  const kicks = drums(drumBus, send, rand);
  harmony(musicBus, send);
  effects(musicBus, send, rand);
  musicBus.shape(duck(kicks));
  const mix = new Bus(seconds);
  drumBus.mixInto(mix);
  musicBus.mixInto(mix);
  reverb(send, seconds).mixInto(mix, 0.5);
  const fadeFrom = DURATION_S - 1;
  mix.shape((t) => (t < fadeFrom ? 1 : Math.max(0, 1 - (t - fadeFrom) / (seconds - fadeFrom))));
  master(mix);
  return mix;
}

export async function main(): Promise<void> {
  const mix = renderSoundtrack();
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, encodeWav(mix.left, mix.right, SAMPLE_RATE));
  console.log(`wrote ${OUT} (${(mix.left.length / SAMPLE_RATE).toFixed(1)} s)`);
}
