import { FRAME_MS, type MelSpectrogram } from './logMel';
import { LiveMel } from './liveMel';
import { findSpeechIn, roomLevel, type SpeechSpan } from './speechSpan';

/**
 * When to answer, counted from the start of the word. Measured on 1,550 recordings (macOS voices): after 300 ms the
 * verdict is as good as after the whole word, because the network looks at the first consonant and the vowel after it.
 */
export const EAR = {
  /** First opinion, and the pause between two: one takes 5 ms on a laptop, several times that on a cheap phone. */
  lookMs: 200,
  lookEveryMs: 45,
  /** A sure and steady opinion is final from here on. */
  settleMs: 300,
  /** Any opinion is final here. */
  latestMs: 480,
  /** Silence that ends a word. */
  quietMs: 140,
  /** The same when its ending is judged: the closure of a T in slow speech lasts 120 ms, and "ra" is not the end of "rato". */
  wholeQuietMs: 180,
  /** Endings are judged when the word is over, or after this long. */
  longestMs: 1500,
  /** How sure "sure" is. */
  sureOk: 0.75,
  sureMistake: 0.25,
} as const;

export interface Opinion {
  readonly status: 'ok' | 'mistake' | 'unclear';
  /** Probability that the sound was right. */
  readonly sureness: number;
}

/** What has been said so far. The rest of the word may still be missing. */
export interface HeardWord {
  readonly mel: MelSpectrogram;
  readonly span: SpeechSpan;
  /** Moment of the first row. */
  readonly startedAt: number;
}

export interface EarOptions<T extends Opinion> {
  readonly rate: number;
  readonly judge: (heard: HeardWord) => T;
  /** Somebody started to speak, at this moment. */
  readonly onVoice: (startedAt: number) => void;
  readonly onVerdict: (verdict: T, heard: HeardWord) => void;
}

const isSure = ({ status, sureness }: Opinion): boolean =>
  status === 'ok' ? sureness >= EAR.sureOk : status === 'mistake' && sureness <= EAR.sureMistake;

interface Listening {
  readonly from: number;
  readonly wholeWord: boolean;
  readonly noticed: boolean;
  readonly last: Opinion | null;
  /** Age of the word at the last opinion. */
  readonly lookedAt: number;
}

/** Listens to one word at a time and answers while it is still being said. */
export class LiveEar<T extends Opinion> {
  private readonly live: LiveMel;
  private listening: Listening | null = null;

  constructor(private readonly options: EarOptions<T>) {
    this.live = new LiveMel(options.rate);
  }

  /** Waits for a word said after `from`. @param wholeWord the sound to judge is at the end of the word */
  arm(from: number, wholeWord = false): void {
    this.listening = { from, wholeWord, noticed: false, last: null, lookedAt: 0 };
  }

  disarm(): void {
    this.listening = null;
  }

  push(block: Float32Array, endsAt: number): void {
    this.live.push(block, endsAt);
    if (!this.listening) return;
    const { mel, levels, startedAt } = this.live.since(this.listening.from);
    const span = findSpeechIn(levels, roomLevel(this.live.loudness));
    if (!span) return;
    if (!this.listening.noticed) {
      this.listening = { ...this.listening, noticed: true };
      this.options.onVoice(startedAt + span.start * FRAME_MS);
    }
    this.consider({ mel, span, startedAt });
  }

  private consider(heard: HeardWord): void {
    if (!this.listening) return; // onVoice may have stopped the listening
    const { wholeWord, last, lookedAt } = this.listening;
    const age = (heard.mel.frames - heard.span.start) * FRAME_MS;
    const over = (heard.mel.frames - heard.span.end) * FRAME_MS >= (wholeWord ? EAR.wholeQuietMs : EAR.quietMs);
    const due = over || age >= (wholeWord ? EAR.longestMs : EAR.latestMs);
    if (!due && (wholeWord || age < EAR.lookMs || age - lookedAt < EAR.lookEveryMs)) return;

    const opinion = this.options.judge(heard);
    const steady = last?.status === opinion.status && isSure(opinion);
    if (due || (steady && age >= EAR.settleMs)) {
      this.listening = null;
      this.options.onVerdict(opinion, heard);
      return;
    }
    this.listening = { ...this.listening, last: opinion, lookedAt: age };
  }
}
