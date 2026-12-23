import { expect, test } from '@playwright/test';

// Chrome's fake camera is a test pattern: the face model loads and finds nobody. This project has already allowed the
// camera, so the app goes straight to it without asking again.
test('keeps looking for a face, then offers to play with the voice alone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть' }).click();
  const says = page.getByTestId('cat-says');
  await expect(says).toContainText('Смотри в камеру', { timeout: 45_000 });
  await expect(page.locator('.run-word'), 'no word while nobody is there').toHaveCount(0);
  await page.getByRole('button', { name: 'Играть только голосом' }).click();
  await expect(page.locator('.run-word')).toContainText('TH');
  await expect(says).toContainText('Скажи THINK');
});

test('keeps looking for a face in the Spanish test instead of guessing', async ({ page }) => {
  await page.goto('/#/test/es');
  await expect(page.getByTestId('calibration-status')).toHaveText('Ищем лицо. Держи телефон на уровне глаз.', { timeout: 45_000 });
  await expect(page.locator('.record')).toHaveCount(0);
});
