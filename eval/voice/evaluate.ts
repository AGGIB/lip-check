/**
 * What learners would be told: runs the app's own listening and decision code on words from speakers the model never
 * heard. A native word that starts with the substitute sound stands in for a learner's mistake.
 * Usage: node scripts/run-ts.mjs eval/voice/evaluate.ts DATA_DIR MODEL.json [choose|test]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { PRACTICE, SOUNDS, type Course, type Sound } from '../../src/drills/drills';
import { decide, DEFAULT_TUNING, mistakesOf, SOUND_RULES, type Decision, type Tuning } from '../../src/judge/decide';
import { MEL } from '../../src/voice/logMel';
import { expectedOf, summary } from './metrics';
import { hear, validateSoundModel, type SoundHead, type SoundModel, type SoundProbabilities } from '../../src/voice/soundModel';

const CLIP_FRAMES = 100;
/** Same split as train.py: speakers are bucketed by a hash of their id. */
const BUCKET = { choose: 8, test: 9 } as const;
type Part = keyof typeof BUCKET;
/**
 * exam: the word list of the first exam. drills: the words of the drills and the real words they turn into.
 * new: words that nobody said in training, a different set for choosing and for the test (see clips.py).
 */
export type Words = 'exam' | 'drills' | 'new';
const SOURCE = { exam: ['mel', 'pick'], drills: ['mel-train', 'more'], new: ['mel-train', 'more'] } as const;
type Pick = readonly [word: string, speaker: string, split: string, gender: string, onset: string | null, ending: string | null];

export interface Heard {
  readonly speaker: string;
  readonly sound: Sound;
  /** The class actually said: the right one, a known mistake, or OTHER. */
  readonly said: string;
  readonly heard: SoundProbabilities;
  readonly noSpeech?: true;
}

const languages = (sound: Sound, said: string): readonly Course[] => {
  // The Spanish V is [b]. Its usual mistake, a Russian [v], does not exist in Spanish, so English V words stand in.
  if (sound === 'B') return said === 'V' ? ['en'] : ['es'];
  return SOUNDS.en.includes(sound) ? ['en'] : ['es'];
};

/** Null means every word of the folder. The list comes from `python clips.py DATA_DIR`. */
function wordList(dir: string, part: Part, words: Words): ReadonlySet<string> | null {
  if (words === 'exam') return null;
  const groups = JSON.parse(readFileSync(`${dir}/word_groups.json`, 'utf8')) as Record<'drills' | Part, string[]>;
  return new Set(groups[words === 'drills' ? 'drills' : part]);
}

export function listen(dir: string, model: SoundModel, part: Part, includeSilent = false, words: Words = 'exam'): readonly Heard[] {
  const out: Heard[] = [];
  const [folder, list] = SOURCE[words];
  const wanted = wordList(dir, part, words);
  const picksOf = new Map<Course, Record<string, Pick>>();
  for (const file of readdirSync(`${dir}/${folder}`).filter((f) => f.endsWith('.u8'))) {
    const base = `${dir}/${folder}/${file.replace(/\.u8$/, '')}`;
    if (!existsSync(`${base}.spans.json`)) throw new Error(`Missing spans for ${file}. Run eval/voice/spans.ts first.`);
    const lang = file.slice(0, 2) as Course;
    const picks = picksOf.get(lang) ?? (JSON.parse(readFileSync(`${dir}/${lang}_${list}.json`, 'utf8')) as Record<string, Pick>);
    picksOf.set(lang, picks);
    const keys = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as string[];
    const spans = JSON.parse(readFileSync(`${base}.spans.json`, 'utf8')) as ([number, number] | null)[];
    const bytes = readFileSync(`${base}.u8`);
    const size = CLIP_FRAMES * MEL.bands;
    if (keys.length !== spans.length || bytes.length !== keys.length * size) throw new Error(`Incomplete shard: ${file}`);
    keys.forEach((key, i) => {
      const [pick, span] = [picks[key], spans[i]];
      if (!pick || (!span && !includeSilent) || crc32(pick[1]) % 10 !== BUCKET[part] || (wanted && !wanted.has(pick[0]))) return;
      const mel = { frames: CLIP_FRAMES, data: Float32Array.from(bytes.subarray(i * size, (i + 1) * size), (v) => v / 2 + MEL.floorDb) };
      const answers = new Map<SoundHead, SoundProbabilities>();
      const listenOnce = (head: SoundHead): SoundProbabilities => {
        if (!span) return {};
        const known = answers.get(head) ?? hear(mel, { start: span[0], end: span[1] }, head, model);
        answers.set(head, known);
        return known;
      };
      for (const sound of Object.keys(SOUND_RULES) as Sound[]) {
        const rule = SOUND_RULES[sound];
        const said = rule.head === 'onset' ? pick[4] : pick[5];
        const known = [rule.target, ...Object.values(rule.mistakes), 'OTHER'];
        if (!said || !known.includes(said) || !languages(sound, said).includes(lang)) continue;
        out.push({ speaker: pick[1], sound, said, heard: listenOnce(rule.head), ...(!span && { noSpeech: true as const }) });
      }
    });
  }
  return out;
}

