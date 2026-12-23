import { Color, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3, CanvasTexture, type Object3D } from 'three';
import { Cat, CALM, STAND } from './cat/rig';
import { Studio } from './engine/studio';
import type { Film } from './main';
import { Word } from './props/letters';
import { dropGeometry, sink, water } from './props/sink';
import { Flag, petals, phone, puffs, stars } from './props/things';
import { cone, plaster, umbrella } from './props/vet';
import { whale } from './props/whale';
import { lampsOf, MORNING, skyOf } from './world/sky';

/** Every prop on a shelf, next to the cat for scale: ?scene=shelf&show=small|whale */
export function shelf(canvas: HTMLCanvasElement, query: URLSearchParams): Film {
  const [width, height] = [Number(query.get('w') ?? 1600), Number(query.get('h') ?? 1100)];
  const studio = new Studio(canvas, width, height);
  const scene = new Scene();
  scene.background = new Color('#dfeaf0');
  const [sky, lamps] = [skyOf(MORNING), lampsOf(MORNING)];
  scene.environment = studio.mirror(sky);
  const table = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: '#efe0c4', roughness: 0.95 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  const cat = new Cat({ cell: 0.016, fur: 0.035, layers: 14 });
  cat.pose({ ...STAND, face: CALM });
  scene.add(table, cat.group);
  const put = (thing: Object3D, x: number, y: number, z: number, turn = 0, size = 1): void => {
    thing.position.set(x, y, z);
    thing.rotation.y = turn;
    thing.scale.setScalar(size);
    scene.add(thing);
  };
  const big = query.get('show') === 'whale';
  const camera = new PerspectiveCamera(30, width / height, 0.1, 100);
  if (big) {
    const w = whale();
    w.lids.forEach((lid) => lid.scale.set(1, 0.02, 1));
    put(w.group, 4.6, 0, -1.5, -0.45);
    camera.position.set(1.5, 3.4, 17);
    camera.lookAt(2.2, 1.9, 0);
  } else {
    put(sink(), -1.9, 0, 0.3, 0.35);
    put(cone(), 1.9, 0.06, 0, 0.2);
    put(umbrella().group, 3.3, 0.6, 0.6);
    put(plaster(), -0.95, 0.2, 1.2);
    put(new Mesh(dropGeometry(), water(0.3)), -1.2, 0.2, 1.3);
    const flag = new Flag(['скажи', 'нормально']);
    flag.wave(0.3, 1);
    put(flag.group, 3.4, 0.25, -1.6);
    const glass = document.createElement('canvas');
    [glass.width, glass.height] = [64, 128];
    const c = glass.getContext('2d')!;
    c.fillStyle = '#ffd9a0';
    c.fillRect(0, 0, 64, 128);
    put(phone(new CanvasTexture(glass)), -4.3, 0, -1.4, 0.25);
    const [meant, said] = [new Word('TH', 'S', 'INK'), new Word('TH', 'S', 'INK')];
    meant.place(0);
    meant.after.forEach((l) => (l.mesh.visible = false));
    said.place(1);
    said.before.forEach((l) => (l.mesh.visible = false));
    put(meant.group, -1.7, 2.9, -0.4, 0, 0.8);
    put(said.group, 2.0, 2.9, -0.4, 0, 0.8);
    const [dust, bits, shine] = [puffs(4), petals(6), stars(3)];
    dust.show([{ at: [-3, 0.25, 1.6], size: 0.6 }, { at: [-2.4, 0.2, 1.8], size: 0.4 }]);
    bits.show([0, 1, 2, 3].map((i) => ({ at: [0.9 + 0.2 * i, 0.2, 1.8], size: 1, turn: [i, i * 0.6, 0], color: '#e8322f' })));
    shine.show([{ at: [2.6, 0.5, 1.6], size: 0.6 }, { at: [3.0, 0.3, 1.7], size: 0.4 }]);
    scene.add(dust.mesh, bits.mesh, shine.mesh);
    camera.position.set(0, 2.6, 12.5);
    camera.lookAt(-0.2, 1.6, 0);
  }
  const stage = { center: new Vector3(big ? 3 : 0, 1.5, 0), radius: big ? 9 : 6 };
  return { width, height, duration: 1, draw: (t, samples) => studio.shoot(() => ({ scene, camera, lamps, sky, stage, lens: 0, focus: 10 }), t, 0, samples, { exposure: 1, bloom: 0.05, vignette: 0, saturation: 1.05 }) };
}
