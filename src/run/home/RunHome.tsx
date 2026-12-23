import { useState } from 'react';
import { CoursePicker } from '../../components/CoursePicker';
import { LockIcon } from '../../components/icons';
import { SoundShelf } from '../../components/SoundShelf';
import { TopBar } from '../../components/TopBar';
import { SOUND_LABEL, SOUNDS, type Course, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import { nextSound, type Progress } from '../../progress/progress';
import type { Challenge } from '../../share/challenge';
import { Scene } from '../scene/Scene';
import type { SceneMotion } from '../scene/SceneMotion';
import { wakeSound } from '../sfx';
import { Sun } from '../sun/Sun';
import { SunFace } from './SunFace';
import { useDemo } from './useDemo';
import './home.css';

interface RunHomeProps {
  readonly course: Course;
  readonly progress: Progress;
  readonly challenge: Challenge | null;
  readonly onCourse: (course: Course) => void;
  readonly onStart: () => void;
  readonly onPractice: (sound: Sound) => void;
}

/** Height the little stage was laid out for: see home.css. */
const DESIGN_HEIGHT = 418;
const BANDS = 24;
/** Rays of a voice for the sun that has none. */
const chatter = (): readonly number[] => Array.from({ length: BANDS }, (_, i) => (0.35 + 0.65 * Math.random()) * (1 - i / BANDS / 1.4));
const silence = (): readonly number[] => [];

/** The front door: the game plays itself, and one button lets the learner in. */
export function RunHome({ course, progress, challenge, onCourse, onStart, onPractice }: RunHomeProps) {
  const { t } = useI18n();
  const [motion, setMotion] = useState<SceneMotion | null>(null);
  const { step, speaking, tone, outfits } = useDemo(motion);
  const returning = challenge === null && SOUNDS[course].some((s) => progress.sounds[s] !== undefined);
  const next = returning ? nextSound(progress, course) : null;
  const says = speaking ? step.says : null;

  return (
    <div className="home">
      <div className="home__stage" aria-hidden="true">
        <Scene
          className="home__scene"
          designHeight={DESIGN_HEIGHT}
          obstacle={step.obstacle}
          sign={step.obstacle.toUpperCase()}
          sound={step.sound}
          outfits={outfits}
          light="day"
          sun={
            <Sun tone={tone} filled={null} spectrum={speaking && tone === 'plain' ? chatter : silence} risen>
              <SunFace says={says} />
            </Sun>
          }
          onMotion={setMotion}
        >
          {says ? (
            <p key={says} className="home__says" data-tone={tone}>
              {says}
            </p>
          ) : null}
        </Scene>
      </div>
      <div className="home__bar">
        <TopBar />
      </div>
      <section className="home__sheet" aria-labelledby="home-title">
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
