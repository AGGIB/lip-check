import { expect, test } from '@playwright/test';
import { fakeCamera, onlyRealTaps, openCamera, trackStates } from './fakeCamera';

/** No camera needed: the first screen, both languages, saved progress, challenge links and layout. */

const token = (challenge: unknown): string => Buffer.from(JSON.stringify(challenge)).toString('base64url');

const PLAY = { name: 'Играть' } as const;
const CAMERA = { name: 'Включить камеру' } as const;

test.beforeEach(({ page }) => page.addInitScript(onlyRealTaps));

test('opens in Russian on English with one clear action', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Спаси кота от своего акцента');
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Английский' })).toBeChecked();
  await expect(page.getByTestId('challenge-banner')).toHaveCount(0);
});

test('loads nothing that its own security policy blocks', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(errors).toEqual([]);
});

test('speaks three interface languages and remembers the choice', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Язык интерфейса' }).selectOption('es');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Salva al gato de tu acento');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Jugar' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma de la app' }).selectOption('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Save the cat from your accent');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('switches to Spanish as the language to learn and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Испанский', { exact: true }).click();
  await expect(page.locator('.device')).toHaveAttribute('data-course', 'es');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Испанский' })).toBeChecked();
  const sign = page.locator('.obstacle__sign');
  await expect(sign, 'the cat plays by himself with Spanish words').toHaveAttribute('lang', 'es');
  await expect(sign).toHaveText(/JELADO|V-V-VASO/);
  await page.getByRole('button', PLAY).click();
  await expect(page).toHaveURL(/#\/test\/es$/);
});

test('greets a returning learner with their sounds and the one to train next', async ({ page }) => {
  const sound = (last: number, best = last) => ({ first: last, last, best, rounds: 1 });
  await page.addInitScript(
    (saved) => localStorage.setItem('lipcheck.progress', saved),
    JSON.stringify({ v: 1, sounds: { W: sound(88), V: sound(24, 60), TH: sound(56) }, days: ['2026-12-20'] }),
  );
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Звук W, лучший результат 88 из 100' })).toBeVisible();
  await page.getByRole('button', { name: 'Тренировать V' }).click();
  await expect(page).toHaveURL(/#\/practice\/V$/);
});

test('starts clean when the saved progress is damaged', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lipcheck.progress', '{"v":1,"sounds":{"W":'));
  await page.goto('/');
  await expect(page.getByRole('button', PLAY)).toBeVisible();
});

test("shows a friend's challenge from the link, in the language the friend was checked in", async ({ page }) => {
  await page.goto(`/#/c/${token({ v: 1, name: 'Aidos', course: 'es', score: 64, sounds: { B: 80, H: 48 } })}`);
  const banner = page.getByTestId('challenge-banner');
  await expect(banner).toContainText('64');
  await expect(banner).toContainText('Aidos бросает вызов');
  await expect(page.locator('.device')).toHaveAttribute('data-course', 'es');
});

test('still opens challenge links made before Spanish existed', async ({ page }) => {
  await page.goto(`/#/c/${token({ v: 1, name: 'Aidos', score: 64, sounds: { W: 80, TH: 48 } })}`);
  await expect(page.getByTestId('challenge-banner')).toContainText('Aidos бросает вызов');
  await expect(page.locator('.device')).toHaveAttribute('data-course', 'en');
});

test('treats a broken or tampered link as no challenge', async ({ page }) => {
  for (const hash of ['#/c/not*base64', `#/c/${token({ v: 1, name: 'Aidos', score: 640, sounds: {} })}`, '#/c/eyJ2Ijox']) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole('button', PLAY)).toBeVisible();
    await expect(page.getByTestId('challenge-banner')).toHaveCount(0);
  }
});

test('opens the funnel dashboard', async ({ page }) => {
  await page.goto('/#/funnel');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('turns the camera off when it opens after the learner has left', async ({ page }) => {
  await page.addInitScript(fakeCamera, { held: true });
  await page.goto('/');
  await page.getByRole('button', PLAY).click(); // the browser's own question comes right after the tap
  await expect(page.getByTestId('cat-says')).toHaveText('Разреши камеру и микрофон');
  await page.goBack();
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  await page.evaluate(openCamera);
  await expect.poll(() => page.evaluate(trackStates, 'video')).toEqual(['ended']);
  expect(await page.evaluate(trackStates, 'audio')).toEqual(['ended']);
});

test('explains the camera first to somebody who has not tapped anything yet', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await page.goto('/#/test/en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Кот спит, ему нужно солнце');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByTestId('cat-says')).toBeVisible();
});

test('says that the cat hears nothing when the microphone is blocked', async ({ page }) => {
  await page.addInitScript(fakeCamera, { micBlocked: true });
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByTestId('cat-says')).toContainText('Без микрофона я тебя не слышу', { timeout: 45_000 });
  await page.waitForTimeout(6_500); // by now somebody without a face is offered to play with the voice alone
  await expect(page.getByRole('button', { name: 'Играть только голосом' }), 'nobody would hear that voice').toHaveCount(0);
  await page.getByRole('button', { name: 'Выйти из игры' }).click();
  await expect(page.getByRole('button', PLAY)).toBeVisible();
});

test('goes on with the camera alone in a practice when only the microphone is blocked', async ({ page }) => {
  await page.addInitScript(fakeCamera, { micBlocked: true });
  await page.goto('/#/practice/B');
  await page.getByRole('button', CAMERA).click();
  await expect(page.locator('.stage__video')).toBeAttached();
  await expect.poll(() => page.evaluate(trackStates, 'video')).toEqual(['live']);
});

for (const [address, chunk] of [['test/en', /RunFlow.*\.js/], ['test/es', /RunFlow.*\.js/], ['practice/B', /TestFlow.*\.js/]] as const) {
  test(`offers a reload when the screen of ${address} does not load`, async ({ page }) => {
    await page.route(chunk, (route) => route.abort());
    await page.goto(`/#/${address}`);
    await expect(page.getByRole('alert')).toContainText('Экран не загрузился');
    await expect(page.getByRole('button', { name: 'Обновить' })).toBeVisible();
  });
}

for (const [width, height] of [[320, 568], [390, 844], [812, 375], [1440, 900]] as const) {
  test(`fits a ${width}x${height} screen: no sideways scrolling, the start button in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('button', PLAY)).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
