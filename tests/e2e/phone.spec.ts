import { expect, test } from '@playwright/test';
import { fakeCamera, onlyRealTaps, trackStates } from './fakeCamera';
import { WORKER } from './graphics';
import { playWithVoiceOnly } from './voiceOnly';

/** What happens on phones and never on a desk: old systems, links opened inside other apps, a locked screen. */

const PLAY = { name: 'Играть' } as const;
const CAMERA = { name: 'Включить камеру' } as const;

test.beforeEach(({ page }) => page.addInitScript(onlyRealTaps));

test('sends a learner from inside another app to a real browser', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
  await page.goto('/#/test/en');
  await expect(page.getByRole('alert')).toContainText('Safari или Chrome');
  await expect(page.getByRole('button', CAMERA), 'a button that cannot work').toHaveCount(0);
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('button', { name: 'Ссылка скопирована' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
});

test('takes the challenge of a friend along to the real browser', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => Object.defineProperty(navigator, 'mediaDevices', { value: undefined }));
  const token = Buffer.from(JSON.stringify({ v: 1, name: 'Aidos', course: 'en', score: 64, sounds: { W: 64 } })).toString('base64url');
  await page.goto(`/#/c/${token}`);
  await page.getByRole('button', PLAY).click();
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('button', { name: 'Ссылка скопирована' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`#/c/${token}`);
});

test('tells the owner of an old iPhone what to do, and spares their traffic', async ({ page }) => {
  const heavy: string[] = [];
  page.on('request', (request) => {
    if (/\.wasm|\.task|voiceModel/.test(request.url())) heavy.push(request.url());
  });
  await page.addInitScript(() => void (WebAssembly.validate = () => false));
  await page.goto('/');
  await page.getByRole('button', PLAY).click();
  await expect(page.getByRole('alert')).toContainText('iOS 16.4');
  await expect(page.getByRole('button', CAMERA)).toHaveCount(0);
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.getByRole('button', PLAY)).toBeVisible();
  expect(heavy).toEqual([]);
});

test('fills the screen with the camera while lip tracking is still loading for a practice', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await page.route('**/face_landmarker.task', () => undefined); // never arrives
  await page.goto('/#/practice/B');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  const box = async (selector: string) => page.locator(selector).evaluate((e) => {
    const { x, y, width, height } = e.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  });
  expect(await box('.stage__video')).toEqual(await box('.stage__camera'));
});

test('starts the camera without the graphics when they take too long to get ready', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  let stuck = 0;
  await page.route(WORKER, () => void (stuck += 1)); // never arrives
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByTestId('cat-says')).toHaveText('Солнце просыпается');
  const asked = Date.now();
  await expect(page.getByTestId('cat-says')).toContainText('Смотри в камеру', { timeout: 20_000 });
  expect(stuck, 'the graphics were asked for and held back').toBe(1);
  expect(Date.now() - asked, 'the camera waited for them first').toBeGreaterThan(2_500);
});

test('opens the camera again when the phone has taken it away', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByTestId('cat-says')).toContainText('Смотри в камеру', { timeout: 45_000 });
  await page.evaluate(() => {
    const [track] = (window as unknown as { tracks: MediaStreamTrack[] }).tracks;
    track?.stop();
    track?.dispatchEvent(new Event('ended'));
  });
  await expect.poll(() => page.evaluate(trackStates, 'video')).toEqual(['ended', 'live']);
  await expect(page.getByTestId('cat-says')).toContainText('Смотри в камеру', { timeout: 45_000 });
});

/** The phone takes the camera and the microphone away, and what is in `busy` does not come back until it says so. */
const takeAway = (busy: 'camera' | 'microphone'): void => {
  const page = window as unknown as { tracks: MediaStreamTrack[]; busy: boolean };
  page.busy = true;
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (asked) => {
    if (page.busy && (busy === 'camera' || asked?.audio)) throw new DOMException('busy', 'NotReadableError');
    return open(asked);
  };
  const [track] = page.tracks;
  track?.stop();
  track?.dispatchEvent(new Event('ended'));
};
const giveBack = (): void => void Object.assign(window, { busy: false });

test('keeps the run when the camera is still busy after a call', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await playWithVoiceOnly(page);
  await page.evaluate(takeAway, 'camera' as const);
  await expect(page.getByRole('alert')).toContainText('Камера не найдена или занята');

  await page.evaluate(giveBack);
  await page.getByRole('button', { name: 'Попробовать снова' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.run-word'), 'the word he was at, not a new morning').toBeVisible({ timeout: 45_000 });
});

test('asks for the microphone again when only that was busy', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await playWithVoiceOnly(page);
  await page.evaluate(takeAway, 'microphone' as const);
  const says = page.getByTestId('cat-says');
  await expect(says).toContainText('Без микрофона я тебя не слышу', { timeout: 45_000 });

  await page.evaluate(giveBack);
  await page.getByRole('button', { name: 'Попробовать снова' }).click();
  await expect(says).toContainText('Скажи THINK, и я перелечу!', { timeout: 45_000 });
});

test('starts a run of its own when the address changes to the other language', async ({ page }) => {
  await page.addInitScript(fakeCamera, {});
  await playWithVoiceOnly(page);
  await page.evaluate(() => void (location.hash = '#/test/es'));
  await expect.poll(() => page.evaluate(trackStates, 'video'), 'the camera of the old run is closed').toEqual(['ended', 'live']);
  await expect(page.getByTestId('cat-says'), 'a new morning').toContainText('Смотри в камеру', { timeout: 45_000 });
});

test('fits a blocked camera and every way out on the smallest iPhone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 549 }); // iPhone SE with the bars of Safari
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await page.goto('/#/test/en');
  await page.getByRole('button', CAMERA).click();
  await expect(page.getByRole('alert')).toBeVisible();
  for (const name of ['Попробовать снова', 'Скопировать ссылку', 'Назад']) {
    await expect(page.getByRole('button', { name }), name).toBeInViewport({ ratio: 1 });
  }
  const bar = await page.locator('.topbar').boundingBox();
  const title = await page.locator('.perm__title').boundingBox();
  expect(title?.y, 'the title starts below the bar').toBeGreaterThanOrEqual((bar?.y ?? 0) + (bar?.height ?? 0));
});
