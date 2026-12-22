import type { ReactNode } from 'react';
import { SoundIcon } from './icons';

interface PlayButtonProps {
  readonly onPlay: () => void;
  readonly children: ReactNode;
  readonly disabled?: boolean;
}

/** Plays a sound: the native voice or the learner's own take. */
export function PlayButton({ onPlay, children, disabled = false }: PlayButtonProps) {
  return (
    <button type="button" className="btn play" onClick={onPlay} disabled={disabled}>
      <SoundIcon size={20} />
      {children}
    </button>
  );
}
