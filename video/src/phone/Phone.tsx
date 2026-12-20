import type { CSSProperties, ReactNode } from 'react';
import './phone.css';

interface PhoneProps {
  /** Centre of the phone in frame pixels. */
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  /** Transform origin for push-ins, as CSS (e.g. "50% 62%"). */
  readonly origin?: string;
  readonly tone?: 'paper' | 'night';
  readonly style?: CSSProperties;
  readonly children: ReactNode;
}

/** A plain phone: 390×844 logical screen (a common phone viewport), the app laid out at its real size. */
export const PHONE = { w: 430, h: 884, screenW: 390, screenH: 844, statusH: 44 } as const;

function StatusBar() {
  return (
    <div className="status" aria-hidden="true">
      <span className="status__time">9:30</span>
      <span className="status__cam" />
      <span className="status__icons">
        <span className="status__signal">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="status__battery">
          <i />
        </span>
      </span>
    </div>
  );
}

export function Phone({ x, y, scale = 1, origin = '50% 50%', tone = 'night', style, children }: PhoneProps) {
  return (
    <div
      className={`phone phone--${tone}`}
      style={{
        left: x - PHONE.w / 2,
        top: y - PHONE.h / 2,
        transform: `scale(${scale})`,
        transformOrigin: origin,
        ...style,
      }}
    >
      <div className="phone__screen">
        <StatusBar />
        <div className="phone__app">{children}</div>
      </div>
    </div>
  );
}
