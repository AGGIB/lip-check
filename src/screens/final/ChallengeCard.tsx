import { useId, useState } from 'react';
import { analytics } from '../../analytics/track';
import type { Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import { challengeUrl, sanitizeName } from '../../share/challenge';
import { shareLink, type LinkShareOutcome } from '../../share/shareActions';

interface ChallengeCardProps {
  readonly score: number;
  readonly sounds: Partial<Record<Sound, number>>;
  /** The learner came from a friend's link: offer a rematch instead of a fresh challenge. */
  readonly rematch: boolean;
}

const MAX_NAME = 24;

/** The growth loop's second half: a link that opens Lip Check with "{name} — 64 out of 100. Can you beat it?". */
export function ChallengeCard({ score, sounds, rematch }: ChallengeCardProps) {
  const { t } = useI18n();
  const inputId = useId();
  const [name, setName] = useState('');
  const [outcome, setOutcome] = useState<LinkShareOutcome | null>(null);
  const [link, setLink] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const send = async (): Promise<void> => {
    // No query string: the friend's own language is detected on their phone.
    const url = challengeUrl(`${window.location.origin}${window.location.pathname}`, { v: 1, name: sanitizeName(name), score, sounds });
    setLink(url);
    const result = await shareLink(url, t('final.shareText', { score }), t('final.shareTitle'));
    if (result !== 'cancelled') analytics.track('challenge_link_copied', { method: result, rematch });
    setOutcome(result);
  };

  return (
    <section className="challenge" aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`} className="challenge__title">
        {t(rematch ? 'final.vs.rematch' : 'final.challenge')}
      </h2>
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
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <button type="button" className="btn btn--ghost" onClick={() => void send()}>
        {t(canShare ? 'final.send' : 'final.copy')}
      </button>
      <p className="challenge__status" role="status">
        {outcome === 'copied' ? t('final.copied') : outcome === 'failed' ? t('final.copyFailed') : ''}
      </p>
      {outcome === 'failed' ? <input className="field__input" readOnly value={link} aria-label={t('final.copy')} onFocus={(e) => e.currentTarget.select()} /> : null}
    </section>
  );
}
