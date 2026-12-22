/**
 * What learners would be told: runs the app's own listening and decision code on words from speakers the model never
 * heard. A native word that starts with the substitute sound stands in for a learner's mistake.
 * Usage: node scripts/run-ts.mjs eval/voice/evaluate.ts DATA_DIR MODEL.json [choose|test]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { PRACTICE, SOUNDS, type Course, type MistakeKind, type Sound } from '../../src/drills/drills';
import { decide, DEFAULT_TUNING, mistakesOf, SOUND_RULES, type Decision, type Tuning } from '../../src/judge/decide';
import { MEL } from '../../src/voice/logMel';
import { hear, validateSoundModel, type SoundHead, type SoundModel, type SoundProbabilities } from '../../src/voice/soundModel';

const CLIP_FRAMES = 100;
/** Same split as train.py: speakers are bucketed by a hash of their id. */
const BUCKET = { choose: 8, test: 9 } as const;
type Part = keyof typeof BUCKET;
type Pick = readonly [word: string, speaker: string, split: string, gender: string, onset: string | null, ending: string | null];

/** How a native word that stands in for each mistake starts or ends. */
const STAND_IN: Readonly<Record<MistakeKind, string>> = {
  wAsV: 'V', vAsW: 'W', vAsB: 'B', thAsS: 'S', thAsF: 'F', thAsT: 'T', bAsV: 'V', hAsX: 'HX', oAsA: 'A',
};

export interface Heard {
  readonly sound: Sound;
  /** The class actually said: the right one, a known mistake, or OTHER. */
  readonly said: string;
  readonly heard: SoundProbabilities;
}

const languages = (sound: Sound, said: string): readonly Course[] => {
  // The Spanish V is [b]. Its usual mistake, a Russian [v], does not exist in Spanish, so English V words stand in.
  if (sound === 'B') return said === 'V' ? ['en'] : ['es'];
  return SOUNDS.en.includes(sound) ? ['en'] : ['es'];
};

export function listen(dir: string, model: SoundModel, part: Part): readonly Heard[] {
  const out: Heard[] = [];
  for (const file of readdirSync(`${dir}/mel`).filter((f) => f.endsWith('.u8'))) {
    const base = `${dir}/mel/${file.replace(/\.u8$/, '')}`;
    if (!existsSync(`${base}.spans.json`)) continue;
    const lang = file.slice(0, 2) as Course;
    const picks = JSON.parse(readFileSync(`${dir}/${lang}_pick.json`, 'utf8')) as Record<string, Pick>;
    const keys = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as string[];
    const spans = JSON.parse(readFileSync(`${base}.spans.json`, 'utf8')) as ([number, number] | null)[];
    const bytes = readFileSync(`${base}.u8`);
    const size = CLIP_FRAMES * MEL.bands;
    keys.forEach((key, i) => {
      const [pick, span] = [picks[key], spans[i]];
      if (!pick || !span || crc32(pick[1]) % 10 !== BUCKET[part]) return;
      const mel = { frames: CLIP_FRAMES, data: Float32Array.from(bytes.subarray(i * size, (i + 1) * size), (v) => v / 2 + MEL.floorDb) };
      const answers = new Map<SoundHead, SoundProbabilities>();
      const listenOnce = (head: SoundHead): SoundProbabilities => {
        const known = answers.get(head) ?? hear(mel, { start: span[0], end: span[1] }, head, model);
        answers.set(head, known);
        return known;
      };
      for (const sound of Object.keys(SOUND_RULES) as Sound[]) {
        const rule = SOUND_RULES[sound];
        const said = rule.head === 'onset' ? pick[4] : pick[5];
        const known = [rule.target, ...mistakesOf(rule).map((kind) => STAND_IN[kind]), 'OTHER'];
        if (!said || !known.includes(said) || !languages(sound, said).includes(lang)) continue;
        out.push({ sound, said, heard: listenOnce(rule.head) });
      }
    });
  }
  return out;
}

export function verdictOf(h: Heard, tuning: Tuning): Decision {
  return decide(PRACTICE[h.sound][0]!, h.heard, null, tuning);
}

const pct = (n: number, of: number): string => (of === 0 ? '-' : `${Math.round((100 * n) / of)}%`).padStart(5);

export async function main([dir, modelPath, part = 'test']: string[]): Promise<void> {
  if (!dir || !modelPath || (part !== 'test' && part !== 'choose')) throw new Error('usage: DATA_DIR MODEL.json [choose|test]');
  const all = listen(dir, validateSoundModel(JSON.parse(readFileSync(modelPath, 'utf8'))), part);
  console.log('sound  said     n   clean almost mistake (right kind) another-word');
  for (const sound of Object.keys(SOUND_RULES) as Sound[]) {
    const rule = SOUND_RULES[sound];
    for (const kind of [null, ...mistakesOf(rule), 'OTHER'] as const) {
      const said = kind === null ? rule.target : kind === 'OTHER' ? kind : STAND_IN[kind];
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
