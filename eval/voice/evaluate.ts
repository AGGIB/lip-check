/**
 * What learners would be told: runs the app's own listening and decision code on words from speakers the model never
 * heard. A native word that starts with the substitute sound stands in for a learner's mistake.
 * Usage: node scripts/run-ts.mjs eval/voice/evaluate.ts DATA_DIR MODEL.json [choose|test] [CALIBRATION.json]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { PRACTICE, SOUNDS, type Course, type Sound } from '../../src/drills/drills';
import type { Calibrations } from '../../src/judge/calibration';
import { decide, DEFAULT_TUNING, mistakesOf, SOUND_RULES, type Decision, type Tuning } from '../../src/judge/decide';
import { FRAME_MS, MEL, type MelSpectrogram } from '../../src/voice/logMel';
import { expectedOf, summary } from './metrics';
import { hear, validateSoundModel, type SoundHead, type SoundModel, type SoundProbabilities } from '../../src/voice/soundModel';
import { findSpeech, type SpeechSpan } from '../../src/voice/speechSpan';

const CLIP_FRAMES = 100;
/** Same split as train.py: speakers are bucketed by a hash of their id. */
const BUCKET = { choose: 8, test: 9 } as const;
type Part = keyof typeof BUCKET;
/**
 * exam: the word list of the first exam. drills: the words of the drills and the real words they turn into.
 * new: words that nobody said in training, a different set for choosing and for the test (see clips.py).
 * accent: Russian words, the sounds learners bring along; accentNew: Russian words that nobody said in training.
 * tree: English words of two archives that the drills above miss: "tree", "van", "veil".
 */
export type Words = 'exam' | 'drills' | 'new' | 'accent' | 'accentNew' | 'tree';
type Language = Course | 'ru';
const MORE = { en: 'en_more', es: 'es_more' } as const;
/** Folder and, for each language in it, the file that lists its clips. */
const SOURCE: Readonly<Record<Words, readonly [folder: string, lists: Readonly<Partial<Record<Language, string>>>]>> = {
  exam: ['mel', { en: 'en_pick', es: 'es_pick' }],
  drills: ['mel-train', MORE],
  new: ['mel-train', MORE],
  accent: ['mel-accent', { ru: 'ru_accent' }],
  accentNew: ['mel-accent', { ru: 'ru_accent' }],
  tree: ['mel-accent', { en: 'en_more' }],
};
type Pick = readonly [word: string, speaker: string, split: string, gender: string, onset: string | null, ending: string | null];

export interface Heard {
  readonly speaker: string;
  readonly word: string;
  readonly lang: Language;
  readonly sound: Sound;
  /** The class actually said: the right one, a known mistake, or OTHER. */
  readonly said: string;
  readonly heard: SoundProbabilities;
  readonly noSpeech?: true;
}

const languages = (sound: Sound, said: string): readonly Language[] => {
  // The Spanish V is [b]. Its usual mistake, a Russian [v], does not exist in Spanish, so English V words stand in.
  if (sound === 'B') return said === 'V' ? ['en'] : ['es'];
  return SOUNDS.en.includes(sound) ? ['en'] : ['es'];
};

/** Which words of the folder belong to the exam. The lists come from `python clips.py DATA_DIR`. */
function belongsTo(dir: string, part: Part, words: Words): (word: string) => boolean {
  if (words === 'exam') return () => true;
  const name = words === 'accent' || words === 'accentNew' ? 'accent_groups' : 'word_groups';
  const groups = JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf8')) as Record<'drills' | Part, string[]>;
  if (words === 'accent') {
    const held = new Set([...groups.choose, ...groups.test]);
    return (word) => !held.has(word);
  }
  const wanted = new Set(groups[words === 'drills' || words === 'tree' ? 'drills' : part]);
  return (word) => wanted.has(word);
}

/** The recording as it is `ms` after the word began, when the app may answer already. */
export function soFar(mel: MelSpectrogram, span: SpeechSpan, ms: number): { readonly mel: MelSpectrogram; readonly span: SpeechSpan | null } {
  const frames = Math.min(mel.frames, span.start + Math.round(ms / FRAME_MS));
  const cut = { frames, data: mel.data.slice(0, frames * MEL.bands) };
  return { mel: cut, span: findSpeech(cut) };
}

