import { NETWORK } from '../network';
import { encodeWeights, validateSoundModel, type SoundModel } from '../soundModel';

type Answer = Readonly<Record<string, number>>;

const WIDTHS = [2, 2, 2] as const;
const HIDDEN = 2;

/** A network that gives the same answer to every sound: for tests about what is done with the answer. */
function constantHead(answer: Answer, lead: number): Record<string, unknown> {
  const zeros = (n: number): string => encodeWeights(new Float32Array(n));
  const inputs = WIDTHS.flatMap((width, stage) => [WIDTHS[stage - 1] ?? 1, width, width]);
  const convs = inputs.flatMap((from, i) => {
    const to = WIDTHS[Math.floor(i / NETWORK.convsPerStage)]!;
    return [[`c${i + 1}w`, zeros(to * 9 * from)], [`c${i + 1}b`, zeros(to)]] as const;
  });
  return {
    classes: Object.keys(answer),
    lead,
    widths: WIDTHS,
    hidden: HIDDEN,
    ...Object.fromEntries(convs),
    d1w: zeros(NETWORK.flatCells * WIDTHS[2] * HIDDEN),
    d1b: zeros(HIDDEN),
    d2w: zeros(HIDDEN * Object.keys(answer).length),
    d2b: encodeWeights(Float32Array.from(Object.values(answer), (p) => Math.log(p + 0.001))),
  };
}

export function constantModel(onset: Answer, ending: Answer = { O: 1, A: 0 }): SoundModel {
  return validateSoundModel({ version: 2, source: 'test', heads: { onset: constantHead(onset, 8), ending: constantHead(ending, 56) } });
}
