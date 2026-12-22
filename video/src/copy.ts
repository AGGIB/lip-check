import { format, STRINGS, type StringKey } from '../../src/i18n/strings';

/** The app also speaks Spanish; the video is cut in two languages. */
export type Lang = 'en' | 'ru';

/** Text from the app itself, so the screens in the video say exactly what the product says. */
export function ui(lang: Lang, key: StringKey, vars?: Readonly<Record<string, string | number>>): string {
  return format(STRINGS[lang][key], vars);
}

/** A capability card: a stacked heading and the fine print under it. */
export interface Cap {
  readonly head: readonly string[];
  readonly fine: string;
}

/** The video's own lines (captions and cards). Drill words are never translated: they are what the learner practises. */
export interface Copy {
  readonly youSay: string;
  readonly theyHear: string;
  readonly tagline: string;
  readonly lips: Cap;
  readonly points: string;
  readonly perSecond: string;
  readonly ear: Cap;
  readonly record: Cap;
  readonly verdict: Cap;
  readonly proof: Cap;
  /** No fine print: the app's own explanation of the mistake is on screen. */
  readonly spanish: Pick<Cap, 'head'>;
  readonly practice: Cap;
  readonly cards: Cap;
  readonly dare: Cap;
  /** The learner who sends the challenge: the name typed into the app's own challenge card. */
  readonly challengeFrom: string;
  readonly rematch: Cap;
  readonly device: Cap;
  readonly endLine: string;
  readonly endCta: string;
  readonly credit: string;
}

const EN: Copy = {
  youSay: 'You say',
  theyHear: 'They hear',
  tagline: 'The accent coach that listens and reads your lips',
  lips: { head: ['Watches', 'your lips'], fine: '478 points on your face, 30 times a second, with the camera you already have.' },
  points: 'points',
  perSecond: 'per second',
  ear: { head: ['Hears', 'the sound'], fine: 'The mic hears the sound, the camera sees the lips. They agree on one verdict.' },
  record: { head: ['Say', 'one word'], fine: 'The dashed line is the shape to copy. Tap the button and say it out loud.' },
  verdict: { head: ['Catches', 'the accent'], fine: 'Not a score out of nowhere: the exact sound you swapped, marked like a teacher would.' },
  proof: { head: ['Shows', 'the proof'], fine: 'Your lips at the moment of the mistake, next to the shape the sound needs.' },
  spanish: { head: ['Now in', 'Spanish'] },
  practice: { head: ['Fix it in', '5 words'], fine: 'Five words for one sound. At the end you see if it got better.' },
  cards: { head: ['Who is', 'your', 'accent?'], fine: 'A card with your lips, your voice and your score. Or a clip for your stories.' },
  dare: { head: ['Dare', 'a friend'], fine: 'One link with your score in it. It opens in the browser, nothing to install.' },
  challengeFrom: 'Aidos',
  rematch: { head: ['They', 'answer', 'back'], fine: 'The same three words, their score against yours, and a rematch link.' },
  device: { head: ['Stays', 'on your', 'phone'], fine: 'The phone does the listening and the looking. No upload, no account.' },
  endLine: 'Lip Check by Oki. Check your accent in 30 seconds.',
  endCta: 'Try it in your browser',
  credit: 'Lips and voice: GRID audio-visual corpus (Cooke et al., 2006), CC BY 4.0. Demo staged.',
};

const RU: Copy = {
  youSay: 'Ты говоришь',
  theyHear: 'Слышат',
  tagline: 'Тренер произношения, который слышит звук и видит губы',
  lips: { head: ['Смотрит', 'на губы'], fine: '478 точек лица, 30 раз в секунду. Хватает камеры, которая уже есть в телефоне.' },
  points: 'точек',
  perSecond: 'раз в секунду',
  ear: { head: ['Слышит', 'звук'], fine: 'Микрофон слышит звук, камера видит губы. Вердикт у них один на двоих.' },
  record: { head: ['Скажи', 'одно слово'], fine: 'Пунктир показывает, какую форму повторить. Нажми и скажи вслух.' },
  verdict: { head: ['Ловит', 'акцент'], fine: 'Не балл из воздуха, а конкретный звук, который ты подменил. Как пометка учителя.' },
  proof: { head: ['Вот где', 'ошибка'], fine: 'Твои губы в момент ошибки рядом с формой, которая нужна звуку.' },
  spanish: { head: ['Теперь и', 'испанский'] },
  practice: { head: ['Исправь', 'за 5 слов'], fine: 'Пять слов на один звук. В конце видно, стало ли лучше.' },
  cards: { head: ['Кто ты', 'по акценту'], fine: 'Карточка с твоими губами, голосом и баллом. Или клип для сторис.' },
  dare: { head: ['Вызов', 'другу'], fine: 'Одна ссылка, в ней твой балл. Открывается в браузере, ставить ничего не надо.' },
  challengeFrom: 'Айдос',
  rematch: { head: ['Друг', 'отвечает'], fine: 'Те же три слова, его балл против твоего и ссылка на реванш.' },
  device: { head: ['Все', 'остается', 'в телефоне'], fine: 'Слушает и смотрит сам телефон. Без загрузки видео, без аккаунта.' },
  endLine: 'Lip Check от Oki. Проверь акцент за 30 секунд.',
  endCta: 'Попробуй в браузере',
  credit: 'Губы и голос: корпус GRID (Cooke et al., 2006), CC BY 4.0. Демо постановочное.',
};

export const COPY: Readonly<Record<Lang, Copy>> = { en: EN, ru: RU };
