import { useMemo, useState } from 'react';
import { analytics } from '../../analytics/track';
import { useOnce } from '../../app/useOnce';
import { TopBar } from '../../components/TopBar';
import { SOUND_LABEL, type Course, type Drill, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import type { TakeResult } from '../../lips/analyzeTake';
import { accentScore } from '../../lips/scoring';
import { cardPrint, cardWords, type CardContent } from '../../share/cardContent';
import { lipCard } from '../../share/drawCard';
import { challengeUrl, sanitizeName, type Challenge } from '../../share/challenge';
import type { RecordedTake } from '../../tracking/takeRecorder';
import { describeVerdict, personaFor, soundScores, soundToTrain, weakestSound } from '../test/verdict';
import { ChallengeCard } from './ChallengeCard';
import { buildClipContent } from './clipContent';
import { OkiCta } from './OkiCta';
import { ShareCard } from './ShareCard';
import { ShareClipCard } from './ShareClipCard';
import { WordRows } from './WordRows';
import './final.css';

interface FinalScreenProps {
  readonly course: Course;
  readonly drills: readonly Drill[];
  readonly results: readonly (TakeResult | null)[];
  readonly takes: ReadonlyMap<number, RecordedTake>;
  readonly challenge: Challenge | null;
  readonly onRestart: () => void;
  readonly onPractice: (sound: Sound) => void;
}

function vsKey(me: number, them: number): StringKey {
  if (me > them) return 'final.vs.win';
  return me < them ? 'final.vs.lose' : 'final.vs.tie';
}

/** The report: a card worth sending, the one sound to fix now, word-by-word verdicts, then the ways to call a friend. */
export function FinalScreen({ course, drills, results, takes, challenge, onRestart, onPractice }: FinalScreenProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const summary = accentScore(results.filter((r): r is TakeResult => r !== null));
  const weak = weakestSound(drills, results);
  const weakIndex = drills.findIndex((d) => d.sound === weak);
  const [weakDrill, weakResult] = [drills[weakIndex], results[weakIndex] ?? null];
  const mark = weakDrill && weakResult ? describeVerdict(weakDrill, weakResult).correction : null;
  const persona = personaFor(course, drills, results);
  const train = soundToTrain(drills, results);
  const clean = results.length > 0 && results.every((r) => r?.status === 'ok');

  useOnce(() => {
    analytics.track('test_completed', { course, score: summary.score, judged: summary.judged });
    if (challenge) analytics.track('challenge_completed', { won: summary.score > challenge.score });
  });

  const card = useMemo<CardContent>(
    () => ({
      course,
      score: summary.score,
      before: null,
      headline: t(persona.name),
      quote: persona.quote,
      words: cardWords(drills, results),
      print: cardPrint(drills, results, takes, weakIndex),
      brand: t('clip.brand'),
      courseName: t(`course.${course}`),
      host: window.location.host,
    }),
    [course, drills, results, takes, weakIndex, summary.score, persona.name, persona.quote, t],
  );
  const picture = useMemo(() => lipCard(card), [card]);
  const clip = useMemo(
    () => buildClipContent(drills, results, takes, card, { title: t('clip.title'), cta: t('clip.cta'), store: t('clip.store') }, (label) => t(label.key, label.vars)),
    [drills, results, takes, card, t],
  );

  if (summary.judged === 0) {
    return (
      <div className="final final--empty">
        <TopBar />
        <section className="final__none">
          <h1 className="final__title">{t('res.unclear.title')}</h1>
          <p className="final__lead">{t('final.none')}</p>
          <button type="button" className="btn btn--ink" onClick={onRestart}>
            {t('final.again')}
          </button>
        </section>
      </div>
    );
  }

  // No query string in the link: the friend's own language is detected on their phone.
  const link = challengeUrl(`${window.location.origin}${window.location.pathname}`, {
    v: 1,
    name: sanitizeName(name),
    course,
    score: summary.score,
    sounds: soundScores(drills, results),
  });
  const shareText = t('final.shareText', { score: summary.score, persona: card.headline });
  const label = t('final.cardAlt', { score: summary.score, persona: card.headline });

  return (
    <div className="final">
      <TopBar />
      <h1 className="visually-hidden">{label}</h1>
      {challenge ? (
        <p className="final__vs" data-testid="versus">
          {t(vsKey(summary.score, challenge.score), { name: challenge.name || t('intro.friend'), me: summary.score, them: challenge.score })}
        </p>
      ) : null}
      <ShareCard picture={picture} shareText={`${shareText} ${link}`} label={label} />
      {train ? (
        <section className="fix">
          <button type="button" className="btn btn--primary" onClick={() => onPractice(train)}>
            {t(clean ? 'done.next' : 'final.practice', { sound: SOUND_LABEL[train] })}
          </button>
          <p className="fix__body">{t(clean ? 'final.cleanBody' : 'final.practiceBody')}</p>
        </section>
      ) : null}
      <WordRows drills={drills} results={results} />
      {summary.judged < drills.length ? <p className="final__judged">{t('final.judged', { n: summary.judged, total: drills.length })}</p> : null}
      <div className="final__share">
        <ChallengeCard link={link} name={name} onName={setName} shareText={shareText} rematch={challenge !== null} />
        <ShareClipCard content={clip} shareText={`${shareText} ${link}`} />
      </div>
      <OkiCta weak={clean ? null : train} mark={mark} />
      <button type="button" className="btn btn--quiet final__again" onClick={onRestart}>
        {t('final.again')}
      </button>
    </div>
  );
}
