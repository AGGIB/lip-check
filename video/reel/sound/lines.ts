import { LESSON, SINK, VET, WHALE } from '../story/cues';

/**
 * What the voice off screen says, and when. Every line is one wav in `voice/`. Nothing here touches the sound itself, so
 * the picture can read the word times from this file for its captions.
 */
export interface Line {
  readonly file: string;
  /** The second of the wav that has to be heard at the moment `lands` of the reel: the middle of a "w", the start of all other sounds. */
  readonly mark: number;
  readonly lands: number;
  /** Every word with the second of the wav at which it starts. */
  readonly words: readonly (readonly [text: string, at: number])[];
  /** The second of the wav at which the voice falls silent. */
  readonly end: number;
}

export interface SpokenWord {
  readonly text: string;
  /** Seconds of the reel. */
  readonly from: number;
  readonly to: number;
}

export const LINES = {
  sink: { file: 'sink.wav', mark: 0.27, lands: SINK.slip, words: [['I', 0.02], ['sink', 0.27]], end: 0.735 },
  perfect: { file: 'perfect.wav', mark: 0.02, lands: SINK.brag, words: [['my', 0.02], ['English', 0.18], ['is', 0.49], ['perfect', 0.585]], end: 1.015 },
  vet: { file: 'vet.wav', mark: 0.57, lands: VET.slip, words: [['It', 0.02], ['is', 0.125], ['so', 0.25], ['vet', 0.57]], end: 0.92 },
  vhat: { file: 'vhat.wav', mark: 0.02, lands: VET.what, words: [['Vhat', 0.02]], end: 0.41 },
  whale: { file: 'whale.wav', mark: 0.47, lands: WHALE.slip, words: [['A', 0.02], ['white', 0.09], ['whale', 0.44]], end: 0.88 },
  think: { file: 'think.wav', mark: 0.02, lands: LESSON.say, words: [['Think', 0.02]], end: 0.511 },
} as const satisfies Record<string, Line>;

/** The words of a line in the time of the reel. A word lasts until the next one, the last one until the voice stops. */
export function spoken({ mark, lands, words, end }: Line): readonly SpokenWord[] {
  const inReel = (second: number): number => Math.round((lands - mark + second) * 1000) / 1000;
  return words.map(([text, at], i) => ({ text, from: inReel(at), to: inReel(words[i + 1]?.[1] ?? end) }));
}
