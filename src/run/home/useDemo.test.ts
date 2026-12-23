import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playDemo } from './useDemo';

/** A stage that writes down what it is asked to do, on the clock of the test. */
function stage(dressed: Promise<boolean>) {
  let gone = false;
  const motion = { approach: vi.fn(), leap: vi.fn(), settle: vi.fn() };
  const show = vi.fn();
  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  void playDemo({ motion, show, wait, dressed: () => dressed, left: () => gone });
  const done = (): readonly number[] => [motion.approach, motion.leap, motion.settle, show].map((asked) => asked.mock.calls.length);
  return { motion, done, leave: () => void (gone = true) };
}

/** A wait for the pictures that ends when the test says so. */
function coming(): readonly [Promise<boolean>, (arrived: boolean) => void] {
  let arrive: (arrived: boolean) => void = () => undefined;
  return [new Promise((resolve) => (arrive = resolve)), (arrived) => arrive(arrived)];
}

describe('playDemo', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('does not jump before every face he makes on the way can be shown', async () => {
    const [pictures, arrive] = coming();
    const { motion } = stage(pictures);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(motion.approach).not.toHaveBeenCalled();
    expect(motion.leap).not.toHaveBeenCalled();

    arrive(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(motion.approach).toHaveBeenCalledExactlyOnceWith(2500);
    expect(motion.leap).toHaveBeenCalledOnce();
  });

  it('does not play at all without them: a cat without a head is worse than one that only stands there', async () => {
    const { done } = stage(Promise.resolve(false));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(done()).toEqual([0, 0, 0, 0]);
  });

  it('does nothing once the home screen is left during the wait', async () => {
    const [pictures, arrive] = coming();
    const { done, leave } = stage(pictures);
    leave();
    arrive(true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(done()).toEqual([0, 0, 0, 0]);
  });
});
