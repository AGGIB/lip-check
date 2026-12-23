import { useEffect, useRef, useState } from 'react';
import { analytics } from '../../analytics/track';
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

/** The card itself: plays once when it appears, then sits still. Sharing sends the same picture as a PNG. */
export function ShareCard({ picture, shareText, label, action = 'final.share' }: ShareCardProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return undefined;
    let [handle, cancelled] = [0, false];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start = 0;
    const loop = (): void => {
      const reveal = still ? 1 : Math.min(1, (performance.now() - start) / REVEAL_MS);
      picture.draw(ctx, reveal);
      if (reveal < 1) handle = requestAnimationFrame(loop);
    };
    const boot = async (): Promise<void> => {
      await picture.load();
      start = performance.now();
      if (!cancelled) loop();
    };
    boot().catch((error: unknown) => reportError('drawing the card', error));
    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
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
