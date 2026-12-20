import { expect, test, type Page } from '@playwright/test';

/**
 * The whole loop on a real face: Chrome's fake camera plays a GRID speaker (tests/e2e/fixtures.setup.ts).
 * The words are not the ones the speaker says, so the test checks that every step produces a verdict and the loop
 * closes (score → challenge link → friend's banner), not which verdict comes out.
 */

const ADVANCE = /Пропустить слово|Следующее слово|Показать результат/;
/** The model answers "try again" whenever it is unsure, so the test retries like a learner would. */
const MAX_TAKES = 4;

async function sayWord(page: Page, index: number): Promise<void> {
  const record = page.locator('.record');
  const sheet = page.getByTestId('result-sheet');
  for (let take = 1; ; take++) {
    await expect(record, `word ${index + 1}, take ${take}: ready to record`).toBeEnabled({ timeout: 45_000 });
    await record.click();
    await expect(sheet, `word ${index + 1}, take ${take}: verdict`).toBeVisible({ timeout: 20_000 });
    const unsure = await sheet.getByRole('heading', { name: 'Не получилось разглядеть' }).isVisible();
    if (!unsure || take === MAX_TAKES) break;
    await sheet.getByRole('button', { name: 'Ещё раз' }).click();
    await expect(sheet).toHaveCount(0);
  }
  await sheet.getByRole('button', { name: ADVANCE }).click();
  await expect(sheet).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  // Desktop Chrome has no share sheet for links in a test run: use the clipboard path, as most laptops do.
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'share');
  });
});

test('calibrates, judges three words and sends a challenge a friend can open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Проверить акцент' }).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });

  for (const index of [0, 1, 2]) await sayWord(page, index);

  const score = page.locator('.final__number');
  await expect(score, 'at least one word was judged').toBeVisible();
  const value = Number(await score.textContent());
  expect(value).toBeGreaterThanOrEqual(0);
  expect(value).toBeLessThanOrEqual(100);

  await page.locator('.challenge .field__input').fill('Aidos');
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ссылка скопирована' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = /https?:\/\/\S+#\/c\/[\w-]+/.exec(copied)?.[0];
  expect(link, `a challenge link in "${copied}"`).toBeTruthy();

  await page.goto(link ?? '/');
  const banner = page.getByTestId('challenge-banner');
  await expect(banner).toContainText('Aidos');
  await expect(banner).toContainText(String(value));
});
