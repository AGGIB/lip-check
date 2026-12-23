import { C } from './colors';
import { bee, eye, fur } from './creatures';
import { box, dot, fill, line, oval, type Drawing } from './shape';

/** What stays on the cat after a crash in the Spanish run, drawn like the English ones: on a head of 200 units, or on the body of the puppet. */

// A hairball of his own, for a wig.
const jola: Drawing = {
  box: [40, -46, 134, 96],
  shapes: [
    line('M150 10C170 6 172 -14 160 -17C150 -18 148 -7 157 -5', C.hairDark, 4.5),
    line('M117 -34L128 -6', C.cream, 5.5),
    line('M112 -17L129 -24', C.cream, 4.5),
    fill('M104 -36C108 -46 121 -46 124 -37C121 -28 108 -27 104 -36Z', C.cream),
    fill(dot(112, -37.5, 2.2), C.ink),
    fill(fur(104, 15, 46, 25, { tufts: 13, long: 0.4, lean: 0.65 }), C.hair),
    line('M70 16C76 0 98 -8 120 -3', C.hairLight, 5),
    line('M78 26C94 38 122 34 136 20', C.hairDark, 5),
    line('M94 8C108 18 122 8 138 13', C.furLight, 4.5),
  ],
};

// A door leaves a bump, and a bump wants a plaster.
const puerta: Drawing = {
  box: [70, 36, 64, 52],
  shapes: [
    fill(oval(102, 62, 27, 21), '#ff5340'),
    fill(oval(96, 50, 13, 6, -16), '#ffb09a'),
    line('M89 55L115 72M115 55L89 72', '#ffe0b0', 9),
    fill(box(96.5, 58, 11, 11, 2.5), '#f0b983'),
  ],
};

// The cone sits on his ear and drips.
const jelado: Drawing = {
  box: [-6, -70, 88, 124],
  shapes: [
    fill('M10 24L70 14L34 -56Q29 -63 25 -55Z', C.waffle),
    line('M16 -8L62 0M20 -28L52 -18M58 -8L14 14M46 -28L18 -14M24 22L40 -44M52 16L28 -50', C.waffleDark, 3),
    fill('M4 22C2 8 72 -2 76 14C80 28 68 34 64 26C64 44 52 48 49 32C44 42 34 42 32 34C30 58 15 58 16 36C8 38 4 30 4 22Z', C.berry),
    line('M16 18C28 12 44 10 56 9', C.white, 4.5, 0.75),
    line('M8 26C-4 28 -6 40 2 44M72 24C84 26 86 38 78 42M40 30C44 34 42 40 46 44', C.hairDark, 3.2),
  ],
};

// Stung right on the nose.
const vaso: Drawing = {
  box: [94, 106, 46, 48],
  shapes: [
    line('M121 126L128 111', C.ink, 3),
    fill(oval(117, 134, 18, 14.5), '#ff3b3b'),
    fill(oval(111, 128, 6.5, 4, -24), '#ffb3a6'),
  ],
};

// Bites like a fish, kicks like a horse.
const caballa: Drawing = {
  box: [-76, 74, 110, 92],
  shapes: [
    line('M-20 138L-27 155M-4 138L-2 155', C.wood, 7),
    line('M-28 156L-30 160M-2 156L-1 160', C.ink, 8.5),
    fill('M-34 122L-70 100C-62 114 -62 130 -72 148Z', C.mackerelDark),
    fill('M12 110C14 98 4 92 -2 98C-4 88 -16 88 -18 97C-26 90 -36 97 -32 106C-38 110 -34 118 -28 118Z', C.mane),
    fill('M26 122C10 98 -26 98 -46 122C-28 148 6 148 26 128L15 124Z', C.mackerel),
    fill('M-44 124C-20 130 0 130 15 125L26 128C6 148 -28 148 -44 124Z', C.belly),
    line('M-18 108Q-23 114 -18 121M-30 112Q-34 117 -30 122', C.mackerelDark, 3.6),
    ...eye(4, 115, { r: 7, dx: 2, dy: 1 }),
  ],
};

