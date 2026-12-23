import { drillById, type Course, type Drill, type MistakeKind } from '../drills/drills';

/** What stands on the road: the thing you name when the accent wins. English ones, then Spanish ones. */
export type ObstacleId =
  | ('sink' | 'vest' | 'wet' | 'sick' | 'veal' | 'west' | 'tin' | 'vine' | 'whale')
  | ('jola' | 'vaca' | 'puerta' | 'jelado' | 'vaso' | 'caballa' | 'joya' | 'volcan' | 'rata');

export interface RunWord {
  readonly drill: Drill;
  readonly obstacle: ObstacleId;
  /** The mistake that turns the word into the obstacle. */
  readonly trap: MistakeKind;
}

function runWord(id: string, trap: MistakeKind, obstacle: ObstacleId): RunWord {
  const drill = drillById(id);
  if (!drill) throw new Error(`no drill ${id}`);
  return { drill, obstacle, trap };
}

/**
 * Three words per sound, never the same sound twice in a row. WEST with a vest ahead comes back as VEST with the Wild
 * West ahead: whoever has just learned to say W now has to stop saying it everywhere.
 *
 * Only words whose mistake the ear can hear are here. THREE/TREE and VERY/BERRY would make fine pictures, but one "tree"
 * in five and most of the berries pass as clean, and then the cat flies over the very thing the learner has said.
 *
 * In Spanish a swallowed O turns a horse into a mackerel. The other two mistakes rarely make a word, so what they sound
 * like stands there: a J is a cat coughing up a hairball, and whatever begins with a Russian V buzzes. HUGO/JUGO is left
 * out because the ear trips over the right word, SUELO/SUELA because it misses the mistake, and PALO/PALA because half of
 * America would blush.
 *
 * The run begins with the words the ear is surest of. Said right by voices with a Slavic accent, HELADO and VASO are
 * always taken for right, HOLA only 12 times out of 20: nobody should crash on the first word for nothing.
 */
export const RUN_WORDS: Readonly<Record<Course, readonly RunWord[]>> = {
  en: [
    runWord('en-think', 'thAsS', 'sink'),
    runWord('en-west', 'wAsV', 'vest'),
    runWord('en-vet', 'vAsW', 'wet'),
    runWord('en-thick', 'thAsS', 'sick'),
    runWord('en-wheel', 'wAsV', 'veal'),
    runWord('en-vest', 'vAsW', 'west'),
    runWord('en-thin', 'thAsT', 'tin'),
    runWord('en-wine', 'wAsV', 'vine'),
    runWord('en-veil', 'vAsW', 'whale'),
  ],
  es: [
    runWord('es-helado', 'hAsX', 'jelado'),
    runWord('es-vaso', 'bAsV', 'vaso'),
    runWord('es-puerto', 'oAsA', 'puerta'),
    runWord('es-hola', 'hAsX', 'jola'),
    runWord('es-vaca', 'bAsV', 'vaca'),
    runWord('es-caballo', 'oAsA', 'caballa'),
    runWord('es-hoya', 'hAsX', 'joya'),
    runWord('es-volcán', 'bAsV', 'volcan'),
    runWord('es-rato', 'oAsA', 'rata'),
  ],
};
