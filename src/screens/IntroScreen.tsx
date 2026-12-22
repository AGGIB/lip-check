import { CoursePicker } from '../components/CoursePicker';
import { LockIcon } from '../components/icons';
import { TopBar } from '../components/TopBar';
import { SOUND_LABEL, SOUNDS, type Course, type Sound } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import { dayOf, nextSound, streak, type Progress } from '../progress/progress';
import { LivingLips } from '../render/LivingLips';
import { POSTER_SPEECH } from '../render/speaking';
import type { Challenge } from '../share/challenge';
import './intro.css';

interface IntroScreenProps {
  readonly course: Course;
  readonly progress: Progress;
  readonly challenge: Challenge | null;
  readonly onCourse: (course: Course) => void;
  readonly onStart: () => void;
  readonly onPractice: (sound: Sound) => void;
}

const POSTER = { size: 0.5, centerY: 0.46, ripples: 24, insideLines: 7, gap: 0.09, lineWidth: 2.2 } as const;

/** A returning learner's sounds: tap one to train it. */
function SoundShelf({ course, progress, onPractice }: Pick<IntroScreenProps, 'course' | 'progress' | 'onPractice'>) {
  const { t } = useI18n();
  const days = streak(progress.days, dayOf(new Date()));
  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <h2 id="shelf-title" className="shelf__title">
        {t('home.title')}
        {days > 1 ? <span className="shelf__streak">{t('home.streak', { n: days })}</span> : null}
      </h2>
      <ul className="shelf__sounds">
        {SOUNDS[course].map((sound) => {
          const best = progress.sounds[sound]?.best;
          const label = SOUND_LABEL[sound];
          return (
            <li key={sound}>
              <button
                type="button"
                className="shelf__sound"
                aria-label={best === undefined ? t('home.soundNew', { sound: label }) : t('home.sound', { sound: label, score: best })}
                onClick={() => onPractice(sound)}
              >
                <span className="shelf__letter">{label}</span>
                <span className="shelf__score">{best ?? '?'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The poster: a mouth saying the word that gives the accent away, its voice running off the edges of the screen. */
export function IntroScreen({ course, progress, challenge, onCourse, onStart, onPractice }: IntroScreenProps) {
  const { t } = useI18n();
  const returning = challenge === null && SOUNDS[course].some((s) => progress.sounds[s] !== undefined);
  const next = returning ? nextSound(progress, course) : null;

  return (
    <div className="intro">
      <TopBar />
      <LivingLips key={course} speech={POSTER_SPEECH[course]} line="#1c1612" {...POSTER} className="intro__lips" />
      <section className="intro__body" aria-labelledby="intro-title">
        <h1 id="intro-title" className="intro__title">
          {t('intro.title')}
        </h1>
        {returning ? <SoundShelf course={course} progress={progress} onPractice={onPractice} /> : <p className="intro__lead">{t('intro.lead')}</p>}
      </section>
      <footer className="intro__actions">
        {challenge ? (
          <p className="intro__challenge" data-testid="challenge-banner">
            <span className="intro__challenge-score">{challenge.score}</span>
            <span>{t('intro.challenge', { name: challenge.name || t('intro.friend') })}</span>
          </p>
        ) : (
          <CoursePicker value={course} onChange={onCourse} />
        )}
        {next ? (
          <>
            <button type="button" className="btn btn--ink" onClick={() => onPractice(next)}>
              {t('home.practice', { sound: SOUND_LABEL[next] })}
            </button>
            <button type="button" className="btn btn--quiet intro__retest" onClick={onStart}>
              {t('home.retest')}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--ink" onClick={onStart}>
            {t(returning ? 'home.retest' : 'intro.cta')}
          </button>
        )}
        <p className="intro__privacy">
          <LockIcon className="intro__lock" />
          {t('intro.privacy')}
        </p>
      </footer>
    </div>
  );
}
