import type { Page } from '@playwright/test';

/** Face tracking works in here. */
export const WORKER = '**/faceEngine.worker-*.js';

interface Kept {
  contexts: WebGL2RenderingContext[];
}

/** Runs in the page and in its worker, before anything else there. */
const keep = (): void => {
  const contexts: WebGL2RenderingContext[] = [];
  Object.assign(globalThis, { contexts } satisfies Kept);
  for (const Canvas of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
    if (!Canvas) continue;
    const original = Canvas.prototype.getContext as (kind: string, options?: unknown) => RenderingContext | null;
    Object.assign(Canvas.prototype, {
      getContext(this: HTMLCanvasElement, kind: string, options?: unknown) {
        const context = Reflect.apply(original, this, [kind, options]) as RenderingContext | null;
        if (kind === 'webgl2' && context) contexts.push(context as WebGL2RenderingContext);
        return context;
      },
    });
  }
};

const inUse = (): number => new Set((globalThis as unknown as Kept).contexts.filter((context) => !context.isContextLost())).size;

const lose = (): number => {
  const { contexts } = globalThis as unknown as Kept;
  const alive = new Set(contexts.filter((context) => !context.isContextLost()));
  alive.forEach((context) => context.getExtension('WEBGL_lose_context')?.loseContext());
  return alive.size;
};

/** Phones take the graphics away from a page when they need them elsewhere. Call this before the page opens. */
export async function keepContexts(page: Page): Promise<void> {
  await page.addInitScript(keep);
  await page.route(WORKER, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `(${keep.toString()})();\n${await response.text()}` });
  });
}

const sum = (counts: readonly number[]): number => counts.reduce((all, n) => all + n, 0);

/** Runs it in every worker of the page. One of them may be on its way out. */
const inWorkers = (page: Page, count: () => number): Promise<number> => Promise.all(page.workers().map((worker) => worker.evaluate(count).catch(() => 0))).then(sum);

/** Who is drawing or computing on the graphics chip right now: the page itself, and its workers. */
export async function graphicsInUse(page: Page): Promise<{ readonly page: number; readonly workers: number }> {
  return { page: await page.evaluate(inUse), workers: await inWorkers(page, inUse) };
}

/** Takes away all graphics in use, on the page and in its workers; returns how many there were. */
export async function takeGraphics(page: Page): Promise<number> {
  return sum(await Promise.all([page.evaluate(lose), inWorkers(page, lose)]));
}
