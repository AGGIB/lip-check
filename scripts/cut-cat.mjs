/**
 * Cuts the Oki mascot out of the pictures on okilang.app into the parts of a puppet: public/cat/*.webp.
 * The pictures belong to Oki, nothing is redrawn: only what a paw, a phone or a pile of books covered is filled with fur.
 *
 *   node scripts/cut-cat.mjs [folder with the downloaded pictures] [names of the parts, all by default]
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SITE = 'https://okilang.app';
const SOURCES = { catch: '/landing/cat-catch.webp', phone: '/landing/cat-phone.webp', afraid: '/landing/cat-afraid.webp', tired: '/landing/cat-tired.webp', lay: '/cat-lay.webp', half: '/landing/cat-half.webp' };
const OUT = 'public/cat';
const QUALITY = 0.9;
/** How long the surrounding colours flow into a covered place. */
const ROUNDS = 600;

/** All heads share one frame: 420 x 350 with the neck at (205, 300), in pixels of the flying cat. */
const HEAD = { w: 420, h: 350, neck: [205, 300] };

const PHONE_HEAD = {
  from: 'phone',
  head: { at: [566, 694], scale: 0.585, turn: -7 },
  keep: [[230, 180], [860, 180], [860, 600], [838, 660], [808, 692], [776, 717], [738, 735], [694, 745], [640, 750], [575, 748], [505, 737], [445, 722], [398, 706], [357, 687], [300, 660], [230, 600]],
  // The phone goes first: its grey must not flow into the chin.
  without: [[[634, 700], [660, 707], [790, 714], [800, 800], [560, 800], [606, 740]]],
};
const PHONE_CHIN = [[594, 724], [618, 696], [660, 690], [740, 696], [800, 690], [806, 724], [744, 754], [694, 762], [640, 766], [590, 762]];
const SMILE = [[546, 682], [570, 686], [590, 690], [601, 687], [612, 690], [630, 692], [654, 692], [648, 714], [606, 724], [566, 716], [544, 700]];

/**
 * keep: closed outline of the part (outside the cat it may be loose, the picture is transparent there), `and` more of them.
 * without: outlines of things in front of him that go first.
 * fur: areas painted over with the fur around them.
 * cap: the round end a cut limb gets, [x, y, radius]; its colours flow in from the limb.
 * head: scale, turn and the point that lands on the neck of the shared head frame.
 */
