import type { ArticulationClass } from '../lips/types';

/** The language being learned (not the language of the interface). */
export type Course = 'en' | 'es';
export const COURSES: readonly Course[] = ['en', 'es'];

/**
 * Sounds that give away a Russian / Kazakh accent.
 * English: W, V, TH. Spanish: B (the letter V, said with both lips), H (never pronounced), O (kept round at the end).
 */
export type Sound = 'W' | 'V' | 'TH' | 'B' | 'H' | 'O';
export const SOUNDS: Readonly<Record<Course, readonly Sound[]>> = { en: ['W', 'TH', 'V'], es: ['B', 'H', 'O'] };

/** The letter each sound is known by on screen. Spanish "vino" is spelled with a V and said with a B. */
export const SOUND_LABEL: Readonly<Record<Sound, string>> = { W: 'W', V: 'V', TH: 'TH', B: 'V', H: 'H', O: 'O' };

/** A real substitution: the learner made a different sound. */
export type MistakeKind = 'wAsV' | 'vAsW' | 'vAsB' | 'thAsS' | 'thAsF' | 'thAsT' | 'bAsV' | 'hAsX' | 'oAsA';
/** `notEnough`: between the right sound and the usual mistake. */
export type ErrorKind = MistakeKind | 'notEnough';

/** The letter a native speaker would write for each substitution. */
export const SUBSTITUTE: Readonly<Record<MistakeKind, string>> = {
  wAsV: 'v',
  vAsW: 'w',
  vAsB: 'b',
  thAsS: 's',
  thAsF: 'f',
  thAsT: 't',
  bAsV: 'v',
  hAsX: 'j',
  oAsA: 'a',
};

/** Short translations, one per interface language. */
export interface Meaning {
  readonly ru: string;
  readonly en: string;
  readonly es: string;
}

/** What a native speaker hears instead. `meaning` is set when that is a real word: "think" said with an S is "sink". */
export interface Mishearing {
  readonly word: string;
  readonly meaning?: Meaning;
}

export interface Drill {
  readonly id: string;
  readonly course: Course;
  /** Lower-case word the learner says. */
  readonly word: string;
  readonly meaning: Meaning;
  readonly sound: Sound;
  /** Where the judged letters are in the word: [start, end). */
  readonly mark: readonly [number, number];
  /** Lip shape the target sound needs. */
  readonly target: ArticulationClass;
  /** Lip shapes that mean a typical substitution, and what that mistake is called. */
  readonly errors: Readonly<Partial<Record<ArticulationClass, MistakeKind>>>;
  readonly heard: Readonly<Partial<Record<MistakeKind, Mishearing>>>;
}

interface SoundSpec {
  readonly course: Course;
  readonly target: ArticulationClass;
  readonly errors: Drill['errors'];
  readonly letters: number;
  readonly at: 'start' | 'end';
}

export const SOUND_SPEC: Readonly<Record<Sound, SoundSpec>> = {
  W: { course: 'en', target: 'round', errors: { lipTeeth: 'wAsV' }, letters: 1, at: 'start' },
  V: { course: 'en', target: 'lipTeeth', errors: { round: 'vAsW' }, letters: 1, at: 'start' },
  TH: { course: 'en', target: 'dental', errors: { spread: 'thAsS', lipTeeth: 'thAsF' }, letters: 2, at: 'start' },
  B: { course: 'es', target: 'closed', errors: { lipTeeth: 'bAsV' }, letters: 1, at: 'start' },
  H: { course: 'es', target: 'other', errors: {}, letters: 1, at: 'start' },
  O: { course: 'es', target: 'round', errors: {}, letters: 1, at: 'end' },
};

const say = (ru: string, en: string, es: string): Meaning => ({ ru, en, es });
const as = (word: string, meaning?: Meaning): Mishearing => (meaning ? { word, meaning } : { word });

function drill(sound: Sound, word: string, meaning: Meaning, heard: Drill['heard']): Drill {
  const { course, target, errors, letters, at } = SOUND_SPEC[sound];
  const mark: readonly [number, number] = at === 'start' ? [0, letters] : [word.length - letters, word.length];
  return { id: `${course}-${word}`, course, word, meaning, sound, mark, target, errors, heard };
}

