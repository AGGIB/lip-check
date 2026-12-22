import { useEffect, useRef, useState } from 'react';
import { analytics } from '../../analytics/track';
import { reportError } from '../../app/reportError';
import { useI18n } from '../../i18n/I18n';
import type { ClipContent } from '../../share/drawClip';
import { downloadFile, shareFile } from '../../share/shareActions';
import { renderShareClip } from '../../share/shareClip';

interface ShareClipCardProps {
  readonly content: ClipContent;
  readonly shareText: string;
}

type ClipState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'rendering'; readonly progress: number }
  | { readonly kind: 'ready'; readonly file: File; readonly url: string }
  | { readonly kind: 'error' };

const PROGRESS_STEPS = 20;

/** Renders the 9:16 story on the phone, previews it, then hands it to the share sheet (TikTok, Reels, Telegram…). */
export function ShareClipCard({ content, shareText }: ShareClipCardProps) {
  const { t } = useI18n();
  const [state, setState] = useState<ClipState>({ kind: 'idle' });
  const rendering = useRef<AbortController | null>(null);
  const readyUrl = state.kind === 'ready' ? state.url : null;

  useEffect(() => () => {
    if (readyUrl) URL.revokeObjectURL(readyUrl);
  }, [readyUrl]);

  useEffect(() => () => rendering.current?.abort(), []);

  const make = async (): Promise<void> => {
    const work = new AbortController();
    rendering.current = work;
    setState({ kind: 'rendering', progress: 0 });
    try {
      let shown = 0;
      const file = await renderShareClip(content, work.signal, (share) => {
        const step = Math.floor(share * PROGRESS_STEPS) / PROGRESS_STEPS;
        if (step === shown) return;
        shown = step;
        setState({ kind: 'rendering', progress: step });
      });
      analytics.track('share_clip_created', { type: file.type, kb: Math.round(file.size / 1024) });
      setState({ kind: 'ready', file, url: URL.createObjectURL(file) });
    } catch (error: unknown) {
      if (work.signal.aborted) return; // the report was closed
      reportError('rendering the share clip', error);
      setState({ kind: 'error' });
    }
  };

  const share = async (file: File): Promise<void> => {
    const outcome = await shareFile(file, shareText, t('clip.brand'));
    analytics.track('share_clicked', { kind: 'video', outcome });
  };

  if (state.kind === 'ready') {
    return (
      <div className="clip">
        <video className="clip__preview" src={state.url} autoPlay muted loop playsInline aria-label={t('final.shareReady')} />
        <button type="button" className="btn btn--ink" onClick={() => void share(state.file)}>
          {t('final.shareVideoNow')}
        </button>
        <button type="button" className="btn btn--quiet" onClick={() => downloadFile(state.file)}>
          {t('final.download')}
        </button>
      </div>
    );
  }

  const busy = state.kind === 'rendering';
  return (
    <div className="clip">
      <button type="button" className="btn btn--ghost clip__make" onClick={() => void make()} disabled={busy} aria-busy={busy}>
        {busy ? (
          <span className="clip__fill" style={{ transform: `scaleX(${state.progress})` }} aria-hidden="true" />
        ) : null}
        <span className="clip__label">{t(busy ? 'final.rendering' : 'final.shareVideo')}</span>
      </button>
      {state.kind === 'error' ? (
        <p className="clip__error" role="alert">
          {t('final.error.share')}
        </p>
      ) : null}
    </div>
  );
}
