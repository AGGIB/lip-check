import type { CSSProperties } from 'react';
import { CorrectionWord } from '../../../src/components/CorrectionWord';
import { LockIcon } from '../../../src/components/icons';
import type { Copy } from '../copy';
import { easeOutBack, easeOutCubic, enter, progress } from '../motion';
import { Line, shake } from './kit';

interface PrivacyProps {
  readonly t: number;
  readonly copy: Copy;
}

/** The trust line, said plainly: the camera never leaves the phone. */
export function Privacy({ t, copy }: PrivacyProps) {
  const lock = easeOutBack(progress(t, 0, 0.5));
  return (
    <div className="scene scene--night privacy" style={{ transform: `scale(${1 + 0.035 * (t / 4)})` }}>
      <span className="privacy__lock" style={{ transform: `scale(${lock})`, opacity: Math.min(1, lock) }}>
        <LockIcon size={132} />
      </span>
      <div className="privacy__lines display">
        {copy.privacy.map((line, i) => (
          <Line key={line} t={t} at={0.25 + i * 0.5}>
            {line}
          </Line>
        ))}
      </div>
    </div>
  );
}

interface EndProps {
  readonly t: number;
  readonly copy: Copy;
  readonly by: string;
}

/** VELL gets its W back: the correction mark closes the loop the hook opened. */
export function End({ t, copy, by }: EndProps) {
  const hit = easeOutCubic(progress(t, 0, 0.3));
  const jolt = shake(t, 0, 18);
  const mark = {
    '--strike': 1 - easeOutCubic(progress(t, 0.3, 0.35)),
    '--fix': easeOutBack(progress(t, 0.65, 0.45)),
  } as CSSProperties;
  return (
    <div className="scene scene--orange end" style={{ transform: `scale(${1 + 0.025 * Math.min(1, t / 7.5)})` }}>
      <div style={{ ...mark, transform: `translate(${jolt.x}px, ${jolt.y}px) scale(${1.12 - 0.12 * hit})` }}>
        <CorrectionWord wrong="V" fix="W" rest="ELL" tone="inverse" size="hero" label="VELL → WELL" />
      </div>
      <div className="end__lockup" style={{ opacity: enter(t, 1.2, 0.4) }}>
        <span className="display end__name">Lip Check</span>
        <span className="end__by">{by}</span>
      </div>
      <p className="end__title">
        <Line t={t} at={1.5}>
          {copy.endTitle}
        </Line>
      </p>
      <p className="end__cta" style={{ opacity: enter(t, 1.95, 0.35), transform: `scale(${0.85 + 0.15 * easeOutBack(progress(t, 1.95, 0.45))})` }}>
        {copy.endCta}
      </p>
      <p className="end__credit" style={{ opacity: enter(t, 2.5, 0.5) }}>
        {copy.credit}
      </p>
    </div>
  );
}
