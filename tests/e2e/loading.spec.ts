import { expect, test, type Page, type Route } from '@playwright/test';
import { COURSES } from '../../src/drills/drills';
import { RUN_WORDS } from '../../src/run/runWords';
import { fakeCamera, onlyRealTaps } from './fakeCamera';

/** The face tracking files are about 7 MB: when they are fetched, and what a learner on a slow network sees meanwhile. */

const ENGINE = '**/vision_wasm_internal.wasm';
const MODEL = '**/face_landmarker.task';
const PLAY = { name: 'Играть' } as const;
const CAMERA = { name: 'Включить камеру' } as const;
const LOADING = { name: 'Загружаем распознавание губ' } as const;
const LOOK = 'Смотри в камеру. Солнце это ты';

/** Keeps a file from arriving until `release` is called; counts how often it was asked for. */
async function hold(page: Page, url: string) {
  const waiting: Route[] = [];
  let released = false;
  let asked = 0;
  await page.route(url, async (route) => {
    asked += 1;
    if (released) await route.continue();
    else waiting.push(route);
  });
  return {
    asked: () => asked,
    release: async () => {
      released = true;
      await Promise.all(waiting.splice(0).map((route) => route.continue()));
    },
  };
}

test.beforeEach(({ page }) => page.addInitScript(onlyRealTaps));

test('fetches face tracking while the learner is still on the first screen', async ({ page }) => {
  const files = Promise.all([page.waitForRequest(ENGINE), page.waitForRequest(MODEL)]);
  await page.goto('/');
  await files;
  await expect(page.getByRole('button', PLAY)).toBeVisible();
});

for (const course of COURSES) {
  test(`brings the pictures of its own words and no others: ${course}`, async ({ page }) => {
    const things = COURSES.map((c) => [c, new RegExp(`/run/(worn-)?(${RUN_WORDS[c].map((w) => w.obstacle).join('|')})(-run|-sit)?\\.webp$`)] as const);
    const brought = new Set<string>();
    page.on('request', (request) => things.forEach(([c, picture]) => picture.test(request.url()) && brought.add(c)));
    await page.addInitScript((saved) => localStorage.setItem('lipcheck.course', saved), course);
    await page.goto('/');
    await expect(page.getByRole('button', PLAY)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect([...brought]).toEqual([course]);
  });
}

// The walls of the page (the CSP in its <meta>) do not reach into a worker loaded from the network, and MediaPipe in
// there reports how it was used to Google. The worker needs walls of its own: see vercel.json.
test('lets nothing out of the worker that looks at the face', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.workers().length, { timeout: 45_000 }).toBeGreaterThan(0);
  const outside = await page.workers()[0]!.evaluate(
    () =>
      new Promise<string>((resolve) => {
        globalThis.addEventListener('securitypolicyviolation', () => resolve('stopped'), { once: true });
        const tried = (): void => void setTimeout(() => resolve('tried'), 500);
        fetch('https://outside.invalid/', { method: 'POST' }).then(tried, tried);
      }),
  );
  expect(outside).toBe('stopped');
});

test('leaves the first screen where it is while the dawn is still on its way', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await hold(page, '**/cat/sleeping.webp');
  const code = page.waitForResponse(/\/assets\/RunFlow-[\w-]+\.js$/);
  await page.goto('/');
  await code;
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((update: () => void) =>
      start(() => {
        update();
        Object.assign(window, { moved: document.documentElement.style.getPropertyValue('--glide-from') });
      })) as typeof document.startViewTransition;
  });
  await page.getByRole('button', PLAY).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { moved?: string }).moved)).toBe('0px');
});

test('shows how much has loaded, then goes on without asking for the files again', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  const engine = await hold(page, ENGINE);
  const model = await hold(page, MODEL);
  await page.goto('/');
  await page.getByRole('button', PLAY).click();

  const progress = page.getByRole('progressbar', LOADING);
  await expect(progress).toHaveJSProperty('value', 0);
  await model.release();
  await expect(progress).toHaveJSProperty('value', 46); // the model is a bit less than half of the traffic
  await engine.release();

  await expect(page.getByTestId('cat-says')).toHaveText(LOOK, { timeout: 45_000 });
  await expect(progress).toHaveCount(0);
  expect([engine.asked(), model.asked()]).toEqual([1, 1]);
});

test('shows how much has loaded before a practice, too', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  const engine = await hold(page, ENGINE);
  await page.goto('/#/practice/B');
  await page.getByRole('button', CAMERA).click();
  const progress = page.getByRole('progressbar', LOADING);
  await expect(progress).toHaveAttribute('aria-valuenow', '46');
  await expect(progress).toContainText('46%');
  await engine.release();
  await expect(page.getByTestId('calibration-status')).toHaveText('Ищем лицо. Держи телефон на уровне глаз.', { timeout: 45_000 });
  await expect(progress).toHaveCount(0);
});

