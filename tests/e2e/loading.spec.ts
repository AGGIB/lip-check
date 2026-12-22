import { expect, test, type Page, type Route } from '@playwright/test';
import { fakeCamera } from './fakeCamera';

/** The face tracking files are about 7 MB: when they are fetched, and what a learner on a slow network sees meanwhile. */

const ENGINE = '**/vision_wasm_internal.wasm';
const MODEL = '**/face_landmarker.task';
const START = { name: 'Проверить акцент' } as const;
const SEARCHING = 'Ищем лицо. Держи телефон на уровне глаз.';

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

test('fetches face tracking while the learner is still on the first screen', async ({ page }) => {
  const files = Promise.all([page.waitForRequest(ENGINE), page.waitForRequest(MODEL)]);
  await page.goto('/');
  await files;
  await expect(page.getByRole('button', START)).toBeVisible();
});

test('shows how much has loaded, then goes on without asking for the files again', async ({ page }) => {
  await page.addInitScript(fakeCamera, { delayMs: 0, micBlocked: false });
  const engine = await hold(page, ENGINE);
  const model = await hold(page, MODEL);
  await page.goto('/');
  await page.getByRole('button', START).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();

  const progress = page.getByRole('progressbar', { name: 'Загружаем распознавание губ' });
  await expect(progress).toHaveAttribute('aria-valuenow', '0');
  await expect(progress).toContainText('0%');
  await model.release();
  await expect(progress).toHaveAttribute('aria-valuenow', '46'); // the model is a bit less than half of the traffic
  await engine.release();

  await expect(page.getByTestId('calibration-status')).toHaveText(SEARCHING, { timeout: 45_000 });
  await expect(progress).toHaveCount(0);
  expect([engine.asked(), model.asked()]).toEqual([1, 1]);
});

test('waits for the test itself when the learner is saving traffic', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  });
  const model = await hold(page, MODEL);
  await page.addInitScript(fakeCamera, { delayMs: 0, micBlocked: false });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(model.asked()).toBe(0);

  await page.getByRole('button', START).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  expect(model.asked()).toBe(1);
});

test('tries again when the early download was cut off', async ({ page }) => {
  await page.addInitScript(fakeCamera, { delayMs: 0, micBlocked: false });
  let dropped = false;
  await page.route(MODEL, (route) => {
    if (dropped) return route.continue();
    dropped = true;
    return route.abort('connectionreset');
  });
  await page.goto('/');
  await expect.poll(() => dropped).toBe(true);
  await page.getByRole('button', START).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.getByTestId('calibration-status')).toHaveText(SEARCHING, { timeout: 45_000 });
});
