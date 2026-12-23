import { expect, test } from '@playwright/test';
import { noShareSheet } from './fakeCamera';
import { graphicsInUse, keepContexts, takeGraphics } from './graphics';
import { verdictsOf, watchRun, type Verdict } from './watchRun';

/**
 * The run on a real face and a real voice, with nobody pressing anything: Chrome's fake microphone says "white" over and
 * over (tests/e2e/fixtures.setup.ts). The cat should therefore fly over the vest with WEST, and crash with VET.
 */

/**
 * The phone takes the camera away right after the last word, while the report is on its way, and does not give it back at
 * once: the attempt to open it again is two calls, with the microphone and without it.
 */
const loseCameraAfterLastWord = (): void => {
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  let stream: MediaStream | null = null;
  let calls = 0;
  navigator.mediaDevices.getUserMedia = async (wanted) => {
    calls += 1;
    if (calls === 2 || calls === 3) throw new DOMException('no', 'NotAllowedError');
    stream = await open(wanted);
    return stream;
  };
  const start = document.startViewTransition.bind(document);
  document.startViewTransition = ((update: () => void) => {
    if (document.documentElement.dataset.glide !== 'curtain' && calls === 1) {
      stream?.getTracks().forEach((track) => track.stop());
      document.dispatchEvent(new Event('visibilitychange'));
    }
    return start(update);
  }) as typeof document.startViewTransition;
};

test.beforeEach(({ page }) => page.addInitScript(noShareSheet));

test('flies over a clean word, crashes into the accent, and sends the cat to a friend', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(watchRun);
  await page.addInitScript(loseCameraAfterLastWord);
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть' }).click();
  await expect(page.locator('.run-word'), 'the first word').toBeVisible({ timeout: 45_000 });

  const card = page.getByRole('img', { name: /^Кот после забега\. \d+ из 100/ });
  await expect(card, 'the report after nine words').toBeVisible({ timeout: 180_000 });
  const verdicts = await verdictsOf(page);
  const of = (word: string): readonly Verdict[] => verdicts.filter((v) => v.word === word);
  expect(of('WEST').map((v) => v.tone), 'a true W').toContain('good');
  expect(of('VET').map((v) => v.tone), 'a W instead of V').toContain('bad');
  expect(of('VET').find((v) => v.tone === 'bad')?.says).toMatch(/^Вышло/);
  expect(verdicts.filter((v) => v.before !== 'air'), 'he is in the air before the verdict').toEqual([]);

  const value = Number(/\d+/.exec((await card.getAttribute('aria-label')) ?? '')?.[0]);
  expect(value).toBeGreaterThan(0);
  expect(value).toBeLessThan(100);
  await expect(page.getByRole('button', { name: 'Мой голос, west' })).toBeEnabled();

  await page.locator('.challenge .field__input').fill('Aidos');
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ссылка скопирована' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = /https?:\/\/\S+#\/c\/[\w-]+/.exec(copied)?.[0];
  expect(link, `a challenge link in "${copied}"`).toBeTruthy();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Показать друзьям' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);

  // The next run starts: the question about a camera that was gone for a moment does not come back with it.
  await page.getByRole('button', { name: 'Играть еще раз' }).click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.hud__exit')).toBeVisible();
  await expect(page.locator('.perm')).toHaveCount(0);

  await page.goto(link ?? '/');
  const banner = page.getByTestId('challenge-banner');
  await expect(banner).toContainText('Aidos');
  await expect(banner).toContainText(String(value));
  expect(errors, 'errors thrown on the page').toEqual([]);
});

test('goes on after the phone has taken the graphics away in the middle of a run', async ({ page }) => {
  await keepContexts(page);
  await page.goto('/#/test/en');
  await expect(page.locator('.run-word')).toBeVisible({ timeout: 45_000 });
  const settled = page.locator('.hud__lights li:not([data-light="now"], [data-light="ahead"])');
  expect(await graphicsInUse(page), 'the face is looked for in a worker, or every look would stop the cat').toEqual({ page: 0, workers: 1 });
  expect(await takeGraphics(page), 'the graphics were in use').toBeGreaterThan(0);
  await expect.poll(() => settled.count(), { message: 'words said after that', timeout: 45_000 }).toBeGreaterThan(0);

  // A phone that keeps taking them: the learner is told and can go on, with the same words behind them.
  const trouble = page.getByRole('alert');
  await expect(async () => {
    await takeGraphics(page);
    await expect(trouble).toContainText('Распознавание губ остановилось', { timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  const before = await settled.count();
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(trouble).toHaveCount(0);
  await expect.poll(() => settled.count(), { timeout: 45_000 }).toBeGreaterThan(before);
});

test('waits while the learner is in another app', async ({ page }) => {
  await page.goto('/#/test/en');
  const settled = page.locator('.hud__lights li:not([data-light="now"], [data-light="ahead"])');
  await expect.poll(() => settled.count(), { message: 'the first word', timeout: 60_000 }).toBeGreaterThan(0);
  const turn = (state: 'hidden' | 'visible') => page.evaluate((next: string) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => next });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
  await turn('hidden');
  const before = await settled.count();
  await page.waitForTimeout(9_000); // two words long
  expect(await settled.count(), 'nobody is playing').toBe(before);
  await turn('visible');
  await expect.poll(() => settled.count(), { timeout: 30_000 }).toBeGreaterThan(before);
});