const PARTS = {
  tail: { from: 'catch', mirror: true, box: [15, 605, 235, 160], keep: [[10, 600], [115, 608], [146, 640], [162, 667], [182, 696], [206, 713], [224, 719], [230, 734], [222, 748], [203, 751], [178, 752], [146, 730], [100, 690], [10, 690]], cap: [222, 733, 15] },
  'arm-back': { from: 'catch', mirror: true, box: [150, 600, 215, 100], keep: [[150, 640], [165, 600], [240, 600], [296, 616], [318, 626], [326, 650], [316, 678], [290, 683], [262, 681], [240, 690], [196, 695], [168, 676]], cap: [320, 656, 32] },
  'arm-front': { from: 'catch', mirror: true, box: [450, 595, 250, 145], keep: [[512, 662], [545, 650], [574, 640], [612, 634], [614, 600], [700, 595], [700, 712], [640, 700], [560, 727], [496, 730], [498, 696]], cap: [502, 692, 37] },
  'leg-back': { from: 'catch', mirror: true, box: [115, 730, 190, 165], keep: [[207, 758], [240, 790], [269, 830], [230, 864], [150, 900], [105, 880], [115, 790], [176, 786]], cap: [240, 790, 52] },
  'leg-front': { from: 'catch', mirror: true, box: [235, 780, 165, 175], keep: [[287, 852], [336, 852], [391, 842], [340, 920], [300, 960], [230, 955], [236, 870]], cap: [336, 840, 53] },
  body: {
    from: 'catch',
    mirror: true,
    box: [190, 610, 350, 260],
    keep: [[326, 620], [430, 612], [522, 620], [532, 656], [524, 692], [508, 712], [488, 729], [468, 755], [436, 797], [390, 838], [345, 852], [296, 848], [246, 834], [214, 808], [203, 776], [207, 748], [230, 721], [270, 692], [306, 664]],
    // The head in front of the neck, and the gap between the legs.
    without: [[[290, 560], [620, 560], [600, 612], [560, 646], [528, 660], [490, 671], [440, 674], [392, 668], [348, 652], [314, 630]]],
    fur: [[[300, 640], [318, 612], [430, 602], [530, 612], [542, 650], [526, 670], [490, 682], [440, 685], [390, 680], [346, 664]], [[254, 826], [290, 830], [296, 852], [280, 858], [256, 846]]],
  },
  'head-happy': { ...PHONE_HEAD, fur: [PHONE_CHIN, SMILE], points: { nose: [602, 684], eyeLeft: [487, 594], eyeRight: [716, 628] } },
  'head-blank': {
    ...PHONE_HEAD,
    fur: [PHONE_CHIN, SMILE, [[404, 552], [440, 532], [490, 528], [536, 548], [562, 590], [566, 634], [540, 652], [500, 662], [452, 648], [416, 606]], [[640, 650], [662, 604], [700, 574], [744, 574], [784, 608], [772, 650], [740, 678], [704, 690], [662, 674]]],
  },
  'head-brave': {
    from: 'catch',
    mirror: true,
    head: { at: [440, 640], scale: 1, turn: 0 },
    keep: [[280, 350], [620, 340], [625, 590], [592, 612], [566, 640], [530, 654], [490, 664], [440, 667], [392, 661], [348, 645], [319, 624], [299, 603], [276, 570]],
    fur: [[[464, 612], [496, 604], [528, 604], [536, 632], [500, 642], [466, 644]]],
    points: { nose: [504, 607] },
  },
  'head-scared': {
    from: 'afraid',
    head: { at: [452, 566], scale: 0.655, turn: 0 },
    keep: [[130, 170], [740, 170], [740, 440], [694, 480], [668, 511], [638, 538], [596, 567], [545, 590], [485, 600], [425, 600], [370, 594], [322, 581], [200, 540], [130, 330]],
    without: [[[524, 640], [532, 574], [548, 545], [580, 528], [610, 524], [640, 534], [662, 548], [680, 640]]],
    fur: [[[518, 612], [526, 574], [542, 541], [578, 520], [614, 516], [650, 530], [642, 556], [600, 584], [560, 604]]],
  },
  'sit-sulking': {
    from: 'tired',
    box: [70, 285, 535, 800],
    scale: 0.72,
    keep: [[60, 285], [600, 285], [600, 420], [588, 560], [548, 612], [546, 660], [558, 710], [555, 780], [552, 820], [580, 850], [592, 890], [584, 924], [562, 946], [520, 962], [440, 984], [420, 1030], [300, 1090], [60, 1090], [74, 930], [74, 830], [100, 700]],
    without: [[[549, 797], [540, 832], [518, 858], [504, 874], [508, 900], [500, 930], [504, 962], [498, 990], [700, 1090], [700, 780], [566, 800]]],
    fur: [[[530, 826], [552, 818], [578, 846], [592, 888], [586, 924], [562, 948], [520, 964], [484, 972], [488, 930], [492, 880], [508, 846]]],
  },
  // His arms once more: they go over a vest.
  'sit-arms': {
    from: 'tired',
    box: [70, 285, 535, 800],
    scale: 0.72,
    keep: [[150, 640], [162, 612], [200, 600], [236, 624], [260, 648], [268, 700], [267, 770], [256, 812], [216, 832], [180, 826], [160, 790], [168, 700], [186, 676]],
    and: [[[470, 680], [456, 712], [461, 758], [432, 800], [396, 830], [382, 860], [386, 888], [430, 900], [462, 890], [474, 866], [536, 824], [556, 780], [552, 712], [520, 672]]],
  },
  sleeping: {
    from: 'lay',
    box: [1880, 1120, 1770, 1349],
    scale: 0.35,
    keep: [
      [2918, 1184], [2948, 1152], [2974, 1139], [3004, 1148], [3028, 1205], [3040, 1262], [3120, 1270], [3205, 1294], [3290, 1330], [3366, 1373], [3420, 1326], [3478, 1290], [3512, 1296], [3536, 1350], [3541, 1430], [3530, 1520], [3508, 1615], [3488, 1674], [3540, 1694], [3592, 1736],
      [3626, 1790], [3628, 1842], [3598, 1900], [3536, 1954], [3446, 2000], [3340, 2038], [3232, 2074], [3172, 2140], [3076, 2220], [2976, 2284], [2850, 2336], [2700, 2380], [2560, 2412], [2450, 2416], [2400, 2388], [2366, 2340], [2350, 2292], [2300, 2288], [2230, 2310],
      [2150, 2342], [2070, 2352], [1996, 2330], [1936, 2272], [1902, 2208], [1906, 2164], [1950, 2132], [2010, 2142], [2052, 2180], [2090, 2112], [2150, 2052], [2230, 2016], [2322, 2020], [2400, 1910], [2480, 1840], [2556, 1788], [2538, 1720], [2525, 1640], [2538, 1570],
      [2578, 1518], [2640, 1492], [2706, 1496], [2762, 1410], [2816, 1338], [2856, 1262], [2886, 1218],
    ],
    // Grass in front of him: only what is not fur gets painted over.
    grass: [[1900, 2230], [2100, 2260], [2300, 2250], [2400, 2300], [2700, 2250], [2900, 2180], [3140, 2000], [3500, 1890], [3640, 1900], [3300, 2200], [2900, 2480], [2300, 2480], [1900, 2400]],
  },
};

