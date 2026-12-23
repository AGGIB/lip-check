import { expect, test, type Page } from '@playwright/test';
import { keepContexts, takeGraphics } from './graphics';

/**
 * Practice, one recording at a time, on a real face and a real voice: Chrome's fake camera plays a
 * GRID speaker and the fake microphone says "white" over and over (tests/e2e/fixtures.setup.ts). Words with W should
 * therefore sound right, and words with V should not.
 */

const ADVANCE = /Пропустить слово|Следующее слово|Показать результат/;
/** The app asks again when a take caught only half of the looping word, so the test retries like a learner would. */
const MAX_TAKES = 4;

async function sayWord(page: Page, name: string): Promise<string> {
  const record = page.locator('.record');
  const sheet = page.getByTestId('result-sheet');
  const title = sheet.getByRole('heading', { level: 2 });
  for (let take = 1; ; take++) {
    await expect(record, `${name}, take ${take}: ready to record`).toBeEnabled({ timeout: 45_000 });
    await record.click();
    await expect(sheet, `${name}, take ${take}: verdict`).toBeVisible({ timeout: 20_000 });
    const verdict = (await title.textContent()) ?? '';
    if (verdict !== 'Не получилось разобрать' || take === MAX_TAKES) {
      await sheet.getByRole('button', { name: ADVANCE }).click();
      await expect(sheet).toHaveCount(0);
      return verdict;
    }
    await sheet.getByRole('button', { name: 'Еще раз' }).click();
    await expect(sheet).toHaveCount(0);
  }
}

test('hears the difference between W and V', async ({ page }) => {
  await page.goto('/#/practice/W');
  expect(await sayWord(page, 'a word with W'), 'a true W').toBe('Звучит чисто');
  await page.goto('/#/practice/V');
  expect(await sayWord(page, 'a word with V'), 'a W instead of V').toBe('Носитель слышит');
});

