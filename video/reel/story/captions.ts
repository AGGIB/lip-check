import { clamp, go, inCubic, outBack, outCubic, sway } from '../engine/motion';
import { LINES, spoken, type Line } from '../sound/lines';
import { END, FLIGHT, LESSON, PHONE, SINK, VET, WHALE } from './cues';

/**
 * Everything that is read, laid over the picture as ordinary HTML. The numbers are pixels of the 1080 by 1920 frame;
 * text stays inside x 60 to 960 and y 220 to 1450, where TikTok and Instagram put none of their own buttons.
 */
const CSS = `
.cap { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; pointer-events: none; font-family: 'Onest Variable', sans-serif; font-weight: 800; letter-spacing: -0.01em; }
.cap > div { position: absolute; left: 60px; width: 900px; text-align: center; transform-origin: 50% 50%; }
.cap .big { font-size: 84px; line-height: 1.06; color: #fff; -webkit-text-stroke: 16px #2f1741; paint-order: stroke fill; text-shadow: 0 8px 0 #2f1741; }
.cap .big b { color: #ffc22e; font-weight: 900; }
.cap .big i { font-style: normal; color: #ff5d86; }
.cap .pill { display: inline-block; padding: 14px 40px 20px; border-radius: 36px; background: #fff; color: #2f1741; font-size: 74px; line-height: 1.12; box-shadow: 0 10px 0 rgba(47, 23, 65, 0.9); }
.cap .pill.long { font-size: 62px; padding: 16px 34px 22px; white-space: nowrap; }
.cap .pill i { font-style: normal; color: #e3174f; }
.cap .pill b { color: #ff6a13; }
.cap .you { display: inline-block; margin-right: 6px; padding: 2px 20px 8px; border-radius: 18px; background: #ff6a13; color: #fff; font-size: 48px; -webkit-text-stroke: 0; box-shadow: 0 0 0 7px #2f1741; vertical-align: 4px; }
.cap .say { font-size: 72px; line-height: 1.15; white-space: nowrap; color: #fff; -webkit-text-stroke: 13px #2f1741; paint-order: stroke fill; }
.cap .say i { font-style: normal; color: #ff6f92; }
.cap .say b { color: #ffd24d; }
.cap .link { display: inline-block; padding: 20px 46px 26px; border-radius: 999px; background: #ff6a13; color: #fff; font-size: 66px; line-height: 1.1; box-shadow: 0 10px 0 #a83c00; }
.cap .by { font-size: 52px; color: #fff; margin-top: 24px; -webkit-text-stroke: 12px #2f1741; paint-order: stroke fill; }
.cap span.w { display: inline-block; }
`;

type Entry = 'cut' | 'pop' | 'slap' | 'words';

export interface Caption {
  readonly from: number;
  readonly to: number;
  /** Middle of the text, from the top of the frame. */
  readonly y: number;
  readonly html: string;
  /** How it comes: there at once, popping up, slapped on like a sticker, word by word at the given moments. */
  readonly entry: Entry;
  readonly words?: readonly number[];
  readonly lean?: number;
}

export const CAPTIONS: readonly Caption[] = [
  // Stays through the first blow: these are the words that decide whether anybody stays.
  { from: 0, to: SINK.hit + 0.22, y: 318, entry: 'cut', html: '<div class="big">Этот кот страдает<br>из-за <b>твоего акцента</b></div>' },
  { from: SINK.hit + 0.3, to: VET.from, y: 330, entry: 'slap', lean: -2.5, html: '<div class="pill"><i>sink</i> = раковина</div>' },
  { from: VET.hit + 0.3, to: WHALE.from, y: 330, entry: 'slap', lean: 2, html: '<div class="pill"><i>vet</i> = ветеринар</div>' },
  { from: WHALE.grin + 0.1, to: LESSON.from, y: 330, entry: 'slap', lean: -2, html: '<div class="pill"><i>whale</i> = кит</div>' },
  { from: LESSON.show - 0.17, to: LESSON.gold - 0.04, y: 330, entry: 'slap', lean: -2, html: '<div class="pill long"><b>th</b> = язык между зубами</div>' },
  { from: FLIGHT.from + 0.1, to: PHONE.from, y: 320, entry: 'pop', html: '<div class="big">Сказал чисто<br>и <b>кот летит</b></div>' },
  { from: PHONE.from + 0.15, to: END.from, y: 320, entry: 'pop', html: '<div class="big">Скажи вслух<br>и <b>кот полетит</b></div>' },
  { from: END.title, to: 99, y: 330, entry: 'pop', html: '<div class="big">Спаси кота<br>от <b>своего акцента</b></div>' },
  { from: END.link, to: 99, y: 1390, entry: 'slap', html: '<div class="link">lip-check.vercel.app</div><div class="by">Lip Check от Oki</div>' },
];

