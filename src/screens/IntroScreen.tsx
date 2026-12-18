import { CorrectionWord } from '../components/CorrectionWord';
import { LockIcon } from '../components/icons';
import { TopBar } from '../components/TopBar';
import { useI18n } from '../i18n/I18n';
import type { Challenge } from '../share/challenge';
import './intro.css';

interface IntroScreenProps {
  readonly challenge: Challenge | null;
  readonly onStart: () => void;
}

export function IntroScreen({ challenge, onStart }: IntroScreenProps) {
  const { t } = useI18n();
  return (
    <div className="intro">
      <TopBar />
      <section className="intro__body" aria-labelledby="intro-title">
        <div className="intro__hero">
          <CorrectionWord wrong="V" fix="W" rest="ELL" animate label="VELL → WELL" />
        </div>
        <h1 id="intro-title" className="intro__title">
          {t('intro.title')}
        </h1>
        <p className="intro__lead">{t('intro.lead')}</p>
      </section>
      <footer className="intro__actions">
        {challenge ? (
          <p className="intro__challenge" data-testid="challenge-banner">
            <span className="intro__challenge-score">{challenge.score}</span>
            <span>{t('intro.challenge', { name: challenge.name || t('intro.friend'), score: challenge.score })}</span>
          </p>
        ) : null}
        <button type="button" className="btn btn--primary" onClick={onStart}>
          {t('intro.cta')}
        </button>
        <p className="intro__privacy">
          <LockIcon className="intro__lock" />
          {t('intro.privacy')}
        </p>
      </footer>
    </div>
  );
}
