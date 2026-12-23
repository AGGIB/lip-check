/** A sign over an obstacle on the card: the middle of its text, and how wide it is. */
export interface Sign {
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/** How far a sign reaches up and down from its text, and the air between two rows of them. */
const [ABOVE, BELOW, AIR] = [46, 12, 10];
/** From the edge of the card. */
const MARGIN = 20;

const touch = (a: Sign, b: Sign): boolean => (a.w + b.w) / 2 > Math.abs(a.x - b.x);

/** Long words stand in each other's way: every second sign then steps up over its neighbours, and none leaves the card. */
export function signPlaces(signs: readonly Sign[], edge: number): readonly Sign[] {
  const inside = signs.map((s) => (s.x + s.w / 2 > edge ? { ...s, x: edge - MARGIN - s.w / 2 } : s));
  return inside.map((s, i) => {
    const beside = [inside[i - 1], inside[i + 1]].filter((b) => b !== undefined);
    if (i % 2 === 0 || !beside.some((b) => touch(s, b))) return s;
    return { ...s, y: Math.min(s.y, ...beside.map((b) => b.y)) - (ABOVE + BELOW + AIR) };
  });
}
