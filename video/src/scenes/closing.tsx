import { LipsArt } from '../canvases';
import { ui } from '../copy';
import { easeOutCubic, enter, progress } from '../motion';
import { Brackets, CapHead, Line, shake } from './kit';
import { mistakeWord, type ShotProps } from './shot';

const ART = { w: 1040, h: 780, x: 880, y: 170, mouth: 720 } as const;
const LIPS = { lip: '#FF6A13', cavity: '#241B16', dot: '#FFFAF4', scan: '#FFFAF4' } as const;

/** "Nothing leaves your phone": no pixels of a face, only the shape of the lips the model works with. */
export function Device({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  return (
    <div className="scene scene--night">
      <div className="device__art" style={{ left: ART.x, top: ART.y, transform: `scale(${1 + 0.04 * (t / 2)})` }}>
        <LipsArt footage={footage} seconds={0.9 + t * 0.3} width={ART.w} height={ART.h} size={ART.mouth} dots={enter(t, 0.15, 0.4)} scan={progress(t, 0.25, 1.4)} colors={LIPS} />
      </div>
      <Brackets x={ART.x + 90} y={ART.y + 170} w={ART.w - 180} h={ART.h - 340} lock={enter(t, 0.1, 0.5)} />
      <CapHead t={t} lines={copy.device.head} fine={copy.device.fine} tone="light" fineAt="below" />
    </div>
  );
}

/** The logo hit after the strobe: the name, full frame, on the brand colour. */
export function Logo({ t, lang }: ShotProps) {
  const hit = easeOutCubic(progress(t, 0, 0.32));
  const jolt = shake(t, 0, 26);
  return (
    <div className="scene scene--orange logo">
      <div className="logo__lockup" style={{ transform: `translate(${jolt.x}px, ${jolt.y}px) scale(${1.3 - 0.3 * hit + 0.02 * (t / 2)})` }}>
        <h1 className="logo__name">Lip Check</h1>
        <p className="logo__by" style={{ opacity: enter(t, 0.2, 0.3) }}>
          {ui(lang, 'brand.by')}
        </p>
      </div>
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
