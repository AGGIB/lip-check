import { format, STRINGS, type Locale, type StringKey } from '../../src/i18n/strings';

export type Lang = Locale;

/** Text from the app itself, so the screens in the video say exactly what the product says. */
export function ui(lang: Lang, key: StringKey, vars?: Readonly<Record<string, string | number>>): string {
  return format(STRINGS[lang][key], vars);
}

/** The video's own lines (captions and cards). Drill words stay English: they are what the learner practises. */
export interface Copy {
  readonly youSay: string;
  readonly theyHear: string;
  readonly accent: readonly string[];
  readonly reading: string;
  readonly tagline: string;
  readonly demo: readonly string[];
  readonly threeWords: readonly string[];
  readonly scoreLabel: string;
  readonly loopTitle: readonly string[];
  readonly challengeFrom: string;
  readonly challengeText: string;
  readonly privacy: readonly string[];
  readonly endTitle: string;
  readonly endCta: string;
  readonly credit: string;
}

const EN: Copy = {
  youSay: 'You say',
  theyHear: 'They hear',
  accent: ['Your accent', 'lives on', 'your lips.'],
  reading: 'Reading 478 points of your face, 30 times a second',
  tagline: 'An accent coach that reads your lips.',
  demo: ['Say a word.', 'It reads your lips.', 'And shows what went wrong.'],
  threeWords: ['3 words.', '30 seconds.'],
  scoreLabel: 'Your accent score',
  loopTitle: ['Share your score.', 'Dare a friend to beat it.'],
  challengeFrom: 'Aidos',
  challengeText: 'Bet you can’t beat my 53 on Lip Check',
  privacy: ['Runs on your phone.', 'Your video never leaves it.'],
  endTitle: 'Check your accent in 30 seconds.',
  endCta: 'Now in the Oki app',
  credit: 'Lip footage: GRID audio-visual corpus (Cooke et al., 2006), CC BY 4.0. Demo staged.',
};

const RU: Copy = {
  youSay: 'Ты говоришь',
  theyHear: 'Слышат',
  accent: ['Акцент', 'живёт', 'на губах.'],
  reading: '478 точек лица, 30 раз в секунду',
  tagline: 'Тренер произношения, который читает по губам.',
  demo: ['Скажи слово.', 'AI читает по губам.', 'И показывает, где ошибка.'],
  threeWords: ['3 слова.', '30 секунд.'],
  scoreLabel: 'Твой Accent Score',
  loopTitle: ['Поделись результатом.', 'Брось вызов другу.'],
  challengeFrom: 'Айдос',
  challengeText: 'Спорим, мои 53 в Lip Check не побьёшь',
  privacy: ['Работает на телефоне.', 'Видео никуда не уходит.'],
  endTitle: 'Проверь акцент за 30 секунд.',
  endCta: 'Уже в приложении Oki',
  credit: 'Видео губ: корпус GRID (Cooke et al., 2006), CC BY 4.0. Демо постановочное.',
};

export const COPY: Readonly<Record<Lang, Copy>> = { en: EN, ru: RU };