/** Five words per sound. Wherever possible the mistake is another real word, so the learner sees why it matters. */
export const PRACTICE: Readonly<Record<Sound, readonly Drill[]>> = {
  W: [
    drill('W', 'well', say('хорошо', 'in a good way', 'bien'), { wAsV: as('vell') }),
    drill('W', 'west', say('запад', 'opposite of east', 'oeste'), { wAsV: as('vest', say('жилет', 'a sleeveless jacket', 'chaleco')) }),
    drill('W', 'wine', say('вино', 'a drink from grapes', 'vino'), { wAsV: as('vine', say('лоза', 'a climbing plant', 'enredadera')) }),
    drill('W', 'wheel', say('колесо', 'a car has four', 'rueda'), { wAsV: as('veal', say('телятина', 'meat', 'ternera')) }),
    drill('W', 'while', say('пока', 'during', 'mientras'), { wAsV: as('vile', say('мерзкий', 'disgusting', 'vil')) }),
  ],
  V: [
    drill('V', 'very', say('очень', 'extremely', 'muy'), { vAsW: as('wery'), vAsB: as('berry', say('ягода', 'a small fruit', 'baya')) }),
    drill('V', 'vet', say('ветеринар', 'an animal doctor', 'veterinario'), { vAsW: as('wet', say('мокрый', 'covered in water', 'mojado')), vAsB: as('bet', say('ставка', 'a wager', 'apuesta')) }),
    drill('V', 'vest', say('жилет', 'a sleeveless jacket', 'chaleco'), { vAsW: as('west', say('запад', 'opposite of east', 'oeste')), vAsB: as('best', say('лучший', 'better than all', 'mejor')) }),
    drill('V', 'vine', say('лоза', 'a climbing plant', 'enredadera'), { vAsW: as('wine', say('вино', 'a drink from grapes', 'vino')), vAsB: as('bine') }),
    drill('V', 'veil', say('вуаль', 'a bride wears it', 'velo'), { vAsW: as('whale', say('кит', 'a huge sea animal', 'ballena')), vAsB: as('bail', say('залог', 'money for a judge', 'fianza')) }),
  ],
  TH: [
    drill('TH', 'think', say('думать', 'to use your mind', 'pensar'), { thAsS: as('sink', say('тонуть', 'to go under water', 'hundirse')), thAsF: as('fink'), thAsT: as('tink') }),
    drill('TH', 'three', say('три', '3', 'tres'), { thAsS: as('sree'), thAsF: as('free', say('бесплатный', 'costs nothing', 'gratis')), thAsT: as('tree', say('дерево', 'it has leaves', 'árbol')) }),
    drill('TH', 'thank', say('благодарить', 'to show gratitude', 'agradecer'), { thAsS: as('sank', say('утонул', 'went under water', 'se hundió')), thAsF: as('fank'), thAsT: as('tank', say('танк', 'an army vehicle', 'tanque')) }),
    drill('TH', 'thick', say('толстый', 'not thin', 'grueso'), { thAsS: as('sick', say('больной', 'not well', 'enfermo')), thAsF: as('fick'), thAsT: as('tick', say('клещ', 'a tiny bloodsucker', 'garrapata')) }),
    drill('TH', 'thin', say('тонкий', 'not thick', 'delgado'), { thAsS: as('sin', say('грех', 'a bad deed', 'pecado')), thAsF: as('fin', say('плавник', 'part of a fish', 'aleta')), thAsT: as('tin', say('жесть', 'a metal', 'lata')) }),
  ],
  B: [
    drill('B', 'vino', say('вино', 'wine', 'bebida de uva'), { bAsV: as('v-v-vino') }),
    drill('B', 'vamos', say('пойдем', 'let’s go', 'marchémonos'), { bAsV: as('v-v-vamos') }),
    drill('B', 'vaca', say('корова', 'cow', 'da leche'), { bAsV: as('v-v-vaca') }),
    drill('B', 'verde', say('зеленый', 'green', 'color de la hierba'), { bAsV: as('v-v-verde') }),
    drill('B', 'vida', say('жизнь', 'life', 'lo contrario de muerte'), { bAsV: as('v-v-vida') }),
  ],
  H: [
    drill('H', 'hola', say('привет', 'hello', 'saludo'), { hAsX: as('jola') }),
    drill('H', 'hora', say('час', 'hour', 'sesenta minutos'), { hAsX: as('jora') }),
    drill('H', 'hotel', say('отель', 'hotel', 'donde duermes de viaje'), { hAsX: as('jotel') }),
    drill('H', 'hombre', say('мужчина', 'man', 'señor'), { hAsX: as('jombre') }),
    drill('H', 'hoy', say('сегодня', 'today', 'este día'), { hAsX: as('joy') }),
  ],
  O: [
    drill('O', 'amigo', say('друг', 'friend (he)', 'compañero'), { oAsA: as('amiga', say('подруга', 'friend (she)', 'compañera')) }),
    drill('O', 'gato', say('кот', 'cat (he)', 'maúlla'), { oAsA: as('gata', say('кошка', 'cat (she)', 'maúlla, es hembra')) }),
    drill('O', 'niño', say('мальчик', 'boy', 'chico'), { oAsA: as('niña', say('девочка', 'girl', 'chica')) }),
    drill('O', 'bueno', say('хороший', 'good (he)', 'no malo'), { oAsA: as('buena', say('хорошая', 'good (she)', 'no mala')) }),
    drill('O', 'hijo', say('сын', 'son', 'descendiente varón'), { oAsA: as('hija', say('дочь', 'daughter', 'descendiente mujer')) }),
  ],
};

