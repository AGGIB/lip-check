import { statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CAMERA_FILES, CameraDownloadError, createCameraFiles } from './cameraFiles';

/** A response whose body the test feeds by hand, like a slow connection would. */
function slowResponse() {
  let feed!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (controller) => void (feed = controller) });
  return {
    response: new Response(body),
    arrive: async (bytes: number) => {
      feed.enqueue(new Uint8Array(bytes).fill(7));
      await settle();
    },
    end: async () => {
      feed.close();
      await settle();
    },
    drop: async () => {
      feed.error(new TypeError('network lost'));
      await settle();
    },
  };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function slowServer() {
  const engine = slowResponse();
  const model = slowResponse();
  const fetchFile = vi.fn(async (url: string) => (url.endsWith('.wasm') ? engine : model).response);
  return { engine, model, fetchFile };
}
const { engine: ENGINE, model: MODEL } = CAMERA_FILES;

describe('camera files', () => {
  it('knows the exact size of the files it ships, so the percentage is true', () => {
    for (const file of [ENGINE, MODEL]) expect(statSync(`public/${file.path}`).size, file.path).toBe(file.bytes);
  });

  it('has nothing to show before the download starts', () => {
    expect(createCameraFiles(slowServer().fetchFile).percent()).toBe(0);
  });

  it('counts each file by what it costs to download, not by its unpacked size', async () => {
    const { engine, model, fetchFile } = slowServer();
    const files = createCameraFiles(fetchFile);
    void files.load();
    await settle();

    await model.arrive(MODEL.bytes);

    expect(files.percent()).toBe(Math.floor((100 * MODEL.sent) / (MODEL.sent + ENGINE.sent)));
    await engine.arrive(ENGINE.bytes / 2);
    expect(files.percent()).toBe(Math.floor((100 * (MODEL.sent + ENGINE.sent / 2)) / (MODEL.sent + ENGINE.sent)));
  });

  it('says 100 only when both files are complete', async () => {
    const { engine, model, fetchFile } = slowServer();
    const files = createCameraFiles(fetchFile);
    const loaded = files.load();
    await settle();
    await model.arrive(MODEL.bytes);
    await engine.arrive(ENGINE.bytes);

    expect(files.percent()).toBe(99);
    await model.end();
    await engine.end();
    await loaded;

    expect(files.percent()).toBe(100);
  });

  it('hands over the bytes that arrived', async () => {
    const { engine, model, fetchFile } = slowServer();
    const loaded = createCameraFiles(fetchFile).load();
    await settle();
    await model.arrive(3);
    await model.arrive(2);
    await model.end();
    await engine.arrive(4);
    await engine.end();

    const { modelBytes, engineUrl } = await loaded;

    expect([...modelBytes]).toEqual([7, 7, 7, 7, 7]);
    const served = await fetch(engineUrl);
    expect(served.headers.get('content-type')).toBe('application/wasm'); // browsers refuse to stream-compile anything else
    expect((await served.arrayBuffer()).byteLength).toBe(4);
  });

  it('downloads once, however many screens ask', async () => {
    const { fetchFile } = slowServer();
    const files = createCameraFiles(fetchFile);

    expect(files.load()).toBe(files.load());
    await settle();

    expect(fetchFile).toHaveBeenCalledTimes(2);
  });

  it('starts over from zero after a dropped connection', async () => {
    const first = slowServer();
    const second = slowServer();
    const servers = [first, first, second, second];
    const files = createCameraFiles((url) => servers.shift()!.fetchFile(url));
    const failed = expect(files.load()).rejects.toThrow('network lost');
    await settle();
    await first.model.arrive(MODEL.bytes);
    await first.engine.drop();
    await failed;

    expect(files.percent()).toBe(0);
    void files.load();
    await settle();
    await second.model.arrive(MODEL.bytes);

    expect(files.percent()).toBeGreaterThan(0);
  });

  it('ignores what still trickles in from a failed attempt', async () => {
    const { engine, model, fetchFile } = slowServer();
    const files = createCameraFiles(fetchFile);
    const failed = expect(files.load()).rejects.toThrow('network lost');
    await settle();
    await engine.drop();
    await failed;

    await model.arrive(MODEL.bytes);

    expect(files.percent()).toBe(0);
  });

  it('stops the other file when one fails, so a retry does not compete with it', async () => {
    const { engine, model } = slowServer();
    const signals: (AbortSignal | null | undefined)[] = [];
    const files = createCameraFiles(async (url, init) => {
      signals.push(init?.signal);
      return (url.endsWith('.wasm') ? engine : model).response;
    });
    const failed = expect(files.load()).rejects.toThrow('network lost');
    await settle();
    await engine.drop();
    await failed;

    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
  });

  it('marks a failure as a download failure, so the screen can blame the network and not the phone', async () => {
    const lost = new TypeError('Failed to fetch');
    const failure = await createCameraFiles(async () => Promise.reject(lost))
      .load()
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(CameraDownloadError);
    expect((failure as Error).cause).toBe(lost);
  });

  it('does not take an error page for a file', async () => {
    const files = createCameraFiles(async () => new Response('not here', { status: 404 }));

    await expect(files.load()).rejects.toThrow('404');
  });

  it('tells its listeners about every new percent and nothing else', async () => {
    const { model, fetchFile } = slowServer();
    const files = createCameraFiles(fetchFile);
    const seen: number[] = [];
    const stop = files.subscribe(() => seen.push(files.percent()));
    void files.load();
    await settle();
    await model.arrive(1);
    await model.arrive(MODEL.bytes / 2);
    await model.arrive(1);
    stop();
    await model.arrive(MODEL.bytes / 4);

    expect(seen).toEqual([Math.floor((50 * MODEL.sent) / (MODEL.sent + ENGINE.sent))]);
  });
});
