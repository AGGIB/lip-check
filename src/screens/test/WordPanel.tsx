import { useEffect, useRef } from 'react';
import { PlayButton } from '../../components/PlayButton';
import { wordParts, type Drill } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import { speakWord } from '../../voice/speaker';
import { useNativeVoice } from '../../voice/useNativeVoice';

interface WordPanelProps {
  readonly drill: Drill;
  readonly index: number;
  readonly count: number;
  readonly recording: boolean;
  /** False while the verdict on this word covers the panel. */
  readonly active: boolean;
  readonly ready: boolean;
  readonly onRecord: () => void;
  readonly onStop: () => void;
  readonly onRecalibrate: () => void;
}

/** Longest word that still fits on one line of a small phone at full size. */
const SHORT_WORD = 5;

function Steps({ index, count }: { readonly index: number; readonly count: number }) {
  return (
    <span className="steps" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={i < index ? 'is-done' : i === index ? 'is-current' : ''} />
      ))}
    </span>
  );
}

/** The word to say, huge over the lower half of the camera, with the judged sound in the course's colour. */
export function WordPanel({ drill, index, count, recording, active, ready, onRecord, onStop, onRecalibrate }: WordPanelProps) {
  const { t, locale } = useI18n();
  const hasVoice = useNativeVoice(drill.course);
  const { before, sound, after } = wordParts(drill);
  const wordRef = useRef<HTMLHeadingElement>(null);

  // The button that led here is gone, so keyboard and screen reader users continue from the new word.
  useEffect(() => {
    if (active) wordRef.current?.focus({ preventScroll: true });
  }, [active, drill.id]);

  return (
    <div className="say">
      <p className="say__meta">
        <Steps index={index} count={count} />
        {t('word.progress', { i: index + 1, n: count })}
      </p>
      <h1 ref={wordRef} tabIndex={-1} className={`word ${drill.word.length > SHORT_WORD ? 'word--long' : ''}`} aria-label={drill.word} lang={drill.course}>
        <span aria-hidden="true">{before}</span>
        <span className="word__sound" aria-hidden="true">
          {sound}
        </span>
        <span aria-hidden="true">{after}</span>
      </h1>
      <p className="say__meaning">{drill.meaning[locale]}</p>
      <p className="say__hint">{t(`word.hint.${drill.sound}`)}</p>
      <div className="record-area">
        <span className="record-area__side">
          {hasVoice ? (
            <PlayButton onPlay={() => speakWord(drill.word, drill.course)} disabled={recording}>
              {t('word.listen')}
            </PlayButton>
          ) : null}
        </span>
        <button
          type="button"
          className={`record ${recording ? 'record--on' : ''}`}
          onClick={recording ? onStop : onRecord}
          disabled={!ready}
          aria-pressed={recording}
        >
          <span className="record__core" aria-hidden="true" />
          <span className="visually-hidden">{t(recording ? 'word.stop' : 'word.record')}</span>
        </button>
        <span className="record-area__side">
          <button type="button" className="btn btn--quiet say__quiet" onClick={onRecalibrate} disabled={recording}>
            {t('word.recalibrate')}
          </button>
        </span>
      </div>
      <p className="record-label" aria-live="polite">
        {t(recording ? 'word.recording' : 'word.record')}
      </p>
    </div>
  );
}
