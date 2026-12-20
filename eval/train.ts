import { rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateModel, type SoftmaxModel } from '../src/lips/classifier';
import bootstrapJson from '../src/lips/model.bootstrap.json';
import { ARTICULATION_CLASSES } from '../src/lips/types';
import { GRID_SOURCE } from './grid/dataset';
import { netVerdictScore, summarize, verdictScore, wrongScore } from './train/drillCases';
import { evaluate, foldModels, samplesOf, trainModel, tuneDecision, withDecision, type Config, type Evaluation } from './train/experiment';
import { loadGridData, type ClipData } from './train/gridData';
import { balancedAccuracy } from './train/metrics';
import { renderReport, type Selection } from './train/report';

/**
 * Trains the lip-shape classifier on GRID features (eval/extract.ts), measures it on speakers it never saw, and writes
 * src/lips/model.json + eval/report.md.   node scripts/run-ts.mjs eval/train.ts
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = join(ROOT, 'eval/data/grid');
const MODEL_PATH = join(ROOT, 'src/lips/model.json');
const REPORT_PATH = join(ROOT, 'eval/report.md');
/** Never used for training or for choosing settings and thresholds; judged once at the end. */
const HELD_OUT: readonly string[] = ['s15', 's16'];
const FOLD_SIZE = 2;
const CONFIGS: readonly Config[] = [0.001, 0.01, 0.1].flatMap((l2) => [0.5, 1].map((power) => ({ l2, power })));

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));
}

const net = (e: Evaluation): number => netVerdictScore(summarize(e.clean));
const describe = (e: Evaluation): string => {
  const groups = summarize(e.clean);
  return `right ${verdictScore(groups).toFixed(3)}, wrong ${wrongScore(groups).toFixed(3)}`;
};

function pickBest(selection: readonly Selection[]): Selection {
  const ranked = [...selection].sort(
    (a, b) =>
      net(b.evaluation) - net(a.evaluation) ||
      balancedAccuracy(b.evaluation.confusion) - balancedAccuracy(a.evaluation.confusion),
  );
  const best = ranked[0];
  if (!best) throw new Error('no configurations to choose from');
  return best;
}

function formatModel(m: SoftmaxModel): string {
  const j = (v: unknown): string => JSON.stringify(v);
  return [
    '{',
    `  "version": ${m.version},`,
    `  "source": ${j(m.source)},`,
    `  "classes": ${j(m.classes)},`,
    `  "features": ${j(m.features)},`,
    `  "mean": ${j(m.mean)},`,
    `  "std": ${j(m.std)},`,
    '  "weights": [',
    m.weights.map((row) => `    ${j(row)}`).join(',\n'),
    '  ],',
    `  "bias": ${j(m.bias)}${m.decision ? ',' : ''}`,
    ...(m.decision ? [`  "decision": ${j(m.decision)}`] : []),
    '}',
    '',
  ].join('\n');
}

function classCounts(clips: readonly ClipData[]): number[] {
  const { y } = samplesOf(clips);
  return ARTICULATION_CLASSES.map((_, c) => y.filter((v) => v === c).length);
}

export async function main(): Promise<void> {
  const data = await loadGridData(DATA_DIR);
  const missing = HELD_OUT.filter((s) => !data.speakers.includes(s));
  if (missing.length > 0) throw new Error(`held-out speakers missing from ${DATA_DIR}: ${missing.join(', ')}`);
  const trainSpeakers = data.speakers.filter((s) => !HELD_OUT.includes(s));
  if (trainSpeakers.length < 2 * FOLD_SIZE) {
    throw new Error(`need at least ${2 * FOLD_SIZE} training speakers, found ${trainSpeakers.length}`);
  }
  const testSpeakers = [...HELD_OUT];
  const trainClips = data.clips.filter((c) => !HELD_OUT.includes(c.speaker));
  const testClips = data.clips.filter((c) => HELD_OUT.includes(c.speaker));
  const folds = chunk(trainSpeakers, FOLD_SIZE);

  // Settings and verdict thresholds are chosen together, on the training speakers only.
  const selection: Selection[] = CONFIGS.map((config) => {
    const { decision, evaluation } = tuneDecision(foldModels(trainClips, folds, config));
    console.log(`cv l2=${config.l2} power=${config.power}: ${describe(evaluation)} with ${JSON.stringify(decision.bySound)}`);
    return { config, decision, evaluation };
  });
  const chosen = pickBest(selection);
  const test = evaluate(withDecision(trainModel(trainClips, chosen.config, 'held-out'), chosen.decision), testClips);
  const bootstrap = evaluate(validateModel(bootstrapJson), testClips);

  const source =
    `${GRID_SOURCE}; ${data.speakers.length} speakers, ${samplesOf(data.clips).y.length} labelled frames; ` +
    `softmax regression, L2 ${chosen.config.l2}, class balance ${chosen.config.power}; trained by eval/train.ts`;
  const shipped = validateModel(withDecision(trainModel(data.clips, chosen.config, source), chosen.decision));
  const report = renderReport({
    source: GRID_SOURCE,
    speakers: data.speakers,
    testSpeakers,
    clipCount: data.clips.length,
    skippedClips: data.skippedClips,
    unknownWords: [...data.unknownWords],
    classCounts: classCounts(data.clips),
    folds,
    selection,
    chosen,
    test,
    bootstrap,
  });
  // Written side by side and renamed last, so a failed run never leaves a model without its report.
  await writeFile(`${MODEL_PATH}.tmp`, formatModel(shipped));
  await writeFile(`${REPORT_PATH}.tmp`, report);
  await rename(`${MODEL_PATH}.tmp`, MODEL_PATH);
  await rename(`${REPORT_PATH}.tmp`, REPORT_PATH);
  console.log(`held-out: ${describe(test)} (bootstrap: ${describe(bootstrap)})`);
  console.log(`wrote ${MODEL_PATH} and ${REPORT_PATH}`);
}
