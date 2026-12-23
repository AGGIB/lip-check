import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawParts, rehearse, type Part } from './parts';

/** Writes down what is painted, and where the canvas was moved to at that moment. */
function fakeCanvas(name: string) {
  const log: string[] = [];
  let [at, saved] = [[0, 0], [[0, 0]]];
  const ctx = {
    save: () => void (saved = [...saved, at]),
    restore: () => void ([at, saved] = [saved.at(-1)!, saved.slice(0, -1)]),
    translate: (x: number, y: number) => void (at = [at[0]! + x, at[1]! + y]),
    drawImage: (image: { name: string }, x: number, y: number) => void log.push(`${image.name} ${x + at[0]!},${y + at[1]!}`),
    paint: (what: string) => void log.push(`${what} ${at.join(',')}`),
  };
  return { name, width: 0, height: 0, log, getContext: () => ctx };
}
const contextOf = (canvas: ReturnType<typeof fakeCanvas>) => canvas.getContext() as unknown as CanvasRenderingContext2D;
const painting = (what: string) => (ctx: CanvasRenderingContext2D) => (ctx as unknown as { paint: (what: string) => void }).paint(what);

const PARTS: readonly Part[] = [
  { box: [0, 0, 100, 100], paint: painting('sky') },
  { live: (ctx, reveal) => painting(`sun at ${reveal}`)(ctx) },
  { box: [20, 30, 10, 10], paint: painting('cat'), way: (reveal) => [0, 50 * (reveal - 1)] },
  { box: [60, 30, 10, 10], paint: painting('light'), way: (reveal) => (reveal > 0.5 ? [0, 0] : null) },
];

afterEach(() => vi.unstubAllGlobals());

describe('a picture made of parts', () => {
  it('paints them from the back to the front, each where it is on its way', () => {
    const card = fakeCanvas('card');
    drawParts(contextOf(card), PARTS, 0.2);
    expect(card.log).toEqual(['sky 0,0', 'sun at 0.2 0,0', 'cat 0,-40']);
  });

  it('has all of them in their places at the end', () => {
    const card = fakeCanvas('card');
    drawParts(contextOf(card), PARTS, 1);
    expect(card.log).toEqual(['sky 0,0', 'sun at 1 0,0', 'cat 0,0', 'light 0,0']);
  });

  it('is painted once and then only carried, however many frames follow', async () => {
    const layers: ReturnType<typeof fakeCanvas>[] = [];
    vi.stubGlobal('document', { createElement: () => layers[layers.push(fakeCanvas(`layer ${layers.length}`)) - 1] });
    const pause = vi.fn(() => Promise.resolve());

    const ready = await rehearse(PARTS, pause);
    expect(layers.map((layer) => layer.log)).toEqual([['sky 0,0'], ['cat -20,-30'], ['light -60,-30']]);
    expect(layers.map(({ width, height }) => [width, height])).toEqual([[100, 100], [10, 10], [10, 10]]);
    expect(pause).toHaveBeenCalledTimes(3);

    const card = fakeCanvas('card');
    [0.2, 1].forEach((reveal) => drawParts(contextOf(card), ready, reveal));
    expect(card.log).toEqual(['layer 0 0,0', 'sun at 0.2 0,0', 'layer 1 20,-10', 'layer 0 0,0', 'sun at 1 0,0', 'layer 1 20,30', 'layer 2 60,30']);
    expect(layers.flatMap((layer) => layer.log)).toHaveLength(3);
  });
});
