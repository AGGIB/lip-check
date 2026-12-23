import type { CSSProperties } from 'react';
import { misheard, wordParts, type Drill, type Meaning } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import type { TakeResult } from '../lips/analyzeTake';
import type { SunTone } from './sun/Sun';

interface WordSignProps {
  readonly drill: Drill;
  /** The learner is saying it right now. */
  readonly said: boolean;
  readonly tone: SunTone;
  readonly result: TakeResult | null;
}

/** What the word turned into, when it did. */
function heardWord(drill: Drill, result: TakeResult | null): { readonly word: string; readonly meaning?: Meaning } | null {
  return result?.status === 'mistake' && result.errorKind && result.errorKind !== 'notEnough' ? misheard(drill, result.errorKind) : null;
}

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

/** The word over the road. It lights up letter by letter while it is said, and turns over into what was heard. */
export function WordSign({ drill, said, tone, result }: WordSignProps) {
  const { locale } = useI18n();
  const { before, sound } = wordParts(drill);
  const heard = heardWord(drill, result);
  return (
    <div className="run-word" data-said={said} data-tone={tone}>
      <p className="run-word__card" lang={drill.course} data-turned={heard !== null} data-size={drill.word.length > 5 ? 'long' : 'short'}>
        <span className="visually-hidden">{(heard ?? drill).word}</span>
        <span className="run-word__side" aria-hidden="true">
          <Letters text={drill.word} from={before.length} marked={sound.length} />
        </span>
        <span className="run-word__side run-word__side--back" aria-hidden="true">
          {heard ? <Letters text={heard.word} /> : null}
        </span>
      </p>
      <p className="run-word__meaning">{heard ? (heard.meaning?.[locale] ?? ' ') : drill.meaning[locale]}</p>
    </div>
  );
}
