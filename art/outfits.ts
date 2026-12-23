import type { ObstacleId } from '../src/run/runWords';
import { C } from './colors';
import { OUTFITS_ES } from './outfitsEs';
import { cloud, dot, drop, fill, leaf, line, oval, type Drawing } from './shape';

/** Clothes have two pictures, one for the running body and one for the sitting one. */
type Clothes = Extract<ObstacleId, 'vest' | 'vaca'>;

/** What stays on the cat after a crash: src/run/art/worn.ts says where it goes. */
export const OUTFITS: Readonly<Record<Exclude<ObstacleId, Clothes> | `${Clothes}-${'run' | 'sit'}`, Drawing>> = {
  ...OUTFITS_ES,
  // A fish that got out with him and will not let go of the cheek.
  sink: {
    box: [-70, 84, 104, 80],
    shapes: [fill('M-32 124L-62 104C-56 118 -56 130 -64 146Z', C.waterDark), fill('M24 124C8 102 -22 102 -40 124C-24 148 4 148 24 128L14 125Z', C.water), line('M-6 112C-13 120 -13 130 -6 138', C.waterDark, 4), line('M-20 118Q-26 124 -20 131', C.waterDark, 3), fill(dot(6, 117, 5.5), C.white), fill(dot(7.5, 117, 3), C.ink)],
  },
  // It rains on him alone from now on.
  wet: {
    box: [-4, -4, 120, 124],
    shapes: [
      fill(cloud(4, 2, 0.6), C.rain),
      ...([[34, 84], [58, 100], [80, 82]] as const).map(([x, y]) => fill(drop(x, y, 6.5), C.water)),
    ],
  },
  // A thermometer in the corner of his mouth.
  sick: {
    box: [118, 138, 84, 44],
    shapes: [
      line('M128 155L188 165', C.white, 15),
      line('M130 155.4L168 161.7', C.red, 5),
      line('M150 154.4l-1 5M162 156.4l-1 5M174 158.4l-1 5', C.steelDark, 2.2),
      line('M186 158L184 171', C.steel, 6),
    ],
  },
  // A raw steak on a black eye, as in the old cartoons.
  veal: {
    box: [22, 64, 78, 78],
    shapes: [
      fill('M30 92C34 72 62 66 82 76C100 86 102 112 88 124C70 138 42 136 34 122C28 112 27 104 30 92Z', C.cream),
      fill('M38 94C42 80 62 75 78 83C92 91 93 109 82 118C68 128 48 127 41 116C37 109 36 102 38 94Z', '#ff6b6b'),
      line('M48 108C56 102 62 110 70 104C76 100 80 96 84 98', C.cream, 5),
      fill(oval(57, 92, 9, 7, -14), C.cream),
    ],
  },
  west: {
    box: [28, -36, 144, 98],
    shapes: [
      fill('M34 34C56 14 78 24 100 24C122 24 144 14 166 34C156 54 126 58 100 58C74 58 44 54 34 34Z', C.wood),
      fill('M62 34C60 -8 72 -30 88 -22C96 -18 104 -18 112 -22C128 -30 140 -8 138 34C118 44 82 44 62 34Z', C.wood),
      fill('M62 34C62 26 62 20 62 14C86 24 114 24 138 14C138 20 138 26 138 34C118 44 82 44 62 34Z', C.red),
      fill('M100 14L104 23L113 24L106 30L108 39L100 34L92 39L94 30L87 24L96 23Z', C.yellow),
    ],
  },
  tin: {
    box: [130, -24, 92, 70],
    shapes: [
      fill('M184 2C196 -16 210 -18 216 -8C212 4 200 8 188 8Z', C.steelDark),
      fill('M150 -14L190 2L176 40Q152 42 136 24Z', C.steel),
      fill(oval(170, -6, 21.5, 8, 22), C.steelDark),
      fill('M146 -4Q162 8 186 12L179 31Q156 30 139 15Z', C.yellow),
      fill(oval(162, 16, 9, 5, 22), C.red),
    ],
  },
  vine: {
    box: [2, 120, 200, 84],
    shapes: [
      line('M20 136C40 184 160 184 180 136', C.leafDark, 8),
      ...([[34, 152, 28, 100], [58, 168, 28, 60], [86, 174, 28, 110], [116, 174, 28, 50], [142, 166, 28, 100], [166, 152, 28, 60]] as const).map(([x, y, size, deg], i) => fill(leaf(x, y, size, deg, 0.5), i % 2 ? C.leaf : C.leafLight)),
      ...([[94, 176], [108, 176], [101, 189]] as const).map(([x, y]) => fill(dot(x, y, 8), C.grape)),
    ],
  },
  whale: {
    box: [78, 44, 84, 64],
    shapes: [
      fill('M112 48Q117 60 122 64Q132 64 141 66Q132 73 127 78Q130 88 133 97Q123 91 117 87Q109 92 101 99Q103 88 104 79Q96 73 87 67Q98 66 106 65Q110 58 112 48Z', '#ff5fa8'),
      ...([[115, 74], [115, 62], [126, 72], [104, 71], [122, 85], [108, 86]] as const).map(([x, y]) => fill(dot(x, y, 2.8), C.cream)),
      fill(drop(152, 74, 6), C.water),
    ],
  },
  // On the body of the puppet, in its own units.
  'vest-run': {
    box: [0, 0, 350, 260],
    shapes: [
      fill('M112 32C96 48 84 64 74 82C112 132 168 178 226 202C258 172 290 134 308 104C318 86 328 68 334 52L262 40C258 66 246 90 226 108C204 96 188 74 184 40Z', C.teal),
      fill('M184 40C188 74 204 96 226 108C246 90 258 66 262 40L276 42C272 76 256 104 228 126C196 110 174 80 168 38Z', C.tealDark),
      line('M226 124L186 168', C.tealDark, 6),
      ...([[232, 146], [214, 170]] as const).map(([x, y]) => fill(dot(x, y, 8), C.yellow)),
      ...([[136, 92], [168, 124], [282, 96]] as const).map(([x, y]) => fill(`M${x} ${y - 17}L${x + 13} ${y}L${x} ${y + 17}L${x - 13} ${y}Z`, C.yellow)),
    ],
  },
  // On the sitting one, under his arms.
  'vest-sit': {
    box: [100, 250, 220, 180],
    shapes: [
      fill('M146 262C136 300 130 350 140 396C164 408 190 412 206 410L206 340L172 268Z', C.teal),
      fill('M270 262C300 290 306 330 288 372C262 402 232 412 208 410L208 340L240 268Z', C.teal),
      fill('M172 266L207 336L207 362L156 272Z', C.tealDark),
      fill('M240 266L207 336L207 362L256 272Z', C.tealDark),
      ...([[218, 372], [217, 394]] as const).map(([x, y]) => fill(dot(x, y, 7), C.yellow)),
      ...([[168, 330], [166, 370]] as const).map(([x, y]) => fill(`M${x} ${y - 15}L${x + 11} ${y}L${x} ${y + 15}L${x - 11} ${y}Z`, C.yellow)),
    ],
  },
};
