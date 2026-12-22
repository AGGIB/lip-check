import { describe, expect, it } from 'vitest';
import { MEL } from './logMel';
import { layerOf, NETWORK, runNetwork, type Layer, type Network } from './network';

/** The same made-up weights as in the Python run that produced the expected answer. */
const weights = (n: number, seed: number, scale: number): Float32Array =>
  Float32Array.from({ length: n }, (_, i) => (i === 0 ? 1 : Math.round(127 * Math.sin(i * 0.37 + seed)) / 127) * scale);
const layer = (inputs: number, outputs: number, wSeed: number, bSeed: number): Layer => layerOf(weights(inputs * outputs, wSeed, 0.3), weights(outputs, bSeed, 0.1));

const WIDTHS = [2, 3, 2];
const tiny: Network = {
  convs: WIDTHS.flatMap((width, stage) =>
    [WIDTHS[stage - 1] ?? 1, width, width].map((from, i) => layer(9 * from, width, stage * 3 + i + 1, stage * 3 + i + 1.5)),
  ),
  dense: layer(NETWORK.flatCells * 2, 3, 20, 21),
  out: layer(3, 2, 22, 23),
};

describe('runNetwork', () => {
  it('gives the same answer as the training library (MLX) for the same weights', () => {
    const picture = Float32Array.from({ length: NETWORK.frames * MEL.bands }, (_, i) => Math.sin(i * 0.05));
    const [a, b] = runNetwork(picture, tiny);
    expect(a).toBeCloseTo(0.119794, 4);
    expect(b).toBeCloseTo(-0.122682, 4);
  });
});
