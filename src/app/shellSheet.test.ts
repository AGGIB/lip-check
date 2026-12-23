import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { rememberSheet } from './shellSheet';

interface Kept {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

/** A storage that keeps what it is given; or one that refuses, as in a browser with storage blocked. */
function memory(refuses = false): Kept & { readonly writes: () => number } {
  const kept = new Map<string, string>();
  let writes = 0;
  const check = (): void => {
    if (refuses) throw new Error('SecurityError');
  };
  return {
    getItem: (key) => (check(), kept.get(key) ?? null),
    setItem: (key, value) => {
      check();
      writes += 1;
      kept.set(key, value);
    },
    writes: () => writes,
  };
}

/** The script in the head of index.html, run on a window this wide, at this address: the height it gives the sheet. */
function firstPaint(storage: Kept, width: number, hash = ''): string | undefined {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const code = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!code) throw new Error('no script in the head of index.html');
  const set = new Map<string, string>();
  const root = { style: { setProperty: (name: string, value: string) => void set.set(name, value) } };
  new Function('localStorage', 'innerWidth', 'location', 'document', code)(storage, width, { hash }, { documentElement: root });
  return set.get('--shell-sheet');
}

describe('the sheet of the home screen before the code is here', () => {
  test('is as high as this phone laid it out the last time', () => {
    const storage = memory();
    rememberSheet(390, 421.25, () => storage);
    expect(firstPaint(storage, 390)).toBe('421.3px');
    expect(firstPaint(storage, 390, '#/')).toBe('421.3px');
  });

  test('is that of a first visit in a window of another width', () => {
    const storage = memory();
    rememberSheet(390, 421, () => storage);
    expect(firstPaint(storage, 375)).toBeUndefined();
  });

  test('is that of a first visit on the way to another screen', () => {
    const storage = memory();
    rememberSheet(390, 421, () => storage);
    expect(firstPaint(storage, 390, '#/c/eyJ2IjoxfQ')).toBeUndefined();
    expect(firstPaint(storage, 390, '#/test/en')).toBeUndefined();
  });

  test('is that of a first visit when nothing is remembered, or something that is not a height', () => {
    const storage = memory();
    expect(firstPaint(storage, 390)).toBeUndefined();
    storage.setItem('lipcheck.sheet', '390:1px;background:red');
    expect(firstPaint(storage, 390)).toBeUndefined();
  });

  test('is written down only when it has changed', () => {
    const storage = memory();
    rememberSheet(390, 421, () => storage);
    rememberSheet(390, 421.02, () => storage);
    expect(storage.writes()).toBe(1);
    rememberSheet(390, 512, () => storage);
    expect(storage.writes()).toBe(2);
  });

  test('is that of a first visit when the browser keeps its storage closed', () => {
    const closed = memory(true);
    expect(() => rememberSheet(390, 421, () => closed)).not.toThrow();
    expect(() =>
      rememberSheet(390, 421, () => {
        throw new Error('SecurityError'); // even asking for it fails there
      }),
    ).not.toThrow();
    expect(firstPaint(closed, 390)).toBeUndefined();
  });

  test('reads the storage of the page unless told otherwise', () => {
    const storage = memory();
    vi.stubGlobal('window', { localStorage: storage });
    rememberSheet(430, 400);
    vi.unstubAllGlobals();
    expect(firstPaint(storage, 430)).toBe('400px');
  });
});
