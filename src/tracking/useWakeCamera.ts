import { useEffect } from 'react';
import type { LipSession } from './useLipSession';

/**
 * iOS takes the camera and the microphone from a page when the phone is locked, a call comes in or another app opens.
 * When the learner is back this wakes them up, or lets the camera go if it is gone for good: the flow then opens it again.
 */
export function useWakeCamera(stream: MediaStream | null, stop: () => void, { video, meter }: Pick<LipSession, 'video' | 'meter'>): void {
  useEffect(() => {
    if (!stream) return undefined;
    const tracks = stream.getTracks();
    const wake = (): void => {
      if (document.visibilityState !== 'visible') return;
      if (tracks.some((track) => track.readyState === 'ended')) {
        stop();
        return;
      }
      video?.play().catch(() => undefined); // it was playing already, or the screen is closing
      void meter?.resume();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    tracks.forEach((track) => track.addEventListener('ended', wake));
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('pageshow', wake);
      tracks.forEach((track) => track.removeEventListener('ended', wake));
    };
  }, [stream, stop, video, meter]);
}
