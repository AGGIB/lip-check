import { expect, test } from '@playwright/test';

test('explains a blocked camera and offers to try again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Проверить акцент' }).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.getByRole('alert')).toContainText('Браузер не дал доступ к камере');
  await expect(page.getByRole('button', { name: 'Попробовать снова' })).toBeEnabled();
  // Some apps open links in a browser of their own that always refuses the camera.
  await expect(page.getByRole('button', { name: 'Скопировать ссылку' })).toBeVisible();
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
});