test('does not ask about a camera the browser opens anyway, not even for a moment', async ({ page }) => {
  await page.addInitScript(() => {
    const questions: string[] = [];
    Object.assign(window, { questions });
    new MutationObserver(() => {
      const title = document.querySelector('.perm__title')?.textContent;
      if (title) questions.push(title);
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto('/#/practice/W');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  expect(await page.evaluate(() => (window as unknown as { questions: string[] }).questions)).toEqual([]);
});

test('goes on to the run when the camera opens at the second try', async ({ page }) => {
  // The first try asks twice, with the microphone and without it: both are refused. The second one waits for `answer`.
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let calls = 0;
    let answer = (): void => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    Object.assign(window, { answer });
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      if (++calls <= 2) throw new DOMException('no', 'NotAllowedError');
      await answered;
      return open(wanted);
    };
  });
  await page.goto('/#/test/en');
  const retry = page.getByRole('button', { name: 'Попробовать снова' });
  await expect(retry).toBeEnabled();
  await page.evaluate(() => {
    const seen = window as unknown as { asked: string[]; curtains: number; overTheRun: boolean };
    Object.assign(seen, { asked: [], curtains: 0, overTheRun: false });
    new MutationObserver(() => {
      const title = document.querySelector('.perm__actions .btn')?.textContent;
      if (title) seen.asked.push(title);
      if (document.querySelector('.run__question')) seen.overTheRun = true;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    new MutationObserver(() => {
      if (document.documentElement.dataset.glide === 'curtain') seen.curtains += 1;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-glide'] });
  });
  await retry.click();
  await expect(retry, 'the camera is being asked').toBeDisabled();
  await page.waitForTimeout(500); // longer than it takes to start a curtain
  await expect(page.locator('.run'), 'nothing moves before it has answered').toHaveCount(0);
  await page.evaluate(() => (window as unknown as { answer: () => void }).answer());
  await expect(page.locator('.run:not([aria-busy])')).toBeVisible();
  await expect(page.locator('.perm')).toHaveCount(0);
  const seen = await page.evaluate(() => {
    const { asked, curtains, overTheRun } = window as unknown as { asked: string[]; curtains: number; overTheRun: boolean };
    return { asked, curtains, overTheRun };
  });
  expect(seen.asked, 'the first question never comes back').not.toContain('Включить камеру');
  expect(seen.curtains, 'it leaves with a curtain').toBeGreaterThan(0);
  expect(seen.overTheRun, 'the run does not come in under it before the curtain').toBe(false);
});

interface Curtain {
  /** The names the two stages have while the browser takes its picture of the old screen. */
  readonly run: string;
  readonly dawn: string;
  readonly before: number;
  readonly after: number;
  readonly from: number;
  readonly sink: number;
}

/** The camera is taken from the page in the middle of a run and does not come back at once: the question comes over it. */
async function loseCamera(page: Page): Promise<void> {
  // The run opens it at the first call. The attempt to open it again is two calls, with the microphone and without it.
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    let calls = 0;
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      calls += 1;
      if (calls === 2 || calls === 3) throw new DOMException('no', 'NotAllowedError');
      const stream = await open(wanted);
      Object.assign(window, { stream });
      return stream;
    };
  });
  await page.goto('/#/test/en');
  await page.locator('.hud__lights').waitFor({ timeout: 45_000 });
  await page.evaluate(() => {
    (window as unknown as { stream: MediaStream }).stream.getTracks().forEach((track) => track.stop());
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.run__question')).toBeVisible();
}

for (const [way, button] of [['back to the run', 'Попробовать снова'], ['home', 'Назад']] as const) {
  test(`goes ${way} from the question in the middle of a run with the curtain of the question, not of the run behind`, async ({ page }) => {
    await loseCamera(page);
    await page.evaluate(() => {
      const curtains: unknown[] = [];
      Object.assign(window, { curtains });
      const start = document.startViewTransition.bind(document);
      const nameOf = (selector: string) => getComputedStyle(document.querySelector(selector)!).getPropertyValue('view-transition-name');
      const bottomOf = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().bottom;
      document.startViewTransition = ((update: () => void) =>
        start(() => {
          const old = { run: nameOf('.run'), dawn: nameOf('.run__question .dawn'), before: bottomOf('.run__question .dawn') };
          update();
          const { style } = document.documentElement;
          const [from, sink] = ['--glide-from', '--glide-sink'].map((name) => parseFloat(style.getPropertyValue(name)));
          curtains.push({ ...old, after: bottomOf('.home__stage, .run'), from, sink });
        })) as typeof document.startViewTransition;
    });
    await page.getByRole('button', { name: button }).click();
    await expect(page.locator('.run__question')).toHaveCount(0);
    const [curtain] = await page.evaluate(() => (window as unknown as { curtains: Curtain[] }).curtains);
    expect(curtain, 'the question is what is on show').toMatchObject({ run: 'none', dawn: 'stage' });
    expect(curtain!.from, 'the ground moves from where the question has it').toBeCloseTo(curtain!.before - curtain!.after - curtain!.sink, 0);
  });
}

test('goes on after the phone has taken the graphics away in the middle of a test', async ({ page }) => {
  await keepContexts(page);
  await page.goto('/#/practice/W');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  await expect(page.locator('.record')).toBeEnabled();
  expect(await takeGraphics(page), 'the graphics were in use').toBeGreaterThan(0);
  await expect(page.locator('.record'), 'starting again').toBeDisabled();
  expect(await sayWord(page, 'the first word')).toBe('Звучит чисто');

  // A phone that keeps taking them: the learner is told and can start again, on the same word.
  const trouble = page.getByRole('alert');
  await expect(async () => {
    await takeGraphics(page);
    await expect(trouble).toContainText('Распознавание губ остановилось', { timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  await page.getByRole('button', { name: 'Повторить' }).click();
  expect(await sayWord(page, 'the word that was interrupted')).not.toBe('');
});

test('fills the record button while it listens, also under a finger that stays there', async ({ page }) => {
  await page.goto('/#/practice/W');
  const record = page.locator('.record');
  await expect(record).toBeEnabled({ timeout: 45_000 });
  await record.hover(); // phones keep the hover style after a tap
  await record.click();
  await expect(record).toHaveAttribute('aria-pressed', 'true');
  const look = () => record.evaluate((button) => {
    const core = button.querySelector('.record__core') as HTMLElement;
    return { round: getComputedStyle(core).borderRadius, filled: core.getBoundingClientRect().width >= button.clientWidth };
  });
  await expect.poll(look, { timeout: 1_500 }).toEqual({ round: '50%', filled: true });
});

test('trains one sound in five words, shows before and after, and keeps the progress', async ({ page }) => {
  await page.goto('/#/practice/W');
  await expect(page.getByTestId('calibration-status')).toHaveText('Губы на месте', { timeout: 45_000 });
  for (let i = 1; i <= 5; i++) await sayWord(page, `practice word ${i}`);

  await expect(page.getByRole('img', { name: /^Первый круг пройден\. Стало \d+\.$/ })).toBeVisible();
  await page.getByRole('button', { name: 'На главную' }).click();
  await expect(page.getByRole('button', { name: /^Звук W, лучший результат \d+ из 100$/ })).toBeVisible();
});

test('goes home from a trouble in the middle of a run without the run behind drawn over the card', async ({ page }) => {
  await keepContexts(page);
  await page.goto('/#/test/en');
  await page.locator('.hud__lights').waitFor({ timeout: 45_000 });
  const card = page.locator('.run__trouble');
  await expect(async () => {
    await takeGraphics(page);
    await expect(card).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 40_000 });
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((update: () => void) =>
      start(() => {
        Object.assign(window, { behind: getComputedStyle(document.querySelector('.run')!).getPropertyValue('view-transition-name') });
        update();
      })) as typeof document.startViewTransition;
  });
  await card.getByRole('button', { name: 'Назад' }).click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { behind: string }).behind)).toBe('none');
});
