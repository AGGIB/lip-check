import { Bus, SAMPLE_RATE } from '../../audio/synth';
import { DURATION } from '../story/cues';
import { db, high, ramp, type Sound } from './dsp';
import type { Effects } from './effects';
import { integratedLoudness, limit } from './loudness';

/** Puts voice, effects and music together: everything makes room for the voice, then the whole is brought to level. */
export interface Parts extends Effects {
  readonly voice: Bus;
  readonly music: Bus;
}

/** What TikTok and Instagram expect: −14 LUFS, and a little air above the highest peak, because their encoder adds some. */
const TARGET_LUFS = -14;
const CEILING = db(-1.4);
/** The film is cut off in mid-air: this is just long enough not to click, there and where the reel starts over. */
const LAST_FADE_S = 0.003;
/** Inaudible, and it only eats headroom. */
const LOWEST_HZ = 24;

/** How far the others step back while the voice speaks, in dB. */
const DUCK = { music: -10, others: -5 } as const;
/** They step back a little early and come back slowly, so that the consonants at both ends stay free. */
const TALK = { frame: 0.005, silent: -48, clear: -34, early: 0.045, late: 0.05, back: 0.13 } as const;

/** 1 while the voice speaks, 0 while it is silent. */
function talking(voice: Bus): (t: number) => number {
  const size = Math.round(TALK.frame * SAMPLE_RATE);
  const frames = Math.ceil(voice.left.length / size);
  const now = Array.from({ length: frames }, (_, f) => {
    let power = 0;
    for (let i = f * size; i < (f + 1) * size; i += 1) power += (voice.left[i] ?? 0) ** 2 + (voice.right[i] ?? 0) ** 2;
    return ramp(10 * Math.log10(power / size + 1e-12), TALK.silent, TALK.clear);
  });
  const [early, late] = [TALK.early, TALK.late].map((s) => Math.round(s / TALK.frame)) as [number, number];
  const wide = now.map((_, f) => Math.max(...now.slice(Math.max(0, f - late), f + early + 1)));
  const [forth, back] = [TALK.early / 3, TALK.back].map((s) => 1 - Math.exp(-TALK.frame / s)) as [number, number];
  let level = 0;
  const smooth = wide.map((v) => (level += (v - level) * (v > level ? forth : back)));
  return (t) => {
    const at = t / TALK.frame - 0.5;
    const f = Math.floor(at);
    const [a, b] = [smooth[Math.max(0, f)] ?? 0, smooth[f + 1] ?? 0];
    return a + (b - a) * (at - f);
  };
}

function scaled(bus: Bus, gain: number | ((t: number) => number)): Bus {
  const out = new Bus(DURATION);
  bus.mixInto(out);
  out.shape(typeof gain === 'number' ? () => gain : gain);
  return out;
}

const cleaned = (channel: Sound): Sound => high(channel, LOWEST_HZ);

/** Turns the mix up or down until it measures the target loudness with the limiter on. */
function toLevel(mix: Bus): Bus {
  let gain = TARGET_LUFS - integratedLoudness(mix);
  for (let round = 0; round < 5; round += 1) gain += TARGET_LUFS - integratedLoudness(limit(scaled(mix, db(gain)), CEILING));
  return limit(scaled(mix, db(gain)), CEILING);
}

export function blend({ voice, hits, others, music }: Parts, withMusic: boolean): Bus {
  const talk = talking(voice);
  const mix = new Bus(DURATION);
  voice.mixInto(mix);
  hits.mixInto(mix);
  scaled(others, (t) => db(DUCK.others * talk(t))).mixInto(mix);
  if (withMusic) scaled(music, (t) => db(DUCK.music * talk(t))).mixInto(mix);
  const clean = new Bus(DURATION);
  clean.left.set(cleaned(mix.left));
  clean.right.set(cleaned(mix.right));
  return scaled(toLevel(clean), (t) => 1 - ramp(t, DURATION - LAST_FADE_S, DURATION));
}
