import type { Baseline, LipFeatures, LipGeometry } from './types';

const GEOMETRY_KEYS: ReadonlyArray<keyof LipGeometry> = ['mouthWidth', 'innerGap', 'upperLip', 'lowerLip', 'protrusion'];
const MIN_DENOMINATOR = 1e-6;

/** Order of the classifier's input vector. Changing it invalidates `model.json`. */
export const FEATURE_NAMES = [
  'widthRel',
  'gap',
  'gapRel',
  'upperLipRel',
  'lowerLipRel',
  'protrusionRel',
  'jawOpen',
  'pucker',
  'funnel',
  'rollLower',
  'rollUpper',
  'close',
  'press',
  'stretch',
  'smile',
  'upperUp',
  'lowerDown',
  'shrugLower',
  'teeth',
  'tongue',
  'dark',
] as const;

export type FeatureName = (typeof FEATURE_NAMES)[number];

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of an empty list');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[mid - 1] ?? 0) + upper) / 2;
}

/** The user's resting lip shape: per-field median over the calibration frames (robust to blinks of bad tracking). */
export function buildBaseline(samples: readonly LipFeatures[]): Baseline {
  if (samples.length === 0) throw new Error('cannot build a baseline without samples');
  const entries = GEOMETRY_KEYS.map((key) => [key, median(samples.map((s) => s[key]))] as const);
  return Object.fromEntries(entries) as unknown as Baseline;
}

function relative(value: number, base: number): number {
  return Math.abs(base) > MIN_DENOMINATOR ? value / base - 1 : 0;
}

/** Builds the classifier input: shape changes relative to the user's own resting lips, plus blendshapes and colour. */
export function toVector(f: LipFeatures, b: Baseline): number[] {
  const byName: Record<FeatureName, number> = {
    widthRel: relative(f.mouthWidth, b.mouthWidth),
    gap: f.innerGap,
    gapRel: f.innerGap - b.innerGap,
    upperLipRel: relative(f.upperLip, b.upperLip),
    lowerLipRel: relative(f.lowerLip, b.lowerLip),
    protrusionRel: f.protrusion - b.protrusion,
    jawOpen: f.jawOpen,
    pucker: f.pucker,
    funnel: f.funnel,
    rollLower: f.rollLower,
    rollUpper: f.rollUpper,
    close: f.close,
    press: f.press,
    stretch: f.stretch,
    smile: f.smile,
    upperUp: f.upperUp,
    lowerDown: f.lowerDown,
    shrugLower: f.shrugLower,
    teeth: f.color.teeth,
    tongue: f.color.tongue,
    dark: f.color.dark,
  };
  return FEATURE_NAMES.map((name) => byName[name]);
}
