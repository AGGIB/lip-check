import { HalftoneFace } from '../canvases';
import { ui } from '../copy';
import { easeOutCubic, enter, hash01, progress } from '../motion';
import { Brackets, Line, shake } from './kit';
import { FRAME, LOOKS, mistakeWord, pushIn, type ShotProps } from './shot';

/** Where the mouth sits in the cold open: upper right, clear of the word in the lower left. */
const MOUTH = { x: 0.72, y: 0.4 } as const;
/** Where in the clip the cold open starts (seconds): the mouth at rest, just before "with". */
const SAY_FROM = 0.72;
export const GLITCH_S = 0.34;
/** The glitch stutters: each jolt holds for two frames of the video. */
export const glitchFrame = (t: number): number => Math.floor(t * 15);
/** The tracking corners around the title lockup (frame pixels); video.css centres the lockup in the same box. */
const TITLE_BOX = { x: 220, y: 286, w: 1480, h: 380 } as const;

function mouthBox(zoom: number): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const mouth = FRAME.w / zoom;
  const w = mouth * 1.22;
  const h = mouth * 0.62;
  return { x: FRAME.w * MOUTH.x - w / 2, y: FRAME.h * MOUTH.y - h / 2, w, h };
}

/** Cold open, part one: a real mouth, tracked, and the word it thinks it is saying. */
export function Say({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const seconds = SAY_FROM + t * 0.2;
  const zoom = pushIn(footage, 3.4, SAY_FROM, seconds, 0.006);
  return (
    <div className="scene scene--night">
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={seconds} width={FRAME.w} height={FRAME.h} zoom={zoom} mouthX={MOUTH.x} mouthY={MOUTH.y} look={LOOKS.ember} contour={enter(t, 0.3, 0.3)} />
      </div>
      <div className="wash wash--night" />
      <Brackets {...mouthBox(zoom)} lock={enter(t, 0.25, 0.5)} label={copy.live} />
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

/** Cold open, part two: the cut glitches and the lips give the real sound away. */
export function Hear({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const frame = glitchFrame(t);
  const glitching = t < GLITCH_S;
  const letter = glitching && hash01(frame + 11) > 0.5 ? 'W' : 'V';
  const jump = glitching ? (hash01(frame) - 0.5) * 90 : 0;
  const zoom = 2.6;
  return (
    <div className="scene scene--night" style={{ transform: `translateX(${jump}px)` }}>
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={1.2 + Math.min(t, 2) * 0.03} width={FRAME.w} height={FRAME.h} zoom={zoom} mouthX={MOUTH.x} mouthY={MOUTH.y} look={LOOKS.ember} contour={1} cell={18} />
      </div>
      <div className="wash wash--night" />
      <Brackets {...mouthBox(zoom)} lock={enter(t, GLITCH_S, 0.4)} color="#FF4F86" label={copy.lipOnTeeth} />
      <div className="hook">
        <p className="hook__label">{copy.theyHear}</p>
        <h1 className="hook__word">
          <span className={letter === 'V' ? 'hook__bad' : undefined}>{letter}</span>ELL
        </h1>
      </div>
    </div>
  );
}

/** The title card: the name lands on the beat with the product's own tracking corners around it. */
export function Title({ t, copy, lang }: ShotProps) {
  const hit = easeOutCubic(progress(t, 0, 0.3));
  const jolt = shake(t, 0, 22);
  return (
    <div className="scene scene--paper title">
      <div className="title__lockup" style={{ transform: `translate(${jolt.x}px, ${jolt.y}px)` }}>
        <h1 className="title__name" style={{ transform: `scale(${1.22 - 0.22 * hit})` }}>
          Lip Check
        </h1>
        <p className="title__by" style={{ opacity: enter(t, 0.15, 0.3) }}>
          {ui(lang, 'brand.by')}
        </p>
        <p className="title__tag">
          <Line t={t} at={0.45} duration={0.45}>
            {copy.tagline}
          </Line>
        </p>
      </div>
      <Brackets x={TITLE_BOX.x} y={TITLE_BOX.y} w={TITLE_BOX.w} h={TITLE_BOX.h} lock={enter(t, 0.1, 0.55)} color="#FF6A13" />
    </div>
  );
}
