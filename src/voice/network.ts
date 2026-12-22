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

/** Turns weights stored output by output, as trained, into the input-first order used here. */
export function layerOf(byOutput: Float32Array, bias: Float32Array): Layer {
  const outputs = bias.length;
  const inputs = byOutput.length / outputs;
  const w = Float32Array.from({ length: byOutput.length }, (_, i) => byOutput[(i % outputs) * inputs + Math.floor(i / outputs)]!);
  return { w, b: bias };
}

/** Adds what the inputs contribute to every output. More than half of the inputs are zero after a ReLU and cost nothing. */
function addWeighted(out: Float32Array, at: number, x: Float32Array, { w, b }: Layer): void {
  for (let o = 0; o < b.length; o += 1) out[at + o]! += b[o]!;
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i]!;
    if (v === 0) continue;
    const row = i * b.length;
    for (let o = 0; o < b.length; o += 1) out[at + o]! += v * w[row + o]!;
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
  let at = 0;
  for (let r = 0; r < rows; r += stride) {
    for (let c = 0; c < cols; c += stride) {
      patch.fill(0);
      const left = Math.max(c - 1, 0);
      const right = Math.min(c + 2, cols);
      for (let y = Math.max(r - 1, 0); y < Math.min(r + 2, rows); y += 1) {
        patch.set(x.subarray((y * cols + left) * inputs, (y * cols + right) * inputs), ((y - r + 1) * 3 + left - c + 1) * inputs);
      }
      addWeighted(out, at, patch, layer);
      at += outputs;
    }
  }
  return relu(out);
}

function dense(x: Float32Array, layer: Layer): Float32Array {
  const out = new Float32Array(layer.b.length);
  addWeighted(out, 0, x, layer);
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
