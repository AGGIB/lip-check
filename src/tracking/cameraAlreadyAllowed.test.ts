import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const says = (state: string) => ({ permissions: { query: vi.fn(async () => ({ state })) } });
/** Every visit to the site starts with a fresh page. */
const visit = () => import('./cameraAlreadyAllowed');

describe('camera already allowed', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('goes by what the browser says', async () => {
    const { cameraAlreadyAllowed } = await visit();
    vi.stubGlobal('navigator', says('granted'));
    expect(await cameraAlreadyAllowed()).toBe(true);
    vi.stubGlobal('navigator', says('prompt'));
    expect(await cameraAlreadyAllowed()).toBe(false);
  });

  it('expects a question from a browser that cannot tell', async () => {
    const { cameraAlreadyAllowed } = await visit();
    vi.stubGlobal('navigator', {});
    expect(await cameraAlreadyAllowed()).toBe(false);
  });

  it('remembers the last answer for a screen that cannot wait for a new one', async () => {
    const { cameraAlreadyAllowed, cameraProbablyAllowed } = await visit();
    vi.stubGlobal('navigator', says('granted'));
    expect(cameraProbablyAllowed()).toBe(false);
    await cameraAlreadyAllowed();
    expect(cameraProbablyAllowed()).toBe(true);
    vi.stubGlobal('navigator', says('denied'));
    await cameraAlreadyAllowed();
    expect(cameraProbablyAllowed()).toBe(false);
  });

  it('expects no second question in the same visit, although Safari does not say so', async () => {
    const { cameraAlreadyAllowed, cameraHasOpened, cameraProbablyAllowed } = await visit();
    vi.stubGlobal('navigator', says('prompt'));
    cameraHasOpened();
    expect(cameraProbablyAllowed()).toBe(true);
    expect(await cameraAlreadyAllowed()).toBe(true);
  });
});
