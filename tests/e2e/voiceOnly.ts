import { expect, type Page } from '@playwright/test';

/** Starts the run in front of a camera that shows nobody. */
export async function playWithVoiceOnly(page: Page): Promise<void> {
  await page.goto('/#/test/en');
  await page.getByRole('button', { name: 'Включить камеру' }).click();
  await page.getByRole('button', { name: 'Играть только голосом' }).click({ timeout: 45_000 });
  await expect(page.locator('.run-word')).toBeVisible();
}
