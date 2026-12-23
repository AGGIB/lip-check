import { CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { clay, paint } from '../engine/clay';
import { brick, melt, ring, type Sdf } from '../engine/sdf';

/** A felt yurt with a woven band: walls that lean a little, a round roof, ropes, a painted door. */
const profile = (y: number): number => {
  if (y < 1.12) return 1.5 + 0.07 * Math.sin((y / 1.12) * Math.PI);
  const k = (y - 1.12) / 0.98;
  return 1.62 - 1.32 * k ** 1.18;
};
const felt: Sdf = (x, y, z) => {
  const side = (Math.sqrt(x * x + z * z) - profile(Math.max(0, Math.min(2.1, y)))) * (y > 1.12 ? 0.62 : 0.95);
  const folds = 0.012 * Math.sin(Math.atan2(z, x) * 22) * (y > 1.15 ? 1 : 0.3);
  return Math.max(side + folds, y - 2.1, -y - 0.1) - 0.02;
};

function band(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256, 128];
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#d8432b';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = '#ffce5a';
  c.fillRect(0, 6, 256, 9);
  c.fillRect(0, 113, 256, 9);
  // Ram's horns: the oldest ornament of the steppe.
  c.strokeStyle = '#fff4dc';
  c.lineWidth = 11;
  c.lineCap = 'round';
  for (const x of [64, 192]) {
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(x, 98);
      c.lineTo(x, 58);
      c.bezierCurveTo(x + side * 4, 26, x + side * 46, 26, x + side * 46, 52);
      c.bezierCurveTo(x + side * 46, 74, x + side * 20, 72, x + side * 24, 54);
      c.stroke();
    }
  }
  c.fillStyle = '#ffce5a';
  for (const x of [0, 128, 256]) {
    c.beginPath();
    c.moveTo(x, 40);
    c.lineTo(x + 13, 64);
    c.lineTo(x, 88);
    c.lineTo(x - 13, 64);
    c.fill();
  }
  const texture = new CanvasTexture(canvas);
  [texture.wrapS, texture.colorSpace, texture.anisotropy] = [RepeatWrapping, SRGBColorSpace, 8];
  texture.repeat.set(9, 1);
  return texture;
}

export function yurt(): Group {
  const group = new Group();
  group.add(clay(felt, [-1.75, -0.12, -1.75], [1.75, 2.2, 1.75], 0.05, paint('#fdf3e2', 0.95, { wrap: 0.25 })));
  const ornament = new Mesh(new CylinderGeometry(1.655, 1.655, 0.36, 96, 1, true), new MeshStandardMaterial({ map: band(), roughness: 0.9, side: DoubleSide }));
  ornament.position.y = 0.98;
  ornament.receiveShadow = true;
  group.add(ornament);
  const rope = paint('#d8432b', 0.8);
  group.add(clay(melt(0.01, ring([0, 0.5, 0], 1.6, 0.03), ring([0, 0.28, 0], 1.58, 0.03), ring([0, 1.52, 0], 1.21, 0.03)), [-1.75, 0.2, -1.75], [1.75, 1.6, 1.75], 0.035, rope));
  group.add(clay(melt(0.03, ring([0, 2.12, 0], 0.32, 0.06), brick([0, 2.14, 0], [0.32, 0.025, 0.03], 0.02), brick([0, 2.14, 0], [0.03, 0.025, 0.32], 0.02)), [-0.45, 2, -0.45], [0.45, 2.25, 0.45], 0.025, paint('#b8562c', 0.7)));
  group.add(clay(brick([0, 0.52, 1.56], [0.4, 0.56, 0.09], 0.04), [-0.5, -0.1, 1.4], [0.5, 1.15, 1.7], 0.03, paint('#c9632f', 0.6)));
  for (const x of [-0.18, 0.18]) group.add(clay(brick([x, 0.5, 1.64], [0.15, 0.46, 0.03], 0.02), [x - 0.2, 0, 1.58], [x + 0.2, 1, 1.7], 0.02, paint('#2f9c95', 0.55)));
  return group;
}
