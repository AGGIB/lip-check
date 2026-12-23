import { useState } from 'react';
import type { Course } from '../../drills/drills';
import { HOME_ART } from '../art/stageArt';
import { Scene } from '../scene/Scene';
import type { SceneMotion } from '../scene/SceneMotion';
import { Sun } from '../sun/Sun';
import { useArtReady } from '../useArt';
import { SunFace } from './SunFace';
import { SunSays } from './SunSays';
import { useDemo } from './useDemo';

/** Height the little stage was laid out for: see home.css. */
const DESIGN_HEIGHT = 418;
const BANDS = 24;
/** Rays of a voice for the sun that has none: every band swings at a pace of its own. */
const chatter = (): readonly number[] => {
  const t = performance.now() / 1000;
  return Array.from({ length: BANDS }, (_, i) => (0.64 + 0.36 * Math.sin(t * (19 + (i % 5) * 6) + i * 2.4)) * (1 - i / BANDS / 1.4));
};
const silence = (): readonly number[] => [];

/** The game plays itself, with the words of the course. Another course is another stage: give it a key. */
export function HomeStage({ course }: { readonly course: Course }) {
  const dressed = useArtReady(HOME_ART[course]);
  const [late] = useState(!dressed);
  const [motion, setMotion] = useState<SceneMotion | null>(null);
  const { step, speaking, tone, outfits } = useDemo(motion, course);
  const says = speaking ? step.says : null;
  return (
    <div className="home__stage" data-late={late || undefined} aria-hidden="true">
      {dressed ? (
        <Scene
          className="home__scene"
          designHeight={DESIGN_HEIGHT}
          obstacle={step.obstacle}
          sign={step.sign}
          lang={course}
          sound={step.sound}
          outfits={outfits}
          light="day"
          sun={
            <Sun tone={tone} filled={null} spectrum={speaking && tone === 'plain' ? chatter : silence} risen>
              <SunFace mouth={speaking ? step.mouth : null} />
            </Sun>
          }
          onMotion={setMotion}
        >
          <SunSays says={says} tone={tone} />
        </Scene>
      ) : null}
    </div>
  );
}
