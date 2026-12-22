import { expect, test } from '@playwright/test';

test('keeps looking for a face instead of guessing when the camera shows none', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Проверить акцент' }).click();
  // This project has already allowed the camera, so the app goes straight to it without asking again.
  // Chrome's fake camera is a test pattern: the face model loads, finds nobody, and the test never starts.
  await expect(page.getByTestId('calibration-status')).toHaveText('Ищем лицо. Держи телефон на уровне глаз.', { timeout: 45_000 });
  await expect(page.locator('.record')).toHaveCount(0);
});
