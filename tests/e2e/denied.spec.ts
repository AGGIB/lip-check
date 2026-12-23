import { expect, test } from '@playwright/test';

test('explains a blocked camera and offers to try again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть' }).click();
  await expect(page.getByRole('alert')).toContainText('Браузер не дал доступ к камере');
  await expect(page.getByRole('button', { name: 'Попробовать снова' })).toBeEnabled();
  // Some apps open links in a browser of their own that always refuses the camera.
  await expect(page.getByRole('button', { name: 'Скопировать ссылку' })).toBeVisible();
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByRole('button', { name: 'Играть' })).toBeVisible();
});

// A blocked camera refuses at once, sooner than a curtain can start: nothing on the screen may move for that.
test('keeps the question on screen while a blocked camera is asked again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть' }).click();
  const retry = page.getByRole('button', { name: 'Попробовать снова' });
  const curtainOver = () => page.waitForFunction(() => document.documentElement.dataset.glide === undefined);
  await expect(retry).toBeEnabled();
  await curtainOver();
  await page.evaluate(() => {
    const seen = window as unknown as { left: number };
    seen.left = 0;
    new MutationObserver(() => {
      if (!document.querySelector('.perm')) seen.left += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await retry.click();
    await curtainOver();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(retry).toBeEnabled();
  }
  expect(await page.evaluate(() => (window as unknown as { left: number }).left)).toBe(0);
});
