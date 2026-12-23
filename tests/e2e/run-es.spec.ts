import { expect, test } from '@playwright/test';
import { noShareSheet } from './fakeCamera';
import { verdictsOf, watchRun } from './watchRun';

const SILENT_H = ['HOLA', 'HELADO', 'HOYA'];
const LAST_O = ['PUERTO', 'CABALLO', 'RATO'];

const median = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? Number.NaN;

/**
 * The Spanish run, from the home screen to the link for a friend: Chrome's fake microphone says a real "hola" over and
 * over (tests/e2e/fixtures.setup.ts). Its H is silent, so the cat flies over the hairball. It ends in an A, so the words
 * that need an O there bring out the door, the mackerel and the rat.
 */
test('flies over a silent H, crashes where an O has turned into an A, and sends the cat to a friend', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(noShareSheet);
  await page.addInitScript(watchRun);
  await page.goto('/');
  await page.getByText('Испанский', { exact: true }).click();
  await page.getByRole('button', { name: 'Играть' }).click();
  await expect(page).toHaveURL(/#\/test\/es$/);
  await expect(page.locator('.run-word'), 'the first word').toContainText('HELADO', { timeout: 45_000 });
  await expect(page.locator('.says .visually-hidden'), 'a screen reader says the word with a Spanish voice').toHaveAttribute('lang', 'es');

  const card = page.getByRole('img', { name: /^Кот после забега\. \d+ из 100/ });
  await expect(card, 'the report after nine words').toBeVisible({ timeout: 180_000 });
  const verdicts = await verdictsOf(page);
  const tones = (word: string): readonly string[] => verdicts.filter((v) => v.word === word).map((v) => v.tone);
  for (const word of SILENT_H) expect(tones(word), `${word}: nothing is said for its H`).toContain('good');
  for (const word of LAST_O) expect(tones(word), `${word} with an A at the end`).toContain('bad');
  expect(verdicts.find((v) => v.word === 'PUERTO' && v.tone === 'bad')?.says).toMatch(/^Вышло PUERTA, это дверь/);
  expect(verdicts.filter((v) => v.before !== 'air'), 'he is in the air before the verdict').toEqual([]);
  // The same recording every time: an H is judged after 230 ms in the air, an ending after 400 ms.
  const heldMs = (words: readonly string[]): number => median(verdicts.filter((v) => words.includes(v.word)).map((v) => v.heldMs));
  expect(heldMs(LAST_O) - heldMs(SILENT_H), 'with an ending to judge he hangs there until the word is over').toBeGreaterThan(60);

  const value = Number(/\d+/.exec((await card.getAttribute('aria-label')) ?? '')?.[0]);
  expect(value).toBeGreaterThan(0);
  expect(value).toBeLessThan(100);
  await expect(page.locator('.heard__row').filter({ hasText: 'puerto' })).toContainText('слышно «puerta»');
  await expect(page.getByRole('button', { name: 'Мой голос, hola' })).toBeEnabled();

  await page.locator('.challenge .field__input').fill('Aidos');
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ссылка скопирована' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  await page.goto(/https?:\/\/\S+#\/c\/[\w-]+/.exec(copied)?.[0] ?? '/');
  await expect(page.locator('.device')).toHaveAttribute('data-course', 'es');
  await expect(page.getByTestId('challenge-banner')).toContainText(String(value));
  expect(errors, 'errors thrown on the page').toEqual([]);
});
