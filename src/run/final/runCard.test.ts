import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPicture, type Picture } from '../../share/picture';
import { createArtStore } from '../art/artStore';
import { runCard, type RunCardContent } from './runCard';

const CARD: RunCardContent = {
  score: 60,
  title: 'What my accent did to the cat',
  persona: 'Captain Sinking',
  crashes: [{ obstacle: 'sink', sign: 'SINK' }],
  sounds: ['TH'],
  outOf: 'of 100',
  brand: 'Lip Check',
  host: 'lip.check',
};

/** A canvas that writes down which layers were laid on it, and how much was painted. */
function fakeCanvas(more: Readonly<Record<string, unknown>> = {}) {
  const log = { painted: 0, laid: 0 };
  const gradient = { addColorStop: () => undefined };
  const own: Record<string, unknown> = {
    measureText: () => ({ width: 100 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    drawImage: () => void (log.laid += 1),
    fillText: () => void (log.painted += 1),
    ...more,
  };
  const ctx = new Proxy(own, { get: (all, name: string) => all[name] ?? (() => undefined) }) as unknown as CanvasRenderingContext2D;
  return { log, ctx, width: 0, height: 0, getContext: () => ctx, toBlob: (done: (blob: Blob) => void) => done(new Blob(['png'])) };
}
type FakeCanvas = ReturnType<typeof fakeCanvas>;

/** What one frame paints on that canvas. */
function frame(card: Picture, canvas: FakeCanvas, reveal: number): FakeCanvas['log'] {
  const before = { ...canvas.log };
  card.draw(canvas.ctx, reveal);
  return { painted: canvas.log.painted - before.painted, laid: canvas.log.laid - before.laid };
}

const never = <T>(): Promise<T> => new Promise<T>(() => undefined);
const FONTS_HERE = { load: () => Promise.resolve([]), check: () => true };

let layers = 0;
function stubDocument(fonts: typeof FONTS_HERE): void {
  vi.stubGlobal('document', { createElement: () => ((layers += 1), fakeCanvas()), fonts });
}
beforeEach(() => {
  layers = 0;
  stubDocument(FONTS_HERE);
  vi.stubGlobal('performance', { now: () => 0 });
});
afterEach(() => vi.unstubAllGlobals());

describe('the card of a run', () => {
  it('is painted anew for every frame until it has been rehearsed', () => {
    const { ctx, log } = fakeCanvas();
    runCard(CARD).draw(ctx, 0);
    expect(log.painted).toBeGreaterThan(4);
    expect(layers).toBe(0);
  });

  it('is carried in finished layers after that, whoever asked for the rehearsal', async () => {
    const card = runCard(CARD);
    await Promise.all([card.rehearse!(), card.rehearse!()]);
    const made = layers;
    await card.rehearse!();
    expect(layers).toBe(made);

    const { ctx, log } = fakeCanvas();
    card.draw(ctx, 0.5);
    expect(log.painted).toBe(2); // the number in the sun counts up, and what it is out of
    expect(log.laid).toBe(made);
  });

  it('ends as one picture painted in one go, the same that goes to friends', async () => {
    const card = runCard(CARD);
    const [first, last] = [fakeCanvas(), fakeCanvas()];
    card.draw(first.ctx, 1);
    await card.rehearse!();
    card.draw(last.ctx, 1);
    expect(last.log).toEqual(first.log);
  });

  it('goes on in its layers when the finished picture goes to friends in the middle of the entrance', async () => {
    const [card, screen] = [runCard(CARD), fakeCanvas()];
    card.draw(screen.ctx, 0);
    await card.rehearse!();
    const made = layers;

    card.draw(fakeCanvas().ctx, 1); // the share button paints on a canvas of its own
    expect(frame(card, screen, 0.5)).toEqual({ painted: 2, laid: made });

    card.draw(screen.ctx, 1);
    expect(frame(card, screen, 0.5).painted).toBeGreaterThan(2); // the show is over: nothing is carried any longer
  });

  it('does not start a rehearsal over when the finished picture goes to friends in the middle of it', async () => {
    const [card, screen] = [runCard(CARD), fakeCanvas()];
    card.draw(screen.ctx, 0);
    const underWay = card.rehearse!();
    card.draw(fakeCanvas().ctx, 1);
    await Promise.all([underWay, card.rehearse!()]);
    expect(frame(card, screen, 0.5)).toEqual({ painted: 2, laid: layers });
  });

  it('holds on to nothing once the finished picture is on the screen, not even a rehearsal that was under way', async () => {
    const [card, screen] = [runCard(CARD), fakeCanvas()];
    const underWay = card.rehearse!();
    card.draw(screen.ctx, 1); // no entrance: the screen asks for less motion
    await underWay;
    expect(frame(card, screen, 0.5).painted).toBeGreaterThan(2);
  });
});

describe('the signs over what he ran into', () => {
  /** Where they stand. Every letter is 30 wide. */
  const signsOf = (...crashes: RunCardContent['crashes']): readonly { readonly x: number; readonly y: number }[] => {
    let pen = { x: 0, y: 0 };
    const written = new Map<string, typeof pen>();
    const { ctx } = fakeCanvas({
      measureText: (text: string) => ({ width: 30 * text.length }),
      translate: (x: number, y: number) => void (pen = { x, y }),
      fillText: (text: string) => void written.set(text, pen),
    });
    runCard({ ...CARD, crashes }).draw(ctx, 1);
    return crashes.map(({ sign }) => written.get(sign)!);
  };

  it('stay in their places while all the words are short, also at the very edge of the card', () => {
    const signs = signsOf({ obstacle: 'sink', sign: 'SINK' }, { obstacle: 'vest', sign: 'VEST' }, { obstacle: 'whale', sign: 'WHALE' });
    expect(signs.map(({ x }) => x)).toEqual([687, 841, 995]);
  });

  it('make room for each other as soon as there is a long word among them', () => {
    const [left, middle, right] = signsOf({ obstacle: 'jola', sign: 'JOLA' }, { obstacle: 'vaca', sign: 'V-V-VACA' }, { obstacle: 'puerta', sign: 'PUERTA' });
    expect(middle!.y).toBeLessThan(Math.min(left!.y, right!.y));
    expect(right!.x).toBeLessThan(995);
  });
});

describe('a card with something that does not come', () => {
  const IMAGE = {} as HTMLImageElement;
  const CLOUDS = '/run/clouds.webp';
  /** How long a tap counts for the browser: later than that the share sheet does not open. */
  const TAP_MS = 5000;

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is drawn and shared without a picture that never comes', async () => {
    const card = runCard(CARD, createArtStore((file: string) => (file === CLOUDS ? never<HTMLImageElement>() : Promise.resolve(IMAGE)), vi.fn()));
    const [loaded, shared] = [vi.fn(), vi.fn()];
    void card.load().then(loaded);
    void renderPicture(card).then(shared);
    await vi.advanceTimersByTimeAsync(TAP_MS);
    expect(loaded).toHaveBeenCalledOnce();
    expect(shared).toHaveBeenCalledExactlyOnceWith(expect.any(File));
  });

  it('asks again for that picture when it is shared', async () => {
    let clouds = never<HTMLImageElement>();
    const card = runCard(CARD, createArtStore((file: string) => (file === CLOUDS ? clouds : Promise.resolve(IMAGE)), vi.fn()));
    void card.load();
    await vi.advanceTimersByTimeAsync(TAP_MS);
    expect(card.isReady!()).toBe(false);

    clouds = Promise.resolve(IMAGE);
    const shared = vi.fn();
    void renderPicture(card).then(shared);
    await vi.advanceTimersByTimeAsync(0);
    expect(shared).toHaveBeenCalledOnce();
    expect(card.isReady!()).toBe(true);
  });

  it('is drawn and shared without fonts that never come', async () => {
    stubDocument({ load: never, check: () => false });
    const card = runCard(CARD, createArtStore(() => Promise.resolve(IMAGE), vi.fn()));
    const shared = vi.fn();
    void renderPicture(card).then(shared);
    await vi.advanceTimersByTimeAsync(TAP_MS);
    expect(shared).toHaveBeenCalledOnce();
  });
});
