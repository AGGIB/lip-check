import type { CSSProperties, ReactNode } from 'react';
import { enter, hash01 } from '../motion';

interface LineProps {
  /** Scene-local time and the moment the line starts rising (seconds). */
  readonly t: number;
  readonly at: number;
  readonly duration?: number;
  /** 0..1: fades the line back once newer lines take over. */
  readonly dim?: number;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A line of type that rises out of its baseline: the video's single entrance, used for every caption. */
export function Line({ t, at, duration = 0.6, dim = 0, className, children }: LineProps) {
  const p = enter(t, at, duration);
  const style: CSSProperties = { transform: `translateY(${(1 - p) * 105}%)`, opacity: 1 - dim * 0.72 };
  return (
    <span className={`line ${className ?? ''}`}>
      <span className="line__inner" style={style}>
        {children}
      </span>
    </span>
  );
}

/** Lines that appear one after another; earlier lines dim when a later one is on screen. */
export function Stack({ t, at, lines, className }: { readonly t: number; readonly at: readonly number[]; readonly lines: readonly string[]; readonly className?: string }) {
  return (
    <div className={className}>
      {lines.map((text, i) => {
        const next = at[i + 1];
        const dim = next === undefined ? 0 : enter(t, next, 0.4);
        return (
          <p key={text} className="display">
            <Line t={t} at={at[i] ?? 0} dim={dim}>
              {text}
            </Line>
          </p>
        );
      })}
    </div>
  );
}

/** A decaying, frame-locked shake for impacts (pixels). */
export function shake(t: number, at: number, amplitude: number, decay = 9): { readonly x: number; readonly y: number } {
  const since = t - at;
  if (since < 0) return { x: 0, y: 0 };
  const frame = Math.floor(since * 30);
  const k = amplitude * Math.exp(-since * decay);
  return { x: (hash01(frame) - 0.5) * 2 * k, y: (hash01(frame + 99) - 0.5) * 2 * k };
}
