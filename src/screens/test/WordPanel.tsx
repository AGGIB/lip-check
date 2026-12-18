import type { Drill, Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';

interface WordPanelProps {
  readonly drill: Drill;
  readonly index: number;
  readonly count: number;
  readonly recording: boolean;
  readonly ready: boolean;
  readonly onRecord: () => void;
  readonly onStop: () => void;
  readonly onRecalibrate: () => void;
}

const HINT: Readonly<Record<Sound, StringKey>> = { W: 'word.hint.W', V: 'word.hint.V', TH: 'word.hint.TH' };

function Steps({ index, count }: { readonly index: number; readonly count: number }) {
  return (
    <span className="steps" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={i < index ? 'is-done' : i === index ? 'is-current' : ''} />
      ))}
    </span>
  );
}

/** The word to say, set huge across the camera's lower edge, with the sound being judged in orange. */
export function WordPanel({ drill, index, count, recording, ready, onRecord, onStop, onRecalibrate }: WordPanelProps) {
  const { t } = useI18n();
  return (
    <div className="say">
      <h1 className="word" aria-label={drill.word}>
        <span className="word__sound" aria-hidden="true">
          {drill.word.slice(0, drill.soundLetters)}
        </span>
        <span aria-hidden="true">{drill.word.slice(drill.soundLetters)}</span>
      </h1>
      <p className="say__meta">
        <Steps index={index} count={count} />
        {t('word.progress', { i: index + 1, n: count })}
      </p>
      <p className="say__hint">{t(HINT[drill.sound])}</p>
      <div className="record-area">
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
        <span className="record-label" aria-live="polite">
          {t(recording ? 'word.recording' : 'word.record')}
        </span>
      </div>
      <button type="button" className="btn btn--quiet say__quiet" onClick={onRecalibrate} disabled={recording}>
        {t('word.recalibrate')}
      </button>
    </div>
  );
}
