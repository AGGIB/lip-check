export interface ArtStore<T> {
  /**
   * Those that arrive, by address. Never rejects: a stage without a cloud is better than no stage.
   * With `patience` it waits no longer than that many milliseconds: a picture that is late is reported like one that did not arrive, and the next one who needs it asks again.
   */
  readonly load: (files: readonly string[], patience?: number) => Promise<ReadonlyMap<string, T>>;
  /** True when all of them can be shown right now. */
  readonly has: (files: readonly string[]) => boolean;
  /** Those that can be shown right now. */
  readonly get: (files: readonly string[]) => ReadonlyMap<string, T>;
}

/** Asks for every picture once and keeps it: the next screen that needs it waits neither for the network nor for a decoder. */
export function createArtStore<T>(open: (file: string) => Promise<T>, onError: (file: string, reason: unknown) => void): ArtStore<T> {
  const asked = new Map<string, Promise<T | null>>();
  const ready = new Map<string, T>();

  const ask = async (file: string): Promise<T | null> => {
    try {
      const picture = await open(file);
      ready.set(file, picture);
      return picture;
    } catch (reason: unknown) {
      onError(file, reason);
      return null;
    }
  };
  /** The next one who needs it asks again. Only this request is forgotten: another one may be on its way by now. */
  const forget = (file: string, request: Promise<T | null>): void => {
    if (asked.get(file) === request) asked.delete(file);
  };
  const fetched = (file: string): Promise<T | null> => {
    if (ready.has(file)) return Promise.resolve(ready.get(file)!); // it may have come after all when nobody waited for it any longer
    const known = asked.get(file);
    if (known) return known;
    const request = ask(file);
    asked.set(file, request);
    void request.then((picture) => {
      if (picture === null) forget(file, request); // it did not arrive
    });
    return request;
  };
  /** A request that is still on its way when the patience runs out may never answer at all. */
  const late = (file: string, request: Promise<T | null>, patience: number): void => {
    if (ready.has(file) || asked.get(file) !== request) return;
    forget(file, request);
    onError(file, new Error(`no answer in ${patience} ms`));
  };
  const get = (files: readonly string[]): ReadonlyMap<string, T> => new Map(files.flatMap((file) => (ready.has(file) ? [[file, ready.get(file)!] as const] : [])));

  return {
    load: async (files, patience) => {
      const wanted = [...new Set(files)];
      const requests = wanted.map(fetched);
      if (patience === undefined) {
        await Promise.all(requests);
      } else {
        await atMost(Promise.all(requests), patience);
        wanted.forEach((file, i) => late(file, requests[i]!, patience));
      }
      return get(wanted);
    },
    has: (files) => files.every((file) => ready.has(file)),
    get,
  };
}

/** Waits for the work, but not for ever. How it ended is somebody else's business. */
export function atMost(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const over = (): void => {
      clearTimeout(timer);
      resolve();
    };
    work.then(over, over);
  });
}
