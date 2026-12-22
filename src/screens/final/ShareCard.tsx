import { useEffect, useRef, useState } from 'react';
import { analytics } from '../../analytics/track';
import { reportError } from '../../app/reportError';
import { useI18n } from '../../i18n/I18n';
import type { CardContent } from '../../share/cardContent';
import { CARD, CARD_FONTS, drawCard, renderCard } from '../../share/drawCard';
import { shareFile } from '../../share/shareActions';

interface ShareCardProps {
  readonly card: CardContent;
  /** Text that travels with the picture; ends with the challenge link. */
  readonly shareText: string;
  readonly label: string;
}

const REVEAL_MS = 1400;

/** The card itself: grows its print once when it appears, then sits still. Sharing sends the same picture as a PNG. */
export function ShareCard({ card, shareText, label }: ShareCardProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return undefined;
    let [handle, cancelled] = [0, false];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const loop = (): void => {
      const reveal = still ? 1 : Math.min(1, (performance.now() - start) / REVEAL_MS);
      drawCard(ctx, card, reveal);
      if (reveal < 1) handle = requestAnimationFrame(loop);
    };
    const boot = async (): Promise<void> => {
      await Promise.allSettled(CARD_FONTS.map((f) => document.fonts.load(f)));
      if (!cancelled) loop();
    };
    void boot();
    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
    };
  }, [card]);

  const share = async (): Promise<void> => {
    try {
      const outcome = await shareFile(await renderCard(card), shareText, card.brand);
      analytics.track('share_clicked', { kind: 'card', outcome });
    } catch (error: unknown) {
      reportError('sharing the card', error);
      setFailed(true);
    }
  };

  return (
    <div className="card">
      <canvas ref={canvasRef} className="card__canvas" width={CARD.width} height={CARD.height} role="img" aria-label={label} />
      <button type="button" className="btn btn--ink" onClick={() => void share()}>
        {t('final.share')}
      </button>
      {failed ? (
        <p className="card__error" role="alert">
          {t('final.error.card')}
        </p>
      ) : null}
    </div>
  );
}
