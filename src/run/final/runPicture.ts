import { reportError } from '../../app/reportError';
import { misheard, SOUND_LABEL, type Course } from '../../drills/drills';
import type { Translate } from '../../i18n/I18n';
import { personaFor } from '../../screens/test/verdict';
import type { Picture } from '../../share/picture';
import { runResults, runScore } from '../runState';
import type { RunWord } from '../runWords';
import type { Run } from '../useRun';
import { runCard, type RunCardContent } from './runCard';

type Told = readonly [run: Run, course: Course, words: readonly RunWord[], t: Translate];

/** What the picture of a run says. */
export function cardContent(...[run, course, words, t]: Told): RunCardContent {
  const drills = words.map((word) => word.drill);
  const results = runResults(run.state);
  const persona = personaFor(course, drills, results);
  const caught = drills.filter((_, i) => results[i]?.status === 'ok').map((drill) => SOUND_LABEL[drill.sound]);
  return {
    score: runScore(run.state) ?? 0,
    title: t(run.outfits.length === 0 ? 'run.final.clean' : 'run.final.title'),
    persona: t(persona.name),
    crashes: run.outfits.flatMap((id) => words.filter((word) => word.obstacle === id).map((word) => ({ obstacle: id, sign: misheard(word.drill, word.trap).word.toUpperCase() }))),
    sounds: [...new Set(caught)],
    outOf: t('final.outOf'),
    brand: t('clip.brand'),
    host: window.location.host,
  };
}

const made = new WeakMap<Run, { readonly t: Translate; readonly picture: Picture }>();

/** The same picture whoever asks: the run prepares it, and the report shows it. */
export function runPicture(...told: Told): Picture {
  const [run, , , t] = told;
  const last = made.get(run);
  if (last?.t === t) return last.picture;
  const picture = runCard(cardContent(...told));
  made.set(run, { t, picture });
  return picture;
}

/**
 * Paints it while the stage of the run is still alive: the change to the report has nothing left to do then but to move.
 * Nobody waits for pictures that are still on their way, the report can do that as well.
 */
export async function prepareRunPicture(...told: Told): Promise<void> {
  const picture = runPicture(...told);
  if (!picture.isReady?.()) return;
  await picture.rehearse?.().catch((error: unknown) => reportError('preparing the card', error));
}
