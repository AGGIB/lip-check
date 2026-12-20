import { expect, test } from '@playwright/test';

/** No camera needed: the intro, language, challenge links and layout. */

const token = (challenge: unknown): string => Buffer.from(JSON.stringify(challenge)).toString('base64url');

test('opens in Russian with one clear action', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AI научился читать по губам.');
  await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
  await expect(page.getByTestId('challenge-banner')).toHaveCount(0);
});

test('switches to English and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to English' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AI learned to read lips.');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Check my accent' })).toBeVisible();
  await page.getByRole('button', { name: 'Переключить на русский' }).click();
  await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
});

test("shows a friend's challenge from the link", async ({ page }) => {
  await page.goto(`/#/c/${token({ v: 1, name: 'Aidos', score: 64, sounds: { W: 80, TH: 48 } })}`);
  const banner = page.getByTestId('challenge-banner');
  await expect(banner).toContainText('64');
  await expect(banner).toContainText('Aidos бросает вызов');
});

test('treats a broken or tampered link as no challenge', async ({ page }) => {
  for (const hash of ['#/c/not*base64', `#/c/${token({ v: 1, name: 'Aidos', score: 640, sounds: {} })}`, '#/c/eyJ2Ijox']) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
    await expect(page.getByTestId('challenge-banner')).toHaveCount(0);
  }
});

test('opens the funnel dashboard', async ({ page }) => {
  await page.goto('/#/funnel');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

for (const width of [320, 1440]) {
  test(`fits a ${width} px wide screen without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Проверить акцент' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