const first = (sound: Sound): Drill => PRACTICE[sound][0]!;

/** The accent check: one word per sound, ordered so the best-known mistake comes first. */
export const TEST_DRILLS: Readonly<Record<Course, readonly Drill[]>> = {
  en: SOUNDS.en.map(first),
  es: SOUNDS.es.map(first),
};

/** Words the run adds to those above: the ear tells them from their mistake just as well, and what comes out can be drawn. */
const RUN_ONLY: readonly Drill[] = [
  drill('H', 'helado', say('мороженое', 'ice cream', 'postre frío'), { hAsX: as('jelado') }),
  drill('H', 'hoya', say('яма', 'a deep pit', 'hoyo grande'), { hAsX: as('joya', say('драгоценность', 'jewel', 'adorno muy caro')) }),
  drill('B', 'vaso', say('стакан', 'glass', 'para beber agua'), { bAsV: as('v-v-vaso') }),
  drill('B', 'volcán', say('вулкан', 'volcano', 'montaña que echa lava'), { bAsV: as('v-v-volcán') }),
  drill('O', 'puerto', say('порт', 'port', 'donde paran los barcos'), { oAsA: as('puerta', say('дверь', 'door', 'se abre y se cierra')) }),
  drill('O', 'caballo', say('конь', 'horse', 'animal que relincha'), { oAsA: as('caballa', say('скумбрия', 'mackerel', 'pescado azul')) }),
  drill('O', 'rato', say('минутка', 'a while', 'un poco de tiempo'), { oAsA: as('rata', say('крыса', 'rat', 'roedor de cola larga')) }),
];

const ALL: readonly Drill[] = [...Object.values(PRACTICE).flat(), ...RUN_ONLY];

export function drillById(id: string): Drill | undefined {
  return ALL.find((d) => d.id === id);
}

export interface WordParts {
  readonly before: string;
  readonly sound: string;
  readonly after: string;
}

/** Splits a word around the judged letters: "amigo" → "amig" + "o". */
export function wordParts({ word, mark: [from, to] }: Pick<Drill, 'word' | 'mark'>): WordParts {
  return { before: word.slice(0, from), sound: word.slice(from, to), after: word.slice(to) };
}

/** The word as a native speaker would hear it: "well" said with a V is "vell". */
export function misheard(drill: Drill, kind: ErrorKind): Mishearing {
  return (kind === 'notEnough' ? undefined : drill.heard[kind]) ?? { word: drill.word };
}
