import { expect, test } from '@playwright/test';

/** No camera needed: the intro, both languages, saved progress, challenge links and layout. */

const token = (challenge: unknown): string => Buffer.from(JSON.stringify(challenge)).toString('base64url');

const START = { name: 'Проверить акцент' } as const;

test('opens in Russian on English with one clear action', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Твой акцент видно по губам');
  await expect(page.getByRole('button', START)).toBeVisible();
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
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tus labios delatan tu acento');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Revisar mi acento' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Idioma de la app' }).selectOption('en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your lips give your accent away');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('switches to Spanish as the language to learn and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Испанский', { exact: true }).click();
  await expect(page.locator('.device')).toHaveAttribute('data-course', 'es');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Испанский' })).toBeChecked();
  await page.getByRole('button', START).click();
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
  await expect(page.getByRole('button', START)).toBeVisible();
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
    await expect(page.getByRole('button', START)).toBeVisible();
    await expect(page.getByTestId('challenge-banner')).toHaveCount(0);
  }
});

test('opens the funnel dashboard', async ({ page }) => {
  await page.goto('/#/funnel');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

/** A camera made of a canvas. Every track it hands out is kept in `window.tracks`. */
const fakeCamera = ({ delayMs, micBlocked }: { readonly delayMs: number; readonly micBlocked: boolean }): void => {
  const tracks: MediaStreamTrack[] = [];
  Object.assign(window, { tracks });
  navigator.permissions.query = () => Promise.resolve({ state: 'prompt' } as PermissionStatus);
  navigator.mediaDevices.getUserMedia = async (asked) => {
    if (micBlocked && asked?.audio) throw new DOMException('microphone blocked', 'NotAllowedError');
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    const canvas = document.createElement('canvas');
    canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
    const stream = canvas.captureStream(10);
    tracks.push(...stream.getTracks());
    return stream;
  };
};
const trackStates = (): string[] => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.map((track) => track.readyState);

test('turns the camera off when it opens after the learner has left', async ({ page }) => {
  await page.addInitScript(fakeCamera, { delayMs: 700, micBlocked: false });
  await page.goto('/');
  await page.getByRole('button', START).click();
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await page.goBack();
  await expect(page.getByRole('button', START)).toBeVisible();
  await expect.poll(() => page.evaluate(trackStates)).toEqual(['ended']);
});

test('goes on with the camera alone when only the microphone is blocked', async ({ page }) => {
  await page.addInitScript(fakeCamera, { delayMs: 0, micBlocked: true });
  await page.goto('/#/test/en');
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await expect(page.locator('.stage__video')).toBeAttached();
  await expect.poll(() => page.evaluate(trackStates)).toEqual(['live']);
});

test('offers a reload when the test itself does not load', async ({ page }) => {
  await page.route(/TestFlow.*\.js/, (route) => route.abort());
  await page.goto('/#/test/en');
  await expect(page.getByRole('alert')).toContainText('Экран не загрузился');
  await expect(page.getByRole('button', { name: 'Обновить' })).toBeVisible();
});

for (const [width, height] of [[320, 568], [390, 844], [1440, 900]] as const) {
  test(`fits a ${width}x${height} screen: no sideways scrolling, the start button in view`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByRole('button', START)).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
