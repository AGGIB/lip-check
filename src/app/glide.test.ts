import { afterEach, describe, expect, test, vi } from 'vitest';
import { glide, glideOver } from './glide';

type Update = () => void;

interface FakeStage {
  readonly bottom: number;
  /** The painted world in it, once it is there: it may reach below the stage, and it is 330 px high at full size. */
  readonly world?: { readonly bottom: number; readonly height: number };
}

const small: FakeStage = { bottom: 418, world: { bottom: 443, height: 241 } };
const full: FakeStage = { bottom: 664, world: { bottom: 654, height: 330 } };

const running: (() => void)[] = [];

/** A page with one stage before the change, and another one after it. */
function page(stages: readonly (FakeStage | null)[], { hidden = false, modern = true, videos = [] as readonly unknown[] } = {}) {
  const stills: { readonly remove: () => void }[] = [];
  const transitions: { readonly update: Update; readonly end: () => void }[] = [];
  const style = new Map<string, string>();
  let seen = 0;
  const root = {
    dataset: {} as Record<string, string | undefined>,
    style: { setProperty: (name: string, value: string) => style.set(name, value), removeProperty: (name: string) => style.delete(name) },
  };
  const startViewTransition = (update: Update) => {
    let end = (): void => undefined;
    const finished = new Promise<void>((resolve) => {
      end = resolve;
    });
    transitions.push({ update, end });
    running.push(end);
    return { ready: Promise.reject(new Error('cut short')), finished };
  };
  const querySelector = () => {
    const stage = stages[Math.min(seen++, stages.length - 1)];
    if (!stage) return null;
    const { bottom, world } = stage;
    return { getBoundingClientRect: () => ({ bottom }), querySelector: () => (world ? { getBoundingClientRect: () => world } : null) };
  };
  const frames: (() => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (frame: () => void) => frames.push(frame));
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '#fff6de' }));
  const createElement = () => {
    const still = { style: {}, remove: vi.fn(), getContext: () => null };
    stills.push(still);
    return still;
  };
  vi.stubGlobal('document', { hidden, documentElement: root, querySelector, querySelectorAll: () => videos, createElement, ...(modern ? { startViewTransition } : {}) });
  const nextFrame = async (): Promise<void> => {
    frames.splice(0).forEach((frame) => frame());
    await settled();
  };
  return { transitions, root, style, stills, nextFrame };
}

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(async () => {
  running.splice(0).forEach((end) => end());
  await settled(); // nothing of one test is still moving in the next one
  vi.unstubAllGlobals();
});

