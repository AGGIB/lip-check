import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { describe, expect, it, vi } from 'vitest';
import { createEngineKeeper, ENGINE, type FaceEngine } from './engineKeeper';
import type { Delegate } from './landmarkerOptions';

/** Makes engines on demand and remembers them, so a test can take the graphics away from any of them. */
function factory(refuse: readonly Delegate[] = []) {
  const made: { readonly delegate: Delegate; readonly close: ReturnType<typeof vi.fn>; lost: boolean }[] = [];
  const create = async (delegate: Delegate): Promise<FaceEngine> => {
    if (refuse.includes(delegate)) throw new Error(`no ${delegate}`);
    const entry = { delegate, close: vi.fn(), lost: false };
    made.push(entry);
    return { landmarker: { close: entry.close } as unknown as FaceLandmarker, lost: () => entry.lost };
  };
  return { made, create, delegates: () => made.map(({ delegate }) => delegate) };
}
const ready = async (): Promise<boolean> => true;

describe('engine keeper', () => {
  it('makes one engine for every screen', async () => {
    const { create, delegates } = factory();
    const keeper = createEngineKeeper(create, ready);
    const [first, second] = await Promise.all([keeper.get(), keeper.get()]);
    expect(second).toBe(first);
    expect(await keeper.get()).toBe(first);
    expect(delegates()).toEqual(['GPU']);
  });

  it('works without the GPU where there is none', async () => {
    const { create, delegates } = factory(['GPU']);
    await createEngineKeeper(create, ready).get();
    expect(delegates()).toEqual(['CPU']);
  });

  it('uses the processor for one round when the GPU is late, then asks the GPU again', async () => {
    const { create, delegates, made } = factory();
    const keeper = createEngineKeeper(create, vi.fn(ready).mockResolvedValueOnce(false));
    await keeper.get();
    await keeper.get();
    await keeper.get();
    expect(delegates()).toEqual(['CPU', 'GPU']);
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
  });

  it('replaces an engine that lost its graphics between two rounds, and stays on the GPU', async () => {
    const { create, delegates, made } = factory();
    const keeper = createEngineKeeper(create, ready);
    await keeper.get();
    made[0]!.lost = true;
    expect((await keeper.get()).lost()).toBe(false);
    expect(delegates()).toEqual(['GPU', 'GPU']);
  });

  it('comes back on the GPU however many times the phone is locked', async () => {
    const { create, delegates, made } = factory();
    let now = 0;
    const keeper = createEngineKeeper(create, ready, () => now);
    await keeper.get();
    for (let i = 0; i < 6; i += 1) {
      now += ENGINE.calmMs + 1;
      made.at(-1)!.lost = true;
      expect(keeper.replaceBroken()).toBe(true);
      expect((await keeper.get()).lost()).toBe(false);
    }
    expect(new Set(delegates())).toEqual(new Set(['GPU']));
  });

  it('leaves a GPU that breaks again and again, and asks the learner before it goes on for ever', async () => {
    const { create, delegates, made } = factory();
    const keeper = createEngineKeeper(create, ready, () => 1000);
    await keeper.get();
    const restarts: boolean[] = [];
    for (let i = 0; i <= ENGINE.maxRestarts; i += 1) {
      made.at(-1)!.lost = true;
      restarts.push(keeper.replaceBroken());
      expect((await keeper.get()).lost(), 'a working engine all the same').toBe(false);
    }
    expect(restarts).toEqual([...Array<boolean>(ENGINE.maxRestarts).fill(true), false]);
    expect(delegates().slice(0, 3)).toEqual(['GPU', 'GPU', 'CPU']);
  });

  it('leaves the GPU at once when the engine fails with its graphics in place', async () => {
    const { create, delegates } = factory();
    const keeper = createEngineKeeper(create, ready);
    await keeper.get();
    expect(keeper.replaceBroken()).toBe(true);
    await keeper.get();
    expect(delegates()).toEqual(['GPU', 'CPU']);
  });

  it('tries again after a failed start', async () => {
    const { create } = factory();
    const keeper = createEngineKeeper(create, vi.fn(ready).mockRejectedValueOnce(new Error('offline')));
    await expect(keeper.get()).rejects.toThrow('offline');
    await expect(keeper.get()).resolves.toBeDefined();
  });
});
