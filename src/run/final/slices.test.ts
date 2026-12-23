import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { slices } from './slices';

let now = 0;
let frames: (() => void)[] = [];

beforeEach(() => {
  [now, frames] = [1000, []];
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (next: () => void) => frames.push(next));
});
afterEach(() => vi.unstubAllGlobals());

const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('work in slices', () => {
  it('goes on at once while there is still time in this frame', async () => {
    const pause = slices();
    now += 7;
    await pause();
    expect(frames).toHaveLength(0);
  });

  it('leaves the rest for the next frame when the time is used up, and then has a whole slice again', async () => {
    const pause = slices();
    const goesOn = vi.fn();
    now += 9;
    void pause().then(goesOn);
    await settled();
    expect(goesOn).not.toHaveBeenCalled();

    now += 10;
    frames.forEach((next) => next());
    await settled();
    expect(goesOn).toHaveBeenCalledTimes(1);

    now += 7;
    await pause();
    expect(frames).toHaveLength(1);
  });
});