/** What the voice says, word by word, at the moments when it says it. The badge tells whose voice it is. */
const YOU = '<span class="you">ты</span>';
/** A word has grown to its size by the time it is heard. */
const LEAD = 0.05;
function said(line: Line, heard: readonly string[], to: number): Caption {
  const starts = spoken(line).map(({ from }) => from - LEAD);
  const from = starts[0]! - LEAD;
  return { from, to, y: 1402, entry: 'words', words: [from, ...starts], html: `<div class="say">${[YOU, ...heard].map((html) => `<span class="w">${html}</span>`).join(' ')}</div>` };
}

export const VOICE: readonly Caption[] = [
  said(LINES.sink, ['I', '<i>sink</i>'], SINK.hit - 0.1),
  said(LINES.perfect, ['My', 'English', 'is', 'perfect'], VET.from),
  said(LINES.vet, ['It', 'is', 'so', '<i>vet</i>'], VET.hit - 0.1),
  said(LINES.vhat, ['<i>Vhat?</i>'], WHALE.from),
  said(LINES.whale, ['A', 'white', '<i>whale</i>'], WHALE.shadow + 0.35),
];

const measure = (k: number): number => clamp(k, 0.001, 4);

/** Lays the captions over the canvas; `show(t)` puts each of them where it is at that moment. */
export class Captions {
  private readonly items: readonly { readonly caption: Caption; readonly box: HTMLDivElement; readonly parts: readonly HTMLElement[] }[];

  constructor(host: HTMLElement, list: readonly Caption[]) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const layer = document.createElement('div');
    layer.className = 'cap';
    host.append(layer);
    this.items = list.map((caption) => {
      const box = document.createElement('div');
      box.innerHTML = caption.html;
      layer.append(box);
      box.style.top = `${caption.y - box.offsetHeight / 2}px`;
      box.style.display = 'none';
      return { caption, box, parts: [...box.querySelectorAll<HTMLElement>('.w')] };
    });
  }

  show(t: number): void {
    for (const { caption, box, parts } of this.items) {
      const { from, to, entry, words, lean = 0 } = caption;
      const seen = t >= from && t < to;
      box.style.display = seen ? '' : 'none';
      if (!seen) continue;
      const age = t - from;
      const leaving = to > 90 ? 0 : go(t, to - 0.09, to, inCubic);
      const [size, turn] = ((): readonly [number, number] => {
        if (entry === 'cut') return [1 + 0.03 * Math.max(0, 1 - age / 0.5) ** 2, 0];
        if (entry === 'pop') return [go(age, 0, 0.26, outBack), 0];
        if (entry === 'slap') return [1 + 0.75 * (1 - go(age, 0, 0.11, outCubic)), lean + 4 * sway(age - 0.09, 4.2, 0.11)];
        return [1, 0];
      })();
      box.style.opacity = String(entry === 'slap' ? clamp(age / 0.05) : 1);
      box.style.transform = `scale(${measure(size * (1 - 0.35 * leaving)).toFixed(4)}) rotate(${turn.toFixed(3)}deg)`;
      parts.forEach((part, i) => {
        const at = words?.[i] ?? from;
        part.style.transform = `scale(${measure(go(t, at, at + 0.16, outBack)).toFixed(4)})`;
        part.style.visibility = t >= at ? 'visible' : 'hidden';
      });
    }
  }
}
