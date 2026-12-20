import { useEffect, useRef } from 'react';
import { CorrectionWord } from '../../components/CorrectionWord';
import { CheckIcon } from '../../components/icons';
import type { Drill } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { TakeResult } from '../../lips/analyzeTake';
import { MouthDiagram } from '../../render/MouthDiagram';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { EvidenceStill } from './EvidenceStill';
import { describeVerdict, type Verdict } from './verdict';
import './result-sheet.css';

interface ResultSheetProps {
  readonly drill: Drill;
  readonly result: TakeResult;
  readonly take: RecordedTake | undefined;
  readonly isLast: boolean;
  readonly onRetry: () => void;
  readonly onNext: () => void;
}

const FOCUS_COLOR = { good: '#0E9F62', bad: '#D61F57', neutral: '#FF6A13' } as const;

function Mark({ verdict, word }: { readonly verdict: Verdict; readonly word: string }) {
  if (verdict.correction) {
    const { wrong, fix, rest } = verdict.correction;
    return <CorrectionWord wrong={wrong} fix={fix} rest={rest} tone="bad" size="title" animate label={`${wrong}${rest} → ${fix}${rest}`} />;
  }
  if (verdict.tone === 'good') {
    return (
      <span className="sheet__badge" role="img" aria-label={word}>
        <CheckIcon size={26} />
      </span>
    );
  }
  return null;
}

export function ResultSheet({ drill, result, take, isLast, onRetry, onNext }: ResultSheetProps) {
  const { t } = useI18n();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const verdict = describeVerdict(drill, result);
  const frame = result.keyFrameIndex >= 0 ? take?.frames[result.keyFrameIndex] : undefined;
  const unclear = result.status === 'unclear';
  // Another take helps when the face or the word was missed, not when the sound is not judged at all.
  const retryFirst = unclear && result.reason !== 'notJudged';

  useEffect(() => titleRef.current?.focus(), [result]);

  return (
    <section className={`sheet sheet--${verdict.tone}`} aria-labelledby="sheet-title" data-testid="result-sheet">
      <div className="sheet__grip" aria-hidden="true" />
      <div className="sheet__head">
        <Mark verdict={verdict} word={drill.word} />
        {unclear ? null : <span className="sheet__score">{t('res.score', { score: result.score })}</span>}
      </div>
      <h2 id="sheet-title" ref={titleRef} tabIndex={-1} className="sheet__title">
        {t(verdict.title, verdict.titleVars)}
      </h2>
      <div className="evidence">
        <figure>
          <EvidenceStill frame={frame} focus={verdict.focus} focusColor={FOCUS_COLOR[verdict.tone]} label={t('res.yourLips')} />
          <figcaption>{t('res.yourLips')}</figcaption>
        </figure>
        <figure>
          <MouthDiagram shape={drill.target} title={t('res.target')} className="diagram" />
          <figcaption>{t('res.target')}</figcaption>
        </figure>
      </div>
      <p className="sheet__body">{t(verdict.body)}</p>
      {verdict.tip ? <p className="sheet__tip">{t(verdict.tip)}</p> : null}
      <div className="sheet__actions">
        {retryFirst ? (
          <>
            <button type="button" className="btn btn--quiet" onClick={onNext}>
              {t('res.skip')}
            </button>
            <button type="button" className="btn btn--primary" onClick={onRetry}>
              {t('res.retry')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--ghost" onClick={onRetry}>
              {t('res.retry')}
            </button>
            <button type="button" className="btn btn--primary" onClick={onNext}>
              {t(isLast ? 'res.finish' : 'res.next')}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
