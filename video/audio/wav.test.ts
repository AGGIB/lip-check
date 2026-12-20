import { describe, expect, it } from 'vitest';
import { encodeWav } from './wav';

describe('encodeWav', () => {
  it('writes a 16-bit stereo PCM header and clamps samples', () => {
    const wav = encodeWav(Float32Array.of(0, 1, 2), Float32Array.of(0, -1, -2), 44100);
    const view = new DataView(wav.buffer);
    const text = (o: number): string => String.fromCharCode(...wav.slice(o, o + 4));
    expect(text(0)).toBe('RIFF');
    expect(text(8)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(40, true)).toBe(3 * 4);
    expect(view.getInt16(44 + 4, true)).toBe(32767);
    expect(view.getInt16(46 + 8, true)).toBe(-32767);
  });

  it('rejects channels of different lengths', () => {
    expect(() => encodeWav(new Float32Array(2), new Float32Array(3), 44100)).toThrow(/same length/);
  });
});
