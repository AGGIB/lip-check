import { PerspectiveCamera, Vector3 } from 'three';
import { Cat, CALM, STAND } from './cat/rig';
import { Studio } from './engine/studio';
import type { Film } from './main';
import { World } from './world/world';
import { GOLDEN, lampsOf, MORNING, skyOf } from './world/sky';

/** The world with the cat in it, to judge light and colour: ?scene=look&eye=0,1.4,9&at=0,1.5,0&lens=28&day=golden */
export function look(canvas: HTMLCanvasElement, query: URLSearchParams): Film {
  const [width, height] = [Number(query.get('w') ?? 1080), Number(query.get('h') ?? 1920)];
  const numbers = (key: string, other: string): readonly number[] => (query.get(key) ?? other).split(',').map(Number);
  const studio = new Studio(canvas, width, height);
  const world = new World();
  const cat = new Cat({ cell: 0.014, fur: Number(query.get('fur') ?? 0.035), layers: Number(query.get('layers') ?? 18) });
  world.scene.add(cat.group);
  const weather = query.get('day') === 'golden' ? GOLDEN : MORNING;
  const [sky, lamps] = [skyOf(weather), lampsOf(weather)];
  world.scene.environment = studio.mirror(sky);
  world.scene.environmentIntensity = 0.8;
  const camera = new PerspectiveCamera(Number(query.get('lens') ?? 30), width / height, 0.1, 900);
  const [eye, at] = [new Vector3(...numbers('eye', '0,1.5,9.4')), new Vector3(...numbers('at', '0,1.55,0'))];
  camera.position.copy(eye);
  camera.lookAt(at);
  const stage = { center: new Vector3(0, 1, 0), radius: Number(query.get('stage') ?? 6) };
  return {
    width,
    height,
    duration: 1,
    draw: (t, samples) =>
      studio.shoot(
        (now) => {
          world.show(weather, now);
          cat.pose({ ...STAND, face: CALM });
          cat.group.updateMatrixWorld(true);
          return { scene: world.scene, camera, lamps, sky, stage, lens: 0.022, focus: eye.distanceTo(at) };
        },
        t,
        0.016,
        samples,
        { exposure: 1, bloom: 0.05, vignette: 0.12, saturation: 1.06 },
      ),
  };
}
