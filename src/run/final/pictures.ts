import { reportError } from '../../app/reportError';
import { CAT_BOX, HEAD, HEADS, LIMBS, SULKING, SULKING_ARMS } from '../art/catParts';
import { SITTING_FRAME, SITTING_HEAD, TROPHIES, trophyFiles, type Placed } from '../art/worn';
import type { ObstacleId } from '../runWords';

/** The pictures of the run on a canvas: the same files and the same places as on the stage. */
type Ctx = CanvasRenderingContext2D;
type Images = ReadonlyMap<string, HTMLImageElement>;

const { 'arm-front': ARM_FRONT, ...BEHIND_ARM } = LIMBS;
const RAD = Math.PI / 180;

/** Those that arrive: a card without a cloud is better than no card. */
export async function loadImages(files: readonly string[]): Promise<Images> {
  const load = async (src: string): Promise<readonly [string, HTMLImageElement]> => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return [src, image];
  };
  const outcomes = await Promise.allSettled([...new Set(files)].map(load));
  return new Map(
    outcomes.flatMap((outcome) => {
      if (outcome.status === 'fulfilled') return [outcome.value];
      reportError('loading a picture for the card', outcome.reason);
      return [];
    }),
  );
}

export const sittingFiles = (outfits: readonly ObstacleId[]): readonly string[] => [SULKING.file, SULKING_ARMS, ...outfits.flatMap(trophyFiles)];
export const flyingFiles: readonly string[] = [...Object.values(LIMBS).map((p) => p.file), HEADS.happy];

function put(ctx: Ctx, images: Images, file: string, x: number, y: number, w: number, h: number): void {
  const image = images.get(file);
  if (image) ctx.drawImage(image, x, y, w, h);
}

function putThing(ctx: Ctx, images: Images, { file, x, y, w, h, turn }: Placed): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(turn * RAD);
  put(ctx, images, file, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** The cat after the run, with everything he ran into still on him. (x, y) is the top left corner of his box. */
export function drawSitting(ctx: Ctx, images: Images, x: number, y: number, scale: number, outfits: readonly ObstacleId[]): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  put(ctx, images, SULKING.file, 0, 0, SULKING.w, SULKING.h);
  const vests = outfits.flatMap((id) => TROPHIES[id].sitting ?? []);
  vests.forEach((vest) => putThing(ctx, images, vest));
  if (vests.length > 0) put(ctx, images, SULKING_ARMS, 0, 0, SULKING.w, SULKING.h);

  const [ox, oy] = SITTING_FRAME.origin;
  ctx.translate(SITTING_FRAME.x + ox, SITTING_FRAME.y + oy);
  ctx.rotate(SITTING_HEAD.turn * RAD);
  ctx.scale(SITTING_HEAD.scale, SITTING_HEAD.scale);
  ctx.translate(-ox, -oy);
  outfits.flatMap((id) => TROPHIES[id].head ?? []).forEach((thing) => putThing(ctx, images, thing));
  ctx.restore();
}

/** The cat in flight, not a scratch on him. (x, y) is the top left corner of his box. */
export function drawFlying(ctx: Ctx, images: Images, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  [...Object.values(BEHIND_ARM), ARM_FRONT].forEach((p) => put(ctx, images, p.file, p.x, p.y, p.w, p.h));
  put(ctx, images, HEADS.happy, HEAD.x, HEAD.y, HEAD.w, HEAD.h);
  ctx.restore();
}

export const FLYING_SIZE = CAT_BOX;
export const SITTING_SIZE = { w: SULKING.w, h: SULKING.h } as const;
