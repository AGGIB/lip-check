import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Course } from '../../drills/drills';
import { demoOf, mouthFor } from './demo';
import { playDemo, type Demo } from './useDemo';

/** A stage that writes down what it is asked to do, on the clock of the test. */
function stage(dressed: Promise<boolean>, course: Course = 'en') {
  let gone = false;
  const motion = { approach: vi.fn(), leap: vi.fn(), settle: vi.fn() };
  const show = vi.fn();
  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  void playDemo({ steps: demoOf(course), motion, show, wait, dressed: () => dressed, left: () => gone });
  const done = (): readonly number[] => [motion.approach, motion.leap, motion.settle, show].map((asked) => asked.mock.calls.length);
  return { motion, show, done, leave: () => void (gone = true) };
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

  it('plays the words of the course that is being learned', async () => {
    const { motion, show } = stage(Promise.resolve(true), 'es');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(motion.settle.mock.calls.slice(0, 4)).toEqual([['fly', 'jelado'], ['crash', 'jelado'], ['fly', 'vaso'], ['crash', 'vaso']]);
    const first = (show.mock.calls[0]![0] as (demo: Demo) => Demo)({ step: demoOf('en')[0]!, speaking: true, tone: 'bad', outfits: ['sink'] });
    expect(first, 'nothing of the other course stays on him').toEqual({ step: demoOf('es')[0], speaking: false, tone: 'plain', outfits: [] });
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

describe('the mouth of the sun', () => {
  const mouths = (course: Course) => demoOf(course).map(({ says, mouth }) => [says, mouth]);

  it('shows what the word needs, and what the accent does instead', () => {
    expect(mouths('en')).toEqual([['think', 'tongue'], ['sink', 'teeth'], ['west', 'round'], ['vest', 'teeth']]);
    expect(mouths('es')).toEqual([['helado', 'open'], ['jelado', 'cough'], ['vaso', 'closed'], ['v-v-vaso', 'buzz']]);
  });

  it('knows a mouth for every sound, whichever words the demo begins with', () => {
    expect(mouthFor('V', null)).toBe('teeth');
    expect(mouthFor('O', null)).toBe('round');
    expect(mouthFor('O', 'oAsA')).toBe('open');
  });
});
