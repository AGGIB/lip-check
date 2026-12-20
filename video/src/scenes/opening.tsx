import { ACCENTS } from '../../timeline';
import { LipsArt } from '../canvases';
import type { Copy } from '../copy';
import type { Footage } from '../footage';
import { easeInOutCubic, easeOutCubic, enter, hash01, progress } from '../motion';
import { Line, shake } from './kit';

const GLITCH_S = 0.34;

interface HookProps {
  readonly t: number;
  readonly copy: Copy;
}

/** "You say WELL" → glitch → "They hear VELL". The accent problem in one word. */
export function Hook({ t, copy }: HookProps) {
  const frame = Math.floor(t * 30);
  const glitching = t >= ACCENTS.glitch && t < ACCENTS.glitch + GLITCH_S;
  const heard = t >= ACCENTS.glitch;
  const flicker = glitching && hash01(frame + 11) > 0.5;
  const letter = glitching ? (flicker ? 'W' : 'V') : heard ? 'V' : 'W';
  const appear = enter(t, 0, 0.8);
  const scale = (1.14 - 0.14 * appear) * (1 + 0.045 * (t / 4));
  const split = glitching ? 8 + hash01(frame + 3) * 22 : 0;
  const jump = glitching ? (hash01(frame) - 0.5) * 70 : 0;
  const word = (
    <>
      <span className={`hook__sound ${letter === 'V' ? 'hook__sound--bad' : ''}`}>{letter}</span>ELL
    </>
  );
  return (
    <div className="scene scene--paper hook">
      <div className="hook__stack" style={{ transform: `translateX(${jump}px) scale(${scale})`, opacity: appear }}>
        <p className="hook__label">
          <Line t={t} at={heard ? ACCENTS.glitch + 0.06 : 0.15} duration={0.5}>
            {heard ? copy.theyHear : copy.youSay}
          </Line>
        </p>
        <h1
          className="hook__word"
          style={{ textShadow: split ? `${split}px 0 rgba(214, 31, 87, 0.8), ${-split}px 0 rgba(255, 106, 19, 0.8)` : 'none' }}
        >
          {word}
        </h1>
        {glitching
          ? [0, 1].map((slice) => {
              const top = hash01(frame * 3 + slice) * 70;
              const height = 6 + hash01(frame * 5 + slice) * 18;
              const dx = (hash01(frame * 7 + slice) - 0.5) * 160;
              return (
                <h1
                  key={slice}
                  className="hook__word"
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    inset: 'auto 0 0',
                    clipPath: `inset(${top}% 0 ${Math.max(0, 100 - top - height)}% 0)`,
                    transform: `translateX(${dx}px)`,
                    background: 'var(--paper)',
                  }}
                >
                  {word}
                </h1>
              );
            })
          : null}
      </div>
    </div>
  );
}

const LIPS_COLORS = { lip: '#FF6A13', cavity: '#0B0806', dot: '#FFFAF4', scan: '#FFFAF4' } as const;

interface LipsProps {
  readonly t: number;
  readonly copy: Copy;
  readonly footage: Footage;
}

/** Real lips, as vector shapes: "Your accent lives on your lips." */
export function Lips({ t, copy, footage }: LipsProps) {
  const dots = enter(t, 2.0, 0.5);
  const scan = progress(t, 2.2, 1.5);
  const drift = 1 + 0.06 * easeInOutCubic(t / 4);
  return (
    <div className="scene scene--night">
      <div className="lips__copy">
        {copy.accent.map((line, i) => (
          <p key={line} className="display">
            <Line t={t} at={i * 0.5}>
              {line}
            </Line>
          </p>
        ))}
      </div>
      <div className="lips__art" style={{ transform: `scale(${drift})`, opacity: enter(t, 0, 0.5) }}>
        <LipsArt footage={footage} seconds={0.85 + t * 0.42} width={1100} height={820} size={640} dots={dots} scan={scan} colors={LIPS_COLORS} />
      </div>
      <p className="lips__caption" style={{ opacity: enter(t, 2.2, 0.4) }}>
        <span className="lips__dot" style={{ opacity: Math.floor(t * 4) % 2 === 0 ? 1 : 0.35 }} />
        {copy.reading}
      </p>
    </div>
  );
}

interface RevealProps {
  readonly t: number;
  readonly copy: Copy;
  readonly by: string;
}

/** The name lands on the beat, then a paper stroke wipes into the demo. */
export function Reveal({ t, copy, by }: RevealProps) {
  const hit = easeOutCubic(progress(t, 0, 0.32));
  const jolt = shake(t, 0, 26);
  const wipe = easeInOutCubic(progress(t, 3.5, 0.5));
  return (
    <div className="scene scene--orange reveal">
      <div className="reveal__lockup" style={{ transform: `translate(${jolt.x}px, ${jolt.y}px) scale(${1 + 0.04 * (t / 4)})` }}>
        <h1 className="display reveal__name" style={{ transform: `scale(${1.3 - 0.3 * hit})` }}>
          Lip Check
        </h1>
        <p className="reveal__by" style={{ opacity: enter(t, 0.12, 0.3) }}>
          {by}
        </p>
        <p className="reveal__tagline">
          <Line t={t} at={1.0}>
            {copy.tagline}
          </Line>
        </p>
      </div>
      <div className="wipe" style={{ transform: `translateX(${-3300 + 3300 * wipe}px) skewX(-14deg)`, left: -600 }} />
    </div>
  );
}
