import { Bus, reverb } from '../../audio/synth';
import { DURATION } from '../story/cues';
import { db, type Sound } from './dsp';
import { loudestMoment } from './loudness';

export interface Placing {
  /** How loud the strongest tenth of a second of the sound is, in LUFS. */
  readonly loud: number;
  /** −1 left, 1 right. */
  readonly pan?: number;
  /** How much of it goes into the room, in dB. Nothing by default. */
  readonly room?: number;
}

/**
 * Sounds are placed by loudness, not by gain: a click and a rumble with the same number are heard as equally loud. The
 * numbers are therefore the mix, and they can be read and changed without a mixing desk.
 */
export class Stage {
  private readonly dry = new Bus(DURATION);
  private readonly wet = new Bus(DURATION);

  put(at: number, sound: Sound, { loud, pan = 0, room }: Placing): void {
    const gain = db(loud - loudestMoment(sound));
    this.dry.add(at, sound, gain, pan);
    if (room !== undefined) this.wet.add(at, sound, gain * db(room), pan * 0.5);
  }

  /** Everything placed so far, with its room. */
  sum(): Bus {
    const out = new Bus(DURATION);
    this.dry.mixInto(out);
    reverb(this.wet, DURATION).mixInto(out);
    return out;
  }
}