describe('glide', () => {
  test('changes the screen at once where the browser cannot animate it', () => {
    const { root } = page([small], { modern: false });
    const change = vi.fn();

    glide('curtain', change);

    expect(change).toHaveBeenCalledTimes(1);
    expect(root.dataset.glide).toBeUndefined();
  });

  test('changes the screen at once while nobody is looking', () => {
    const { transitions } = page([small], { hidden: true });
    const change = vi.fn();

    glide('curtain', change);

    expect(change).toHaveBeenCalledTimes(1);
    expect(transitions).toHaveLength(0);
  });

  test('tells the styles how far the ground of the stage has moved, and the colour of the sky above the old one', () => {
    const { transitions, root, style } = page([small, full]);
    const change = vi.fn();

    glide('curtain', change);
    expect(change).not.toHaveBeenCalled(); // the browser takes a picture of the old screen first
    transitions[0]!.update();

    expect(change).toHaveBeenCalledTimes(1);
    expect(root.dataset.glide).toBe('curtain');
    expect(style.get('--glide-from')).toBe('-246px');
    expect(style.get('--glide-sink')).toBe('0px');
    expect(style.get('--glide-sky')).toBe('#fff6de');
  });

  test('lays two worlds of one size over each other at the road, so that the cat in them stays one cat', () => {
    const { transitions, style } = page([{ bottom: 290, world: { bottom: 316, height: 330 } }, full]);

    glide('curtain', () => undefined);
    transitions[0]!.update();

    // The road lies 48 px above the edge of the old stage, and 84 px above that of the new one.
    expect(parseFloat(style.get('--glide-sink')!)).toBeCloseTo(-36);
    expect(parseFloat(style.get('--glide-from')!)).toBeCloseTo(290 - 48 - (664 - 84));
  });

  test('goes by the edges of the stages while one of them is still empty', () => {
    const { transitions, style } = page([{ bottom: 290 }, full]);

    glide('curtain', () => undefined);
    transitions[0]!.update();

    expect(style.get('--glide-from')).toBe('-374px');
    expect(style.get('--glide-sink')).toBe('0px');
  });

  describe('with a camera on the old screen, whose picture Safari lets go out too early', () => {
    const camera = () => ({ readyState: 4, style: {}, after: vi.fn() });

    test('lays a still picture over it, and starts when that is on the screen', async () => {
      const video = camera();
      const { transitions, root, stills, nextFrame } = page([full, small], { videos: [video] });

      glide('curtain', () => undefined);
      expect(video.after).toHaveBeenCalledWith(stills[0]);
      await nextFrame(); // paints it
      expect(transitions).toHaveLength(0);
      expect(root.dataset.glide).toBeUndefined();

      await nextFrame();
      expect(transitions).toHaveLength(1);
      expect(root.dataset.glide).toBe('curtain');
    });

    test('takes it off again when the screen has changed', async () => {
      const { transitions, stills, nextFrame } = page([full, small], { videos: [camera()] });

      glide('curtain', () => expect(stills[0]!.remove).not.toHaveBeenCalled());
      await nextFrame();
      await nextFrame();
      transitions[0]!.update();

      expect(stills[0]!.remove).toHaveBeenCalledTimes(1);
    });

    test('is on its way from the first moment for whoever waits for the end', async () => {
      const { transitions, nextFrame } = page([full, small], { videos: [camera()] });
      const after = vi.fn();

      glide('curtain', () => undefined);
      void glideOver().then(after);
      await nextFrame();
      await nextFrame();
      expect(after).not.toHaveBeenCalled();

      transitions[0]!.end();
      await settled();
      expect(after).toHaveBeenCalledTimes(1);
    });
  });

  test('paints no ground under a stage that comes in over a screen without one, and takes that back', async () => {
    const { transitions, style } = page([null, full]);

    glide('curtain', () => undefined);
    transitions[0]!.update();
    expect(style.get('--glide-ground')).toBe('transparent');

    transitions[0]!.end();
    await settled();
    expect(style.size).toBe(0);
  });

  test('leaves the ground between two stages as it is', () => {
    const { transitions, style } = page([small, full]);

    glide('curtain', () => undefined);
    transitions[0]!.update();

    expect(style.has('--glide-ground')).toBe(false);
  });

  test('leaves nothing behind when it is over', async () => {
    const { transitions, root, style } = page([small, full]);

    glide('curtain', () => undefined);
    transitions[0]!.update();
    transitions[0]!.end();
    await settled();

    expect(root.dataset.glide).toBeUndefined();
    expect(style.size).toBe(0);
  });

  test('keeps the look of the next change when that one comes before the end of the last', async () => {
    const { transitions, root } = page([small, full]);

    glide('curtain', () => undefined);
    glide('frame', () => undefined);
    transitions[0]!.end();
    await settled();

    expect(root.dataset.glide).toBe('frame');
  });
});

describe('glideOver', () => {
  test('does not hold anybody up while no screen is changing', async () => {
    const after = vi.fn();

    void glideOver().then(after);
    await settled();

    expect(after).toHaveBeenCalledTimes(1);
  });

  test('comes when the new screen is in its place, also for those who ask while it is being put up', async () => {
    const { transitions } = page([small, full]);
    const after = vi.fn();

    glide('frame', () => void glideOver().then(after));
    transitions[0]!.update();
    await settled();
    expect(after).not.toHaveBeenCalled();

    transitions[0]!.end();
    await settled();
    expect(after).toHaveBeenCalledTimes(1);
  });

  test('has nothing to wait for once that is over', async () => {
    const { transitions } = page([small, full]);
    glide('frame', () => undefined);
    transitions[0]!.end();
    await settled();
    const after = vi.fn();

    void glideOver().then(after);
    await settled();

    expect(after).toHaveBeenCalledTimes(1);
  });
});
