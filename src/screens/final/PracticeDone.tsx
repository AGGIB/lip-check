import { useMemo } from 'react';
import { analytics } from '../../analytics/track';
import { useOnce } from '../../app/useOnce';
import { TopBar } from '../../components/TopBar';
import { SOUND_LABEL, SOUND_SPEC, type Drill, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { TakeResult } from '../../lips/analyzeTake';
import { CLEAN_SCORE, nextSound, type Progress } from '../../progress/progress';
import { cardPrint, cardWords, type CardContent } from '../../share/cardContent';
import { lipCard } from '../../share/drawCard';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { soundScores } from '../test/verdict';
import { OkiCta } from './OkiCta';
import { practiceOutcome } from './practiceOutcome';
import { ShareCard } from './ShareCard';
import { WordRows } from './WordRows';
import './final.css';

interface PracticeDoneProps {
  readonly sound: Sound;
  /** Score of this sound before the round; null when it had never been judged. */
  readonly before: number | null;
  readonly drills: readonly Drill[];
  readonly results: readonly (TakeResult | null)[];
  readonly takes: ReadonlyMap<number, RecordedTake>;
  readonly progress: Progress;
  readonly onAgain: () => void;
  readonly onPractice: (sound: Sound) => void;
  readonly onHome: () => void;
}

/** After five words of one sound: was it worth it? The old score struck out, the new one next to it. */
export function PracticeDone({ sound, before, drills, results, takes, progress, onAgain, onPractice, onHome }: PracticeDoneProps) {
  const { t } = useI18n();
  const after = soundScores(drills, results)[sound] ?? null;
  const label = SOUND_LABEL[sound];
  const { course } = SOUND_SPEC[sound];
  const next = nextSound(progress, course, sound);

  useOnce(() => analytics.track('practice_completed', { sound, before: before ?? -1, after: after ?? -1 }));

  const text = practiceOutcome(before, after ?? 0);
  const card = useMemo<CardContent>(
    () => ({
      course,
      score: after ?? 0,
      before,
      headline: t(text.title),
      quote: '',
      words: cardWords(drills, results),
      print: cardPrint(drills, results, takes, drills.length - 1),
      brand: t('clip.brand'),
      courseName: `${t(`course.${course}`)}, ${label}`,
      host: window.location.host,
    }),
    [course, after, before, text.title, drills, results, takes, label, t],
  );

  const picture = useMemo(() => lipCard(card), [card]);

  if (after === null) {
    return (
      <div className="final final--empty">
        <TopBar />
        <section className="final__none">
          <h1 className="final__title">{t('res.unclear.title')}</h1>
          <p className="final__lead">{t('final.none')}</p>
          <button type="button" className="btn btn--ink" onClick={onAgain}>
            {t('done.again')}
          </button>
          <button type="button" className="btn btn--quiet" onClick={onHome}>
            {t('done.home')}
          </button>
        </section>
      </div>
    );
  }

  const again = (primary: boolean) => (
    <button type="button" className={`btn ${primary ? 'btn--primary' : 'btn--ghost'}`} onClick={onAgain}>
      {t('done.again')}
    </button>
  );
  const clean = after >= CLEAN_SCORE;
  const alt = `${t(text.title)}. ${before === null ? '' : `${t('done.before')} ${before}. `}${t('done.after')} ${after}.`;
  return (
    <div className="final">
      <TopBar />
      <h1 className="visually-hidden">{alt}</h1>
      <ShareCard picture={picture} shareText={`${alt} ${window.location.origin}${window.location.pathname}`} label={alt} />
      <section className="fix">
        <p className="fix__body">{t(text.body, { sound: label })}</p>
        {clean ? null : again(true)}
        {next ? (
          <button type="button" className={`btn ${clean ? 'btn--primary' : 'btn--ghost'}`} onClick={() => onPractice(next)}>
            {t('done.next', { sound: SOUND_LABEL[next] })}
          </button>
        ) : null}
        {clean ? again(false) : null}
      </section>
      <WordRows drills={drills} results={results} />
      <OkiCta weak={clean ? null : sound} mark={null} />
      <button type="button" className="btn btn--quiet final__again" onClick={onHome}>
        {t('done.home')}
      </button>
    </div>
  );
}
