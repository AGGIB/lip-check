import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraError } from '../app/flowReducer';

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

async function open(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ video: VIDEO, audio: AUDIO });
  } catch (error: unknown) {
    // No microphone (or mic blocked separately): continue with video only, onset then comes from lip motion.
    if (error instanceof DOMException && error.name === 'NotFoundError') {
      return navigator.mediaDevices.getUserMedia({ video: VIDEO });
    }
    throw error;
  }
}

export function useCamera(): CameraState {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const streamRef = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
  }, []);

  const start = useCallback(async (): Promise<CameraStatus> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unavailable');
      return 'unavailable';
    }
    setStatus('asking');
    try {
      const next = await open();
      streamRef.current = next;
      setStream(next);
      setStatus('ready');
      return 'ready';
    } catch (error: unknown) {
      const failure = classify(error);
      setStatus(failure);
      return failure;
    }
  }, []);

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  return { stream, status, start, stop };
}
