import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DURATION, LESSON, SINK, VET, WHALE } from '../story/cues';
import { LINES, spoken, type Line } from './lines';
import { readWav } from './voice';

const FOLDER = join(dirname(fileURLToPath(import.meta.url)), 'voice');
/** Below this share of its peak a recording counts as silent. */
const SILENT = 0.05;

describe.each(Object.values(LINES) as readonly Line[])('$file', (line) => {
  const { samples, rate } = readWav(join(FOLDER, line.file));
  const top = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

  it('starts with its first word, and its marks lie inside', () => {
    const start = samples.findIndex((v) => Math.abs(v) > top * SILENT) / rate;

    expect(start).toBeCloseTo(line.words[0]![1], 1);
    expect(line.mark).toBeLessThan(line.end);
    expect(line.end).toBeLessThanOrEqual(samples.length / rate);
  });

  it('speaks its words one after another, inside the reel', () => {
    const words = spoken(line);

    words.forEach(({ from, to }) => expect(to).toBeGreaterThan(from));
    words.slice(1).forEach(({ from }, i) => expect(from).toBe(words[i]!.to));
    expect(words[0]!.from).toBeGreaterThanOrEqual(0);
    expect(words.at(-1)!.to).toBeLessThan(DURATION);
  });
});

it('puts the wrong sounds on the moments of the story', () => {
  const start = (line: Line, word: number): number => spoken(line)[word]!.from;

  expect(start(LINES.sink, 1)).toBeCloseTo(SINK.slip, 2);
  expect(start(LINES.vet, 3)).toBeCloseTo(VET.slip, 2);
  expect(Math.abs(start(LINES.whale, 2) - WHALE.slip)).toBeLessThan(0.04);
  expect(start(LINES.think, 0)).toBeCloseTo(LESSON.say, 2);
});
