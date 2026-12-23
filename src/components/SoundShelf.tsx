import { SOUND_LABEL, SOUNDS, type Course, type Sound } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import { dayOf, streak, type Progress } from '../progress/progress';
import './sound-shelf.css';

interface SoundShelfProps {
  readonly course: Course;
  readonly progress: Progress;
  readonly onPractice: (sound: Sound) => void;
}

/** A returning learner's sounds: tap one to train it. */
export function SoundShelf({ course, progress, onPractice }: SoundShelfProps) {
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
