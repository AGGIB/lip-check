import { describe, expect, it } from 'vitest';
import { parseAlign } from './align';

describe('parseAlign', () => {
  it('converts GRID units (1000 per 40 ms frame) to milliseconds and tolerates CRLF', () => {
    expect(parseAlign('0 23750 sil\r\n23750 29500 bin\r\n')).toEqual([
      { word: 'sil', start: 0, end: 950 },
      { word: 'bin', start: 950, end: 1180 },
    ]);
  });

  it('ignores blank lines', () => {
    expect(parseAlign('\n0 1000 sil\n\n')).toHaveLength(1);
  });

  it('rejects malformed lines and words that end before they start', () => {
    expect(() => parseAlign('0 sil')).toThrow(/malformed/);
    expect(() => parseAlign('2000 1000 bin')).toThrow(/ends before it starts/);
  });
});
