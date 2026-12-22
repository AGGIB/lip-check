/**
 * Fit the mapping from sound probabilities to feedback on the choose speakers only.
 * node scripts/run-ts.mjs eval/voice/calibrate.ts DATA_DIR MODEL.json [OUTPUT.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import type { Sound } from '../../src/drills/drills';
import { features, type Calibration, type Calibrations } from '../../src/judge/calibration';
import { DEFAULT_TUNING, mistakesOf, SOUND_RULES } from '../../src/judge/decide';
import { validateSoundModel } from '../../src/voice/soundModel';
import { fitSoftmax } from '../train/softmax';
import { listen, TITLE, verdictOf, type Heard } from './evaluate';
import { expectedOf, summary, type Result } from './metrics';

const sounds = Object.keys(SOUND_RULES) as Sound[];
const round = (v: number): number => Math.round(v * 1e5) / 1e5;

function fitSound(sound: Sound, all: readonly Heard[]): Calibration {
  const own = all.filter((h) => h.sound === sound && !h.noSpeech);
  const kinds = mistakesOf(SOUND_RULES[sound]);
  const labels = ['ok', ...kinds, 'OTHER'] as const;
  const y = own.map((h) => labels.indexOf(expectedOf(h)));
  // Equal weight for correct speech and substitutions as a group. Unrelated words are a separate rejection class.
  const priors = [0.5, ...kinds.map(() => 0.5 / kinds.length), 0.2];
  const weights = labels.map((label, i) => {
    const count = y.filter((c) => c === i).length;
    if (!count) throw new Error(`No calibration data for ${sound} / ${label}`);
    return priors[i]! / count;
  });
  const inputs = Object.keys(own[0]!.heard).filter((key) => sound !== 'B' || key !== 'SB').sort();
  const x = own.map((h) => features(sound, inputs, h.heard));
  const fit = fitSoftmax(x, y, labels.length, {
    l2: 0.01,
    epochs: 180,
    learningRate: 0.04,
    sampleWeights: y.map((c) => weights[c]!),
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
  const exam = listen(dir, model, 'choose', true, 'exam');
  const drills = listen(dir, model, 'choose', true, 'drills');
  const fitted = [...exam, ...drills];
  console.log('Choose, five speaker folds, including missed speech');
  // Words nobody said in training are only judged: the calibration never sees them.
  for (const [words, judged] of [['exam', exam], ['drills', drills], ['new', listen(dir, model, 'choose', true, 'new')]] as const) {
    console.log(`${TITLE[words]}, ${judged.length} exercise/clip pairs`);
    console.log(summary(crossValidate(fitted, judged)));
  }
  if (output) writeFileSync(output, JSON.stringify(fitCalibration(fitted), null, 2) + '\n');
}
