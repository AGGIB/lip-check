import { expect, test, type Page } from '@playwright/test';

/**
 * The whole loop on a real face and a real voice: Chrome's fake camera plays a GRID speaker and the fake microphone says
 * "white" over and over (tests/e2e/fixtures.setup.ts). "well" should therefore sound right and "very" like "wery".
 */

const ADVANCE = /Пропустить слово|Следующее слово|Показать результат/;
/** The app asks again when a take caught only half of the looping word, so the test retries like a learner would. */
const MAX_TAKES = 4;

async function sayWord(page: Page, name: string): Promise<string> {
  const record = page.locator('.record');
  const sheet = page.getByTestId('result-sheet');
  const title = sheet.getByRole('heading', { level: 2 });
  for (let take = 1; ; take++) {
    await expect(record, `${name}, take ${take}: ready to record`).toBeEnabled({ timeout: 45_000 });
    await record.click();
    await expect(sheet, `${name}, take ${take}: verdict`).toBeVisible({ timeout: 20_000 });
    const verdict = (await title.textContent()) ?? '';
    if (verdict !== 'Не получилось разобрать' || take === MAX_TAKES) {
      await sheet.getByRole('button', { name: ADVANCE }).click();
      await expect(sheet).toHaveCount(0);
      return verdict;
    }
    await sheet.getByRole('button', { name: 'Еще раз' }).click();
    await expect(sheet).toHaveCount(0);
  }
}

test.beforeEach(async ({ page }) => {
  // Desktop Chrome has no share sheet for links in a test run: use the clipboard path, as most laptops do.
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'share');
  });
});

test('hears the difference between W and V, reports it and sends a challenge a friend can open', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Проверить акцент' }).click();
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });

  expect(await sayWord(page, 'well'), 'a true W').toBe('Звучит чисто');
  await sayWord(page, 'think');
  expect(await sayWord(page, 'very'), 'a W instead of V').toBe('Носитель слышит');

  const card = page.getByRole('img', { name: /^Карточка: \d+ из 100/ });
  await expect(card).toBeVisible();
  const value = Number(/\d+/.exec((await card.getAttribute('aria-label')) ?? '')?.[0]);
  expect(value).toBeGreaterThan(0);
  expect(value).toBeLessThan(100);

  await page.locator('.challenge .field__input').fill('Aidos');
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ссылка скопирована' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = /https?:\/\/\S+#\/c\/[\w-]+/.exec(copied)?.[0];
  expect(link, `a challenge link in "${copied}"`).toBeTruthy();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Поделиться карточкой' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);

  await page.goto(link ?? '/');
  const banner = page.getByTestId('challenge-banner');
  await expect(banner).toContainText('Aidos');
  await expect(banner).toContainText(String(value));
  expect(errors, 'errors thrown on the page').toEqual([]);
});

test('goes on after the phone has taken the graphics away in the middle of a test', async ({ page }) => {
  await page.addInitScript(() => {
    const contexts: WebGL2RenderingContext[] = [];
    Object.assign(window, { contexts });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: unknown) {
      const context = Reflect.apply(original, this, [kind, options]) as RenderingContext | null;
      if (kind === 'webgl2' && context) contexts.push(context as WebGL2RenderingContext);
      return context;
    } as typeof original;
  });
  await page.goto('/#/test/en');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  await expect(page.locator('.record')).toBeEnabled();
  const takeGraphics = () => page.evaluate(() => {
    const { contexts } = window as unknown as { contexts: WebGL2RenderingContext[] };
    const alive = contexts.filter((context) => !context.isContextLost());
    alive.forEach((context) => context.getExtension('WEBGL_lose_context')?.loseContext());
    return alive.length;
  });
  expect(await takeGraphics(), 'the graphics were in use').toBeGreaterThan(0);
  await expect(page.locator('.record'), 'starting again').toBeDisabled();
  expect(await sayWord(page, 'well')).toBe('Звучит чисто');

  // A phone that keeps taking them: the learner is told and can start again, on the same word.
  const trouble = page.getByRole('alert');
  await expect(async () => {
    await takeGraphics();
    await expect(trouble).toContainText('Распознавание губ остановилось', { timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  await page.getByRole('button', { name: 'Повторить' }).click();
  expect(await sayWord(page, 'think')).not.toBe('');
});

test('fills the record button while it listens, also under a finger that stays there', async ({ page }) => {
  await page.goto('/#/test/en');
  const record = page.locator('.record');
  await expect(record).toBeEnabled({ timeout: 45_000 });
  await record.hover(); // phones keep the hover style after a tap
  await record.click();
  await expect(record).toHaveAttribute('aria-pressed', 'true');
  const look = () => record.evaluate((button) => {
    const core = button.querySelector('.record__core') as HTMLElement;
    return { round: getComputedStyle(core).borderRadius, filled: core.getBoundingClientRect().width >= button.clientWidth };
  });
  await expect.poll(look, { timeout: 1_500 }).toEqual({ round: '50%', filled: true });
});

test('trains one sound in five words, shows before and after, and keeps the progress', async ({ page }) => {
  await page.goto('/#/practice/W');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  for (let i = 1; i <= 5; i++) await sayWord(page, `practice word ${i}`);

  await expect(page.getByRole('img', { name: /^Первый круг пройден\. Стало \d+\.$/ })).toBeVisible();
  await page.getByRole('button', { name: 'На главную' }).click();
  await expect(page.getByRole('button', { name: /^Звук W, лучший результат \d+ из 100$/ })).toBeVisible();
});
