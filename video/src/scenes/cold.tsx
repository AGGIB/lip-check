import { HalftoneFace } from '../canvases';
import { ui } from '../copy';
import { easeOutCubic, enter, hash01, progress } from '../motion';
import { SpeakingPrint } from '../prints';
import { SPEECH_OF } from '../../../src/render/speaking';
import { Halo, Line, shake } from './kit';
import { COLORS, FRAME, heardSoFar, LOOKS, mistakeWord, pushIn, type ShotProps } from './shot';

/** Where the mouth sits in the cold open: upper right, clear of the word in the lower left. */
const MOUTH = { x: 0.7, y: 0.42 } as const;
/** Where in the clip the cold open starts (seconds): the mouth at rest, just before "with". */
const SAY_FROM = 0.72;
export const GLITCH_S = 0.34;
/** The glitch stutters: each jolt holds for two frames of the video. */
export const glitchFrame = (t: number): number => Math.floor(t * 15);

/** Cold open, part one: a real mouth, read as contour lines, and the word it thinks it is saying. */
export function Say({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const seconds = SAY_FROM + t * 0.2;
  const zoom = pushIn(footage, 3.6, SAY_FROM, seconds, 0.006);
  const rings = { voice: [], count: Math.round(9 * enter(t, 0.35, 0.9)), color: COLORS.paper, gap: 0.15, width: 3.4, far: 0.1 };
  return (
    <div className="scene scene--night">
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={seconds} width={FRAME.w} height={FRAME.h} zoom={zoom} mouthX={MOUTH.x} mouthY={MOUTH.y} look={LOOKS.ember} contour={enter(t, 0.2, 0.35)} rings={rings} />
      </div>
      <div className="wash wash--night" />
      <div className="hook">
        <p className="hook__label">
          <Line t={t} at={0.08} duration={0.4}>
            {copy.youSay}
          </Line>
        </p>
        <h1 className="hook__word">
          <Line t={t} at={0.2} duration={0.5}>
            WELL
          </Line>
        </h1>
      </div>
    </div>
  );
}

/** Cold open, part two: the cut glitches, the lip lands on the teeth and the voice gives the V away. */
export function Hear({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const frame = glitchFrame(t);
  const glitching = t < GLITCH_S;
  const letter = glitching && hash01(frame + 11) > 0.5 ? 'W' : 'V';
  const jump = glitching ? (hash01(frame) - 0.5) * 90 : 0;
  const rings = { voice: heardSoFar(session, 0.25 + progress(t, 0, 1.6)), count: 13, color: COLORS.pink, gap: 0.09, swing: 2.4, width: 4.6, far: 0.12 };
  return (
    <div className="scene scene--night" style={{ transform: `translateX(${jump}px)` }}>
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={1.2 + Math.min(t, 2) * 0.03} width={FRAME.w} height={FRAME.h} zoom={2.9} mouthX={MOUTH.x} mouthY={MOUTH.y} look={LOOKS.ember} contour={1} cell={18} rings={rings} />
      </div>
      <div className="wash wash--night" />
      <div className="hook">
        <p className="hook__label">{copy.theyHear}</p>
        <h1 className="hook__word">
          <span className={letter === 'V' ? 'hook__bad' : undefined}>{letter}</span>ELL
        </h1>
      </div>
    </div>
  );
}

const POSTER = { width: FRAME.w, height: FRAME.h, x: FRAME.w / 2, y: 356, half: 214, rings: 25, gap: 0.12, swing: 1.2, look: { line: COLORS.ink, cavity: COLORS.ink, width: 5, far: 0.7 } } as const;

/** The title card: the app's own poster. A mouth says W and its voice runs off the frame, parting around the name. */
export function Title({ t, copy, lang }: ShotProps) {
  const hit = easeOutCubic(progress(t, 0, 0.3));
  const jolt = shake(t, 0, 22);
  return (
    <div className="scene scene--orange title">
      <div className="bleed">
        <SpeakingPrint {...POSTER} rings={Math.max(1, Math.round(POSTER.rings * enter(t, 0, 0.55)))} speech={SPEECH_OF.W} ms={330 + t * 520} />
      </div>
      <Halo>
        <div className="title__lockup" style={{ transform: `translate(${jolt.x}px, ${jolt.y}px) scale(${1.16 - 0.16 * hit})` }}>
          <h1 className="title__name">Lip Check</h1>
          <p className="title__by" style={{ opacity: enter(t, 0.15, 0.3) }}>
            {ui(lang, 'brand.by')}
          </p>
        </div>
        <p className="title__tag" style={{ opacity: enter(t, 0.45, 0.35) }}>
          {copy.tagline}
        </p>
      </Halo>
    </div>
  );
}