export function verdictOf(h: Heard, tuning: Tuning): Decision {
  return decide(PRACTICE[h.sound][0]!, h.heard, null, tuning);
}

export const TITLE: Readonly<Record<Words, string>> = {
  exam: 'Words of the first exam',
  drills: 'Drill words and what they turn into',
  new: 'Words nobody said in training',
};

const pct = (n: number, of: number): string => (of === 0 ? '-' : `${Math.round((100 * n) / of)}%`).padStart(5);

export async function main([dir, modelPath, part = 'test']: string[]): Promise<void> {
  if (!dir || !modelPath || (part !== 'test' && part !== 'choose')) throw new Error('usage: DATA_DIR MODEL.json [choose|test]');
  const model = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const attempts = listen(dir, model, part, true);
  const all = attempts.filter((h) => !h.noSpeech);
  const report = (rows: readonly Heard[]) =>
    summary(rows.map((h) => ({ sound: h.sound, expected: expectedOf(h), decision: verdictOf(h, DEFAULT_TUNING) })));
  for (const words of ['drills', 'new'] as const) {
    const rows = listen(dir, model, part, true, words);
    console.log(`${TITLE[words]}: ${new Set(rows.map((h) => h.speaker)).size} speakers, ${rows.length} exercise/clip pairs, missed speech counts as a failure`);
    console.log(report(rows));
  }
  console.log(`${TITLE.exam}, ${part}: ${new Set(attempts.map((h) => h.speaker)).size} speakers, ${attempts.length} exercise/clip pairs, ${attempts.length - all.length} without detected speech`);
  console.log('All attempts (missed speech counts as a failure)');
  console.log(report(attempts));
  console.log('Detected speech only (comparable with the original tables)');
  console.log(report(all));
  console.log('sound  said     n   clean almost mistake (right kind) another-word');
  for (const sound of Object.keys(SOUND_RULES) as Sound[]) {
    const rule = SOUND_RULES[sound];
    for (const kind of [null, ...mistakesOf(rule), 'OTHER'] as const) {
      const said = kind === null ? rule.target : kind === 'OTHER' ? kind : rule.mistakes[kind]!;
      const verdicts = all.filter((h) => h.sound === sound && h.said === said).map((h) => verdictOf(h, DEFAULT_TUNING));
      const n = verdicts.length;
      const count = (test: (d: Decision) => boolean): string => pct(verdicts.filter(test).length, n);
      const isMistake = (d: Decision): boolean => d.status === 'mistake' && d.errorKind !== 'notEnough';
      console.log(
        `${sound.padEnd(6)} ${said.padEnd(5)} ${String(n).padStart(4)}  ${count((d) => d.status === 'ok')}  ${count((d) => d.errorKind === 'notEnough')}  ${count(isMistake)}  ${count((d) => isMistake(d) && d.errorKind === kind)}        ${count((d) => d.status === 'unclear')}`,
      );
    }
  }
}
