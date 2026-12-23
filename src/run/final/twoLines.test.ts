import { expect, test } from 'vitest';
import { STRINGS } from '../../i18n/strings';
import { twoLines } from './twoLines';

test('breaks after a comma and keeps the comma on the first line', () => {
  expect(twoLines('Кот цел, ни одной аварии')).toEqual(['Кот цел,', 'ни одной аварии']);
});

test('breaks a title without a comma where the longer line is shortest', () => {
  expect(twoLines('Look what my accent did to the cat')).toEqual(['Look what my accent', 'did to the cat']);
});

test('leaves two words on one line', () => {
  expect(twoLines('Кот цел')).toEqual(['Кот цел']);
});

test('fits every title of the card into two lines without losing a word', () => {
  for (const texts of Object.values(STRINGS)) {
    for (const title of [texts['run.final.title'], texts['run.final.clean']]) {
      const lines = twoLines(title);
      expect(lines, title).toHaveLength(2);
      expect(lines.join(' ')).toBe(title);
    }
  }
});
