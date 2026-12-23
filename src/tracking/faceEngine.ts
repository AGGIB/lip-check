import type { LipFeatures, Point } from '../lips/types';

/** One picture of the camera. The points found in it are in its pixels. */
export interface Picture {
  readonly source: HTMLVideoElement | ImageBitmap;
  readonly width: number;
  readonly height: number;
  /** Lets the picture go. The tracker does it as soon as every listener has had it. */
  readonly close: () => void;
}

/** The lips in one picture; both null when there is no face in it. */
export interface Face {
  readonly features: LipFeatures | null;
  readonly points: readonly Point[] | null;
}

export interface Sight extends Face {
  readonly picture: Picture;
}

/** Finds the lips in what the camera shows, on the page or in a worker. */
export interface FaceEngine {
  /** Looks at the picture the video shows now. `t` has to grow from call to call. */
  readonly look: (video: HTMLVideoElement, t: number) => Promise<Sight>;
  /** The phone has taken the graphics away (iOS does it to pages in the background): every later answer would be empty. */
  readonly lost: () => boolean;
  readonly close: () => void;
}
