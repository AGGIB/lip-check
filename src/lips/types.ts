/** A landmark in isotropic units (pixels). z uses the same scale as x (MediaPipe convention). */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
}

/** MediaPipe blendshape scores keyed by category name, e.g. `mouthPucker`. */
export type Blendshapes = Readonly<Record<string, number>>;

/** Lip geometry normalised by the outer-eye-corner distance, so it is independent of face size and camera distance. */
export interface LipGeometry {
  readonly mouthWidth: number;
  readonly innerGap: number;
  readonly upperLip: number;
  readonly lowerLip: number;
  readonly protrusion: number;
}

/** Fractions of inner-mouth pixels that look like teeth, tongue or dark cavity. */
export interface ColorStats {
  readonly teeth: number;
  readonly tongue: number;
  readonly dark: number;
  /** Number of pixels sampled; 0 means the mouth is closed or the crop was empty. */
  readonly n: number;
}

export interface LipFeatures extends LipGeometry {
  readonly jawOpen: number;
  readonly pucker: number;
  readonly funnel: number;
  readonly rollLower: number;
  readonly rollUpper: number;
  readonly close: number;
  readonly press: number;
  readonly stretch: number;
  readonly smile: number;
  readonly upperUp: number;
  readonly lowerDown: number;
  readonly shrugLower: number;
  readonly color: ColorStats;
}

/** The user's lips at rest, captured during calibration. */
export type Baseline = LipGeometry;

export type ArticulationClass = 'round' | 'lipTeeth' | 'dental' | 'spread' | 'closed' | 'other';

export const ARTICULATION_CLASSES: readonly ArticulationClass[] = [
  'round',
  'lipTeeth',
  'dental',
  'spread',
  'closed',
  'other',
];

export type ClassProbabilities = Readonly<Record<ArticulationClass, number>>;
