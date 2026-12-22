/**
 * Ear and lips together on real people: GRID speakers filmed and recorded at once, words cut from sentences. Neither the
 * listening model nor the lip model (one per fold, trained without the pair of speakers it judges) has met them.
 * Shows what each adds and which lip weight in `decide` works best.
 * Usage: node scripts/run-ts.mjs eval/voice/together.ts WAV_DIR MODEL.json     (WAV_DIR from eval/grid/fetch_grid_audio.py)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide, DEFAULT_TUNING, SOUND_RULES, type Decision } from '../../src/judge/decide';
import { ANALYSIS } from '../../src/lips/analyzeTake';
import { validateModel, type SoftmaxModel } from '../../src/lips/classifier';
import { readLips } from '../../src/lips/lipEvidence';
import type { ClassProbabilities } from '../../src/lips/types';
import { FRAME_MS, logMel } from '../../src/voice/logMel';
import { resampleTo16k } from '../../src/voice/resample';
import { hear, validateSoundModel, type SoundModel, type SoundProbabilities } from '../../src/voice/soundModel';
import { findSpeech } from '../../src/voice/speechSpan';
import { parseAlign } from '../grid/align';
import { drillFor, type Expectation } from '../train/drillCases';
import { trainModel } from '../train/experiment';
import { loadGridData, type ClipData } from '../train/gridData';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** The settings eval/train.ts chose for the shipped lip model. */
const LIP_CONFIG = { l2: 0.001, power: 1 } as const;
const WEIGHTS = [0, 0.25, 0.5, 0.75, 1, 1.5] as const;

interface Case {
  readonly drillId: string;
  readonly expect: Expectation;
  readonly heard: SoundProbabilities;
  readonly lips: ClassProbabilities;
}

function readWav(path: string): { readonly pcm: Float32Array; readonly rate: number } {
  const bytes = readFileSync(path);
  const at = bytes.indexOf('data') + 8;
  const n = Math.floor((bytes.length - at) / 2);
  return { rate: bytes.readUInt32LE(24), pcm: Float32Array.from({ length: n }, (_, i) => bytes.readInt16LE(at + 2 * i) / 32768) };
}

/** The archive's sound starts where the speech starts, while word times count from the start of the video. */
function casesOf(clip: ClipData, words: ReturnType<typeof parseAlign>, wav: string, lipModel: SoftmaxModel, voice: SoundModel): readonly Case[] {
  const { pcm, rate } = readWav(wav);
  const mel = logMel(resampleTo16k(pcm, rate));
  const speech = findSpeech(mel);
  const first = words.find((w) => w.word !== 'sil' && w.word !== 'sp');
  if (!speech || !first) return [];
  const row = (ms: number): number => Math.round((ms - first.start) / FRAME_MS) + speech.start;
  return clip.cases
    .filter((c) => !c.contaminated)
    .flatMap((c) => {
      const word = words.find((w) => w.start === c.onsetMs);
      if (!word) return [];
      return [{
        drillId: c.drillId,
        expect: c.expect,
        heard: hear(mel, { start: row(word.start), end: row(word.end) }, 'onset', voice),
        lips: readLips(clip.take, word.start - ANALYSIS.preMs, word.start + ANALYSIS.postMs, lipModel).shapes,
      }];
    });
}

/** Trained on everybody except the speakers it will judge, and kept next to the sound files: training takes a while. */
function lipModelWithout(held: readonly string[], clips: readonly ClipData[], dir: string): SoftmaxModel {
  const path = join(dir, `lips-without-${held.join('-')}.json`);
  if (existsSync(path)) return validateModel(JSON.parse(readFileSync(path, 'utf8')));
  const model = trainModel(clips.filter((c) => !held.includes(c.speaker)), LIP_CONFIG, 'cv');
  writeFileSync(path, JSON.stringify(model));
  return model;
}

const verdict = (d: Decision): string => (d.status === 'mistake' ? (d.errorKind ?? '') : d.status);

function row(cases: readonly Case[], judge: (c: Case) => Decision): string {
  const right = cases.filter((c) => verdict(judge(c)) === c.expect).length;
  const falseAlarm = cases.filter((c) => c.expect === 'ok' && !['ok', 'notEnough', 'unclear'].includes(verdict(judge(c)))).length;
  const missed = cases.filter((c) => c.expect !== 'ok' && verdict(judge(c)) === 'ok').length;
  const pct = (n: number): string => `${Math.round((100 * n) / cases.length)}%`.padStart(4);
  return `right ${pct(right)}  told the opposite ${pct(falseAlarm + missed)}`;
}

export async function main([wavDir, modelPath]: string[]): Promise<void> {
  if (!wavDir || !modelPath) throw new Error('usage: WAV_DIR MODEL.json');
  const voice = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const { clips, speakers } = await loadGridData(join(ROOT, 'eval/data/grid'));
  const wavOf = (c: ClipData): string => join(wavDir, c.speaker, `${c.id}.wav`);
  const folds = speakers.flatMap((s, i) => (i % 2 === 0 ? [[s, speakers[i + 1] ?? s]] : []));
  const heardFolds = folds.filter((f) => clips.some((c) => f.includes(c.speaker) && existsSync(wavOf(c))));
  const aligned = new Map(
    speakers.flatMap((s) => {
      const raw = JSON.parse(readFileSync(join(ROOT, `eval/data/grid/${s}.json`), 'utf8')) as { clips: { id: string; align: string }[] };
      return raw.clips.map((c) => [`${s}/${c.id}`, parseAlign(c.align)] as const);
    }),
  );
  const cases = heardFolds.flatMap((held) => {
    const lipModel = lipModelWithout(held, clips, wavDir);
    const own = clips.filter((c) => held.includes(c.speaker) && existsSync(wavOf(c)));
    return own.flatMap((c) => casesOf(c, aligned.get(`${c.speaker}/${c.id}`) ?? [], wavOf(c), lipModel, voice));
  });
  console.log(`${cases.length} words, speakers ${heardFolds.flat().join(', ')}`);
  const groups = [...new Set(cases.map((c) => `${c.drillId} ${c.expect}`))].sort();
  for (const g of groups) {
    const own = cases.filter((c) => `${c.drillId} ${c.expect}` === g);
    console.log(`\n${g} (n=${own.length})`);
    for (const w of WEIGHTS) {
      const tuning = { ...DEFAULT_TUNING, lipWeight: Object.fromEntries(Object.keys(SOUND_RULES).map((s) => [s, w])) };
      console.log(`  lips x${String(w).padEnd(4)} ${row(own, (c) => decide(drillFor(c.drillId), c.heard, c.lips, tuning))}`);
    }
  }
}
