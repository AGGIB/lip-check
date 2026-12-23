import { chromium, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { airbrush, type Job } from './airbrush';
import { BANG } from './effects';
import { OBSTACLES } from './obstacles';
import { OUTFITS } from './outfits';
import { paintWorld } from './paintWorld';
import { withoutProfile } from './webp';
import { PROPS } from './world';

const OUT = 'public/run';
const PIXELS_PER_UNIT = 2;
/** Above it only the grain grows, which nobody sees at the size of a phone. */
const QUALITY = 0.8;
/** Clothes are drawn in the units of the cat, which are smaller. */
const CLOTHES = /-(run|sit)$/;
const PAGES = 4;
const BOXES = 'src/run/art/boxes.json';

function save(name: string, data: string, note = ''): void {
  const bytes = withoutProfile(Buffer.from(data, 'base64'));
  writeFileSync(`${OUT}/${name}.webp`, bytes);
  console.log(name.padEnd(10), `${(bytes.length / 1024).toFixed(1)} KB`, note);
}

async function world(page: Page): Promise<void> {
  const props: readonly Job[] = Object.entries(PROPS).map(([name, { box, shapes }]) => ({ name, box, shapes, scale: 3 }));
  const sprites = Object.fromEntries((await page.evaluate(airbrush, props)).map(({ name, data, box }) => [name, { data, box }]));
  Object.entries(await page.evaluate(paintWorld, { sprites, scale: PIXELS_PER_UNIT })).forEach(([name, data]) => save(name, data));
}

async function things(pages: readonly Page[], only: readonly string[]): Promise<void> {
  const drawings = [['bang', BANG] as const, ...Object.entries(OBSTACLES), ...Object.entries(OUTFITS).map(([name, drawing]) => [`worn-${name}`, drawing] as const)];
  const jobs: readonly Job[] = drawings
    .filter(([name]) => only.length === 0 || only.includes(name))
    .map(([name, { box, shapes }]) => ({ name, box: [box[0] - 6, box[1] - 6, box[2] + 12, box[3] + 12], shapes, scale: CLOTHES.test(name) ? 1 : PIXELS_PER_UNIT, trim: true, quality: QUALITY }));
  const painted = await Promise.all(pages.map((page, i) => page.evaluate(airbrush, jobs.filter((_job, at) => at % pages.length === i))));
  painted.flat().forEach(({ name, data, box }) => save(name, data, box.join(' ')));
  if (only.length > 0) return;
  // Where each picture was before its empty margins were cut off: the app places them by it.
  const boxes = Object.fromEntries(painted.flat().map(({ name, box }) => [name, box] as const).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BOXES, `${JSON.stringify(boxes, null, 1).replace(/\n {2}(?=[-\d])|\n (?=\])/g, ' ')}\n`);
}

/** node scripts/run-ts.mjs art/build.ts [world | names of pictures] : paints the pictures of the run into public/run. */
export async function main(only: readonly string[]): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const pages = await Promise.all(Array.from({ length: PAGES + 1 }, () => browser.newPage()));
    await Promise.all([
      only.length === 0 || only.includes('world') ? world(pages[PAGES]!) : undefined,
      only.length === 1 && only[0] === 'world' ? undefined : things(pages.slice(0, PAGES), only),
    ]);
  } finally {
    await browser.close();
  }
}
