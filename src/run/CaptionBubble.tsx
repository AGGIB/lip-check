import type { ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import type { Caption } from './caption';

interface CaptionBubbleProps {
  readonly caption: Caption | null;
  /** The word to say, for learners who cannot see it over the road. */
  readonly word?: string | null;
  /** Buttons under the words. */
  readonly children?: ReactNode;
}

/** What the cat says. */
export function CaptionBubble({ caption, word, children }: CaptionBubbleProps) {
  const { t } = useI18n();
  const line = caption ? t(caption.key, caption.vars) : '';
  return (
    <div className="says" data-tone={caption?.tone ?? 'plain'} data-empty={!caption}>
      <p className="says__line" aria-live="polite" data-testid="cat-says">
        <span key={line}>
          {word ? <i className="visually-hidden">{word}. </i> : null}
          {line}
          {caption?.tip ? <small>{t(caption.tip)}</small> : null}
        </span>
      </p>
      {children}
    </div>
  );
}
