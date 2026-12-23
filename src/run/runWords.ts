import { drillById, type Course, type Drill, type MistakeKind } from '../drills/drills';

/** What stands on the road: the thing you name when the accent wins. */
export type ObstacleId = 'sink' | 'vest' | 'wet' | 'sick' | 'veal' | 'west' | 'tin' | 'vine' | 'whale';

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
 */
export const RUN_WORDS: Readonly<Partial<Record<Course, readonly RunWord[]>>> = {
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
};
