import { describe, expect, it } from 'vitest';
import { logMel } from './logMel';
import { findSpeech } from './speechSpan';

/** Deterministic noise so tests never flake. */
function noise(seconds: number, gain: number, seed = 1): Float32Array {
  let s = seed;
  return Float32Array.from({ length: Math.round(16000 * seconds) }, () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return gain * (s / 1073741824 - 1);
  });
}

function concat(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
}

const voiced = (seconds: number, gain = 0.2): Float32Array =>
  Float32Array.from({ length: Math.round(16000 * seconds) }, (_, i) =>
    [150, 300, 450, 600, 1200, 2400].reduce((v, hz) => v + (gain / 6) * Math.sin((2 * Math.PI * hz * i) / 16000), 0),
  );

describe('findSpeech', () => {
  it('finds a word inside a quiet room', () => {
    const span = findSpeech(logMel(concat(noise(0.6, 0.002), voiced(0.4), noise(0.6, 0.002))));
    expect(span).not.toBeNull();
    expect(Math.abs((span?.start ?? 0) - 60)).toBeLessThanOrEqual(3);
    expect(Math.abs((span?.end ?? 0) - 100)).toBeLessThanOrEqual(3);
  });

  it('includes a soft hiss before the vowel: that is where TH and F live', () => {
    const span = findSpeech(logMel(concat(noise(0.6, 0.001), noise(0.12, 0.012, 7), voiced(0.4), noise(0.5, 0.001))));
    expect(span?.start).toBeLessThanOrEqual(63);
  });

  it('ignores a click before the word', () => {
    const span = findSpeech(logMel(concat(noise(0.3, 0.002), noise(0.01, 0.4, 3), noise(0.5, 0.002), voiced(0.4), noise(0.4, 0.002))));
    expect(span?.start).toBeGreaterThan(70);
  });

  it('returns null for silence, steady noise and empty audio', () => {
    expect(findSpeech(logMel(new Float32Array(16000)))).toBeNull();
    expect(findSpeech(logMel(noise(1.5, 0.05)))).toBeNull();
    expect(findSpeech(logMel(new Float32Array(0)))).toBeNull();
  });
});
