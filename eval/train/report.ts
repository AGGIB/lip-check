import type { Decision, DecisionThresholds } from '../../src/lips/classifier';
import { ARTICULATION_CLASSES } from '../../src/lips/types';
import { OUTCOMES, summarize, verdictScore, WRONG_COST, wrongScore, type CaseGroup, type CaseResult, type Outcome } from './drillCases';
import type { Config, Evaluation } from './experiment';
import { balancedAccuracy, perClass, type Matrix } from './metrics';

export interface Selection {
  readonly config: Config;
  /** Verdict thresholds tuned for this config by the same cross-validation, per sound. */
  readonly decision: Decision;
  readonly evaluation: Evaluation;
}

export interface ReportInput {
  readonly source: string;
  readonly speakers: readonly string[];
  readonly testSpeakers: readonly string[];
  readonly clipCount: number;
  readonly skippedClips: number;
  readonly unknownWords: readonly string[];
  readonly classCounts: readonly number[];
  readonly folds: readonly (readonly string[])[];
  readonly selection: readonly Selection[];
  readonly chosen: Selection;
  readonly test: Evaluation;
  readonly bootstrap: Evaluation;
}

const pct = (v: number): string => `${Math.round(v * 100)}%`;

function table(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const line = (cells: readonly (string | number)[]): string => `| ${cells.join(' | ')} |`;
  return [line(header), line(header.map(() => '---')), ...rows.map(line)].join('\n');
}

const SAID: Readonly<Record<string, string>> = {
  'en-well:ok': 'W — *white, with, one, y*',
  'en-well:wAsV': 'V/F instead — *five, v*',
  'en-very:ok': 'V/F — *five, v*',
  'en-very:vAsW': 'W instead — *white, with, one, y*',
  'en-think:ok': 'TH — *three*',
  'en-think:thAsS': 'S/Z instead — *set, six, seven, c, z, zero*',
  'en-think:thAsF': 'F/V instead — *five, v*',
};

const OUTCOME_LABEL: Readonly<Record<Outcome, string>> = {
  ok: 'ok',
  wAsV: '“vell”',
  vAsW: '“wery”',
  thAsS: '“sink”',
  thAsF: '“fink”',
  notEnough: 'not enough',
  unclear: 'unclear',
};

const ORDER = ['en-well:ok', 'en-well:wAsV', 'en-very:ok', 'en-very:vAsW', 'en-think:ok', 'en-think:thAsS', 'en-think:thAsF'];

function sortGroups(groups: readonly CaseGroup[]): CaseGroup[] {
  const key = (g: CaseGroup): number => ORDER.indexOf(`${g.drillId}:${g.expect}`);
  return [...groups].sort((a, b) => key(a) - key(b));
}

function verdictTable(results: readonly CaseResult[]): string {
  const rows = sortGroups(summarize(results)).map((g) => [
    `**${g.drillId}**`,
    SAID[`${g.drillId}:${g.expect}`] ?? g.expect,
    g.n,
    `**${pct(g.correct)}**`,
    pct(g.wrong),
    ...OUTCOMES.map((o) => g.counts[o] || '·'),
  ]);
  return table(['Drill', 'Speaker said', 'n', 'Judged right', 'Wrong', ...OUTCOMES.map((o) => OUTCOME_LABEL[o])], rows);
}

const score = (results: readonly CaseResult[]): number => verdictScore(summarize(results));
const wrong = (results: readonly CaseResult[]): number => wrongScore(summarize(results));
const rightAndWrong = (results: readonly CaseResult[]): string => `${pct(score(results))} right, ${pct(wrong(results))} wrong`;

/** Answering "ok" to everything: right on the rows where the speaker said the sound, wrong on all the others. */
function alwaysOk(results: readonly CaseResult[]): string {
  const groups = summarize(results);
  const right = groups.filter((g) => g.expect === 'ok').length / Math.max(groups.length, 1);
  return `${pct(right)} right, ${pct(1 - right)} wrong`;
}

const summaryLine = (results: readonly CaseResult[]): string =>
  `**Judged right: ${pct(score(results))}, wrong: ${pct(wrong(results))}** (mean over the rows; the rest is ` +
  '“unclear”, which the app shows as “try again”).';

/** Pooled over each speaker's cases: how much the result depends on who is speaking. */
function speakerTable(results: readonly CaseResult[]): string {
  const speakers = [...new Set(results.map((r) => r.speaker))];
  const rows = speakers.map((speaker) => {
    const own = results.filter((r) => r.speaker === speaker);
    const shareOf = (rs: readonly CaseResult[], hit: (r: CaseResult) => boolean): string =>
      rs.length === 0 ? '·' : pct(rs.filter(hit).length / rs.length);
    const isRight = (r: CaseResult): boolean => r.outcome === r.expect;
    const isWrong = (r: CaseResult): boolean => r.outcome !== r.expect && r.outcome !== 'unclear';
    const well = own.filter((r) => r.drillId === 'en-well' && r.expect === 'ok');
    return [speaker, own.length, shareOf(own, isRight), shareOf(own, isWrong), well.length, shareOf(well, isRight), shareOf(well, isWrong)];
  });
  return table(['speaker', 'cases', 'judged right', 'wrong', '*well* said right', 'judged right', 'wrong'], rows);
}

