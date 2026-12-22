import { SPEECH_OF } from '../../../src/render/speaking';
import { ui } from '../copy';
import { easeOutCubic, enter, lerp, progress } from '../motion';
import { SpeakingPrint, TrackedPrint } from '../prints';
import { CapHead, Halo, Line, shake } from './kit';
import { COLORS, FRAME, mistakeWord, type ShotProps } from './shot';

const DEVICE = { width: FRAME.w, height: FRAME.h, x: 1386, y: 610, half: 356, rings: 0, inside: 11, look: { line: COLORS.orange, cavity: '#241B16', width: 5 } } as const;

/** "Stays on your phone": no pixels of a face, only the lines the model works with. */
export function Device({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  return (
    <div className="scene scene--night">
      <div className="bleed" style={{ transform: `scale(${1 + 0.05 * (t / 2)})`, transformOrigin: '72% 56%' }}>
        <TrackedPrint {...DEVICE} footage={footage} seconds={lerp(0.8, 1.5, progress(t, 0, 2))} voice={[]} />
      </div>
      <CapHead t={t} lines={copy.device.head} fine={copy.device.fine} tone="light" fineAt="below" />
    </div>
  );
}

const LOGO = { width: FRAME.w, height: FRAME.h, x: FRAME.w / 2, y: 560, half: 290, inside: 1, gap: 0.12, swing: 1.6, look: { line: COLORS.ink, cavity: COLORS.orange, width: 5, near: 0.9, far: 0.5 } } as const;

/** The logo hit after the strobe: the name on the brand colour, the voice bursting out from behind it. */
export function Logo({ t, lang }: ShotProps) {
  const hit = easeOutCubic(progress(t, 0, 0.32));
  const jolt = shake(t, 0, 26);
  return (
    <div className="scene scene--orange logo">
      <div className="bleed">
        <SpeakingPrint {...LOGO} rings={Math.max(1, Math.round(24 * enter(t, 0, 0.7)))} speech={SPEECH_OF.H} ms={700 + t * 500} />
      </div>
      <Halo>
        <div className="logo__lockup" style={{ transform: `translate(${jolt.x}px, ${jolt.y}px) scale(${1.3 - 0.3 * hit + 0.02 * (t / 2)})` }}>
          <h1 className="logo__name">Lip Check</h1>
          <p className="logo__by" style={{ opacity: enter(t, 0.2, 0.3) }}>
            {ui(lang, 'brand.by')}
          </p>
        </div>
      </Halo>
    </div>
  );
}

/** The end card, as quiet as the references': one small line, the call to action, the credit. */
export function End({ t, copy }: ShotProps) {
  return (
    <div className="scene scene--paper end">
      <p className="end__line">
        <Line t={t} at={0.05} duration={0.45}>
          {copy.endLine}
        </Line>
      </p>
      <p className="end__cta" style={{ opacity: enter(t, 0.35, 0.4) }}>
        {copy.endCta}
      </p>
      <p className="end__credit" style={{ opacity: enter(t, 0.5, 0.4) }}>
        {copy.credit}
      </p>
    </div>
  );
}
