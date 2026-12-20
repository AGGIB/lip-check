import { expect, test } from '@playwright/test';

test('explains a blocked camera and offers to try again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Проверить акцент' }).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.getByRole('alert')).toContainText('Браузер не дал доступ к камере');
  await expect(page.getByRole('button', { name: 'Попробовать снова' })).toBeEnabled();
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
});
