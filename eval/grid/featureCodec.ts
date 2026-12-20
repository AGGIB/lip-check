import type { LipFeatures } from '../../src/lips/types';

/**
 * Raw per-frame features exactly as the app computes them, stored as one flat row per frame so the extracted
 * dataset stays small and does not depend on how `toVector` turns them into classifier input.
 */
export const RAW_FIELDS = [
  'mouthWidth',
  'innerGap',
  'upperLip',
  'lowerLip',
  'protrusion',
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
  'colorN',
] as const;

type RawField = (typeof RAW_FIELDS)[number];
type ScalarField = Exclude<RawField, 'teeth' | 'tongue' | 'dark' | 'colorN'>;

const DECIMALS = 1e5;
const round = (v: number): number => Math.round(v * DECIMALS) / DECIMALS;

function read(f: LipFeatures, field: RawField): number {
  switch (field) {
    case 'teeth':
    case 'tongue':
    case 'dark':
      return f.color[field];
    case 'colorN':
      return f.color.n;
    default:
      return f[field];
  }
}

export function packFeatures(f: LipFeatures): number[] {
  return RAW_FIELDS.map((field) => round(read(f, field)));
}

export function unpackFeatures(row: readonly number[]): LipFeatures {
  if (row.length !== RAW_FIELDS.length) throw new Error(`expected ${RAW_FIELDS.length} values, got ${row.length}`);
  if (!row.every(Number.isFinite)) throw new Error('feature row has values that are not finite');
  const at = (field: RawField): number => row[RAW_FIELDS.indexOf(field)] ?? 0;
  const scalars = Object.fromEntries(
    RAW_FIELDS.filter((f): f is ScalarField => !['teeth', 'tongue', 'dark', 'colorN'].includes(f)).map((f) => [f, at(f)]),
  ) as Record<ScalarField, number>;
  return { ...scalars, color: { teeth: at('teeth'), tongue: at('tongue'), dark: at('dark'), n: at('colorN') } };
}
