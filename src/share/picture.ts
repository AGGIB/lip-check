/** A picture worth sending: the screen plays it in, the share button sends its last frame. */
export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly fileName: string;
  /** Fonts and images it is made of. */
  readonly load: () => Promise<void>;
  /** All of them are here already: it can be drawn in the very frame it appears in. */
  readonly isReady?: () => boolean;
  /** `reveal` runs from 0 to 1; 1 is the finished picture. */
  readonly draw: (ctx: CanvasRenderingContext2D, reveal: number) => void;
  /** Paints ahead whatever stays the same from frame to frame, in small steps. The frames after that cost next to nothing. */
  readonly rehearse?: () => Promise<void>;
}

/** The finished picture as a PNG, made on the device. */
export async function renderPicture({ width, height, fileName, load, draw }: Picture): Promise<File> {
  await load();
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  draw(ctx, 1);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('the picture could not be saved');
  return new File([blob], fileName, { type: 'image/png' });
}
