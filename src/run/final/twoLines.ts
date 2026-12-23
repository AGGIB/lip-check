/** Breaks a title into two lines: after its comma, or else into halves of about the same length. */
export function twoLines(text: string): readonly string[] {
  const comma = text.indexOf(', ');
  if (comma > 0) return [text.slice(0, comma + 1), text.slice(comma + 2)];
  const words = text.split(' ');
  if (words.length < 3) return [text];
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')] as const);
  const longest = (lines: readonly [string, string]): number => Math.max(lines[0].length, lines[1].length);
  return cuts.reduce((best, cut) => (longest(cut) < longest(best) ? cut : best));
}
