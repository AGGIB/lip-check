import { expect, test, type Page } from '@playwright/test';
import { keepContexts, takeGraphics } from './graphics';

/**
 * Practice, one recording at a time, on a real face and a real voice: Chrome's fake camera plays a
 * GRID speaker and the fake microphone says "white" over and over (tests/e2e/fixtures.setup.ts). Words with W should
 * therefore sound right, and words with V should not.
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

test('hears the difference between W and V', async ({ page }) => {
  await page.goto('/#/practice/W');
  expect(await sayWord(page, 'a word with W'), 'a true W').toBe('Звучит чисто');
  await page.goto('/#/practice/V');
  expect(await sayWord(page, 'a word with V'), 'a W instead of V').toBe('Носитель слышит');
});

test('goes on after the phone has taken the graphics away in the middle of a test', async ({ page }) => {
  await page.addInitScript(keepContexts);
  await page.goto('/#/practice/W');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  await expect(page.locator('.record')).toBeEnabled();
  expect(await page.evaluate(takeGraphics), 'the graphics were in use').toBeGreaterThan(0);
  await expect(page.locator('.record'), 'starting again').toBeDisabled();
  expect(await sayWord(page, 'the first word')).toBe('Звучит чисто');

  // A phone that keeps taking them: the learner is told and can start again, on the same word.
  const trouble = page.getByRole('alert');
  await expect(async () => {
    await page.evaluate(takeGraphics);
    await expect(trouble).toContainText('Распознавание губ остановилось', { timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  await page.getByRole('button', { name: 'Повторить' }).click();
  expect(await sayWord(page, 'the word that was interrupted')).not.toBe('');
});

test('fills the record button while it listens, also under a finger that stays there', async ({ page }) => {
  await page.goto('/#/practice/W');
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
