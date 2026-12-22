import { useId, useState } from 'react';
import { analytics } from '../../analytics/track';
import { useI18n } from '../../i18n/I18n';
import { shareLink, type LinkShareOutcome } from '../../share/shareActions';

interface ChallengeCardProps {
  readonly link: string;
  readonly name: string;
  readonly onName: (name: string) => void;
  readonly shareText: string;
  /** The learner came from a friend's link: offer a rematch instead of a fresh challenge. */
  readonly rematch: boolean;
}

const MAX_NAME = 24;

/** The growth loop's second half: a link that opens Lip Check with the learner's score to beat. */
export function ChallengeCard({ link, name, onName, shareText, rematch }: ChallengeCardProps) {
  const { t } = useI18n();
  const inputId = useId();
  const [outcome, setOutcome] = useState<LinkShareOutcome | null>(null);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const send = async (): Promise<void> => {
    const result = await shareLink(link, shareText, t('clip.brand'));
    if (result !== 'cancelled') analytics.track('challenge_link_copied', { method: result, rematch });
    setOutcome(result);
  };

  return (
    <section className="challenge" aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`} className="challenge__title">
        {t(rematch ? 'final.vs.rematch' : 'final.challenge')}
      </h2>
      <p className="challenge__body">{t('final.challengeBody')}</p>
      <div className="field">
        <label htmlFor={inputId} className="field__label">
          {t('final.name')}
        </label>
        <input
          id={inputId}
          className="field__input"
          value={name}
          maxLength={MAX_NAME}
          placeholder={t('final.namePlaceholder')}
          autoComplete="given-name"
          onChange={(event) => onName(event.target.value)}
        />
      </div>
      <button type="button" className="btn btn--ink" onClick={() => void send()}>
        {t(canShare ? 'final.send' : 'final.copy')}
      </button>
      <p className="challenge__status" role="status">
        {outcome === 'copied' ? t('final.copied') : outcome === 'failed' ? t('final.copyFailed') : ''}
      </p>
      {outcome === 'failed' ? <input className="field__input" readOnly value={link} aria-label={t('final.copy')} onFocus={(e) => e.currentTarget.select()} /> : null}
    </section>
  );
}
