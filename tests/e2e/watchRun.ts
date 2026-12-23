import type { Page } from '@playwright/test';

export interface Verdict {
  readonly word: string;
  readonly tone: string;
  readonly says: string;
  /** What the cat was doing when the verdict came. */
  readonly before: string;
  /** How long he had been doing it. */
  readonly heldMs: number;
}

/** Writes down every verdict as the stage shows it. */
export const watchRun = (): void => {
  const verdicts: Verdict[] = [];
  let pose = '';
  let since = 0;
  Object.assign(window, { verdicts });
  new MutationObserver((changes) => {
    for (const { target, attributeName } of changes) {
      if (!(target instanceof HTMLElement)) continue;
      if (attributeName === 'data-pose' && target.dataset.pose !== 'dizzy') {
        pose = target.dataset.pose ?? '';
        since = performance.now();
      }
      if (attributeName !== 'data-tone' || !target.matches('.run-word') || target.dataset.tone === 'plain') continue;
      verdicts.push({
        word: target.querySelector('.run-word__side')?.textContent ?? '',
        tone: target.dataset.tone ?? '',
        says: document.querySelector('[data-testid="cat-says"]')?.textContent ?? '',
        before: pose,
        heldMs: Math.round(performance.now() - since),
      });
    }
  }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-pose', 'data-tone'] });
};

export const verdictsOf = (page: Page): Promise<readonly Verdict[]> =>
  page.evaluate(() => (window as unknown as { verdicts: Verdict[] }).verdicts);
