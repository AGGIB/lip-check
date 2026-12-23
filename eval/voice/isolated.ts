/**
 * A second exam on words said one at a time, the way learners say them in the app: every drill word and every mistake it
 * can turn into ("vell", "sink", "jola"), spoken by the voices built into macOS. None of them is in the training data.
 * Usage: node scripts/run-ts.mjs eval/voice/isolated.ts WAV_DIR MODEL.json [CALIBRATION.json]
 *        (missing recordings are made first with `say`; macOS only)
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { PRACTICE, type Drill, type MistakeKind, type Sound } from '../../src/drills/drills';
import { decide, mistakesOf, SOUND_RULES, type Decision, type Tuning } from '../../src/judge/decide';
import { logMel } from '../../src/voice/logMel';
import { hear, validateSoundModel, type SoundModel, type SoundProbabilities } from '../../src/voice/soundModel';
import { findSpeech } from '../../src/voice/speechSpan';
import { soFar, tuningWith } from './evaluate';
import { summary } from './metrics';

const run = promisify(execFile);
const RATE = 16000;
const PARALLEL = 6;

const FAMILY = ['Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley'];
const VOICES = {
  en: ['Samantha', 'Daniel', 'Karen', 'Moira', 'Tessa', 'Kathy', 'Fred', 'Ralph', 'Junior', ...FAMILY.flatMap((n) => [`${n} (English (US))`, `${n} (English (UK))`])],
  es: ['Mónica', 'Paulina', ...FAMILY.flatMap((n) => [`${n} (Spanish (Spain))`, `${n} (Spanish (Mexico))`])],
} as const;
/** Spanish has no [v], so English voices read the Russian-style mistake from an English spelling. */
const RUSSIAN_V: Readonly<Record<string, string>> = { vino: 'veeno', vamos: 'vahmohs', vaca: 'vahka', verde: 'vairday', vida: 'veeda' };
/** Spellings an English voice cannot read as the mistake they stand for. */
const UNREADABLE = new Set(['sree', 'wery']);

interface Clip {
  readonly drill: Drill;
  readonly mistake: MistakeKind | null;
  readonly voice: string;
  readonly text: string;
}

function clips(): readonly Clip[] {
  return Object.values(PRACTICE)
    .flat()
    .flatMap((drill) => {
      const right = VOICES[drill.course].map((voice): Clip => ({ drill, mistake: null, voice, text: drill.word }));
      const wrong = (Object.entries(drill.heard) as [MistakeKind, { word: string }][]).flatMap(([mistake, { word }]) => {
        if (UNREADABLE.has(word)) return [];
        const text = mistake === 'bAsV' ? RUSSIAN_V[drill.word]! : word;
        return VOICES[mistake === 'bAsV' ? 'en' : drill.course].map((voice): Clip => ({ drill, mistake, voice, text }));
      });
      return [...right, ...wrong];
    });
}

const fileOf = (dir: string, c: Clip): string => `${dir}/${c.voice.replace(/[^\p{L}]+/gu, '_')}-${c.text}.wav`;

/** say can exit successfully with a WAV header and zero samples when speech synthesis is unavailable. */
export function wavData(bytes: Buffer): Buffer | null {
  const at = bytes.indexOf('data');
  if (at < 0 || at + 8 > bytes.length) return null;
  const size = bytes.readUInt32LE(at + 4);
  if (size < 2 || size % 2 !== 0 || at + 8 + size > bytes.length) return null;
  return bytes.subarray(at + 8, at + 8 + size);
}