async function source(name, folder) {
  if (folder) return readFileSync(join(folder, SOURCES[name].split('/').at(-1)));
  const reply = await fetch(SITE + SOURCES[name]);
  if (!reply.ok) throw new Error(`${SOURCES[name]}: ${reply.status}`);
  return Buffer.from(await reply.arrayBuffer());
}

/** Runs in the page: canvas is the only image tool needed. */
async function cut({ images, parts, HEAD, QUALITY, ROUNDS }) {
  const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
  const smooth = (points) => {
    const path = new Path2D();
    const at = (i) => points[(i + points.length) % points.length];
    path.moveTo(...at(0));
    points.forEach((_, i) => {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      path.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    });
    path.closePath();
    return path;
  };
  const isFur = (d, i) => d[i + 3] > 250 && d[i] > 185 && d[i + 1] > 62 && d[i + 1] < d[i] * 0.84 && d[i + 2] < d[i] * 0.62;
  /** The fur around an area flows into it. With `keepFur` the fur inside stays as it is. */
  const fillWithFur = (canvas, areas, keepFur = false) => {
    const g = canvas.getContext('2d', { willReadFrequently: true });
    areas.forEach((points) => {
      const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
      const [x0, y0] = [Math.max(0, Math.min(...xs) - 6), Math.max(0, Math.min(...ys) - 6)].map(Math.floor);
      const [w, h] = [Math.ceil(Math.max(...xs) + 6 - x0), Math.ceil(Math.max(...ys) + 6 - y0)];
      const mask = sheet(w, h);
      const m = mask.getContext('2d');
      m.translate(-x0, -y0);
      m.fill(smooth(points));
      const inside = m.getImageData(0, 0, w, h).data;
      const image = g.getImageData(x0, y0, w, h);
      const { data } = image;
      const hole = new Uint8Array(w * h);
      const known = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i += 1) {
        const fur = isFur(data, i * 4);
        hole[i] = inside[i * 4 + 3] > 20 && !(keepFur && fur) ? 1 : 0;
        known[i] = !hole[i] && fur ? 1 : 0;
      }
      const mean = [0, 0, 0];
      let count = 0;
      for (let i = 0; i < w * h; i += 1) if (known[i]) { count += 1; for (let c = 0; c < 3; c += 1) mean[c] += data[i * 4 + c]; }
      const value = new Float32Array(w * h * 3);
      for (let i = 0; i < w * h; i += 1) for (let c = 0; c < 3; c += 1) value[i * 3 + c] = known[i] ? data[i * 4 + c] : mean[c] / count;
      // The neighbours are listed once: the many rounds below then only add numbers.
      const cells = [];
      const around = [];
      for (let i = 0; i < w * h; i += 1) {
        if (!hole[i]) continue;
        const [x, y] = [i % w, (i / w) | 0];
        const near = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1].filter((j) => j >= 0 && (hole[j] || known[j]));
        if (!near.length) continue;
        cells.push(i * 3);
        for (let k = 0; k < 4; k += 1) around.push(near[k % near.length] * 3);
      }
      const [at, next] = [Int32Array.from(cells), Int32Array.from(around)];
      for (let round = 0; round < ROUNDS; round += 1) {
        for (let k = 0; k < at.length; k += 1) {
          const i = at[k];
          const a = next[k * 4];
          const b = next[k * 4 + 1];
          const c = next[k * 4 + 2];
          const d = next[k * 4 + 3];
          value[i] += 1.8 * ((value[a] + value[b] + value[c] + value[d]) / 4 - value[i]);
          value[i + 1] += 1.8 * ((value[a + 1] + value[b + 1] + value[c + 1] + value[d + 1]) / 4 - value[i + 1]);
          value[i + 2] += 1.8 * ((value[a + 2] + value[b + 2] + value[c + 2] + value[d + 2]) / 4 - value[i + 2]);
        }
      }
      for (let i = 0; i < w * h; i += 1) if (hole[i]) { for (let c = 0; c < 3; c += 1) data[i * 4 + c] = value[i * 3 + c]; data[i * 4 + 3] = 255; }
      g.putImageData(image, x0, y0);
    });
  };
  const loaded = {};
  for (const [name, src] of Object.entries(images)) {
    const image = new Image();
    image.src = src;
    await image.decode();
    loaded[name] = image;
  }

  const out = {};
  for (const [name, part] of Object.entries(parts)) {
    const image = loaded[part.from];
    const full = sheet(image.width, image.height);
    const g = full.getContext('2d', { willReadFrequently: true });
    if (part.mirror) g.setTransform(-1, 0, 0, 1, image.width, 0);
    g.drawImage(image, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const feather = image.width / 1300;
    const masked = (outline, how, more = []) => {
      g.save();
      g.globalCompositeOperation = how;
      g.filter = `blur(${feather}px)`;
      const path = smooth(outline);
      more.forEach((o) => path.addPath(smooth(o)));
      g.fill(path);
      g.restore();
    };
    (part.without ?? []).forEach((outline) => masked(outline, 'destination-out'));
    if (part.fur) fillWithFur(full, part.fur);
    if (part.grass) fillWithFur(full, [part.grass], true);
    masked(part.keep, 'destination-in', part.and);
    if (part.cap) {
      const [x, y, r] = part.cap;
      const round = Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8)]);
      fillWithFur(full, [round], true);
    }

    let result;
    const info = {};
    if (part.head) {
      const { at, scale, turn } = part.head;
      result = sheet(HEAD.w, HEAD.h);
      const r = result.getContext('2d');
      r.imageSmoothingQuality = 'high';
      r.translate(...HEAD.neck);
      r.rotate((turn * Math.PI) / 180);
      r.scale(scale, scale);
      r.translate(-at[0], -at[1]);
      r.drawImage(full, 0, 0);
      const matrix = r.getTransform();
      Object.entries(part.points ?? {}).forEach(([key, [x, y]]) => {
        const p = matrix.transformPoint(new DOMPoint(x, y));
        info[key] = [Math.round(p.x), Math.round(p.y)];
      });
    } else {
      const scale = part.scale ?? 1;
      const [x, y, w, h] = part.box;
      result = sheet(w * scale, h * scale);
      const r = result.getContext('2d');
      r.imageSmoothingQuality = 'high';
      r.drawImage(full, x, y, w, h, 0, 0, result.width, result.height);
    }
    const blob = await new Promise((done) => result.toBlob(done, 'image/webp', QUALITY));
    const data = await new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
    out[name] = { ...info, w: result.width, h: result.height, data };
  }
  return out;
}

const [folder, ...only] = process.argv.slice(2);
const wanted = Object.entries(PARTS).filter(([name]) => only.length === 0 || only.includes(name));
const pictures = [...new Set(wanted.map(([, part]) => part.from))];
const images = Object.fromEntries(await Promise.all(pictures.map(async (name) => [name, `data:image/webp;base64,${(await source(name, folder)).toString('base64')}`])));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  mkdirSync(OUT, { recursive: true });
  // A page per picture: they are cut at the same time.
  await Promise.all(
    pictures.map(async (picture) => {
      const page = await browser.newPage();
      const parts = Object.fromEntries(wanted.filter(([, part]) => part.from === picture));
      const result = await page.evaluate(cut, { images: { [picture]: images[picture] }, parts, HEAD, QUALITY, ROUNDS });
      for (const [name, { data, ...info }] of Object.entries(result)) {
        const bytes = Buffer.from(data, 'base64');
        writeFileSync(join(OUT, `${name}.webp`), bytes);
        console.log(name.padEnd(14), `${(bytes.length / 1024).toFixed(1)} KB`, JSON.stringify(info));
      }
    }),
  );
} finally {
  await browser.close();
}
