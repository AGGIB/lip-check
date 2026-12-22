import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraFiles } from './cameraFiles';
import { createGpuWarmUp, WARM_UP } from './gpuWarmUp';

const files: CameraFiles = { engineUrl: 'blob:engine', modelBytes: new Uint8Array([1, 2, 3]) };

function fakeWorker() {
  const worker = { onmessage: null as (() => void) | null, onerror: null as (() => void) | null, postMessage: vi.fn(), terminate: vi.fn() };
  return { worker, make: vi.fn(() => worker as unknown as Worker) };
}

describe('gpu warm-up', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('hands the downloaded files to the worker and lets it go when it is done', async () => {
    const { worker, make } = fakeWorker();
    const done = createGpuWarmUp(make).start(files);
    expect(worker.postMessage).toHaveBeenCalledWith(expect.objectContaining({ engineUrl: 'blob:engine', modelBytes: files.modelBytes }));
    worker.onmessage?.();
    await expect(done).resolves.toBeUndefined();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('runs once, however many screens ask for it', () => {
    const { make } = fakeWorker();
    const warm = createGpuWarmUp(make);
    expect(warm.start(files)).toBe(warm.start(files));
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('never stands in the way: a broken worker, a missing one or a slow one only ends the warm-up', async () => {
    const broken = fakeWorker();
    const first = createGpuWarmUp(broken.make).start(files);
    broken.worker.onerror?.();
    await expect(first).resolves.toBeUndefined();

    await expect(createGpuWarmUp(() => { throw new Error('no workers here'); }).start(files)).resolves.toBeUndefined();

    const slow = fakeWorker();
    const last = createGpuWarmUp(slow.make).start(files);
    await vi.advanceTimersByTimeAsync(WARM_UP.giveUpMs);
    await expect(last).resolves.toBeUndefined();
    expect(slow.worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('keeps a learner with an open camera waiting only so long, and goes on in the background', async () => {
    const { worker, make } = fakeWorker();
    const warm = createGpuWarmUp(make);
    const patient = warm.readySoon(files);
    await vi.advanceTimersByTimeAsync(WARM_UP.patienceMs);
    await expect(patient).resolves.toBe(false);
    expect(worker.terminate).not.toHaveBeenCalled();
    worker.onmessage?.();
    await expect(warm.readySoon(files)).resolves.toBe(true);
  });
});