const GEM_Y = 172;
// The ring went over his head and no further.
const joya: Drawing = {
  box: [16, 134, 172, 84],
  shapes: [
    line('M27 146C44 187 160 187 177 146', C.goldDark, 13),
    line('M27 144C44 184 160 184 177 144', C.gold, 9),
    fill(`M80 ${GEM_Y + 12}L90 ${GEM_Y}H112L122 ${GEM_Y + 12}L101 ${GEM_Y + 38}Z`, C.gem),
    fill(`M80 ${GEM_Y + 12}L90 ${GEM_Y}L94 ${GEM_Y + 12}ZM94 ${GEM_Y + 12}H108L101 ${GEM_Y + 38}Z`, C.gemLight),
    fill(`M122 ${GEM_Y + 12}L112 ${GEM_Y}L108 ${GEM_Y + 12}ZM108 ${GEM_Y + 12}H122L101 ${GEM_Y + 38}Z`, C.gemDark),
  ],
};

// They have moved in.
const volcan: Drawing = {
  box: [36, -90, 170, 84],
  shapes: [...bee(74, -34, 1.05), ...bee(126, -62, 0.95), ...bee(176, -30, 1.05, 1)],
};

// By the teeth, on the ear.
const rata: Drawing = {
  box: [164, 6, 66, 116],
  shapes: [
    line('M206 84C226 90 228 110 212 114C204 116 200 108 207 106', C.pink, 4.5),
    line('M190 50L180 60M208 50L220 58', C.ratDark, 5),
    fill(oval(202, 66, 14, 22, -8), C.rat),
    fill(oval(199, 69, 7.5, 14, -8), C.ratLight),
    fill(oval(198, 88, 6, 4), C.pink),
    fill(oval(209, 87, 6, 4), C.pink),
    fill(dot(212, 28, 9.5), C.rat),
    fill(dot(212, 28, 5.5), C.pink),
    fill(dot(192, 22, 9.5), C.rat),
    fill(dot(192, 22, 5.5), C.pink),
    fill('M176 36C184 24 206 20 214 34C218 48 206 56 194 52C186 50 176 46 174 40Z', C.rat),
    fill('M174 40L172 46L180 48L182 42Z', C.white),
    fill(dot(176, 36, 3.6), C.pink),
    ...eye(193, 36, { r: 6.4, dx: -1.6, dy: 1 }),
  ],
};

// He is the bee now. On the body of the puppet, in its own units; his head hides the collar.
const vacaRun: Drawing = {
  box: [-20, 20, 366, 200],
  shapes: [
    fill(oval(30, 72, 17, 46, -66), C.wing),
    line('M68 86L2 58', C.wingDark, 4),
    fill('M108 40C98 58 86 74 70 86C104 140 164 186 222 208C258 176 292 136 312 104C320 92 328 78 334 62L330 48C262 40 180 36 108 40Z', C.yellow),
    fill('M82 76L98 62C132 112 186 152 244 172L262 172L236 196C174 174 118 132 82 76Z', C.ink),
    fill('M106 52L112 40L132 42C166 78 220 110 286 142L304 116C260 104 220 86 184 62L126 40Z', C.ink),
  ],
};

// On the sitting one, under his arms.
const vacaSit: Drawing = {
  box: [120, 240, 270, 190],
  shapes: [
    fill(oval(364, 300, 20, 46, 22), C.wing),
    line('M347 336L375 276', C.wingDark, 4),
    fill('M140 262C130 306 126 356 132 396C158 416 196 424 226 418C262 424 300 404 322 372C344 330 330 286 296 258C250 286 190 288 140 262Z', C.yellow),
    fill('M134 298C190 322 270 320 330 294L334 320C276 346 188 348 130 324Z', C.ink),
    fill('M128 352C186 376 276 374 330 346L318 376C272 400 184 402 129 380Z', C.ink),
  ],
};

export const OUTFITS_ES = { jola, puerta, jelado, vaso, caballa, joya, volcan, rata, 'vaca-run': vacaRun, 'vaca-sit': vacaSit } as const satisfies Readonly<Record<string, Drawing>>;
