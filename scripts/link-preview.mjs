/**
 * Draws the picture messengers show next to a Lip Check link: the sun says THINK, the accent says SINK, and the cat
 * wears what came of it. Same pictures, fonts and places as in the run.
 * Usage: npm run dev   (in another terminal), then   node scripts/link-preview.mjs [http://localhost:5173/]
 */
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../public/link-preview.jpg');
const url = process.argv[2] ?? 'http://localhost:5173/';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  const dataUrl = await page.evaluate(async () => {
    const { drawRays } = await import('/src/run/sun/drawRays.ts');
    const { drawSitting, sittingFiles, SITTING_SIZE } = await import('/src/run/final/pictures.ts');
    const { picture } = await import('/src/run/art/worn.ts');
    const { STRIP_FILES } = await import('/src/run/art/stageArt.ts');
    const { art } = await import('/src/run/useArt.ts');

    const [W, H, M, PLUM] = [1200, 630, 60, '#33193b'];
    const DISPLAY = '"Unbounded Variable"';
    const UI = '"Onest Variable"';
    const WORN = ['vest', 'sink', 'wet', 'sick'];
    const FILES = [...STRIP_FILES, '/run/sink.webp', ...sittingFiles(WORN)];
    await Promise.all([art.load(FILES), ...[`800 80px ${DISPLAY}`, `600 30px ${UI}`, `700 30px ${UI}`].map((f) => document.fonts.load(f, 'Спаси think'))]);
    const images = art.get(FILES);
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = canvas.getContext('2d');

    const text = (words, x, y, weight, size, family = DISPLAY) => {
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.letterSpacing = family === DISPLAY ? `${-size * 0.045}px` : '0px';
      ctx.fillText(words, x, y);
    };
    /** A round label with a tail: `down` points at the thing below it. */
    const label = (words, x, y, size, { ink, paper, tilt = 0, down }) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.font = `800 ${size}px ${DISPLAY}`;
      ctx.letterSpacing = `${-size * 0.045}px`;
      const [w, h, tip] = [ctx.measureText(words).width + size * 1.1, size * 1.62, down ? 1 : -1];
      ctx.fillStyle = paper;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, size * 0.55);
      ctx.moveTo(-size * 0.4, tip * (h / 2 - 1));
      ctx.lineTo(0, tip * (h / 2 + size * 0.42));
      ctx.lineTo(size * 0.4, tip * (h / 2 - 1));
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.fillText(words, 0, size * 0.33);
      ctx.restore();
    };

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    [[0, '#fff6de'], [0.4, '#ffe9c4'], [0.8, '#ffd4b0'], [1, '#f9bfbf']].forEach(([at, colour]) => sky.addColorStop(at, colour));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(images.get('/run/clouds.webp'), -120, -10, 1520 * 1.15, 240 * 1.15);

    // The sun, as on the home screen
    const SUN = { x: 1052, y: 138, r: 78 };
    const glow = ctx.createRadialGradient(SUN.x, SUN.y, SUN.r * 0.6, SUN.x, SUN.y, SUN.r * 3);
    [[0, 'rgba(255, 208, 110, 0.85)'], [1, 'rgba(255, 214, 120, 0)']].forEach(([at, colour]) => glow.addColorStop(at, colour));
    ctx.fillStyle = glow;
    ctx.fillRect(SUN.x - 300, SUN.y - 300, 600, 600);
    const rays = Object.assign(document.createElement('canvas'), { width: SUN.r * 4 * 2, height: SUN.r * 4 * 2 });
    drawRays(rays.getContext('2d'), rays.width, Array.from({ length: 28 }, (_, i) => 0.42 + 0.3 * Math.sin(i * 2.4)), { inks: ['#ff9d1c', '#ffc53a'], lit: 28 });
    ctx.drawImage(rays, SUN.x - SUN.r * 2, SUN.y - SUN.r * 2, SUN.r * 4, SUN.r * 4);
    ctx.save();
    ctx.translate(SUN.x - SUN.r, SUN.y - SUN.r);
    ctx.scale(SUN.r / 50, SUN.r / 50);
    const disc = ctx.createRadialGradient(38, 32, 0, 38, 32, 70);
    [[0, '#ffd766'], [0.62, '#ffb92e'], [1, '#ffa51f']].forEach(([at, colour]) => disc.addColorStop(at, colour));
    const round = (x, y, rx, ry, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, 7);
      ctx.fill();
    };
    const shape = (d, fill, line = 0) => {
      const path = new Path2D(d);
      ctx.fillStyle = fill;
      ctx.fill(path);
      [ctx.lineWidth, ctx.lineJoin, ctx.strokeStyle] = [line, 'round', PLUM];
      if (line) ctx.stroke(path);
    };
    round(50, 50, 50, 50, disc);
    [23, 77].forEach((x) => round(x, 58, 8, 8, 'rgba(255, 138, 60, 0.45)'));
    [34, 66].forEach((x) => round(x, 42, 5.5, 8, PLUM));
    [36, 68].forEach((x) => round(x, 38.5, 2.2, 2.2, '#fff'));
    shape('M33 60Q50 55 67 60Q65 79 50 79Q35 79 33 60Z', '#7d2429', 3);
    shape('M36.5 61Q50 57.5 63.5 61L62.5 66.5Q50 64 37.5 66.5Z', '#fff');
    shape('M41 68Q50 63.5 59 68L58 79Q50 86 42 79Z', '#f0747c', 2);
    ctx.restore();

    // The world, a little further away than in the run
    const [U, FEET] = [1.16, 566];
    const floor = FEET + 74 * U;
    const strip = (name, bottom, height, from) => ctx.drawImage(images.get(`/run/${name}.webp`), -from * U, floor - (bottom + height) * U, 1520 * U, height * U);
    strip('mountains', 128, 210, 150);
    strip('hills', 88, 170, 400);
    // Morning mist, so that the title can be read in front of the mountains
    ctx.save();
    ctx.translate(290, 300);
    ctx.scale(1, 0.4);
    const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 560);
    [[0, 'rgba(255, 243, 220, 0.94)'], [0.55, 'rgba(255, 240, 214, 0.8)'], [1, 'rgba(255, 236, 206, 0)']].forEach(([at, colour]) => mist.addColorStop(at, colour));
    ctx.fillStyle = mist;
    ctx.fillRect(-560, -560, 1120, 1120);
    ctx.restore();
    strip('meadow', 96, 86, 40);
    strip('road', -34, 150, 20);

    // What the accent said
    const boat = picture('sink', 0.98);
    const BOAT_X = 1062;
    ctx.drawImage(images.get(boat.file), BOAT_X - boat.w / 2, FEET + 22 - 200 * 0.98 + boat.y, boat.w, boat.h);
    label('SINK', BOAT_X - 6, FEET + 22 - 200 * 0.98 + boat.y - 34, 34, { ink: '#fff', paper: PLUM, tilt: -0.05, down: true });
    label('think', SUN.x, SUN.y + SUN.r * 1.62 + 30, 34, { ink: PLUM, paper: '#fff', down: false });

    // The cat
    const CAT = { x: 634, k: 0.83 };
    const [w, h] = [SITTING_SIZE.w * CAT.k, SITTING_SIZE.h * CAT.k];
    ctx.fillStyle = 'rgba(120, 50, 30, 0.26)';
    ctx.beginPath();
    ctx.ellipse(CAT.x + w * 0.54, FEET - 8, w * 0.46, 22, 0, 0, 7);
    ctx.fill();
    drawSitting(ctx, images, CAT.x, FEET + 24 - h, CAT.k, WORN);

    ctx.fillStyle = PLUM;
    ctx.textAlign = 'left';
    text('Lip Check от Oki', M, 88, 700, 32, UI);
    ['Спаси кота', 'от своего', 'акцента'].forEach((line, i) => text(line, M - 4, 190 + i * 86, 800, 80));
    text('9 слов вслух, меньше минуты', M, 420, 600, 32, UI);
    return canvas.toDataURL('image/jpeg', 0.9);
  });
  await writeFile(OUT, Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log(OUT);
} finally {
  await browser.close();
}
