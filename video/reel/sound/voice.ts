import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_RATE, type Bus } from '../../audio/synth';
import { bell, db, high, shelf, type Sound } from './dsp';
import { LINES } from './lines';
import { Stage } from './stage';

/** The voice off screen: reads the recorded lines, makes them clear and equally loud, and puts them on their moments. */
const FOLDER = join(dirname(fileURLToPath(import.meta.url)), 'voice');
/** The strongest tenth of a second of every line, in LUFS. */
const LOUD = -11;
/** A hint of a room, so that the voice stands next to the picture and not inside the listener's head. */
const ROOM = -27;

interface Recording {
  readonly samples: Sound;
  readonly rate: number;
}

const HEADER_BYTES = 12;
const PCM = 1;
/** Phones and some editors write the same samples under this number. */
const EXTENSIBLE = 0xfffe;

/** Reads a 16-bit wav of any sample rate; two channels become one. */
export function readWav(path: string): Recording {
  const bytes = readFileSync(path);
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, HEADER_BYTES) !== 'WAVE') throw new Error(`${path} is not a wav file`);
  let format: { readonly channels: number; readonly rate: number } | null = null;
  for (let at = HEADER_BYTES; at + 8 <= bytes.length; ) {
    const [id, size, body] = [bytes.toString('latin1', at, at + 4), bytes.readUInt32LE(at + 4), at + 8];
    if (id === 'fmt ') {
      const [kind, bits] = [bytes.readUInt16LE(body), bytes.readUInt16LE(body + 14)];
      if ((kind !== PCM && kind !== EXTENSIBLE) || bits !== 16) throw new Error(`${path} must be 16-bit PCM`);
      format = { channels: bytes.readUInt16LE(body + 2), rate: bytes.readUInt32LE(body + 4) };
    }
    if (id === 'data' && format) {
      const { channels, rate } = format;
      const frames = Math.floor(Math.min(size, bytes.length - body) / 2 / channels);
      const one = (frame: number): number => {
        let sum = 0;
        for (let c = 0; c < channels; c += 1) sum += bytes.readInt16LE(body + 2 * (frame * channels + c));
        return sum / channels / 32768;
      };
      return { samples: Float32Array.from({ length: frames }, (_, i) => one(i)), rate };
    }
    at = body + size + (size % 2);
  }
  throw new Error(`${path} has no sound in it`);
}

/** Half the width of the interpolation window, in zero crossings. */
const CROSSINGS = 16;

/** Brings a recording to the sample rate of the soundtrack (windowed sinc). */
function resample({ samples, rate }: Recording): Sound {
  if (rate === SAMPLE_RATE) return samples;
  const step = rate / SAMPLE_RATE;
  const pass = Math.min(1, 1 / step);
  const reach = CROSSINGS / pass;
  return Float32Array.from({ length: Math.floor(samples.length / step) }, (_, i) => {
    const centre = i * step;
    let v = 0;
    for (let j = Math.max(0, Math.ceil(centre - reach)); j <= Math.min(samples.length - 1, centre + reach); j += 1) {
      const d = centre - j;
      const sinc = Math.abs(d) < 1e-9 ? 1 : Math.sin(Math.PI * d * pass) / (Math.PI * d * pass);
      v += (samples[j] ?? 0) * sinc * pass * (0.5 + 0.5 * Math.cos((Math.PI * d) / reach));
    }
    return v;
  });
}

/** How strongly a part of the voice is held back: `above` this many dB (0 is the loudest point of the line), by this ratio. */
interface Grip {
  readonly above: number;
  readonly ratio: number;
  readonly attack: number;
  readonly release: number;
}

/** Loud and quiet syllables come closer together. */
const SYLLABLES: Grip = { above: -15, ratio: 2.5, attack: 0.004, release: 0.09 };
/** "s" and "sh" stay clear, but never sharper than the vowels around them. */
const HISSES: Grip = { above: -22, ratio: 4, attack: 0.003, release: 0.02 };
const HISS_HZ = 4000;

const peakOf = (x: Sound): number => x.reduce((top, v) => Math.max(top, Math.abs(v)), 1e-6);

/** Turns `x` down wherever `heard` is too loud against `top`. */
function hold(x: Sound, heard: Sound, top: number, { above, ratio, attack, release }: Grip): Sound {
  const [rise, fall] = [attack, release].map((s) => 1 - Math.exp(-1 / (s * SAMPLE_RATE))) as [number, number];
  let level = 0;
  return x.map((v, i) => {
    const now = Math.abs(heard[i] ?? 0) / top;
    level += (now - level) * (now > level ? rise : fall);
    const over = 20 * Math.log10(Math.max(level, 1e-6)) - above;
    return v * db(over > 0 ? -over * (1 - 1 / ratio) : 0);
  });
}

/** No rumble below the voice, a little more presence, then both grips. */
function polish(x: Sound): Sound {
  const clear = shelf(bell(high(x, 85), 2800, 3, 0.8), 6500, 1.5);
  const even = hold(clear, clear, peakOf(clear), SYLLABLES);
  return hold(even, high(high(even, HISS_HZ), HISS_HZ), peakOf(even), HISSES);
}

export function voice(): Bus {
  const stage = new Stage();
  for (const { file, mark, lands } of Object.values(LINES)) {
    stage.put(lands - mark, polish(resample(readWav(join(FOLDER, file)))), { loud: LOUD, room: ROOM });
  }
  return stage.sum();
}
