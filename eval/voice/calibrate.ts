/**
 * Fit the mapping from sound probabilities to feedback on the choose speakers only.
 * node scripts/run-ts.mjs eval/voice/calibrate.ts DATA_DIR MODEL.json [OUTPUT.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import type { MistakeKind, Sound } from '../../src/drills/drills';
import { features, type Calibration, type Calibrations } from '../../src/judge/calibration';
import { DEFAULT_TUNING, mistakesOf, SOUND_RULES } from '../../src/judge/decide';
import { validateSoundModel } from '../../src/voice/soundModel';
import { fitSoftmax } from '../train/softmax';
import { listen, TITLE, verdictOf, type Heard } from './evaluate';
import { expectedOf, summary, verdictTable, type Result } from './metrics';

const sounds = Object.keys(SOUND_RULES) as Sound[];
const round = (v: number): number => Math.round(v * 1e5) / 1e5;

/**
 * How much the learners' own words count within a class, however many recordings there are. With more of them the feedback
 * hardly gets better for a Russian accent, but worse for people who say the sound right.
 */
const ACCENT_SHARE = 0.25;
const isAccent = (h: Heard): boolean => h.lang === 'ru';

/**
 * How much each mistake counts, all of them together as much as the right words. Equal unless it says otherwise here.
 * The S of some voices lies half way to TH: with equal weights 3 of 25 "sink" by the macOS voices passed as clean, with
 * these none, and right words pass as often. T and F are caught less often in return, see calibration.md.
 */
const MISTAKE_SHARES: Readonly<Partial<Record<Sound, Readonly<Partial<Record<MistakeKind, number>>>>>> = {
  TH: { thAsS: 0.6, thAsT: 0.2, thAsF: 0.2 },
};

function fitSound(sound: Sound, all: readonly Heard[]): Calibration {
  const own = all.filter((h) => h.sound === sound && !h.noSpeech);
  const kinds = mistakesOf(SOUND_RULES[sound]);
  const labels = ['ok', ...kinds, 'OTHER'] as const;
  const y = own.map((h) => labels.indexOf(expectedOf(h)));
  // Equal weight for correct speech and substitutions as a group. Unrelated words are a separate rejection class.
  const shares = MISTAKE_SHARES[sound];
  const priors = [0.5, ...kinds.map((kind) => 0.5 * (shares?.[kind] ?? 1 / kinds.length)), 0.2];
  const weights = labels.map((label, i) => {
    const [native, accent] = [false, true].map((ru) => own.filter((h, j) => y[j] === i && isAccent(h) === ru).length);
    if (!native && !accent) throw new Error(`No calibration data for ${sound} / ${label}`);
    const accentShare = !accent ? 0 : !native ? 1 : ACCENT_SHARE;
    return [(priors[i]! * (1 - accentShare)) / native!, (priors[i]! * accentShare) / accent!];
  });
  const inputs = Object.keys(own[0]!.heard).filter((key) => sound !== 'B' || key !== 'SB').sort();
  const x = own.map((h) => features(sound, inputs, h.heard));
  const fit = fitSoftmax(x, y, labels.length, {
    l2: 0.01,
    epochs: 180,
    learningRate: 0.04,
    sampleWeights: own.map((h, j) => weights[y[j]!]![isAccent(h) ? 1 : 0]!),
  });
  const rows = Object.fromEntries(labels.map((label, i) => [label, [fit.bias[i]!, ...fit.weights[i]!].map(round)]));
  return { inputs, rows };
}

export function fitCalibration(all: readonly Heard[]): Calibrations {
  if (all.some((h) => crc32(h.speaker) % 10 !== 8)) throw new Error('Calibration requires choose speakers only');
  return Object.fromEntries(sounds.map((s) => [s, fitSound(s, all)])) as Calibrations;
}

/**
 * Hold out whole speakers within choose, including every use of the same clip across different drills.
 * `judged` may hold words that the calibration is not fitted on.
 */
export function crossValidate(all: readonly Heard[], judged: readonly Heard[] = all): Result[] {
  const fold = (h: Heard) => Math.floor(crc32(h.speaker) / 10) % 5;
  const tunings = Array.from({ length: 5 }, (_, i) => ({
    ...DEFAULT_TUNING,
    calibration: fitCalibration(all.filter((h) => fold(h) !== i)),
  }));
  return judged.map((h) => ({ sound: h.sound, expected: expectedOf(h), decision: verdictOf(h, tunings[fold(h)]!) }));
}

export async function main([dir, modelPath, output]: string[]): Promise<void> {
  if (!dir || !modelPath) throw new Error('usage: DATA_DIR MODEL.json [OUTPUT.json]');
  const model = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  // First, because it is quick to check: without them the fit would still run, and forget the accent.
  const accent = listen(dir, model, 'choose', true, 'accent');
  if (!accent.length) throw new Error('No Russian recordings in mel-accent. Fetch them first, see eval/README.md.');
  const exam = listen(dir, model, 'choose', true, 'exam');
  const drills = listen(dir, model, 'choose', true, 'drills');
  const fitted = [...exam, ...drills, ...accent];
  console.log('Choose, five speaker folds, including missed speech');
  // Words nobody said in training are only judged: the calibration never sees them.
  for (const [words, judged] of [['exam', exam], ['drills', drills], ['new', listen(dir, model, 'choose', true, 'new')]] as const) {
    console.log(`${TITLE[words]}, ${judged.length} exercise/clip pairs`);
    console.log(summary(crossValidate(fitted, judged)));
  }
  for (const [words, judged] of [['accent', accent], ['accentNew', listen(dir, model, 'choose', true, 'accentNew')]] as const) {
    console.log(`${TITLE[words]}, ${judged.length} exercise/clip pairs`);
    console.log(verdictTable(crossValidate(fitted, judged)));
  }
  if (output) writeFileSync(output, JSON.stringify(fitCalibration(fitted), null, 2) + '\n');
}
