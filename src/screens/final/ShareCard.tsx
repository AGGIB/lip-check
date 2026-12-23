import { useLayoutEffect, useRef, useState } from 'react';
import { analytics } from '../../analytics/track';
import { glideOver } from '../../app/glide';
import { reportError } from '../../app/reportError';
import { useI18n } from '../../i18n/I18n';
import type { StringKey } from '../../i18n/strings';
import { renderPicture, type Picture } from '../../share/picture';
import { shareFile } from '../../share/shareActions';

interface ShareCardProps {
  readonly picture: Picture;
  /** Text that travels with the picture; ends with the challenge link. */
  readonly shareText: string;
  readonly label: string;
  readonly action?: StringKey;
}

const REVEAL_MS = 1400;
/** A picture that plays in parts shows the place first, and then what has happened there. */
const PLACE_FIRST_MS = 260;

const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

/** The card itself: plays once when it appears, then sits still. Sharing sends the same picture as a PNG. */
export function ShareCard({ picture, shareText, label, action = 'final.share' }: ShareCardProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  // Before the browser paints: the first frame of the report has a picture in it already.
  useLayoutEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return undefined;
    let cancelled = false;
    const opening = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
    const isDrawn = picture.isReady?.() ?? false;
    if (isDrawn) picture.draw(ctx, opening);
    const appeared = performance.now();

    const play = async (): Promise<void> => {
      await picture.load();
      if (!isDrawn && !cancelled) picture.draw(ctx, opening);
      if (opening === 1) return;
      await glideOver(); // the movement has the page to itself
      await picture.rehearse?.();
      const start = picture.rehearse ? Math.max(performance.now(), appeared + PLACE_FIRST_MS) : performance.now();
      for (let reveal = 0; reveal < 1 && !cancelled; ) {
        reveal = Math.min(1, Math.max(0, (await nextFrame()) - start) / REVEAL_MS);
        if (!cancelled) picture.draw(ctx, reveal);
      }
    };
    play().catch((error: unknown) => reportError('drawing the card', error));
    return () => {
      cancelled = true;
    };
  }, [picture]);

  const share = async (): Promise<void> => {
    try {
      const outcome = await shareFile(await renderPicture(picture), shareText, t('clip.brand'));
      analytics.track('share_clicked', { kind: 'card', outcome });
    } catch (error: unknown) {
      reportError('sharing the card', error);
      setFailed(true);
    }
  };

  return (
    <div className="card">
      <canvas ref={canvasRef} className="card__canvas" width={picture.width} height={picture.height} role="img" aria-label={label} />
      <button type="button" className="btn btn--ink" onClick={() => void share()}>
        {t(action)}
      </button>
      {failed ? (
        <p className="card__error" role="alert">
          {t('final.error.card')}
        </p>
      ) : null}
    </div>
  );
}
