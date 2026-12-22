import type { MistakeKind, Sound } from '../../src/drills/drills';
import { mistakesOf, SOUND_RULES, type Decision } from '../../src/judge/decide';
import type { Heard } from './evaluate';

export interface Result {
  readonly sound: Sound;
  readonly expected: MistakeKind | 'ok' | 'OTHER';
  readonly decision: Decision;
}

export function expectedOf({ sound, said }: Pick<Heard, 'sound' | 'said'>): Result['expected'] {
  if (said === 'OTHER') return 'OTHER';
  if (said === SOUND_RULES[sound].target) return 'ok';
  const kind = mistakesOf(SOUND_RULES[sound]).find((k) => SOUND_RULES[sound].mistakes[k] === said);
  if (!kind) throw new Error(`Unknown substitution ${sound} → ${said}`);
  return kind;
}

const mean = (xs: readonly number[]): number => xs.reduce((sum, x) => sum + x, 0) / xs.length;
const named = (d: Decision): boolean => d.status === 'mistake' && !!d.errorKind && d.errorKind !== 'notEnough';
const clean = (d: Decision): boolean => d.status === 'ok';

/** Weight the target and the family of substitutions equally. Abstentions stay in the denominator. */
export function measure(sound: Sound, results: readonly Result[]) {
  const own = results.filter((r) => r.sound === sound);
  function rate(expected: Result['expected'], match: (d: Decision) => boolean): number {
    const group = own.filter((r) => r.expected === expected);
    if (group.length === 0) throw new Error(`No cases for ${sound} / ${expected}`);
    return group.filter((r) => match(r.decision)).length / group.length;
  }

  const kinds = mistakesOf(SOUND_RULES[sound]);
  const ok = rate('ok', clean);
  const substitutions = mean(kinds.map((k) => rate(k, named)));
  const exact = mean(kinds.map((k) => rate(k, (d) => named(d) && d.errorKind === k)));
  const falseAlarm = rate('ok', named);
  const misses = mean(kinds.map((k) => rate(k, clean)));
  const balanced = (ok + substitutions) / 2;
  const coverage = balanced + (falseAlarm + misses) / 2;
  const noF = mean(kinds.filter((k) => k !== 'thAsF').map((k) => rate(k, named)));
  const other = own.filter((r) => r.expected === 'OTHER');
  return {
    ok, falseAlarm, substitutions, misses, balanced, coverage,
    exact: (ok + exact) / 2,
    withoutF: (ok + noF) / 2,
    otherClean: other.length ? rate('OTHER', clean) : NaN,
    otherRejected: other.length ? rate('OTHER', (d) => d.status === 'unclear') : NaN,
  };
}

type Metrics = ReturnType<typeof measure>;
const columns = ['ok', 'falseAlarm', 'substitutions', 'misses', 'balanced', 'exact', 'withoutF', 'coverage', 'otherClean', 'otherRejected'] as const;

/** The sounds with both right words and every mistake among the results. The mean is over these only. */
export function measurable(results: readonly Result[]): readonly Sound[] {
  return (Object.keys(SOUND_RULES) as Sound[]).filter((sound) =>
    (['ok', ...mistakesOf(SOUND_RULES[sound])] as const).every((kind) => results.some((r) => r.sound === sound && r.expected === kind)));
}

export function summary(results: readonly Result[]): string {
  const sounds = measurable(results);
  const rows = sounds.map((s) => measure(s, results));
  const average = (key: keyof Metrics) => mean(rows.map((r) => r[key]));
  const format = (x: number) => Number.isNaN(x) ? '–' : (100 * x).toFixed(2);
  const line = (label: string, value: (k: keyof Metrics) => string) =>
    [label.padEnd(6), ...columns.map((k) => value(k).padStart(Math.max(6, k.length)))].join('  ');
  return [
    line('sound', (k) => k),
    ...rows.map((row, i) => line(sounds[i]!, (k) => format(row[k]))),
    line(`mean ${rows.length}`, (k) => format(average(k))),
    `Among definite verdicts only: ${format(average('balanced') / average('coverage'))}% correct, ${format(average('exact') / average('coverage'))}% exact`,
  ].join('\n');
}
