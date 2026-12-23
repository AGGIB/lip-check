import { useMemo, useState } from 'react';
import { analytics } from '../../analytics/track';
import { useOnce } from '../../app/useOnce';
import { TopBar } from '../../components/TopBar';
import { SOUND_LABEL, type Course, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import { ChallengeCard } from '../../screens/final/ChallengeCard';
import { OkiCta } from '../../screens/final/OkiCta';
import { ShareCard } from '../../screens/final/ShareCard';
import { describeVerdict, personaFor, soundScores, soundToTrain, weakestSound } from '../../screens/test/verdict';
import { challengeUrl, sanitizeName, type Challenge } from '../../share/challenge';
import { runResults, runScore } from '../runState';
import type { RunWord } from '../runWords';
import type { Run } from '../useRun';
import { runPicture } from './runPicture';
import { RunWords } from './RunWords';
import '../../screens/final/final.css';
import './run-final.css';

interface RunFinalProps {
  readonly course: Course;
  readonly words: readonly RunWord[];
  readonly run: Run;
  readonly challenge: Challenge | null;
  readonly onAgain: () => void;
  readonly onPractice: (sound: Sound) => void;
}

function vsKey(me: number, them: number): StringKey {
  if (me > them) return 'final.vs.win';
  return me < them ? 'final.vs.lose' : 'final.vs.tie';
}

/** After the run: what the accent has done to the cat, a picture of it for friends, and word by word how it sounded. */
export function RunFinal({ course, words, run, challenge, onAgain, onPractice }: RunFinalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const drills = useMemo(() => words.map((w) => w.drill), [words]);
  const results = useMemo(() => runResults(run.state), [run.state]);
  const judged = runScore(run.state);
  const score = judged ?? 0;
  const personaName = t(personaFor(course, drills, results).name);
  const train = soundToTrain(drills, results);
  const weakIndex = drills.findIndex((d, i) => d.sound === weakestSound(drills, results) && results[i]?.status === 'mistake');
  const [weakDrill, weakResult] = [drills[weakIndex], results[weakIndex]];

  useOnce(() => {
    analytics.track('test_completed', { course, score, judged: results.filter((r) => r !== null).length });
    if (challenge) analytics.track('challenge_completed', { won: score > challenge.score });
  });

  if (judged === null) {
    return (
      <div className="final final--empty">
        <TopBar />
        <section className="final__none">
          <h1 className="final__title">{t('res.unclear.title')}</h1>
          <p className="final__lead">{t('final.none')}</p>
          <button type="button" className="btn btn--ink" onClick={onAgain}>
            {t('run.final.again')}
          </button>
        </section>
      </div>
    );
  }

  // No query string in the link: the friend's own language is detected on their phone.
  const link = challengeUrl(`${window.location.origin}${window.location.pathname}`, { v: 1, name: sanitizeName(name), course, score, sounds: soundScores(drills, results) });
  const shareText = t('run.final.shareText', { score, persona: personaName });
  const label = t('run.final.cardAlt', { score, persona: personaName });

  return (
    <div className="final final--run">
      <TopBar />
      <h1 className="visually-hidden">{label}</h1>
      {challenge ? (
        <p className="final__vs" data-testid="versus">
          {t(vsKey(score, challenge.score), { name: challenge.name || t('intro.friend'), me: score, them: challenge.score })}
        </p>
      ) : null}
      <ShareCard picture={runPicture(run, course, words, t)} shareText={`${shareText} ${link}`} label={label} action="run.final.share" />
      <div className="final__next">
        <button type="button" className="btn btn--sun" onClick={onAgain}>
          {t('run.final.again')}
        </button>
        {train ? (
          <button type="button" className="btn btn--ghost" onClick={() => onPractice(train)}>
            {t('run.final.practice', { sound: SOUND_LABEL[train] })}
          </button>
        ) : null}
      </div>
      <RunWords words={words} results={results} clips={run.clips} />
      <div className="final__share">
        <ChallengeCard link={link} name={name} onName={setName} shareText={shareText} rematch={challenge !== null} />
      </div>
      <OkiCta weak={run.outfits.length === 0 ? null : train} mark={weakDrill && weakResult ? describeVerdict(weakDrill, weakResult).correction : null} />
    </div>
  );
}
