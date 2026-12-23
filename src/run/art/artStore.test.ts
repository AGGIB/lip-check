import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atMost, createArtStore } from './artStore';

describe('createArtStore', () => {
  it('asks for every picture once, however many screens want it', async () => {
    const open = vi.fn((file: string) => Promise.resolve(`picture of ${file}`));
    const art = createArtStore(open, vi.fn());

    const [first, second] = await Promise.all([art.load(['road', 'cat']), art.load(['cat', 'road', 'road'])]);
    await art.load(['road']);

    expect(open.mock.calls.map(([file]) => file)).toEqual(['road', 'cat']);
    expect(first).toEqual(new Map([['road', 'picture of road'], ['cat', 'picture of cat']]));
    expect(second.get('cat')).toBe('picture of cat');
  });

  it('knows at once what can be shown right now', async () => {
    const art = createArtStore((file: string) => Promise.resolve(file), vi.fn());

    expect(art.has(['road'])).toBe(false);
    const coming = art.load(['road']);
    expect(art.has(['road'])).toBe(false);
    await coming;

    expect(art.has(['road'])).toBe(true);
    expect(art.has(['road', 'cat'])).toBe(false);
    expect(art.has([])).toBe(true);
    expect(art.get(['road', 'cat'])).toEqual(new Map([['road', 'road']]));
  });

  it('goes on without a picture that did not arrive, says so, and asks for it again next time', async () => {
    const lost = new Error('offline');
    const open = vi.fn((file: string) => Promise.resolve(file)).mockRejectedValueOnce(lost);
    const onError = vi.fn();
    const art = createArtStore(open, onError);

    const before = await art.load(['road', 'cat']);
    expect([...before.keys()]).toEqual(['cat']);
    expect(onError).toHaveBeenCalledExactlyOnceWith('road', lost);
    expect(art.has(['road'])).toBe(false);

    const after = await art.load(['road', 'cat']);
    expect([...after.keys()]).toEqual(['road', 'cat']);
    expect(open).toHaveBeenCalledTimes(3);
  });
});

const never = <T>(): Promise<T> => new Promise<T>(() => undefined);

function deferred<T>() {
  let [resolve, reject] = [(_: T): void => undefined, (_: unknown): void => undefined];
  const promise = new Promise<T>((yes, no) => void ([resolve, reject] = [yes, no]));
  return { promise, resolve, reject };
}

describe('createArtStore, for those who cannot wait', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('waits for a picture no longer than it was asked to, says so, and asks for it again next time', async () => {
    const open = vi.fn((file: string) => Promise.resolve(file)).mockReturnValueOnce(never());
    const onError = vi.fn();
    const art = createArtStore(open, onError);

    const late = vi.fn();
    void art.load(['road', 'cat'], 1000).then(late);
    await vi.advanceTimersByTimeAsync(999);
    expect(late).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(late).toHaveBeenCalledExactlyOnceWith(new Map([['cat', 'cat']]));
    expect(onError).toHaveBeenCalledExactlyOnceWith('road', expect.any(Error));

    const after = vi.fn();
    void art.load(['road', 'cat'], 1000).then(after);
    await vi.advanceTimersByTimeAsync(0);
    expect(after).toHaveBeenCalledExactlyOnceWith(new Map([['road', 'road'], ['cat', 'cat']]));
    expect(open).toHaveBeenCalledTimes(3);
  });

  it('keeps a late picture that comes after all, and does not ask for it again', async () => {
    const road = deferred<string>();
    const open = vi.fn((file: string) => Promise.resolve(file)).mockReturnValueOnce(road.promise);
    const art = createArtStore(open, vi.fn());

    void art.load(['road'], 1000);
    await vi.advanceTimersByTimeAsync(1000);
    road.resolve('road, late');
    await vi.advanceTimersByTimeAsync(0);
    expect(art.has(['road'])).toBe(true);

    const after = vi.fn();
    void art.load(['road'], 1000).then(after);
    await vi.advanceTimersByTimeAsync(0);
    expect(after).toHaveBeenCalledExactlyOnceWith(new Map([['road', 'road, late']]));
    expect(open).toHaveBeenCalledOnce();
  });

  it('asks for a picture once at a time, even when the request that was late fails after all', async () => {
    const [first, second] = [deferred<string>(), deferred<string>()];
    const open = vi.fn<(file: string) => Promise<string>>().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const art = createArtStore(open, vi.fn());

    void art.load(['road'], 1000);
    await vi.advanceTimersByTimeAsync(1000);
    const [again, third] = [vi.fn(), vi.fn()];
    void art.load(['road'], 1000).then(again);
    first.reject(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    void art.load(['road'], 1000).then(third);
    second.resolve('road');
    await vi.advanceTimersByTimeAsync(0);

    expect(open).toHaveBeenCalledTimes(2);
    expect([again, third].map((load) => load.mock.calls)).toEqual([[[new Map([['road', 'road']])]], [[new Map([['road', 'road']])]]]);
  });

  it('waits as long as it takes when nobody said how long', async () => {
    const road = deferred<string>();
    const art = createArtStore(() => road.promise, vi.fn());

    const loaded = vi.fn();
    void art.load(['road']).then(loaded);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(loaded).not.toHaveBeenCalled();
    road.resolve('road');
    await vi.advanceTimersByTimeAsync(0);
    expect(loaded).toHaveBeenCalledExactlyOnceWith(new Map([['road', 'road']]));
  });
});

describe('atMost', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('is over when the work is, or when patience runs out', async () => {
    const [quick, slow] = [vi.fn(), vi.fn()];
    void atMost(Promise.resolve(), 1000).then(quick);
    void atMost(new Promise(() => undefined), 1000).then(slow);

    await vi.advanceTimersByTimeAsync(999);
    expect(quick).toHaveBeenCalledOnce();
    expect(slow).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(slow).toHaveBeenCalledOnce();
  });

  it('does not hold on to work that failed', async () => {
    const over = vi.fn();
    void atMost(Promise.reject(new Error('offline')), 1000).then(over);
    await vi.advanceTimersByTimeAsync(0);
    expect(over).toHaveBeenCalledOnce();
  });
});
