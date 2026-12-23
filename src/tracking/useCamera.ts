import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraError } from '../app/flowReducer';
import { glideOver } from '../app/glide';
import { cameraHasOpened } from './cameraAlreadyAllowed';
import { cameraSupport } from './cameraSupport';

export type CameraStatus = 'idle' | 'asking' | 'ready' | CameraError;

interface CameraState {
  readonly stream: MediaStream | null;
  readonly status: CameraStatus;
  readonly start: () => Promise<CameraStatus>;
  readonly stop: () => void;
}

const VIDEO: MediaTrackConstraints = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } };
// Raw-ish levels: we only need loudness for onset detection, and AGC would flatten it.
const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: false, autoGainControl: false };

function classify(error: unknown): CameraError {
  const name = error instanceof DOMException ? error.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable';
}

const release = (stream: MediaStream | null): void => stream?.getTracks().forEach((track) => track.stop());

/**
 * Camera and microphone, or the camera alone when there is no microphone or it is blocked: the lips then decide what
 * they can. When the camera itself is blocked the second request fails the same way, without another question.
 */
async function open(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: VIDEO, audio: AUDIO });
  } catch {
    return navigator.mediaDevices.getUserMedia({ video: VIDEO });
  }
}

export function useCamera(): CameraState {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const streamRef = useRef<MediaStream | null>(null);
  /** Counts starts and stops: a camera that opens after the learner has left belongs to an old visit. */
  const visit = useRef(0);

  const stop = useCallback(() => {
    visit.current += 1;
    release(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
  }, []);

  const start = useCallback(async (): Promise<CameraStatus> => {
    const missing = cameraSupport();
    if (missing) {
      setStatus(missing);
      return missing;
    }
    setStatus('asking');
    visit.current += 1;
    const asked = visit.current;
    try {
      const next = await open();
      cameraHasOpened();
      if (asked !== visit.current) {
        release(next);
        return 'idle';
      }
      streamRef.current = next;
      setStream(next);
      setStatus('ready');
      return 'ready';
    } catch (error: unknown) {
      const failure = classify(error);
      if (asked !== visit.current) return 'idle';
      setStatus(failure);
      return failure;
    }
  }, []);

  useEffect(
    () => () => {
      const last = streamRef.current;
      visit.current += 1;
      streamRef.current = null;
      void glideOver().then(() => release(last)); // a camera that goes out turns its picture black, and that is still on show
    },
    [],
  );

  return { stream, status, start, stop };
}
