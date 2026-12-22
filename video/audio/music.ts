import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { ACCENTS, BAR_S, BEAT_S, DURATION_S, RECAP_FLASHES, SHOTS } from '../timeline';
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
 * A minor, i–VI–III–VII, 120 BPM. Sections follow the picture's shots (video/timeline.ts): a held-back cold open,
 * the drop on the title, a groove under the montage, a bar of air, a build under the strobe and the logo hit.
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

/** The progression starts on the title, so the cold open leans into it (C, G) and the drop lands on A minor. */
const chordAt = (t: number): ChordSpec => {
  const bar = Math.floor((t - ACCENTS.title) / BAR_S);
  const n = PROGRESSION.length;
  return PROGRESSION[((bar % n) + n) % n] ?? PROGRESSION[0]!;
};

/** The groove runs from the title to the breakdown, then again under the logo. */
const GROOVES = [
  { from: ACCENTS.title, to: ACCENTS.breakdown },
  { from: ACCENTS.finale, to: ACCENTS.end },
] as const;
/** Layers that join later, so the montage keeps climbing: the arpeggio with the verdict, its octave with the cards. */
const ARP_FROM = shotStartOf('verdict');
const LIFT_FROM = shotStartOf('cards');
/** Shots that arrive on a whip pan get a whoosh. */
const WHOOSHED = new Set(['lips', 'ear', 'record', 'verdict', 'proof', 'spanish', 'practice', 'cards', 'dare', 'message', 'friend', 'device']);

function shotStartOf(id: string): number {
  const shot = SHOTS.find((s) => s.id === id);
  if (!shot) throw new Error(`no shot ${id}`);
  return shot.start;
}

function beatsBetween(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let t = from; t < to - 1e-9; t += step) out.push(Math.round(t * 1000) / 1000);
  return out;
}

const inGroove = (step: number): number[] => GROOVES.flatMap((g) => beatsBetween(g.from, g.to, step));
const recapHits = (): number[] => RECAP_FLASHES.map((at) => ACCENTS.recap + at);

function drums(bus: Bus, send: Bus, rand: () => number): number[] {
  const kicks = [...inGroove(BEAT_S), ...recapHits(), ACCENTS.end];
  for (const t of kicks) bus.add(t, kick(), 0.95);
  // the cold open: a heartbeat, not a beat
  for (const t of beatsBetween(0, ACCENTS.glitch, BEAT_S * 2)) bus.add(t, kick(), 0.45);
  for (const g of GROOVES) {
    for (const t of beatsBetween(g.from + BEAT_S, g.to, BEAT_S * 2)) {
      const c = clap(rand);
      bus.add(t, c, 0.42);
      send.add(t, c, 0.25);
    }
  }
  for (const t of beatsBetween(0.5, ACCENTS.title, BEAT_S / 2)) bus.add(t, hat(rand, false), 0.09, -0.3);
  for (const t of inGroove(BEAT_S / 2)) {
    const offBeat = Math.abs(((t / BEAT_S) % 1) - 0.5) < 1e-6;
    bus.add(t, hat(rand, offBeat), offBeat ? 0.16 : 0.12, offBeat ? 0.3 : -0.3);
  }
  // sixteenths once the growth loop starts
  for (const t of beatsBetween(LIFT_FROM + BEAT_S / 4, ACCENTS.breakdown, BEAT_S / 2)) bus.add(t, hat(rand, false), 0.07, 0.45);
  // rolls into the title and into the logo
  beatsBetween(ACCENTS.title - BEAT_S * 2, ACCENTS.title, BEAT_S / 4).forEach((t, i) => bus.add(t, clap(rand), 0.06 + i * 0.03, 0.1));
  beatsBetween(ACCENTS.finale - BEAT_S, ACCENTS.finale, BEAT_S / 8).forEach((t, i) => bus.add(t, clap(rand), 0.08 + i * 0.03, -0.1));
  return kicks;
}

function harmony(bus: Bus, send: Bus): void {
  for (const t of [...beatsBetween(0, ACCENTS.title, BAR_S), ...beatsBetween(ACCENTS.breakdown, ACCENTS.finale, BAR_S)]) {
    const p = pad(chordAt(t).notes, BAR_S + 0.5);
    bus.add(t, p, 0.24);
    send.add(t, p, 0.26);
  }
  for (const t of inGroove(BEAT_S / 2)) bus.add(t, bass(chordAt(t).root, BEAT_S / 2 - 0.02), 0.42);
  for (const t of recapHits()) bus.add(t, bass(chordAt(t).root, 0.2), 0.4);
  for (const t of inGroove(BEAT_S)) {
    const stab = chord(chordAt(t).notes.map((f) => f * 2), 0.35, 2600, 0.12);
    bus.add(t + BEAT_S / 2, stab, 0.24, 0.15);
    send.add(t + BEAT_S / 2, stab, 0.12);
  }
  const arps = [...beatsBetween(ARP_FROM, ACCENTS.breakdown, BEAT_S / 4), ...beatsBetween(ACCENTS.finale, ACCENTS.end, BEAT_S / 4)];
  for (const [i, t] of arps.entries()) {
    const notes = chordAt(t).notes;
    const f = (notes[i % notes.length] ?? 220) * 4;
    bus.add(t, chord([f], 0.12, 3500, 0.05), 0.07, i % 2 === 0 ? -0.5 : 0.5);
    if (t >= LIFT_FROM && i % 2 === 0) bus.add(t, chord([f * 2], 0.1, 5200, 0.05), 0.035, i % 4 === 0 ? 0.6 : -0.6);
  }
  const finalChord = chord([110, 220, 261.63, 329.63, 440], DURATION_S - ACCENTS.end + TAIL_S, 1800, 2.2);
  bus.add(ACCENTS.end, finalChord, 0.34);
  send.add(ACCENTS.end, finalChord, 0.32);
}

function effects(bus: Bus, send: Bus, rand: () => number): void {
  bus.add(ACCENTS.glitch, riser(ACCENTS.title - ACCENTS.glitch, rand), 0.28);
  bus.add(ACCENTS.recap, riser(ACCENTS.finale - ACCENTS.recap, rand), 0.34);
  for (const [at, gain] of [
    [ACCENTS.title, 0.85],
    [ACCENTS.finale, 0.9],
    [ACCENTS.end, 0.45],
  ] as const) {
    const hit = impact(rand);
    bus.add(at, hit, gain);
    send.add(at, hit, 0.35);
  }
  // the "vell" moment: a short hit and a stuttered stab
  bus.add(ACCENTS.glitch, impact(rand).slice(0, Math.round(0.5 * SAMPLE_RATE)), 0.6);
  for (let i = 0; i < 5; i += 1) bus.add(ACCENTS.glitch + i * 0.0625, chord([440, 466.16], 0.05, 4000, 0.02), 0.13, i % 2 === 0 ? -0.4 : 0.4);
  for (const shot of SHOTS) {
    if (WHOOSHED.has(shot.id)) bus.add(shot.start - 0.3, whoosh(0.45, rand), 0.2, 0);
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
