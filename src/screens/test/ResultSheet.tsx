import { useEffect, useRef } from 'react';
import { CorrectionWord } from '../../components/CorrectionWord';
import { PlayButton } from '../../components/PlayButton';
import type { Drill } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { TakeResult } from '../../lips/analyzeTake';
import { LivingLips } from '../../render/LivingLips';
import { SPEECH_OF } from '../../render/speaking';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { playTake, speakWord } from '../../voice/speaker';
import { useNativeVoice } from '../../voice/useNativeVoice';
import { EvidenceStill, hasCloseUp } from './EvidenceStill';
import { describeVerdict, type Verdict, type VerdictTone } from './verdict';
import './result-sheet.css';

interface ResultSheetProps {
  readonly drill: Drill;
  readonly result: TakeResult;
  readonly take: RecordedTake | undefined;
  readonly isLast: boolean;
  readonly onRetry: () => void;
  readonly onNext: () => void;
}

const FOCUS_COLOR: Readonly<Record<VerdictTone, string>> = { good: '#4FD896', almost: '#FFD257', bad: '#FF7DA2', neutral: '#FFFAF4' };

/** The headline: what came out of the learner's mouth, as a native speaker would write it down. */
function Headline({ verdict, word }: { readonly verdict: Verdict; readonly word: string }) {
  if (!verdict.correction) return <span className="sheet__word">{word}</span>;
  const { before, wrong, fix, rest } = verdict.correction;
  const heard = `${before}${wrong}${rest}`;
  return <CorrectionWord before={before} wrong={wrong} fix={fix} rest={rest} tone="inverse" animate label={`${heard} → ${before}${fix}${rest}`} />;
}

/** The verdict, handed back like a marked exercise: one loud colour per outcome, then proof, the reason and what to do. */
export function ResultSheet({ drill, result, take, isLast, onRetry, onNext }: ResultSheetProps) {
  const { t, locale } = useI18n();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const hasVoice = useNativeVoice(drill.course);
  const verdict = describeVerdict(drill, result);
  const frame = result.keyFrameIndex >= 0 ? take?.frames[result.keyFrameIndex] : undefined;
  const unclear = result.status === 'unclear';
  // Another take helps when the face or the word was missed, not when the sound cannot be judged at all.
  const retryFirst = result.status !== 'ok' && result.reason !== 'notJudged';
  const audio = take?.audio ?? null;

  useEffect(() => titleRef.current?.focus(), [result]);

  return (
    <section className={`sheet sheet--${verdict.tone}`} aria-labelledby="sheet-title" data-testid="result-sheet">
      <div className="sheet__head">
        <h2 id="sheet-title" ref={titleRef} tabIndex={-1} className="sheet__title">
          {t(verdict.title)}
        </h2>
        {unclear ? null : <span className="sheet__score">{t('res.score', { score: result.score })}</span>}
      </div>
      {unclear ? null : <Headline verdict={verdict} word={drill.word} />}
      {verdict.means ? <p className="sheet__means">{t('res.means', { word: verdict.means.word, meaning: verdict.means.meaning[locale] })}</p> : null}
      <p className="sheet__body">{t(verdict.body, verdict.bodyVars)}</p>
      {unclear ? null : (
        <div className="evidence">
          {hasCloseUp(frame) ? (
            <figure>
              <EvidenceStill frame={frame} focus={verdict.focus} focusColor={FOCUS_COLOR[verdict.tone]} label={t('res.yourLips')} />
              <figcaption>{t('res.yourLips')}</figcaption>
            </figure>
          ) : null}
          <figure>
            <LivingLips speech={SPEECH_OF[drill.sound]} line="#1c1612" size={0.52} ripples={7} insideLines={5} lineWidth={1.8} className="target" label={t('res.target')} />
            <figcaption>{t('res.target')}</figcaption>
          </figure>
        </div>
      )}
      {verdict.tip ? <p className="sheet__tip">{t(verdict.tip)}</p> : null}
      {audio || hasVoice ? (
        <div className="sheet__listen">
          {audio && result.reason !== 'noSpeech' ? <PlayButton onPlay={() => playTake(audio)}>{t('res.playMe')}</PlayButton> : null}
          {hasVoice ? <PlayButton onPlay={() => speakWord(drill.word, drill.course)}>{t('res.playNative')}</PlayButton> : null}
        </div>
      ) : null}
      <div className="sheet__actions">
        <button type="button" className={`btn ${retryFirst ? 'btn--ink' : 'btn--ghost'}`} onClick={onRetry}>
          {t('res.retry')}
        </button>
        <button type="button" className={`btn ${retryFirst ? 'btn--ghost' : 'btn--ink'}`} onClick={onNext}>
          {t(unclear ? 'res.skip' : isLast ? 'res.finish' : 'res.next')}
        </button>
      </div>
    </section>
  );
}
