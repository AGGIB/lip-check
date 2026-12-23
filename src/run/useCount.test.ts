import { describe, expect, test } from 'vitest';
import { countAt } from './useCount';

const EVERY_FRAME = Array.from({ length: 40 }, (_, i) => i * 16);

describe('countAt', () => {
  test('starts at the old number and ends at the new one', () => {
    expect(countAt(11, 22, 0)).toBe(11);
    expect(countAt(11, 22, 10_000)).toBe(22);
  });

  test('goes through whole numbers without turning back', () => {
    const shown = EVERY_FRAME.map((ms) => countAt(0, 34, ms));
    expect(shown.every(Number.isInteger)).toBe(true);
    expect(shown.every((v, i) => i === 0 || v >= shown[i - 1]!)).toBe(true);
    expect(new Set(shown).size, 'numbers on the way').toBeGreaterThan(8);
  });

  test('counts down as well', () => {
    const shown = EVERY_FRAME.map((ms) => countAt(50, 44, ms));
    expect(shown[0]).toBe(50);
    expect(shown.at(-1)).toBe(44);
    expect(shown.every((v, i) => i === 0 || v <= shown[i - 1]!)).toBe(true);
  });

  test('does not run off when the clock of the page was behind', () => {
    expect(countAt(10, 20, -5)).toBe(10);
  });
});