function confusionTable(cm: Matrix): string {
  const { precision, recall, support } = perClass(cm);
  const rows = ARTICULATION_CLASSES.map((cls, i) => [
    `**${cls}**`,
    ...ARTICULATION_CLASSES.map((_, j) => cm[i]?.[j] ?? 0),
    support[i] ?? 0,
    pct(precision[i] ?? 0),
    pct(recall[i] ?? 0),
  ]);
  return table(['actual ↓ / predicted →', ...ARTICULATION_CLASSES, 'frames', 'precision', 'recall'], rows);
}

function dataSection(r: ReportInput): string {
  const counts = table(
    ['class', ...ARTICULATION_CLASSES],
    [['labelled frames', ...r.classCounts]],
  );
  return [
    '## Data',
    '',
    `- Source: ${r.source}.`,
    `- ${r.speakers.length} speakers (${r.speakers.join(', ')}), ${r.clipCount} clips of ~3 s at 25 fps` +
      (r.skippedClips > 0 ? ` (${r.skippedClips} more skipped: too few resting frames to calibrate).` : '.'),
    `- Held-out test speakers: **${r.testSpeakers.join(', ')}**, never used for training or for choosing settings.`,
    r.unknownWords.length > 0 ? `- Words outside the GRID grammar, ignored: ${r.unknownWords.join(', ')}.` : '',
    '',
    counts,
  ]
    .filter((l) => l !== '')
    .join('\n');
}

const soundsOf = (d: Decision): [string, DecisionThresholds][] => Object.entries(d.bySound ?? {});

/** "W 0.15/0.1, V 0.5/0.4": ok / mistake thresholds per sound. */
const isJudged = (d: Decision, sound: string): boolean => !(d.abstain ?? []).includes(sound);

const soundThresholds = (d: Decision): string =>
  soundsOf(d)
    .map(([sound, t]) => (isJudged(d, sound) ? `${sound} ${t.okMin}/${t.errorMin}` : `${sound} not judged`))
    .join(', ') || `${d.okMin}/${d.errorMin}`;

function thresholdTable(d: Decision): string {
  const rows = soundsOf(d).map(([sound, t]) =>
    isJudged(d, sound)
      ? [`**${sound}**`, t.okMin, t.errorMin, t.notEnoughMax > 0 ? t.notEnoughMax : 'off']
      : [`**${sound}**`, 'not judged', 'not judged', 'off'],
  );
  return table(['sound', 'ok when the target shape reaches', 'mistake when a substitute reaches', '“lips barely moved” below'], rows);
}

function selectionSection(r: ReportInput): string {
  const rows = r.selection.map((s) => [
    s.config.l2,
    s.config.power,
    pct(balancedAccuracy(s.evaluation.confusion)),
    soundThresholds(s.decision),
    pct(score(s.evaluation.clean)),
    pct(wrong(s.evaluation.clean)),
    s === r.chosen ? '← chosen' : '',
  ]);
  return [
    '## Model selection',
    '',
    `Speaker-grouped cross-validation on the ${r.speakers.length - r.testSpeakers.length} training speakers ` +
      `(folds: ${r.folds.map((f) => f.join('+')).join(', ')}). Each fold's speakers are unseen by that fold's model.`,
    '',
    'Each model’s probabilities sit on their own scale, and each sound’s evidence differs, so the verdict thresholds ' +
      '(ok: the target shape counts as correct; error: a substitution counts as a mistake) are tuned per setting and ' +
      'per sound in the same cross-validation, and ship inside `model.json`. The held-out speakers play no part in ' +
      'either choice.',
    '',
    `Settings and thresholds are chosen on verdicts judged right **minus ${WRONG_COST} × verdicts that are wrong**. ` +
      'Telling someone who said *well* that they said “vell” costs trust; “couldn’t see clearly, try again” only ' +
      'costs a second take. So a sound is judged only where its verdicts are right more than two times out of three, ' +
      'and answers “try again” elsewhere. When thresholds tie, the stricter ones win. A sound that no thresholds can ' +
      'judge that well is **not judged** at all: the app shows the learner’s lips next to the target shape and says ' +
      'it does not score that sound yet, instead of asking for take after take.',
    '',
    table(['L2', 'class balance', 'frame balanced accuracy', 'thresholds ok/error', 'judged right', 'wrong', ''], rows),
    '',
    'Thresholds of the chosen setting (a pooled class probability, 0–1):',
    '',
    thresholdTable(r.chosen.decision),
  ].join('\n');
}

