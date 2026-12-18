import { useEffect, useState } from 'react';
import { reportError } from '../app/reportError';
import { AudioLevelMeter } from './audioLevel';
import { getFaceLandmarker } from './faceLandmarker';
import { LipTracker } from './lipTracker';

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LipSession {
  readonly status: SessionStatus;
  readonly tracker: LipTracker | null;
  readonly meter: AudioLevelMeter | null;
  readonly video: HTMLVideoElement | null;
  /** Callback ref for the camera <video>; the session starts once both the stream and the element exist. */
  readonly attachVideo: (video: HTMLVideoElement | null) => void;
}

interface Running {
  readonly tracker: LipTracker;
  readonly meter: AudioLevelMeter | null;
}

/** Wires a camera stream to the face landmarker: plays the video, loads the model, runs the tracker. */
export function useLipSession(stream: MediaStream | null): LipSession {
  const [video, attachVideo] = useState<HTMLVideoElement | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');

  useEffect(() => {
    if (!stream || !video) return undefined;
    let cancelled = false;
    let tracker: LipTracker | null = null;
    const meter = AudioLevelMeter.fromStream(stream);
    video.srcObject = stream;
    setStatus('loading');

    const boot = async (): Promise<void> => {
      try {
        await video.play();
        const landmarker = await getFaceLandmarker();
        if (cancelled) return;
        tracker = new LipTracker(video, landmarker, meter);
        tracker.start();
        setRunning({ tracker, meter });
        setStatus('ready');
      } catch (error: unknown) {
        if (cancelled) return; // the stream was swapped or the screen closed mid-start
        reportError('camera session', error);
        setStatus('error');
      }
    };
    void boot();

    return () => {
      cancelled = true;
      tracker?.stop();
      meter?.close();
      video.pause();
      video.srcObject = null;
      setRunning(null);
      setStatus('idle');
    };
  }, [stream, video]);

  return { status, tracker: running?.tracker ?? null, meter: running?.meter ?? null, video, attachVideo };
}
