import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import type { Caption } from './caption';
import { useBefore } from './useBefore';

interface CaptionBubbleProps {
  readonly caption: Caption | null;
  /** The word to say, for learners who cannot see it over the road. */
  readonly word?: string | null;
  /** The language of that word: a screen reader has to change its voice for it. */
  readonly lang?: string;
  /** Buttons under the words. */
  readonly children?: ReactNode;
}

/** As long as the last words take in run.css. */
const LEAVE_MS = 180;
const GROW: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(0.45, 0, 0.35, 1)' };

function Words({ caption }: { readonly caption: Caption }) {
  const { t } = useI18n();
  return (
    <>
      {t(caption.key, caption.vars)}
      {caption.tip ? <small>{t(caption.tip)}</small> : null}
    </>
  );
}

/** What the cat says. One bubble that grows and shrinks with the words: the old ones fade in it before the new ones come. */
export function CaptionBubble({ caption, word, lang, children }: CaptionBubbleProps) {
  const { t } = useI18n();
  const line = caption ? t(caption.key, caption.vars) : '';
  const last = useBefore(line, caption, LEAVE_MS)?.value;
  const skin = useRef<HTMLSpanElement>(null);
  const size = useRef<{ readonly w: number; readonly h: number } | null>(null);

  useLayoutEffect(() => {
    const before = size.current;
    const el = skin.current;
    const now = el ? { w: el.offsetWidth, h: el.offsetHeight } : null;
    size.current = now;
    if (!el || !before || !now?.w || !now.h) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; // it takes its new size at once
    el.animate([{ transform: `scale(${before.w / now.w}, ${before.h / now.h})` }, { transform: 'none' }], GROW);
  }, [line]);

  return (
    <div className="says">
      <div className="says__place">
        <p className="says__line" data-tone={caption?.tone} aria-live="polite" data-testid="cat-says">
          {caption ? (
            <span className="says__bubble">
              <span ref={skin} className="says__skin" />
              <span key={line} className="says__words">
                {word ? (
                  <i className="visually-hidden" lang={lang}>
                    {word}.{' '}
                  </i>
                ) : null}
                <Words caption={caption} />
              </span>
            </span>
          ) : null}
        </p>
        {last ? (
          <p className="says__line says__line--last" data-tone={last.tone} data-alone={!caption} aria-hidden="true">
            <span className="says__bubble">
              <span className="says__skin" />
              <span className="says__words">
                <Words caption={last} />
              </span>
            </span>
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
