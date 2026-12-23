import { useEffect, useRef } from 'react';
import { rememberSheet } from '../../app/shellSheet';
import { CoursePicker } from '../../components/CoursePicker';
import { LockIcon } from '../../components/icons';
import { SoundShelf } from '../../components/SoundShelf';
import { TopBar } from '../../components/TopBar';
import { SOUND_LABEL, SOUNDS, type Course, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import { nextSound, type Progress } from '../../progress/progress';
import type { Challenge } from '../../share/challenge';
import { wakeSound } from '../sfx';
import { HomeStage } from './HomeStage';
import './home.css';

interface RunHomeProps {
  readonly course: Course;
  readonly progress: Progress;
  readonly challenge: Challenge | null;
  readonly onCourse: (course: Course) => void;
  readonly onStart: () => void;
  readonly onPractice: (sound: Sound) => void;
}

/** The front door: the game plays itself, and one button lets the learner in. */
export function RunHome({ course, progress, challenge, onCourse, onStart, onPractice }: RunHomeProps) {
  const { t } = useI18n();
  const returning = challenge === null && SOUNDS[course].some((s) => progress.sounds[s] !== undefined);
  const next = returning ? nextSound(progress, course) : null;
  const sheet = useRef<HTMLElement>(null);

  // The next visit paints the sheet before the code is here, as high as it is now.
  useEffect(() => {
    const element = sheet.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => rememberSheet(window.innerWidth, entry?.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="home">
      <HomeStage key={course} course={course} />
      <div className="home__bar">
        <TopBar />
      </div>
      <section ref={sheet} className="home__sheet" aria-labelledby="home-title">
        <h1 id="home-title" className="home__title">
          {t('run.title')}
        </h1>
        {returning ? <SoundShelf course={course} progress={progress} onPractice={onPractice} /> : <p className="home__lead">{t('run.lead')}</p>}
        {challenge ? (
          <p className="home__challenge" data-testid="challenge-banner">
            <span className="home__rival">{challenge.score}</span>
            <span>{t('intro.challenge', { name: challenge.name || t('intro.friend') })}</span>
          </p>
        ) : null}
        <button
          type="button"
          className="btn btn--sun home__play"
          onClick={() => {
            wakeSound(); // phones allow sounds only from a tap on
            onStart();
          }}
        >
          {t('run.cta')}
        </button>
        {next ? (
          <button type="button" className="btn btn--quiet home__train" onClick={() => onPractice(next)}>
            {t('home.practice', { sound: SOUND_LABEL[next] })}
          </button>
        ) : null}
        {challenge ? null : <CoursePicker value={course} onChange={onCourse} />}
        <p className="home__facts">
          <LockIcon className="home__lock" />
          {t('run.facts')}
        </p>
      </section>
    </div>
  );
}