test('waits for the test itself when the learner is saving traffic', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  });
  const model = await hold(page, MODEL);
  await page.addInitScript(fakeCamera, {});
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(model.asked()).toBe(0);

  await page.getByRole('button', PLAY).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect.poll(model.asked).toBe(1); // the bar is there a moment before the request
});

test('tries again when the early download was cut off', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  let dropped = false;
  await page.route(MODEL, (route) => {
    if (dropped) return route.continue();
    dropped = true;
    return route.abort('connectionreset');
  });
  await page.goto('/');
  await expect.poll(() => dropped).toBe(true);
  await page.getByRole('button', PLAY).click();
  await expect(page.getByTestId('cat-says')).toHaveText(LOOK, { timeout: 45_000 });
});

const NETWORK_ERROR = 'Проверь интернет';
const PHONE_ERROR = 'Распознавание лица не запустилось на этом устройстве';

test('says to check the internet when the download breaks, and goes on after a retry', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  let online = false;
  let refused = 0;
  await page.route(MODEL, (route) => {
    if (online) return route.continue();
    refused += 1;
    return route.abort('internetdisconnected');
  });
  // The app fetches the camera files early, from the first screen and from the test, and neither is over when the alert shows on a busy machine.
  let gaveUp = 0;
  page.on('console', (message) => {
    if (message.text().includes('loading the camera test early')) gaveUp += 1;
  });
  const alert = page.getByRole('alert');
  const retry = page.getByRole('button', { name: 'Повторить' });
  await page.goto('/');
  await page.getByRole('button', PLAY).click();
  await expect(alert).toHaveText(NETWORK_ERROR);

  await expect.poll(() => gaveUp, 'both early downloads are over').toBeGreaterThanOrEqual(2);
  const before = refused;
  await retry.click();
  await expect.poll(() => refused, 'the retry really asks again').toBe(before + 1);
  await expect(alert).toHaveText(NETWORK_ERROR);

  online = true;
  await retry.click();
  await expect(page.getByTestId('cat-says')).toHaveText(LOOK, { timeout: 45_000 });
  await expect(alert).toHaveCount(0);
});

test('blames the network when it goes away right after the download', async ({ page, context }) => {
  await page.addInitScript(fakeCamera, {});
  await page.route('**/vision_wasm_internal.js', async (route) => {
    await context.setOffline(true);
    await route.abort('internetdisconnected');
  });
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByRole('alert')).toHaveText(NETWORK_ERROR, { timeout: 45_000 });
});

test('still blames the phone when the files are here but face tracking does not start', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await page.route(ENGINE, (route) => route.fulfill({ body: 'not an engine', contentType: 'application/wasm' }));
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByRole('alert')).toContainText(PHONE_ERROR, { timeout: 45_000 });
  await expect(page.getByRole('button', { name: 'Повторить' })).toHaveCount(0);
});

/** Each half of the ear can fail to arrive. Both ways return the network to the page. */
const CUT_OFF = {
  'the listening model': async (page: Page) => {
    let online = false;
    await page.route(/voiceModel-/, (route) => (online ? route.continue() : route.abort('internetdisconnected')));
    return () => void (online = true);
  },
  // Playwright does not see what a worklet downloads.
  'the microphone tap': async (page: Page) => {
    await page.addInitScript(() => {
      const { addModule } = AudioWorklet.prototype;
      AudioWorklet.prototype.addModule = function (...args) {
        return 'online' in window ? addModule.apply(this, args) : Promise.reject(new DOMException('no network', 'AbortError'));
      };
    });
    return () => page.evaluate(() => void Object.assign(window, { online: true }));
  },
};

for (const [what, cutOff] of Object.entries(CUT_OFF)) {
  test(`says to check the internet when ${what} does not arrive, with a way on and a way out`, async ({ page }) => {
    await page.addInitScript(fakeCamera, {});
    const reconnect = await cutOff(page);
    await page.goto('/#/test/en');
    await page.getByRole('button', CAMERA).click();
    await expect(page.getByRole('alert')).toHaveText(NETWORK_ERROR, { timeout: 45_000 });
    await expect(page.getByRole('button', { name: 'Назад' })).toBeVisible();

    await reconnect();
    await page.getByRole('button', { name: 'Повторить' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 45_000 });
    await expect(page.getByTestId('cat-says')).toHaveText(LOOK, { timeout: 45_000 });
  });
}
