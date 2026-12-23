import { misheard, type Drill, type Sound } from '../drills/drills';
import type { Locale, StringKey } from '../i18n/strings';
import type { RunState } from './runState';
import type { SunTone } from './sun/Sun';

export interface Caption {
  readonly key: StringKey;
  readonly vars?: Readonly<Record<string, string | number>>;
  readonly tone: SunTone;
  /** Said under the line above: what to do with the mouth. */
  readonly tip?: StringKey;
}

const TIP: Readonly<Record<Sound, StringKey>> = { W: 'run.tip.W', V: 'run.tip.V', TH: 'run.tip.TH', B: 'run.tip.B', H: 'run.tip.H', O: 'run.tip.O' };

/** What a mistake sounds like when it makes no word: that is what stands on the road then. */
export const NONSENSE: Readonly<Partial<Record<Sound, StringKey>>> = { H: 'run.heard.H', B: 'run.heard.B' };

/** What the cat says right now. One thought at a time: there is a second to read it. */
export function captionFor({ index, tries, misses, outcome, combo }: RunState, drill: Drill, locale: Locale): Caption {
  const tip = TIP[drill.sound];
  const word = drill.word.toUpperCase();
  if (!outcome) {
    if (index === 0 && tries[0]?.length === 0 && misses === 0) return { key: 'run.first', vars: { word }, tone: 'plain', tip };
    return { key: tip, tone: 'plain' };
  }
  const { kind, result } = outcome;
  if (kind === 'fly') return combo > 1 ? { key: 'run.combo', vars: { n: combo }, tone: 'good' } : { key: 'run.clean', tone: 'good' };
  if (kind === 'clip') return { key: 'run.almost', tone: 'almost', tip };
  if (kind === 'again') return { key: 'run.again', tone: 'plain' };
  if (kind === 'late') return { key: 'run.late', tone: 'plain' };
  const heard = result?.errorKind && result.errorKind !== 'notEnough' ? misheard(drill, result.errorKind) : null;
  if (!heard) return { key: tip, tone: 'bad' };
  const meaning = heard.meaning?.[locale];
  return meaning
    ? { key: 'run.heardMeans', vars: { word: heard.word.toUpperCase(), meaning }, tone: 'bad', tip }
    : { key: NONSENSE[drill.sound] ?? 'run.heard', vars: { word: heard.word.toUpperCase() }, tone: 'bad', tip };
}
