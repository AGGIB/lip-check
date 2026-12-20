import { format, STRINGS, type Locale, type StringKey } from '../../src/i18n/strings';

export type Lang = Locale;

/** Text from the app itself, so the screens in the video say exactly what the product says. */
export function ui(lang: Lang, key: StringKey, vars?: Readonly<Record<string, string | number>>): string {
  return format(STRINGS[lang][key], vars);
}

/** A capability card: a stacked heading and the fine print under it. */
export interface Cap {
  readonly head: readonly string[];
  readonly fine: string;
}

/** The video's own lines (captions and cards). Drill words stay English: they are what the learner practises. */
export interface Copy {
  readonly youSay: string;
  readonly theyHear: string;
  readonly live: string;
  readonly lipOnTeeth: string;
  readonly tagline: string;
  readonly reads: Cap;
  readonly points: string;
  readonly perSecond: string;
  readonly macro: Cap;
  readonly width: string;
  readonly opening: string;
  readonly frame: string;
  readonly record: Cap;
  readonly verdict: Cap;
  readonly proof: Cap;
  readonly clean: Cap;
  readonly score: Cap;
  readonly share: Cap;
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
  live: 'Lip Check, live',
  lipOnTeeth: 'Lower lip on teeth: that is a V',
  tagline: 'The accent coach that reads your lips',
  reads: { head: ['Reads', 'your lips'], fine: '478 landmarks on your face, tracked 30 times a second by the camera you already have.' },
  points: 'points',
  perSecond: 'per second',
  macro: { head: ['Frame', 'by frame'], fine: 'The first fifth of a second of a word gives the sound away. That is where it looks.' },
  width: 'Width',
  opening: 'Opening',
  frame: 'Frame',
  record: { head: ['Say', 'one word'], fine: 'Tap and say it out loud. The mic finds the start of the word, the camera watches the lips.' },
  verdict: { head: ['Catches', 'the accent'], fine: 'Not a score out of nowhere: the exact sound you swapped, written like a teacher would.' },
  proof: { head: ['Shows', 'the proof'], fine: 'Your lips at the moment of the mistake, next to the shape the sound needs.' },
  clean: { head: ['And what', 'you nail'], fine: 'A clean sound gets said so too.' },
  score: { head: ['One', 'accent', 'score'], fine: '30 seconds, a number out of 100, and the sound to fix first.' },
  share: { head: ['Made for', 'your stories'], fine: 'A 9:16 clip of your verdict, drawn and recorded on your phone.' },
  dare: { head: ['Dare', 'a friend'], fine: 'One link with your score in it. It opens in the browser, nothing to install.' },
  challengeFrom: 'Aidos',
  rematch: { head: ['They', 'answer', 'back'], fine: 'The same three words, their score next to yours, and a rematch link going the other way.' },
  device: { head: ['Nothing', 'leaves', 'your phone'], fine: 'It runs in the browser, on the device. No upload, no server, no account.' },
  endLine: 'Lip Check by Oki. Check your accent in 30 seconds.',
  endCta: 'Now in the Oki app',
  credit: 'Lip footage: GRID audio-visual corpus (Cooke et al., 2006), CC BY 4.0. Demo staged.',
};

const RU: Copy = {
  youSay: 'Ты говоришь',
  theyHear: 'Слышат',
  live: 'Lip Check, прямой эфир',
  lipOnTeeth: 'Нижняя губа на зубах: это V',
  tagline: 'Тренер произношения, который читает по губам',
  reads: { head: ['Читает', 'по губам'], fine: '478 точек лица, 30 раз в секунду. Хватает камеры, которая уже есть в телефоне.' },
  points: 'точек',
  perSecond: 'раз в секунду',
  macro: { head: ['Кадр', 'за кадром'], fine: 'Звук выдают первые 0,2 секунды слова. Туда он и смотрит.' },
  width: 'Ширина',
  opening: 'Раскрытие',
  frame: 'Кадр',
  record: { head: ['Скажи', 'одно слово'], fine: 'Нажми и скажи вслух. Микрофон находит начало слова, камера следит за губами.' },
  verdict: { head: ['Ловит', 'акцент'], fine: 'Не балл из воздуха, а конкретный звук, который ты подменил. Как пометка учителя.' },
  proof: { head: ['Вот где', 'ошибка'], fine: 'Твои губы в момент ошибки рядом с формой, которая нужна звуку.' },
  clean: { head: ['И хвалит', 'за чистое'], fine: 'Чистый звук тоже называет чистым.' },
  score: { head: ['Один', 'балл', 'акцента'], fine: '30 секунд, число из 100 и звук, который чинить первым.' },
  share: { head: ['Клип', 'для сторис'], fine: 'Вертикальный клип с вердиктом рисуется и записывается прямо в телефоне.' },
  dare: { head: ['Вызов', 'другу'], fine: 'Одна ссылка, в ней твой балл. Открывается в браузере, ставить ничего не надо.' },
  challengeFrom: 'Айдос',
  rematch: { head: ['Друг', 'отвечает'], fine: 'Те же три слова, его балл рядом с твоим и ссылка на реванш в обратную сторону.' },
  device: { head: ['Всё', 'остаётся', 'в телефоне'], fine: 'Работает в браузере, на устройстве. Без загрузки видео, без сервера, без аккаунта.' },
  endLine: 'Lip Check от Oki. Проверь акцент за 30 секунд.',
  endCta: 'Уже в приложении Oki',
  credit: 'Видео губ: корпус GRID (Cooke et al., 2006), CC BY 4.0. Демо постановочное.',
};

export const COPY: Readonly<Record<Lang, Copy>> = { en: EN, ru: RU };