function verdictsSection(r: ReportInput): string {
  const t = r.test;
  const cv = r.chosen.evaluation;
  return [
    '## Verdicts — what the learner sees',
    '',
    'Each GRID word that starts with a judged sound becomes a test case for the app’s own verdict logic ' +
      '(`judgeAtOnset`, same window and thresholds), with the onset taken from the corpus alignment. ' +
      'Native speakers do not make the mistakes, so a mistake is simulated by a word that starts with the ' +
      'substitute sound: “five” judged against the *well* drill must come out as “vell”.',
    '',
    `### Cross-validation: the ${r.speakers.length - r.testSpeakers.length} training speakers`,
    '',
    'Each speaker judged by a fold model that never saw them. The thresholds were tuned on these same verdicts, so ' +
      'the figures lean slightly optimistic, but 14 speakers say more than 2.',
    '',
    verdictTable(cv.clean),
    '',
    summaryLine(cv.clean),
    '',
    `### Held-out speakers (${r.testSpeakers.join(', ')})`,
    '',
    'Judged once, at the end, by a model trained on all training speakers with the chosen setting and thresholds.',
    '',
    verdictTable(t.clean),
    '',
    `${summaryLine(t.clean)} For comparison, on the same cases: the hand-set bootstrap model ` +
      `${rightAndWrong(r.bootstrap.clean)}; always answering “ok” ${alwaysOk(t.clean)}.`,
    '',
    `- Onset detected 80 ms late (a quiet /θ/ or /f/ before the vowel): ${rightAndWrong(t.lateOnset)}.`,
    `- Connected-speech cases left out above (the previous word already shows a shape the drill watches, ` +
      `e.g. the /ð/ of “with” right before “three”; n = ${t.contaminated.length}): ${rightAndWrong(t.contaminated)}.`,
    '',
    '### Per speaker',
    '',
    'Pooled over each speaker’s cases (cross-validation for the training speakers, the held-out model for the rest), ' +
      'to show how much the result depends on who is speaking.',
    '',
    speakerTable([...cv.clean, ...t.clean]),
  ].join('\n');
}

function framesSection(r: ReportInput): string {
  const t = r.test;
  return [
    `## Frames (held-out speakers)`,
    '',
    `Single-frame classification, balanced accuracy ${pct(balancedAccuracy(t.confusion))} ` +
      `(bootstrap model: ${pct(balancedAccuracy(r.bootstrap.confusion))}). A verdict pools ~11 frames, which is why it is ` +
      'more reliable than one frame.',
    '',
    confusionTable(t.confusion),
  ].join('\n');
}

const METHOD = `## Method

- **Features** — the app's own pipeline (MediaPipe Face Landmarker → \`extractFeatures\` → \`toVector\`), run on every
  frame in headless Chrome by \`eval/extract.ts\` + \`eval.html\`: lip geometry relative to the speaker's resting lips,
  12 mouth blendshapes, and teeth / tongue / dark-cavity colour fractions. 21 numbers per frame.
- **Calibration** — like the app, each clip is normalised by a resting-lips baseline: the median of the silent frames
  before the first word.
- **Labels** — from GRID's word alignments (\`eval/grid/labels.ts\`): the first ~120 ms of a word that starts with
  W (*white, with, one, y*) is \`round\`, F/V (*five, v*) \`lipTeeth\`, TH (*three*) \`dental\`, S/Z (*set, six,
  seven, c, z, zero*) \`spread\`, B/P/M \`closed\`; word-final sounds are labelled the same way (*with* → \`dental\`,
  *five* → \`lipTeeth\`, *s, x, place, please* → \`spread\`). Other speech and resting lips are \`other\`.
  Rounded vowels (*two, blue, soon, o, q, u*) are left out rather than called "other", and so is the /f/ of *four*:
  the lips already round for its vowel, so it looks more like W than like the V of *very*.
- **Model** — multinomial logistic regression with L2 (\`eval/train/softmax.ts\`), classes weighted toward balance.
  It ships as \`src/lips/model.json\`: 6 × 21 weights the app evaluates per frame, on-device.`;

const LIMITS = `## Limits

- GRID speakers are native British English speakers reading fixed sentences in connected speech, filmed frontally in
  a studio at 360 × 288. Phone selfies at arm's length differ in light, angle and resolution.
- Mistakes are simulated with native words that start with the substitute sound. A real learner's error can be
  partial (a half-rounded W): the app has a "lips barely moved" verdict for that, but GRID has no partial attempts to
  reward it, so tuning can only switch it off. It stays off until learner recordings can test it.
- Many native speakers make TH with the tongue just behind the teeth, so TH relies on colour cues (tongue visible) and
  is the hardest sound here.
- Every number above comes from a model that never saw the speakers it judged. The shipped model is retrained on
  all 16 speakers with the chosen setting and thresholds, so no unseen speaker is left to measure it on. More
  speakers usually help, but for the shipped model that is an expectation, not a measurement.`;

export function renderReport(r: ReportInput): string {
  return [
    '# Lip Check — classifier evaluation on GRID',
    '',
    'Generated by `node scripts/run-ts.mjs eval/train.ts` (see `eval/README.md`). Do not edit by hand.',
    '',
    dataSection(r),
    '',
    METHOD,
    '',
    selectionSection(r),
    '',
    verdictsSection(r),
    '',
    framesSection(r),
    '',
    LIMITS,
    '',
  ].join('\n');
}
