import { memo, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLatest } from '../../app/useLatest';
import { picture } from '../art/worn';
import type { Course } from '../../drills/drills';
import type { ObstacleId } from '../runWords';
import { Cat } from './Cat';
import { SceneMotion } from './SceneMotion';
import './scene.css';
import './cat.css';

const DESIGN_WIDTH = 390;
/** On a big screen the drawings grow only this much. */
const MAX_SCALE = 1.3;
/** One period of the painted world: a stage that shows more of it at once would see where it ends. */
const WORLD_WIDTH = 760;
const OBSTACLE_SCALE = 0.66;
/** The obstacles were drawn standing on this line. */
const GROUND = 200;
/** Signs with more letters than that are written smaller: V-V-VOLCÁN has ten. */
const LONG_SIGN = 7;

interface SceneProps {
  /** Height the layout was drawn for: a shorter stage shrinks everything in proportion. */
  readonly designHeight: number;
  readonly obstacle: ObstacleId;
  /** The word on the obstacle, and its language. */
  readonly sign: string;
  readonly lang?: Course;
  /** Letters in the light he jumps for: the sound to catch. */
  readonly sound: string;
  readonly outfits: readonly ObstacleId[];
  /** `dawn` until the learner's face has risen as the sun. */
  readonly light: 'dawn' | 'day';
  readonly sun: ReactNode;
  readonly className?: string;
  readonly onMotion: (motion: SceneMotion | null) => void;
  readonly children?: ReactNode;
}

/** From the back to the front. SceneMotion moves them, each at its own speed. */
const STRIPS = ['mountains', 'hills', 'meadow', 'road'] as const;

interface ObstacleProps {
  readonly id: ObstacleId;
  readonly sign: string;
  readonly lang: Course;
  readonly sound: string;
}

const Obstacle = memo(function Obstacle({ id, sign, lang, sound }: ObstacleProps) {
  const { file, x, y, w, h } = picture(id, OBSTACLE_SCALE);
  const middle = 100 * OBSTACLE_SCALE;
  const top = GROUND * OBSTACLE_SCALE - y;
  return (
    <div className="obstacle" data-part="obstacle">
      <div className="obstacle__body" data-part="obstacle-body">
        <img src={file} style={{ width: w, height: h, left: Math.max(x - middle, -w / 2), bottom: top - h }} alt="" draggable={false} />
      </div>
      <span className="obstacle__sign" lang={lang} data-size={sign.length > LONG_SIGN ? 'long' : undefined} data-part="sign" style={{ bottom: top + 5 }}>
        {sign}
      </span>
      <span className="obstacle__light" data-part="light" aria-hidden="true">
        <i>{sound}</i>
      </span>
    </div>
  );
});

/** The world of the run: sky, the learner's face as the sun, mountains, the road, the cat and what stands in his way. */
export function Scene({ designHeight, obstacle, sign, lang = 'en', sound, outfits, light, sun, className = '', onMotion, children }: SceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const onMotionRef = useLatest(onMotion);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const motion = new SceneMotion(root);
    const fit = (): void => {
      const { clientWidth: width, clientHeight: height } = root;
      if (width === 0) return;
      const k = Math.max(width / WORLD_WIDTH, Math.min(MAX_SCALE, width / DESIGN_WIDTH, height / designHeight));
      root.style.setProperty('--k', k.toFixed(4));
      root.style.setProperty('--view', `${Math.ceil(width / k)}px`);
      motion.fit(width / k);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(root);
    onMotionRef.current(motion);
    return () => {
      observer.disconnect();
      onMotionRef.current(null);
      motion.destroy();
    };
  }, [designHeight, onMotionRef]);

  return (
    <div ref={rootRef} className={`scene ${className}`} data-light={light} data-pose="idle" data-mood="open">
      <div className="scene__camera" data-part="camera">
        <div className="scene__sky" />
        <div className="strip strip--clouds" />
        {sun}
        <div className="scene__world">
          {STRIPS.map((name) => (
            <div key={name} className={`strip strip--${name}`} data-strip={name} />
          ))}
        </div>
        {children}
        <div className="scene__world scene__world--actors">
          <Obstacle id={obstacle} sign={sign} lang={lang} sound={sound} />
          <Cat outfits={outfits} />
          <img className="scene__cloud" data-part="cloud" src="/run/bang.webp" alt="" draggable={false} />
          <div className="scene__bits" data-part="bits" />
        </div>
      </div>
    </div>
  );
}