async function speakMissing(dir: string, all: readonly Clip[]): Promise<void> {
  mkdirSync(dir, { recursive: true });
  const missing = [...new Map(all.map((c) => [fileOf(dir, c), c])).entries()]
    .filter(([file]) => !existsSync(file) || !wavData(readFileSync(file)));
  const worker = async (): Promise<void> => {
    for (let next = missing.pop(); next; next = missing.pop()) {
      await run('say', ['-v', next[1].voice, '-o', next[0], `--data-format=LEI16@${RATE}`, next[1].text]);
      if (!wavData(readFileSync(next[0]))) throw new Error(`say produced no usable audio: ${next[0]}`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
}

/** 16-bit mono WAV, with half a second of near-silence around the word as on a phone. */
function readWav(path: string): Float32Array {
  const bytes = wavData(readFileSync(path));
  if (!bytes) throw new Error(`Invalid test recording: ${path}`);
  const samples = bytes.length / 2;
  const pad = RATE / 2;
  const out = Float32Array.from({ length: samples + 2 * pad }, (_, i) => 0.0005 * Math.sin(i * 12.9898 + (i % 7)));
  for (let i = 0; i < samples; i += 1) out[pad + i]! += bytes.readInt16LE(2 * i) / 32768;
  return out;
}

export interface HeardClip {
  readonly drill: Drill;
  readonly mistake: MistakeKind | null;
  readonly text: string;
  readonly heard: SoundProbabilities;
}

/** @param afterMs answer this long after the start of the word instead of after the whole word */
export async function listenIsolated(dir: string, model: SoundModel, afterMs?: number): Promise<readonly HeardClip[]> {
  const all = clips();
  await speakMissing(dir, all);
  return all.map((c) => {
    const whole = logMel(readWav(fileOf(dir, c)));
    const word = findSpeech(whole);
    const { head } = SOUND_RULES[c.drill.sound];
    const { mel, span } = word && head === 'onset' && afterMs !== undefined ? soFar(whole, word, afterMs) : { mel: whole, span: word };
    return { drill: c.drill, mistake: c.mistake, text: c.text, heard: span ? hear(mel, span, head, model) : {} };
  });
}

const pct = (n: number, of: number): string => (of === 0 ? '-' : `${Math.round((100 * n) / of)}%`).padStart(5);

export function table(all: readonly HeardClip[], tuning: Tuning): string {
  const rows = (Object.keys(SOUND_RULES) as Sound[]).flatMap((sound) =>
    [null, ...mistakesOf(SOUND_RULES[sound])].map((mistake) => {
      const verdicts = all.filter((c) => c.drill.sound === sound && c.mistake === mistake).map((c) => decide(c.drill, c.heard, null, tuning));
      const n = verdicts.length;
      const count = (test: (d: Decision) => boolean): string => pct(verdicts.filter(test).length, n);
      const isMistake = (d: Decision): boolean => d.status === 'mistake' && d.errorKind !== 'notEnough';
      return `${sound.padEnd(6)} ${(mistake ?? 'right').padEnd(6)} ${String(n).padStart(4)}  ${count((d) => d.status === 'ok')}  ${count((d) => d.errorKind === 'notEnough')}  ${count(isMistake)}  ${count((d) => mistake !== null && d.errorKind === mistake)}        ${count((d) => d.status === 'unclear')}`;
    }),
  );
  return ['sound  said      n   clean almost mistake (right kind) another-word', ...rows].join('\n');
}

/** Verdicts per English word and what it was turned into: "three" said right, "tree", "free". */
export function wordTable(all: readonly HeardClip[], tuning: Tuning): string {
  const spoken = [...new Set(all.filter((c) => c.drill.course === 'en').map((c) => `${c.drill.word} ${c.text}`))];
  return spoken.map((key) => {
    const own = all.filter((c) => `${c.drill.word} ${c.text}` === key).map((c) => decide(c.drill, c.heard, null, tuning));
    const share = (match: (d: Decision) => boolean): string => pct(own.filter(match).length, own.length);
    return `${key.padEnd(14)} clean ${share((d) => d.status === 'ok')}  almost ${share((d) => d.errorKind === 'notEnough')}  mistake ${share((d) => d.status === 'mistake' && d.errorKind !== 'notEnough')}  unclear ${share((d) => d.status === 'unclear')}`;
  }).join('\n');
}

export async function main([dir, modelPath, calibrationPath]: string[]): Promise<void> {
  if (!dir || !modelPath) throw new Error('usage: WAV_DIR MODEL.json [CALIBRATION.json]');
  const model = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const tuning = tuningWith(calibrationPath);
  for (const afterMs of [undefined, 400, 300]) {
    const all = await listenIsolated(dir, model, afterMs);
    console.log(afterMs ? `\nAnswered ${afterMs} ms after the start of the word` : 'Whole word');
    console.log(summary(all.map(({ drill, mistake, heard }) => ({
      sound: drill.sound, expected: mistake ?? 'ok', decision: decide(drill, heard, null, tuning),
    }))));
    if (afterMs === undefined) console.log(table(all, tuning));
    console.log(wordTable(all, tuning));
  }
}
