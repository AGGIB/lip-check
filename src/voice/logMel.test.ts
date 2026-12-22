import { describe, expect, it } from 'vitest';
import { logMel, MEL, melCentersHz } from './logMel';
import { resampleTo16k } from './resample';

const tone = (hz: number, rate: number, seconds: number, gain = 0.3): Float32Array =>
  Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / rate));

const rms = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

function loudestBand(pcm: Float32Array): number {
  const mel = logMel(pcm);
  const mid = Math.floor(mel.frames / 2);
  const row = Array.from(mel.data.subarray(mid * MEL.bands, (mid + 1) * MEL.bands));
  return row.indexOf(Math.max(...row));
}

describe('resampleTo16k', () => {
  it('keeps duration and speech-band energy when going from 48 kHz', () => {
    const out = resampleTo16k(tone(1000, 48000, 0.5), 48000);
    expect(out.length).toBe(8000);
    expect(rms(out.subarray(500, 7500))).toBeCloseTo(0.3 / Math.SQRT2, 2);
  });

  it('removes energy above 8 kHz instead of folding it into the speech band', () => {
    const out = resampleTo16k(tone(11000, 48000, 0.5), 48000);
    expect(rms(out.subarray(500, 7500))).toBeLessThan(0.01);
  });

  it('handles 44.1 kHz microphones', () => {
    const out = resampleTo16k(tone(440, 44100, 1), 44100);
    expect(Math.abs(out.length - 16000)).toBeLessThanOrEqual(1);
    expect(loudestBand(out)).toBe(loudestBand(tone(440, 16000, 1)));
  });

  it('returns 16 kHz input unchanged', () => {
    const x = tone(300, 16000, 0.1);
    expect(resampleTo16k(x, 16000)).toBe(x);
  });
});

describe('logMel', () => {
  it('produces one row every 10 ms', () => {
    expect(logMel(tone(500, 16000, 1)).frames).toBe(100);
  });

  it('puts a tone in the band whose centre is closest to it', () => {
    const centers = melCentersHz();
    for (const hz of [300, 1200, 5000]) {
      const nearest = centers.reduce((best, c, i) => (Math.abs(c - hz) < Math.abs((centers[best] ?? 0) - hz) ? i : best), 0);
      expect(Math.abs(loudestBand(tone(hz, 16000, 0.5)) - nearest)).toBeLessThanOrEqual(1);
    }
  });

  it('changes by 20 dB when the signal is ten times louder', () => {
    const at = (gain: number): number => Math.max(...logMel(tone(1000, 16000, 0.3, gain)).data);
    expect(at(0.5) - at(0.05)).toBeCloseTo(20, 1);
  });

  it('gives a finite floor for digital silence and an empty result for no audio', () => {
    expect([...logMel(new Float32Array(1600)).data].every((v) => v === MEL.floorDb)).toBe(true);
    expect(logMel(new Float32Array(0)).frames).toBe(0);
  });
});
