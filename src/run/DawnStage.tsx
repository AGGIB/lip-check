import { useEffect, useState } from 'react';
import { Scene } from './scene/Scene';
import type { SceneMotion } from './scene/SceneMotion';

/** Height the picture was laid out for: see run.css. */
const DESIGN_HEIGHT = 250;

/** Before the camera is on there is no sun, so the cat sleeps. */
export function DawnStage() {
  const [motion, setMotion] = useState<SceneMotion | null>(null);
  useEffect(() => motion?.pose('sleep'), [motion]);
  return (
    <div className="dawn" aria-hidden="true">
      <Scene className="dawn__scene" designHeight={DESIGN_HEIGHT} obstacle="sink" sign="" sound="" outfits={[]} light="dawn" sun={null} onMotion={setMotion} />
    </div>
  );
}
