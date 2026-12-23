import { misheard, wordParts, type Course, type MistakeKind, type Sound } from '../../drills/drills';
import type { OutcomeKind } from '../runState';
import { RUN_WORDS, type ObstacleId } from '../runWords';

/** What the sun does with its mouth. */
export type SunMouth = 'round' | 'tongue' | 'teeth' | 'open' | 'cough' | 'closed' | 'buzz';

export interface DemoStep {
  readonly says: string;
  readonly kind: Extract<OutcomeKind, 'fly' | 'crash'>;
  readonly obstacle: ObstacleId;
  /** The word on the obstacle. */
  readonly sign: string;
  readonly sound: string;
  readonly mouth: SunMouth;
}

const NEEDS: Readonly<Record<Sound, SunMouth>> = { W: 'round', V: 'teeth', TH: 'tongue', B: 'closed', H: 'open', O: 'round' };
const ACCENT: Readonly<Record<MistakeKind, SunMouth>> = {
  ...{ wAsV: 'teeth', vAsW: 'round', vAsB: 'closed', thAsS: 'teeth', thAsF: 'teeth', thAsT: 'teeth' },
  ...{ bAsV: 'buzz', hAsX: 'cough', oAsA: 'open' },
};

/** The mouth that the sound needs, or the one that the mistake makes. */
export const mouthFor = (sound: Sound, mistake: MistakeKind | null): SunMouth => (mistake ? ACCENT[mistake] : NEEDS[sound]);

/** How many words of the run the home screen plays. */
const WORDS = 2;

function stepsOf(course: Course): readonly DemoStep[] {
  return RUN_WORDS[course].slice(0, WORDS).flatMap(({ drill, trap, obstacle }): readonly DemoStep[] => {
    const wrong = misheard(drill, trap).word;
    const common = { obstacle, sign: wrong.toUpperCase(), sound: wordParts(drill).sound.toUpperCase() };
    return [
      { ...common, says: drill.word, kind: 'fly', mouth: mouthFor(drill.sound, null) },
      { ...common, says: wrong, kind: 'crash', mouth: mouthFor(drill.sound, trap) },
    ];
  });
}

const DEMO: Readonly<Record<Course, readonly DemoStep[]>> = { en: stepsOf('en'), es: stepsOf('es') };

/** The whole game without a word of explanation: said right he flies, said with an accent he does not. */
export const demoOf = (course: Course): readonly DemoStep[] => DEMO[course];
