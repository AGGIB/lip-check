import { useState } from 'react';
import { useI18n } from '../i18n/I18n';

interface CopyLinkProps {
  readonly link: string;
  readonly look: 'ink' | 'ghost';
}

/** Copies a link, or shows it when the browser does not let pages copy. */
export function CopyLink({ link, look }: CopyLinkProps) {
  const { t } = useI18n();
  const [outcome, setOutcome] = useState<'copied' | 'failed' | null>(null);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      setOutcome('copied');
    } catch {
      setOutcome('failed');
    }
  };

  return (
    <>
      <button type="button" className={`btn btn--${look}`} onClick={() => void copy()}>
        {t(outcome === 'copied' ? 'final.copied' : 'final.copy')}
      </button>
      {outcome === 'failed' ? (
        <input className="field__input" readOnly value={link} aria-label={t('final.copyFailed')} onFocus={(e) => e.currentTarget.select()} />
      ) : null}
    </>
  );
}
