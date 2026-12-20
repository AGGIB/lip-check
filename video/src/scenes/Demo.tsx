import type { Copy } from '../copy';
import { easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo, enter, lerp, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { WordStage, type StageState } from '../phone/screens';
import type { SessionWord } from '../session';
import { Stack } from './kit';

/** Scene-local beats of the demo (seconds). */
const BEATS = {
  captions: [0.3, 2.0, 4.2],
  tap: 1.0,
  recordFrom: 1.05,
  recordTo: 3.3,
  /** The footage window shown while recording: "…with v…", where the lower lip meets the teeth. */
  footage: { from: 1.25, to: 3.1, clipFrom: 0.85, clipTo: 1.75 },
  sheet: 3.4,
  strike: 4.0,
  fix: 4.35,
  pushFrom: 4.6,
  pushTo: 8.0,
} as const;

function stageAt(t: number): StageState {
  const f = BEATS.footage;
  const footageAt = t < f.from ? 0.2 + 0.06 * t : lerp(f.clipFrom, f.clipTo, progress(t, f.from, f.to - f.from));
  const recording = t >= BEATS.recordFrom && t < BEATS.recordTo;
  const tapping = t >= BEATS.tap && t < BEATS.tap + 0.45;
  return {
    footageAt,
    recording,
    recordingFor: Math.max(0, t - BEATS.recordFrom),
    tap: tapping ? progress(t, BEATS.tap, 0.45) : null,
    sheet: easeOutExpo(progress(t, BEATS.sheet, 0.55)),
    strike: easeOutCubic(progress(t, BEATS.strike, 0.36)),
    fix: easeOutBack(progress(t, BEATS.fix, 0.42)),
  };
}

interface DemoProps {
  readonly t: number;
  readonly copy: Copy;
  readonly word: SessionWord;
}

/** The product, as it is: say WELL, the lips give away a V, the verdict shows where and how to fix it. */
export function Demo({ t, copy, word }: DemoProps) {
  const arrive = enter(t, 0, 0.7);
  const push = easeInOutCubic(progress(t, BEATS.pushFrom, BEATS.pushTo - BEATS.pushFrom));
  return (
    <div className="scene scene--paper">
      <Stack t={t} at={BEATS.captions} lines={copy.demo} className="captions" />
      <Phone x={1290} y={540 + (1 - arrive) * 90} scale={1 + 0.17 * push} origin="50% 64%" style={{ opacity: arrive }}>
        <WordStage word={word} state={stageAt(t)} />
      </Phone>
    </div>
  );
}
