/**
 * The exam for the people the app is made for: their own sounds, and answers given before the word is over.
 *
 * Russian has no W and no TH. A learner puts a sound of their own in place of them, so Russian words that start with that
 * sound show whether the mistake is caught: "три" for "three", "вест" for "west". English words next to them show what it
 * costs people who say the sound right. Every answer is given twice while the word is being said and once after it.
 * Usage: node scripts/run-ts.mjs eval/voice/accent.ts DATA_DIR MODEL.json [choose|test] [CALIBRATION.json]
 */
import { readFileSync } from 'node:fs';
import type { Sound } from '../../src/drills/drills';
import { SOUND_RULES, type Decision, type Tuning } from '../../src/judge/decide';
import { validateSoundModel, type SoundModel } from '../../src/voice/soundModel';
import { listen, TITLE, tuningWith, verdictOf, type Heard, type Words } from './evaluate';
import { expectedOf, measurable, measure } from './metrics';

const MOMENTS = [300, 400, undefined] as const;

interface Row {
  readonly title: string;
  readonly sound: Sound;
  /** What the app should answer. */
  readonly expect: 'clean' | 'mistake';
  readonly words: RegExp;
}

/** Russian starts by the exercise in which people say them. Soft and hard consonants are different sounds. */
const ACCENT: readonly Row[] = [
  { title: 'TH ← т, all', sound: 'TH', expect: 'mistake', words: /^т/ },
  { title: 'TH ← с, all', sound: 'TH', expect: 'mistake', words: /^с/ },
  { title: 'TH ← з, all', sound: 'TH', expect: 'mistake', words: /^з/ },
  { title: 'TH ← ф, all', sound: 'TH', expect: 'mistake', words: /^ф/ },
  { title: 'W ← в, all', sound: 'W', expect: 'mistake', words: /^в/ },
  { title: 'V ← в, all', sound: 'V', expect: 'clean', words: /^в/ },
  { title: 'TH ← три', sound: 'TH', expect: 'mistake', words: /^три$/ },
  { title: 'TH ← тр…', sound: 'TH', expect: 'mistake', words: /^тр/ },
  { title: 'TH ← та то ту', sound: 'TH', expect: 'mistake', words: /^т[аоуыэвк]/ },
  { title: 'TH ← ти те тя', sound: 'TH', expect: 'mistake', words: /^т[иеёюя]/ },
  { title: 'TH ← ср стр', sound: 'TH', expect: 'mistake', words: /^ст?р/ },
  { title: 'TH ← си се ся', sound: 'TH', expect: 'mistake', words: /^с[иеёюя]/ },
  { title: 'TH ← с, other', sound: 'TH', expect: 'mistake', words: /^с(?![иеёюя]|т?р)/ },
  { title: 'TH ← зр', sound: 'TH', expect: 'mistake', words: /^зр/ },
  { title: 'TH ← з, other', sound: 'TH', expect: 'mistake', words: /^з(?!р)/ },
  { title: 'TH ← фр', sound: 'TH', expect: 'mistake', words: /^фр/ },
  { title: 'TH ← ф, other', sound: 'TH', expect: 'mistake', words: /^ф(?!р)/ },
  { title: 'W ← ви ве', sound: 'W', expect: 'mistake', words: /^в[иеёюя]/ },
  { title: 'W ← ва во вэ', sound: 'W', expect: 'mistake', words: /^в[аоуыэ]/ },
  { title: 'W ← вн вр вз', sound: 'W', expect: 'mistake', words: /^в(?![аоуыэиеёюя])/ },
  { title: 'V ← ви ве', sound: 'V', expect: 'clean', words: /^в[иеёюя]/ },
  { title: 'V ← ва во вэ', sound: 'V', expect: 'clean', words: /^в[аоуыэ]/ },
  { title: 'V ← б', sound: 'V', expect: 'mistake', words: /^б/ },
  { title: 'es V ← в', sound: 'B', expect: 'mistake', words: /^в/ },
  { title: 'es V ← б', sound: 'B', expect: 'clean', words: /^б/ },
  { title: 'es H ← х', sound: 'H', expect: 'mistake', words: /^х/ },
  { title: 'es H ← а о э', sound: 'H', expect: 'clean', words: /^[аоэ]/ },
];

const word = (sound: Sound, expect: Row['expect'], ...words: readonly string[]): readonly Row[] =>
  words.map((w) => ({ title: `${sound} ← ${w}`, sound, expect, words: new RegExp(`^${w}$`) }));

