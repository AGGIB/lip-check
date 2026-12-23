import { useCallback, useEffect, useState } from 'react';
import { glideOver } from '../app/glide';
import { reportError } from '../app/reportError';
import { AudioLevelMeter } from './audioLevel';
import { CameraDownloadError } from './cameraFiles';
import { faceEngine } from './faceLandmarker';
import { LipTracker } from './lipTracker';

/**
 * `offline`: face tracking did not download, so trying again can help. `broken`: it worked and then stopped, the same.
 * `error`: it does not start on this phone.
 */
export type SessionStatus = 'idle' | 'loading' | 'ready' | 'offline' | 'broken' | 'error';

export interface LipSession {
  readonly status: SessionStatus;
  readonly tracker: LipTracker | null;
  readonly meter: AudioLevelMeter | null;
  readonly video: HTMLVideoElement | null;
  /** Callback ref for the camera <video>; the session starts once both the stream and the element exist. */
  readonly attachVideo: (video: HTMLVideoElement | null) => void;
  /** Starts the session again after a failure, with the same camera. */
  readonly retry: () => void;
}

interface Running {
  readonly tracker: LipTracker;
  readonly meter: AudioLevelMeter | null;
}

const isNetworkFailure = (error: unknown): boolean => error instanceof CameraDownloadError || !navigator.onLine;

function detach(video: HTMLVideoElement): void {
  video.pause();
  video.srcObject = null;
}

/** Wires a camera stream to the face engine: plays the video, waits for the engine, runs the tracker. */
export function useLipSession(stream: MediaStream | null): LipSession {
  const [video, attachVideo] = useState<HTMLVideoElement | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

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
        const engine = await faceEngine.get();
        if (cancelled) return;
        tracker = new LipTracker(video, engine, meter, () => {
          if (cancelled) return;
          if (faceEngine.replaceBroken()) {
            retry();
            return;
          }
          setRunning(null);
          setStatus('broken');
        });
        tracker.start();
        setRunning({ tracker, meter });
        setStatus('ready');
      } catch (error: unknown) {
        if (cancelled) return; // the stream was swapped or the screen closed mid-start
        reportError('camera session', error);
        setStatus(isNetworkFailure(error) ? 'offline' : 'error');
      }
    };
    void boot();

    return () => {
      cancelled = true;
      tracker?.stop();
      meter?.close();
      if (video.isConnected) detach(video);
      else void glideOver().then(() => detach(video)); // gone with its screen, whose last picture is still on show
      setRunning(null);
      setStatus('idle');
    };
  }, [stream, video, attempt, retry]);

  return { status, tracker: running?.tracker ?? null, meter: running?.meter ?? null, video, attachVideo, retry };
}
