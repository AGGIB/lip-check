import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraFiles } from './cameraFiles';
import { createEngineKeeper, ENGINE } from './engineKeeper';
import type { FaceEngine } from './faceEngine';
import { fakeEngine, VIDEO } from './testing/fakeEngine';

type Kind = 'worker' | 'GPU' | 'CPU';
const files: CameraFiles = { engineUrl: 'blob:engine', modelBytes: new Uint8Array() };

/** Makes engines on demand and remembers them, so a test can take the graphics away from any of them. */
function factory(refuse: readonly Kind[] = []) {
  const made: { readonly kind: Kind; readonly engine: ReturnType<typeof fakeEngine> }[] = [];
  const create = async (kind: Kind): Promise<FaceEngine> => {
    if (refuse.includes(kind)) throw new Error(`no ${kind}`);
    const engine = fakeEngine();
    made.push({ kind, engine });
    return engine;
  };
  const makers = {
    load: vi.fn(async () => files),
    worker: vi.fn((_: CameraFiles) => create('worker')),
    page: vi.fn((_: CameraFiles, delegate: 'GPU' | 'CPU') => create(delegate)),
  };
  return { made, makers, kinds: () => made.map(({ kind }) => kind), lose: () => made.at(-1)!.engine.loseGraphics() };
}

/** A worker that keeps the keeper waiting longer than a learner should, until the test lets it arrive. */
function lateWorker(makers: ReturnType<typeof factory>['makers']) {
  const engine = fakeEngine();
  let ready = (_: FaceEngine): void => undefined;
  const arriving = new Promise<FaceEngine>((resolve) => (ready = resolve));
  makers.worker.mockReturnValueOnce(arriving);
  const arrive = async (): Promise<void> => {
    ready(engine);
    await arriving;
  };
  return { engine, arrive };
}

