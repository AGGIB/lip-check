import { MEL } from './logMel';

/**
 * The listening network: three stages of three 3×3 convolutions. The first convolution of a stage halves the picture
 * both ways and the last one adds the first one's output to its own. Trained by eval/voice/train.py.
 */
export const NETWORK = {
  /** 640 ms of sound. */
  frames: 64,
  stages: 3,
  convsPerStage: 3,
  /** Four moments in time by four bands of pitch are left for the dense layers. */
  flatCells: 16,
} as const;

export interface Layer {
  /** Input by input: the weights of one input for all outputs lie together. */
  readonly w: Float32Array;
  readonly b: Float32Array;
}

export interface Network {
  readonly convs: readonly Layer[];
  readonly dense: Layer;
  readonly out: Layer;
}

/** Turns weights stored output by output, as trained, into the input-first order used here. Plain loops: see decodeWeights. */
export function layerOf(byOutput: Float32Array, bias: Float32Array): Layer {
  const outputs = bias.length;
  const inputs = byOutput.length / outputs;
  const w = new Float32Array(byOutput.length);
  for (let input = 0; input < inputs; input += 1) {
    for (let output = 0; output < outputs; output += 1) w[input * outputs + output] = byOutput[output * inputs + input]!;
  }
  return { w, b: bias };
}

/**
 * Adds what the inputs contribute to every output. More than half of the inputs are zero after a ReLU and cost nothing.
 * The rest are taken eight at a time: the outputs are then read and written once per eight inputs instead of once per
 * input, which halves the time of a verdict. Plain constants on purpose: with destructuring Safari takes three times
 * as long.
 * @param lit room for the positions of the inputs that are not zero, as long as `x`
 */
function addWeighted(out: Float32Array, at: number, x: Float32Array, { w, b }: Layer, lit: Int32Array): void {
  const n = b.length;
  for (let o = 0; o < n; o += 1) out[at + o]! += b[o]!;
  let count = 0;
  for (let i = 0; i < x.length; i += 1) {
    if (x[i] === 0) continue;
    lit[count] = i;
    count += 1;
  }
  let k = 0;
  for (; k + 8 <= count; k += 8) {
    const v0 = x[lit[k]!]!;
    const v1 = x[lit[k + 1]!]!;
    const v2 = x[lit[k + 2]!]!;
    const v3 = x[lit[k + 3]!]!;
    const v4 = x[lit[k + 4]!]!;
    const v5 = x[lit[k + 5]!]!;
    const v6 = x[lit[k + 6]!]!;
    const v7 = x[lit[k + 7]!]!;
    const w0 = lit[k]! * n;
    const w1 = lit[k + 1]! * n;
    const w2 = lit[k + 2]! * n;
    const w3 = lit[k + 3]! * n;
    const w4 = lit[k + 4]! * n;
    const w5 = lit[k + 5]! * n;
    const w6 = lit[k + 6]! * n;
    const w7 = lit[k + 7]! * n;
    for (let o = 0; o < n; o += 1) {
      out[at + o]! +=
        v0 * w[w0 + o]! + v1 * w[w1 + o]! + v2 * w[w2 + o]! + v3 * w[w3 + o]! +
        v4 * w[w4 + o]! + v5 * w[w5 + o]! + v6 * w[w6 + o]! + v7 * w[w7 + o]!;
    }
  }
  for (; k < count; k += 1) {
    const i = lit[k]!;
    for (let o = 0; o < n; o += 1) out[at + o]! += x[i]! * w[i * n + o]!;
  }
}

const relu = (x: Float32Array): Float32Array => x.map((v) => Math.max(0, v));

/** 3×3 convolution with zero padding, then ReLU. Layout: rows × bands × channels. `skip` is added before the ReLU. */
function conv(x: Float32Array, rows: number, cols: number, stride: 1 | 2, layer: Layer, skip?: Float32Array): Float32Array {
  const inputs = x.length / (rows * cols);
  const outputs = layer.b.length;
  const out = new Float32Array((rows / stride) * (cols / stride) * outputs);
  if (skip) out.set(skip);
  const patch = new Float32Array(9 * inputs);
  const lit = new Int32Array(patch.length);
  let at = 0;
  for (let r = 0; r < rows; r += stride) {
    for (let c = 0; c < cols; c += stride) {
      patch.fill(0);
      const left = Math.max(c - 1, 0);
      const right = Math.min(c + 2, cols);
      for (let y = Math.max(r - 1, 0); y < Math.min(r + 2, rows); y += 1) {
        patch.set(x.subarray((y * cols + left) * inputs, (y * cols + right) * inputs), ((y - r + 1) * 3 + left - c + 1) * inputs);
      }
      addWeighted(out, at, patch, layer, lit);
      at += outputs;
    }
  }
  return relu(out);
}

function dense(x: Float32Array, layer: Layer): Float32Array {
  const out = new Float32Array(layer.b.length);
  addWeighted(out, 0, x, layer, new Int32Array(x.length));
  return out;
}

/** Neighbouring rows are averaged in pairs: eight moments in time become four. */
function averageRowPairs(x: Float32Array, rows: number): Float32Array {
  const width = x.length / rows;
  return Float32Array.from({ length: x.length / 2 }, (_, i) => {
    const j = i + Math.floor(i / width) * width;
    return (x[j]! + x[j + width]!) / 2;
  });
}

/** One number per class; the larger, the more the sound was like it. */
export function runNetwork(picture: Float32Array, { convs, dense: hidden, out }: Network): Float32Array {
  const features = Array.from({ length: NETWORK.stages }).reduce<Float32Array>((x, _, stage) => {
    const [first, second, third] = convs.slice(stage * NETWORK.convsPerStage) as [Layer, Layer, Layer];
    const [rows, cols] = [NETWORK.frames >> stage, MEL.bands >> stage];
    const halved = conv(x, rows, cols, 2, first);
    return conv(conv(halved, rows / 2, cols / 2, 1, second), rows / 2, cols / 2, 1, third, halved);
  }, picture);
  const cells = averageRowPairs(features, NETWORK.frames >> NETWORK.stages);
  return dense(relu(dense(cells, hidden)), out);
}
