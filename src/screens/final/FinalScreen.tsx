import { useMemo } from 'react';
import { analytics } from '../../analytics/track';
import { useOnce } from '../../app/useOnce';
import { TopBar } from '../../components/TopBar';
import type { Drill } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { TakeResult } from '../../lips/analyzeTake';
import { accentScore, type Tier } from '../../lips/scoring';
import type { Challenge } from '../../share/challenge';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { describeVerdict, rowLabel, soundScores, weakestSound } from '../test/verdict';
import { ChallengeCard } from './ChallengeCard';
import { buildClipContent } from './clipContent';
import { OkiCta } from './OkiCta';
import { ShareClipCard } from './ShareClipCard';
import './final.css';

interface FinalScreenProps {
  readonly drills: readonly Drill[];
  readonly results: readonly (TakeResult | null)[];
  readonly takes: ReadonlyMap<number, RecordedTake>;
  readonly challenge: Challenge | null;
  readonly onRestart: () => void;
}

const TIER: Readonly<Record<Tier, StringKey>> = {
  native: 'final.tier.native',
  close: 'final.tier.close',
  accent: 'final.tier.accent',
  strong: 'final.tier.strong',
};

function vsKey(me: number, them: number): StringKey {
  if (me > them) return 'final.vs.win';
  return me < them ? 'final.vs.lose' : 'final.vs.tie';
}

function toneOf(result: TakeResult | null): 'good' | 'bad' | 'neutral' {
  if (result?.status === 'ok') return 'good';
  return result?.status === 'mistake' ? 'bad' : 'neutral';
}

function WordRows({ drills, results }: Pick<FinalScreenProps, 'drills' | 'results'>) {
  const { t } = useI18n();
  return (
    <ol className="rows" aria-label={t('final.words')}>
      {drills.map((drill, i) => {
        const result = results[i] ?? null;
        const label = rowLabel(result);
        const judged = result !== null && result.status !== 'unclear';
        return (
          <li key={drill.id} className={`row row--${toneOf(result)}`}>
            <span className="row__word">
              <span className="row__sound">{drill.word.slice(0, drill.soundLetters)}</span>
              {drill.word.slice(drill.soundLetters)}
            </span>
            <span className="row__status">{t(label.key, label.vars)}</span>
            <span className="row__score">{judged ? result.score : '–'}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The report: score, word-by-word verdicts, then the two ways to grow — a share clip and a challenge link. */
export function FinalScreen({ drills, results, takes, challenge, onRestart }: FinalScreenProps) {
  const { t } = useI18n();
  const summary = accentScore(results.filter((r): r is TakeResult => r !== null));
  const weak = weakestSound(drills, results);
  const weakIndex = drills.findIndex((d) => d.sound === weak);
  const weakResult = results[weakIndex] ?? null;
  const weakDrill = drills[weakIndex];
  const mark = weakDrill && weakResult ? describeVerdict(weakDrill, weakResult).correction : null;

  useOnce(() => {
    analytics.track('test_completed', { score: summary.score, judged: summary.judged });
    if (challenge) analytics.track('challenge_completed', { won: summary.score > challenge.score });
  });

  const clip = useMemo(
    () =>
      buildClipContent(
        drills,
        results,
        takes,
        summary.score,
        {
          title: t('clip.title'),
          tier: t(TIER[summary.tier]),
          outOf: t('final.outOf'),
          cta: t('clip.cta'),
          brand: t('final.shareTitle'),
          store: t('clip.store'),
          progress: drills.map((_, i) => t('word.progress', { i: i + 1, n: drills.length })),
        },
        (label) => t(label.key, label.vars),
      ),
    [drills, results, takes, summary.score, summary.tier, t],
  );

  if (summary.judged === 0) {
    return (
      <div className="final">
        <TopBar />
        <section className="final__hero final__hero--empty">
          <h1 className="final__tier">{t('res.unclear.title')}</h1>
          <p className="final__lead">{t('final.none')}</p>
          <button type="button" className="btn btn--primary" onClick={onRestart}>
            {t('final.again')}
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="final">
      <TopBar />
      <section className="final__hero" aria-labelledby="final-tier">
        <p className="final__score" aria-label={`${summary.score} ${t('final.outOf')}`}>
          <span className="final__number">{summary.score}</span>
          <span className="final__outof">{t('final.outOf')}</span>
        </p>
        <h1 id="final-tier" className="final__tier">
          {t(TIER[summary.tier])}
        </h1>
        {summary.judged < drills.length ? <p className="final__judged">{t('final.judged', { n: summary.judged, total: drills.length })}</p> : null}
        {challenge ? (
          <p className="final__vs" data-testid="versus">
            {t(vsKey(summary.score, challenge.score), { name: challenge.name || t('intro.friend'), me: summary.score, them: challenge.score })}
          </p>
        ) : null}
      </section>
      <WordRows drills={drills} results={results} />
      <div className="final__share">
        <ShareClipCard content={clip} shareText={t('final.shareText', { score: summary.score })} />
        <ChallengeCard score={summary.score} sounds={soundScores(drills, results)} rematch={challenge !== null} />
      </div>
      <OkiCta weak={weak} mark={mark} />
      <button type="button" className="btn btn--quiet final__again" onClick={onRestart}>
        {t('final.again')}
      </button>
    </div>
  );
}
