import { expect, test, type Page } from '@playwright/test';

/** What a slow phone shows before the code of the app is there: index.html and src/styles/first-view.css. */

const PLAY = { name: 'Играть' } as const;
const SKY_BEFORE_SUNRISE = /rgb\(185, 179, 234\)/;

/** Opens the page and keeps its code from arriving until the returned function is called. */
async function openWithoutCode(page: Page, address: string): Promise<() => void> {
  let send = (): void => undefined;
  const sent = new Promise<void>((resolve) => {
    send = resolve;
  });
  await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
    await sent;
    await route.continue();
  });
  await page.goto(address, { waitUntil: 'commit' });
  return send;
}

/** Opens the address with its code held back, then lets the code in: the edge of the sheet must not move. */
async function expectSheetToStay(page: Page, address: string): Promise<void> {
  const sendCode = await openWithoutCode(page, address);
  const sheet = page.locator('.home__sheet');
  await expect(sheet).toBeVisible();
  const before = await sheet.boundingBox();
  await expect(page.getByRole('button', PLAY)).toHaveCount(0);

  sendCode();
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const after = await sheet.boundingBox();
  expect(Math.abs(after!.y - before!.y), 'the edge of the sheet does not jump').toBeLessThanOrEqual(1);
}

const token = (challenge: unknown): string => Buffer.from(JSON.stringify(challenge)).toString('base64url');
const sound = (last: number) => ({ first: last, last, best: last, rounds: 1 });

for (const viewport of [{ width: 360, height: 780 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 430, height: 932 }]) {
  test(`the sheet of the home screen is where it stays, on a phone ${viewport.width} wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await expectSheetToStay(page, '/');
  });
}

test('the sheet stays where it is under a challenge from a friend', async ({ page }) => {
  await expectSheetToStay(page, `/#/c/${token({ v: 1, name: 'Aidos', course: 'en', score: 64, sounds: { W: 80, TH: 48 } })}`);
});

test('the sheet of a learner who comes back to a shelf of sounds stays where it is as well', async ({ page }) => {
  await page.addInitScript(
    (saved) => localStorage.setItem('lipcheck.progress', saved),
    JSON.stringify({ v: 1, sounds: { W: sound(88), V: sound(24), TH: sound(56) }, days: ['2026-12-20'] }),
  );
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Тренировать V' }), 'the shelf is there').toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lipcheck.sheet')), { message: 'the sheet is remembered' }).not.toBeNull();
  await expectSheetToStay(page, '/');
});

test('the page runs no script that is not its own', async ({ page }) => {
  const refused: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) refused.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  expect(refused, 'what the policy of the page refused').toEqual([]);
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--shell-sheet')), 'a first visit').toBe('');
});

for (const course of ['en', 'es']) {
  test(`a link into the run opens with the sky before sunrise, not with the home screen: ${course}`, async ({ page }) => {
    await openWithoutCode(page, `/#/test/${course}`);
    await expect(page.locator('.home__stage')).toHaveCSS('background-image', SKY_BEFORE_SUNRISE);
    await expect(page.locator('.home__sheet')).toBeHidden();
  });
}