/** @param afterMs answer this long after the start of the word instead of after the whole word */
export function listen(dir: string, model: SoundModel, part: Part, includeSilent = false, words: Words = 'exam', afterMs?: number): readonly Heard[] {
  const out: Heard[] = [];
  const [folder, lists] = SOURCE[words];
  const belongs = belongsTo(dir, part, words);
  const picksOf = new Map<Language, Record<string, Pick>>();
  for (const file of readdirSync(`${dir}/${folder}`).filter((f) => f.endsWith('.u8') && f.slice(0, 2) in lists)) {
    const base = `${dir}/${folder}/${file.replace(/\.u8$/, '')}`;
    if (!existsSync(`${base}.spans.json`)) throw new Error(`Missing spans for ${file}. Run eval/voice/spans.ts first.`);
    const lang = file.slice(0, 2) as Language;
    const picks = picksOf.get(lang) ?? (JSON.parse(readFileSync(`${dir}/${lists[lang]!}.json`, 'utf8')) as Record<string, Pick>);
    picksOf.set(lang, picks);
    const keys = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as string[];
    const spans = JSON.parse(readFileSync(`${base}.spans.json`, 'utf8')) as ([number, number] | null)[];
    const bytes = readFileSync(`${base}.u8`);
    const size = CLIP_FRAMES * MEL.bands;
    if (keys.length !== spans.length || bytes.length !== keys.length * size) throw new Error(`Incomplete shard: ${file}`);
    keys.forEach((key, i) => {
      const [pick, span] = [picks[key], spans[i]];
      if (!pick || (!span && !includeSilent) || crc32(pick[1]) % 10 !== BUCKET[part] || !belongs(pick[0])) return;
      const whole = { frames: CLIP_FRAMES, data: Float32Array.from(bytes.subarray(i * size, (i + 1) * size), (v) => v / 2 + MEL.floorDb) };
      const found = span && { start: span[0], end: span[1] };
      const heardPart = found && afterMs !== undefined ? soFar(whole, found, afterMs) : { mel: whole, span: found };
      const answers = new Map<SoundHead, SoundProbabilities>();
      const listenOnce = (head: SoundHead): SoundProbabilities => {
        if (!heardPart.span) return {};
        const known = answers.get(head) ?? hear(heardPart.mel, heardPart.span, head, model);
        answers.set(head, known);
        return known;
      };
      for (const sound of Object.keys(SOUND_RULES) as Sound[]) {
        const rule = SOUND_RULES[sound];
        const said = rule.head === 'onset' ? pick[4] : pick[5];
        const known = [rule.target, ...Object.values(rule.mistakes), 'OTHER'];
        if (!said || !known.includes(said) || (lang !== 'ru' && !languages(sound, said).includes(lang))) continue;
        out.push({ speaker: pick[1], word: pick[0], lang, sound, said, heard: listenOnce(rule.head), ...(!heardPart.span && { noSpeech: true as const }) });
      }
    });
  }
  return out;
}

export function verdictOf(h: Heard, tuning: Tuning): Decision {
  return decide(PRACTICE[h.sound][0]!, h.heard, null, tuning);
}

/** The thresholds of the app with the calibration of a candidate, or with the app's own. */
export function tuningWith(calibrationPath?: string): Tuning {
  return calibrationPath ? { ...DEFAULT_TUNING, calibration: JSON.parse(readFileSync(calibrationPath, 'utf8')) as Calibrations } : DEFAULT_TUNING;
}

export const TITLE: Readonly<Record<Words, string>> = {
  exam: 'Words of the first exam',
  drills: 'Drill words and what they turn into',
  new: 'Words nobody said in training',
  accent: 'Russian words',
  accentNew: 'Russian words nobody said in training',
  tree: 'Drill words the exams miss: tree, van, veil',
};

const pct = (n: number, of: number): string => (of === 0 ? '-' : `${Math.round((100 * n) / of)}%`).padStart(5);

export async function main([dir, modelPath, part = 'test', calibrationPath]: string[]): Promise<void> {
  if (!dir || !modelPath || (part !== 'test' && part !== 'choose')) throw new Error('usage: DATA_DIR MODEL.json [choose|test] [CALIBRATION.json]');
  const tuning = tuningWith(calibrationPath);
  const model = validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8')));
  const attempts = listen(dir, model, part, true);
  const all = attempts.filter((h) => !h.noSpeech);
  const report = (rows: readonly Heard[]) =>
    summary(rows.map((h) => ({ sound: h.sound, expected: expectedOf(h), decision: verdictOf(h, tuning) })));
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
      const verdicts = all.filter((h) => h.sound === sound && h.said === said).map((h) => verdictOf(h, tuning));
      const n = verdicts.length;
      const count = (test: (d: Decision) => boolean): string => pct(verdicts.filter(test).length, n);
      const isMistake = (d: Decision): boolean => d.status === 'mistake' && d.errorKind !== 'notEnough';
      console.log(
        `${sound.padEnd(6)} ${said.padEnd(5)} ${String(n).padStart(4)}  ${count((d) => d.status === 'ok')}  ${count((d) => d.errorKind === 'notEnough')}  ${count(isMistake)}  ${count((d) => isMistake(d) && d.errorKind === kind)}        ${count((d) => d.status === 'unclear')}`,
      );
    }
  }
}
