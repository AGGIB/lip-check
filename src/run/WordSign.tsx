import { useState, type CSSProperties } from 'react';
import { misheard, wordParts, type Drill, type Meaning } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import type { TakeResult } from '../lips/analyzeTake';
import type { SunTone } from './sun/Sun';
import { useBefore } from './useBefore';

interface Look {
  readonly drill: Drill;
  /** The learner is saying it right now. */
  readonly said: boolean;
  readonly tone: SunTone;
  readonly result: TakeResult | null;
}

interface WordSignProps extends Look {
  /** Which word of the run it is. */
  readonly index: number;
}

/** As long as word-out in run.css. */
const LEAVE_MS = 180;

/** What the word turned into, when it did. */
function heardWord(drill: Drill, result: TakeResult | null): { readonly word: string; readonly meaning?: Meaning } | null {
  return result?.status === 'mistake' && result.errorKind && result.errorKind !== 'notEnough' ? misheard(drill, result.errorKind) : null;
}

/** How big it is written: a long word has to fit on a phone. */
const sizeOf = (word: string): 'short' | 'long' => (word.length > 5 ? 'long' : 'short');

const delay = (i: number): CSSProperties => ({ '--i': i }) as CSSProperties;

function Letters({ text, marked = 0, from = 0 }: { readonly text: string; readonly marked?: number; readonly from?: number }) {
  return (
    <>
      {[...text.toUpperCase()].map((letter, i) => (
        <span key={i} className={i >= from && i < from + marked ? 'run-word__letter run-word__letter--key' : 'run-word__letter'} style={delay(i)}>
          {letter}
        </span>
      ))}
    </>
  );
}

/** It lights up letter by letter while it is said, and turns over into what was heard. */
function Word({ drill, said, tone, result, leaving = false }: Look & { readonly leaving?: boolean }) {
  const { locale } = useI18n();
  const { before, sound } = wordParts(drill);
  const heard = heardWord(drill, result);
  // It stays on the back while the card turns round again, or there would be no word at all for a moment.
  const [back, setBack] = useState(heard?.word ?? '');
  if (heard && heard.word !== back) setBack(heard.word);
  return (
    <div className="run-word" data-said={said} data-tone={tone} data-leaving={leaving} aria-hidden={leaving}>
      <p className="run-word__card" lang={drill.course} data-turned={heard !== null} data-size={sizeOf(drill.word)}>
        <span className="visually-hidden">{(heard ?? drill).word}</span>
        <span className="run-word__side" aria-hidden="true">
          <Letters text={drill.word} from={before.length} marked={sound.length} />
        </span>
        <span className="run-word__side run-word__side--back" data-size={sizeOf(back)} aria-hidden="true">
          <Letters text={back} />
        </span>
      </p>
      <p className="run-word__meaning">{heard ? (heard.meaning?.[locale] ?? ' ') : drill.meaning[locale]}</p>
    </div>
  );
}

/** The word over the road. The last one passes by like everything else there, while the next one comes. */
export function WordSign({ index, ...look }: WordSignProps) {
  const last = useBefore(index, look, LEAVE_MS);
  return (
    <>
      {last ? <Word key={last.id} {...last.value} leaving /> : null}
      <Word key={index} {...look} />
    </>
  );
}
