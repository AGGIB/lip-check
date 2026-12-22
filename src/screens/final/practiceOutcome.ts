import type { StringKey } from '../../i18n/strings';
import { CLEAN_SCORE } from '../../progress/progress';

/** A couple of points either way is the same pronunciation. */
const SAME_WITHIN = 4;

export interface PracticeOutcome {
  readonly title: StringKey;
  readonly body: StringKey;
}

/** What to say after a round of practice: honest about a drop, and never "no change" for a real one. */
export function practiceOutcome(before: number | null, after: number): PracticeOutcome {
  const change = before === null ? 0 : after - before;
  const better = change > SAME_WITHIN;
  const title: StringKey =
    before === null ? 'done.title.first' : better ? 'done.title.up' : change < -SAME_WITHIN ? 'done.title.down' : 'done.title.same';
  if (after >= CLEAN_SCORE) return { title, body: 'done.body.clean' };
  return { title, body: better ? 'done.body.up' : 'done.body.same' };
}
