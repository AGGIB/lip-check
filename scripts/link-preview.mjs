/**
 * Draws the picture messengers show next to a Lip Check link, with the app's own lip print and fonts.
 * Usage: npm run dev   (in another terminal), then   node scripts/link-preview.mjs [http://localhost:5173/]
 */
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/link-preview.png');
const url = process.argv[2] ?? 'http://localhost:5173/';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const dataUrl = await page.evaluate(async () => {
    const [W, H, SPLIT] = [1200, 630, 560];
    const [INK, ORANGE] = ['#1c1612', '#ff6a13'];
    const { drawLipPrint, lipPrintLines } = await import('/src/render/lipPrint.ts');
    const { mouthShape, placeMouth } = await import('/src/render/lipShapes.ts');
    const { drawnVoice, speakingAt, SPEECH_OF } = await import('/src/render/speaking.ts');
    await Promise.all(['800 62px "Unbounded Variable"', '600 30px "Onest Variable"'].map((f) => document.fonts.load(f, 'Твой w')));
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = ORANGE;
    ctx.fillRect(0, 0, W, H);

    const speech = SPEECH_OF.W;
    const mouth = placeMouth(mouthShape('smile'), SPLIT + (W - SPLIT) / 2, H * 0.48, 190);
    const voice = Array.from({ length: 26 }, (_, i) => drawnVoice(speakingAt(speech, speech.key - (25 - i) * 40).voice, i * 40));
    const lines = lipPrintLines({ mouth, voice, inside: 7, outside: 26, gap: 0.09, swing: 1.1 });
    ctx.save();
    ctx.beginPath();
    ctx.rect(SPLIT, 0, W - SPLIT, H);
    ctx.clip();
    drawLipPrint(ctx, lines, { teeth: '#fffaf4', tongue: '#ff7a80', near: 0.95, far: 0.35, line: INK, cavity: INK, width: 3.4 }, mouth);
    ctx.restore();

    ctx.fillStyle = INK;
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 30px "Onest Variable"';
    ctx.fillText('Lip Check от Oki', 56, 86);
    ctx.fillText('Английский и испанский', 56, H - 56);
    ctx.font = '800 62px "Unbounded Variable"';
    ctx.letterSpacing = '-2px';
    ['Твой', 'акцент', 'видно', 'по губам'].forEach((line, i) => ctx.fillText(line, 52, 236 + i * 74));
    return canvas.toDataURL('image/png');
  });
  await writeFile(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log(OUT);
} finally {
  await browser.close();
}