/** English words said by native speakers: the drill words, and the real words they turn into. */
const NATIVE: readonly Row[] = [
  ...word('TH', 'clean', 'three', 'think', 'thick', 'thin', 'thank'),
  ...word('TH', 'mistake', 'tree', 'free', 'sink', 'sick', 'sin', 'tin', 'tank'),
  ...word('W', 'clean', 'west', 'wet', 'whale', 'well', 'wheel', 'while', 'wine'),
  ...word('W', 'mistake', 'vest', 'veil', 'very', 'veal', 'vine'),
  ...word('V', 'clean', 'very', 'vest', 'vet', 'veil', 'vine'),
  ...word('V', 'mistake', 'west', 'wet', 'wine', 'whale', 'best', 'berry'),
];

function shares(all: readonly Heard[], { sound, words }: Row, tuning: Tuning): { readonly n: number; readonly people: number; readonly text: string } {
  const own = all.filter((h) => h.sound === sound && words.test(h.word));
  const verdicts = own.map((h) => verdictOf(h, tuning));
  const count = (match: (d: Decision) => boolean): string => (own.length === 0 ? '-' : String(Math.round((100 * verdicts.filter(match).length) / own.length))).padStart(4);
  const text = [
    count((d) => d.status === 'ok'),
    count((d) => d.errorKind === 'notEnough'),
    count((d) => d.status === 'mistake' && d.errorKind !== 'notEnough'),
    count((d) => d.status === 'unclear'),
  ].join('');
  return { n: own.length, people: new Set(own.map((h) => h.speaker)).size, text };
}

function report(title: string, rows: readonly Row[], heard: readonly (readonly Heard[])[], tuning: Tuning): string {
  const lines = rows.flatMap((row) => {
    const cells = heard.map((all) => shares(all, row, tuning));
    const { n, people } = cells[0]!;
    if (n === 0) return [];
    return [`${row.title.padEnd(15)} ${row.expect.padEnd(8)} ${String(n).padStart(5)} ${String(people).padStart(6)}   ${cells.map((c) => c.text).join('   | ')}`];
  });
  const group = 'cln alm mis unc';
  const head = `${'exercise ← said'.padEnd(15)} ${'expected'.padEnd(8)} ${'clips'.padStart(5)} ${'people'.padStart(6)}    ${MOMENTS.map(() => group).join('   |  ')}`;
  return [`\n${title}. Answered after ${MOMENTS.map((ms) => (ms ? `${ms} ms` : 'the whole word')).join(' | ')}`, head, ...lines].join('\n');
}

/** The exams of native speech, the mean over the first sounds. Endings are left out: they are judged when the word is over. */
function native(exams: readonly (readonly [Words, readonly (readonly Heard[])[]])[], tuning: Tuning): string {
  const lines = exams.map(([words, heard]) => {
    const cells = heard.map((all) => {
      const results = all.filter((h) => SOUND_RULES[h.sound].head === 'onset').map((h) => ({ sound: h.sound, expected: expectedOf(h), decision: verdictOf(h, tuning) }));
      const rows = measurable(results).map((sound) => measure(sound, results));
      const mean = (key: 'balanced' | 'falseAlarm'): string => ((100 * rows.reduce((sum, r) => sum + r[key], 0)) / rows.length).toFixed(1).padStart(6);
      return `${mean('balanced')}${mean('falseAlarm')}`;
    });
    return `${TITLE[words].padEnd(40)}${cells.join('   | ')}`;
  });
  return ['\nNative speech, first sounds: balanced accuracy and right words blamed, at the same moments', ...lines].join('\n');
}

export async function main([dir, modelPath, part = 'choose', calibrationPath]: string[]): Promise<void> {
  if (!dir || !modelPath || (part !== 'test' && part !== 'choose')) throw new Error('usage: DATA_DIR MODEL.json [choose|test] [CALIBRATION.json]');
  const model: SoundModel = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const tuning = tuningWith(calibrationPath);
  const at = (words: Words): readonly (readonly Heard[])[] => MOMENTS.map((ms) => listen(dir, model, part, true, words, ms));
  console.log(report('Russian words people said in training', ACCENT, at('accent'), tuning));
  console.log(report('Russian words nobody said in training', ACCENT, at('accentNew'), tuning));
  const [exam, drills, tree] = [at('exam'), at('drills'), at('tree')];
  console.log(report('English words', NATIVE, MOMENTS.map((_, i) => [exam, drills, tree].flatMap((heard) => heard[i]!)), tuning));
  console.log(native([['exam', exam], ['drills', drills], ['new', at('new')]], tuning));
}
