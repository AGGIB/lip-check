import type { Point } from '../lips/types';

type Pen = OffscreenCanvasRenderingContext2D;

/** Width and height of the picture. The face is drawn in these pixels. */
const SIZE = 256;
/** Where its lips meet, in shares of the picture like everything MediaPipe finds. */
export const MOUTH: Point = { x: 128 / SIZE, y: 170 / SIZE };
/** MediaPipe's point in the middle between the lips. */
const LIPS = 13;
const NEAR = 0.06;

function oval(pen: Pen, color: string, x: number, y: number, width: number, height: number): void {
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(x, y, width / 2, height / 2, 0, 0, Math.PI * 2);
  pen.fill();
}

/** A bow from one point to the other, pulled towards the third. */
function bow(pen: Pen, color: string, width: number, from: Point, pull: Point, to: Point): void {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(from.x, from.y);
  pen.quadraticCurveTo(pull.x, pull.y, to.x, to.y);
  pen.stroke();
}

function drawEye(pen: Pen, x: number): void {
  oval(pen, '#fff', x, 118, 20, 11);
  oval(pen, '#4a2f1e', x, 118, 10, 10.4);
  oval(pen, '#000', x, 118, 4.8, 4.8);
  bow(pen, '#3a2417', 2, { x: x - 10, y: 118 }, { x, y: 106 }, { x: x + 10, y: 118 });
  bow(pen, '#3a2417', 4.5, { x: x - 13, y: 104 }, { x, y: 97 }, { x: x + 13, y: 104 });
}

function drawLips(pen: Pen): void {
  pen.fillStyle = '#b9545a';
  pen.beginPath();
  pen.moveTo(108, 170);
  pen.quadraticCurveTo(122, 162, 128, 166);
  pen.quadraticCurveTo(134, 162, 148, 170);
  pen.quadraticCurveTo(128, 184, 108, 170);
  pen.fill();
  bow(pen, '#6d2a30', 1.6, { x: 108, y: 170 }, { x: 128, y: 174 }, { x: 148, y: 170 });
}

/**
 * A drawn face, made the way the pictures of the camera are. A worker that finds it can see, and has compiled everything
 * the real faces will need.
 */
export async function testPicture(): Promise<ImageBitmap> {
  const paper = new OffscreenCanvas(SIZE, SIZE);
  const pen = paper.getContext('2d');
  if (!pen) throw new Error('no canvas for the test face');
  pen.fillStyle = '#cfd6dc';
  pen.fillRect(0, 0, SIZE, SIZE);
  oval(pen, '#e8b894', 128, 128, 108, 140);
  drawEye(pen, 106);
  drawEye(pen, 150);
  bow(pen, '#b27a59', 2.5, { x: 124, y: 118 }, { x: 119, y: 142 }, { x: 117, y: 148 });
  oval(pen, '#8a4a36', 121, 150, 6.4, 4);
  oval(pen, '#8a4a36', 135, 150, 6.4, 4);
  drawLips(pen);
  return createImageBitmap(paper);
}

/** Graphics in workers are young, above all on iPhones: where they are broken they find nothing, or nonsense, and do not say so. */
export function seesTestFace(landmarks: readonly Point[] | undefined): boolean {
  const lips = landmarks?.[LIPS];
  return lips !== undefined && Math.hypot(lips.x - MOUTH.x, lips.y - MOUTH.y) < NEAR;
}