describe('engine keeper', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('makes one engine for every screen', async () => {
    const { makers, kinds } = factory();
    const keeper = createEngineKeeper(makers);
    const [first, second] = await Promise.all([keeper.get(), keeper.get()]);
    expect(second).toBe(first);
    expect(await keeper.get()).toBe(first);
    expect(kinds()).toEqual(['worker']);
  });

  it('looks on the page where workers cannot, and without the GPU where there is none', async () => {
    const old = factory(['worker']);
    await createEngineKeeper(old.makers).get();
    expect(old.kinds()).toEqual(['GPU']);

    const bare = factory(['worker', 'GPU']);
    const keeper = createEngineKeeper(bare.makers);
    await keeper.get();
    bare.lose();
    await keeper.get();
    expect(bare.kinds()).toEqual(['CPU', 'CPU']);
    expect(bare.makers.worker, 'what did not work is not tried again').toHaveBeenCalledTimes(1);
  });

  it('uses the processor for one round when the worker is late, then asks the worker again', async () => {
    vi.useFakeTimers();
    const { made, makers, kinds } = factory();
    const late = fakeEngine();
    let ready = (_: FaceEngine): void => undefined;
    makers.worker.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
    const keeper = createEngineKeeper(makers);
    const first = keeper.get();
    await vi.advanceTimersByTimeAsync(ENGINE.patienceMs);
    expect(await first).toBe(made[0]!.engine);
    expect(kinds()).toEqual(['CPU']);

    ready(late);
    await (await keeper.get()).look(VIDEO, 1);
    expect(late.look, 'the one that was late, not another').toHaveBeenCalledTimes(1);
    expect(makers.worker).toHaveBeenCalledTimes(1);
    expect(made[0]!.engine.close).toHaveBeenCalledTimes(1);
    await keeper.get();
    expect(kinds()).toEqual(['CPU']);
  });

  it('closes a late worker that nobody will take, when the processor fails too and the page takes over', async () => {
    vi.useFakeTimers();
    const { makers, kinds } = factory(['CPU']);
    const late = lateWorker(makers);
    const first = createEngineKeeper(makers).get();
    await vi.advanceTimersByTimeAsync(ENGINE.patienceMs);
    await first;
    expect(kinds()).toEqual(['GPU']);

    await late.arrive();
    expect(late.engine.close, 'else it keeps its graphics and its model for the rest of the visit').toHaveBeenCalledTimes(1);
  });

  it('closes a late worker that nobody will take, when nothing else starts either, and asks a new one next time', async () => {
    vi.useFakeTimers();
    const { makers, kinds } = factory(['GPU', 'CPU']);
    const late = lateWorker(makers);
    const keeper = createEngineKeeper(makers);
    const failed = expect(keeper.get()).rejects.toThrow('no CPU');
    await vi.advanceTimersByTimeAsync(ENGINE.patienceMs);
    await failed;

    await late.arrive();
    expect(late.engine.close).toHaveBeenCalledTimes(1);
    await keeper.get();
    expect(kinds()).toEqual(['worker']);
  });

  it('replaces a worker that lost its graphics while the learner was reading the first screen', async () => {
    const { makers, kinds, made } = factory();
    const early = fakeEngine();
    early.loseGraphics();
    makers.worker.mockResolvedValueOnce(early);
    expect((await createEngineKeeper(makers).get()).lost()).toBe(false);
    expect(early.close).toHaveBeenCalledTimes(1);
    expect(kinds()).toEqual(['worker']);
    expect(made[0]!.engine.close).not.toHaveBeenCalled();
  });

  it('replaces an engine that lost its graphics between two rounds, in the same place', async () => {
    const { makers, kinds, lose, made } = factory();
    const keeper = createEngineKeeper(makers);
    await keeper.get();
    lose();
    expect((await keeper.get()).lost()).toBe(false);
    expect(kinds()).toEqual(['worker', 'worker']);
    expect(made[0]!.engine.close).toHaveBeenCalledTimes(1);
  });

  it('comes back in the worker however many times the phone is locked', async () => {
    const { makers, kinds, lose } = factory();
    let now = 0;
    const keeper = createEngineKeeper(makers, () => now);
    await keeper.get();
    for (let i = 0; i < 6; i += 1) {
      now += ENGINE.calmMs + 1;
      lose();
      expect(keeper.replaceBroken()).toBe(true);
      expect((await keeper.get()).lost()).toBe(false);
    }
    expect(new Set(kinds())).toEqual(new Set(['worker']));
  });

  it('leaves a place that breaks again and again, and asks the learner before it goes on for ever', async () => {
    const { makers, kinds, lose } = factory();
    const keeper = createEngineKeeper(makers, () => 1000);
    await keeper.get();
    const restarts: boolean[] = [];
    for (let i = 0; i <= ENGINE.maxRestarts; i += 1) {
      lose();
      restarts.push(keeper.replaceBroken());
      expect((await keeper.get()).lost(), 'a working engine all the same').toBe(false);
    }
    expect(restarts).toEqual([...Array<boolean>(ENGINE.maxRestarts).fill(true), false]);
    expect(kinds()).toEqual(['worker', 'worker', 'GPU', 'CPU', 'CPU']);
  });

  it('leaves a place at once when the engine fails there with its graphics in place', async () => {
    const { makers, kinds } = factory();
    const keeper = createEngineKeeper(makers);
    await keeper.get();
    expect(keeper.replaceBroken()).toBe(true);
    await keeper.get();
    expect(kinds()).toEqual(['worker', 'GPU']);
  });

  it('tries everything again after a start that failed altogether, such as without a network', async () => {
    const { makers, kinds } = factory();
    const offline = new Error('offline');
    const keeper = createEngineKeeper(makers);
    makers.load.mockRejectedValueOnce(offline);
    await expect(keeper.get()).rejects.toThrow('offline');

    makers.worker.mockRejectedValueOnce(offline);
    makers.page.mockRejectedValueOnce(offline).mockRejectedValueOnce(offline);
    await expect(keeper.get()).rejects.toThrow('offline');

    await expect(keeper.get()).resolves.toBeDefined();
    expect(kinds()).toEqual(['worker']);
  });
});
