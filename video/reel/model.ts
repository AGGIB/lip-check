import { Color, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three';
import { Cat, CALM, deg, STAND, type Pose } from './cat/rig';
import { Studio, type Lamp, type Sky } from './engine/studio';
import type { Film } from './main';
import { FACES as PLAYED } from './story/poses';

const white = new Color('#ffffff');
/** Soft white room, to judge the model and nothing else. */
const ROOM: Sky = { power: 0.52, light: (d, into) => into.copy(white).multiplyScalar(d.y > 0 ? 0.75 + 0.5 * d.y : 0.35) };
const LAMPS: readonly Lamp[] = [
  { from: new Vector3(-0.7, 1, 0.9), size: 0.22, color: new Color('#fff1dc'), power: 1.9, share: 3 },
  { from: new Vector3(0.9, 0.7, -0.9), size: 0.12, color: new Color('#ffe0b0'), power: 2.4, share: 2 },
];

const VIEWS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  // turn, height, distance, look-at height
  front: [0, 1.25, 6.4, 1.1],
  half: [-0.6, 1.3, 6.4, 1.1],
  side: [-1.57, 1.25, 6.4, 1.1],
  back: [2.6, 1.6, 6.4, 1.1],
  // Straight on from all four sides, as image-to-3D tools want them.
  sheet0: [0, 1.12, 6.4, 1.12],
  sheet1: [Math.PI / 2, 1.12, 6.4, 1.12],
  sheet2: [Math.PI, 1.12, 6.4, 1.12],
  sheet3: [-Math.PI / 2, 1.12, 6.4, 1.12],
  face: [0, 1.5, 3.0, 1.52],
  top: [-0.5, 3.6, 5.4, 1.0],
};

const FACES: Readonly<Record<string, Pose['face']>> = {
  calm: CALM,
  dead: { ...CALM, lids: [0.52, 0.52], smile: 0, straight: 1, brows: [-0.03, 0, -0.03, 0] },
  fear: { ...CALM, wide: 1.22, iris: 0.62, brows: [0.05, 0.35, 0.05, 0.35], smile: 0, jaw: [0.075, 0.07, 0.2, 0], look: [0, 0.03] },
  th: { ...CALM, lids: [0.9, 0.9], jaw: [0.085, 0.038, 0.5, 0], inside: [1, 1, 0, 1], smile: 0 },
  shut: { ...CALM, lids: [0, 0] },
  ...PLAYED,
};

/** Arms away from the body, for a rig. */
const SPREAD: Pose = { ...STAND, bones: { ...STAND.bones, armL: deg(0, 0, -30), armR: deg(0, 0, 30), foreL: deg(0), foreR: deg(0) } };

/** The cat on a white table: ?view=front|half|side|back|face|top|sheet0…3&face=calm|dead|fear|th|shut or any face of story/poses.ts, &spread=1 with his arms away from the body */
export function modelSheet(canvas: HTMLCanvasElement, query: URLSearchParams): Film {
  const [width, height] = [Number(query.get('w') ?? 900), Number(query.get('h') ?? 1100)];
  const studio = new Studio(canvas, width, height);
  const cat = new Cat({ cell: Number(query.get('cell') ?? 0.014), fur: Number(query.get('fur') ?? 0.035), layers: Number(query.get('layers') ?? 18) });
  const scene = new Scene();
  scene.background = new Color('#f3efe8');
  scene.environment = studio.mirror(ROOM);
  scene.environmentIntensity = 0.8;
  const table = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ color: '#efe9df', roughness: 0.9 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table, cat.group);

  const [turn, up, far, at] = VIEWS[query.get('view') ?? 'front']!;
  const camera = new PerspectiveCamera(26, width / height, 0.1, 100);
  camera.position.set(Math.sin(-turn) * far, up, Math.cos(turn) * far);
  camera.lookAt(0, at, 0);
  cat.pose({ ...(query.has('spread') ? SPREAD : STAND), face: FACES[query.get('face') ?? 'calm']! });
  cat.group.updateMatrixWorld(true);
  const stage = { center: new Vector3(0, 1, 0), radius: 2.6 };
  return {
    width,
    height,
    duration: 1,
    draw: (t, samples) => studio.shoot(() => ({ scene, camera, lamps: LAMPS, sky: ROOM, stage, lens: 0, focus: far }), t, 0, samples, { exposure: 1, bloom: 0.02, vignette: 0, saturation: 1.05 }),
  };
}
