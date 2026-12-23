import { C } from './colors';
import { bee, eye, fur, lid, stripe, twinkle } from './creatures';
import { box, dot, drop, fill, leaf, line, oval, type Drawing, type Shape } from './shape';

/** The Spanish run. Like the English ones, all of them stand on the ground at y = 200. */

/** What a Spanish J sounds like to a cat: a hairball, wet, with a fishbone in it and no wish to be here. */
const jola: Drawing = {
  box: [-10, -10, 240, 226],
  shapes: [
    fill(oval(110, 199, 96, 13), C.waterDark, 0.55),
    fill(oval(108, 197, 84, 9), C.waterLight),
    line('M34 66C10 52 6 26 26 20C40 16 44 34 32 36', C.hairDark, 5),
    line('M186 62C214 52 220 30 204 20C194 14 184 24 192 32', C.hairDark, 5),
    line('M196 128C222 130 228 152 212 160', C.hair, 5),
    line('M22 140C-2 142 -4 166 12 170', C.hair, 5),
    line('M126 4L168 40', C.cream, 7),
    line('M128 24L146 8M140 34L158 18', C.cream, 5.5),
    fill('M112 -4C122 -12 134 -6 134 6C126 12 114 8 112 -4Z', C.cream),
    fill(dot(123, 0, 2.6), C.ink),
    fill(fur(110, 114, 82, 76, { tufts: 19, long: 0.3, lean: 0.7 }), C.hairDark),
    fill(fur(108, 113, 80, 74, { tufts: 23, long: 0.2, lean: -0.6 }), C.hair),
    line('M44 92C54 54 98 34 142 48', C.hairLight, 6),
    line('M32 126C30 98 40 74 58 62', C.hairDark, 5),
    line('M180 84C194 112 186 150 164 168', C.hairDark, 6),
    line('M46 158C72 188 126 192 156 174', C.hairDark, 6),
    line('M90 44C108 56 132 50 150 64C164 76 174 78 184 70', C.furLight, 5),
    line('M38 132C46 152 56 162 72 168', C.furLight, 5),
    line('M176 120C174 140 164 154 150 162', C.furLight, 5),
    line('M66 176C86 186 108 188 128 182', C.hairLight, 4.5),
    line('M154 52C170 64 180 80 182 96', C.hairLight, 4.5),
    fill(fur(108, 112, 62, 52, { tufts: 21, long: 0.24, lean: 0.55 }), C.hairLight),
    ...eye(82, 106, { r: 20, dx: -5, dy: 5 }),
    ...eye(132, 104, { r: 20, dx: -5, dy: 5 }),
    ...lid(82, 106, 20, -4, 3, C.hairDark),
    ...lid(132, 104, 20, -4, -3, C.hairDark),
    fill('M74 144Q90 132 106 142Q122 150 138 138Q142 160 122 166Q92 172 74 144Z', C.mouth),
    fill('M96 154Q108 146 122 152C126 168 124 184 112 186C100 186 94 170 96 154Z', C.tongue),
    line('M109 158V174', C.redDark, 3, 0.6),
  ],
};

const COW = [142, 116, 74, 54] as const;
/** V-v-vaca: it moos with the voice of a bee. */
const vaca: Drawing = {
  box: [-4, -14, 262, 226],
  shapes: [
    fill(box(96, 150, 19, 46, 7), C.goldDark),
    fill(box(172, 150, 19, 46, 7), C.goldDark),
    fill(box(95, 186, 21, 15, 5), C.ink),
    fill(box(171, 186, 21, 15, 5), C.ink),
    fill('M206 100Q232 104 250 118Q230 128 206 134Z', C.ink),
    fill(oval(186, 36, 22, 44, 34), C.wing),
    fill(oval(144, 26, 23, 42, -8), C.wing),
    line('M178 50L196 20M144 44V8', C.wingDark, 3.5),
    fill(oval(156, 172, 22, 13), C.pink),
    fill(oval(149, 184, 4.5, 6), C.pink),
    fill(oval(163, 184, 4.5, 6), C.pink),
    fill(oval(...COW), C.yellow),
    ...([[100, 120], [140, 160], [180, 198]] as const).map(([from, to]) => fill(stripe(...COW, from, to, 7), C.ink)),
    fill(box(78, 152, 20, 46, 7), C.yellow),
    fill(box(182, 150, 20, 48, 7), C.yellow),
    fill(box(77, 186, 22, 15, 5), C.ink),
    fill(box(181, 186, 22, 15, 5), C.ink),
    line('M44 48C38 28 30 18 18 14', C.ink, 5),
    line('M84 46C88 26 98 14 110 10', C.ink, 5),
    fill(dot(16, 12, 7.5), C.yellow),
    fill(dot(112, 8, 7.5), C.yellow),
    fill(leaf(34, 76, 38, 200, 0.5), C.cream),
    fill(leaf(94, 72, 38, -14, 0.5), C.ink),
    fill('M32 52C22 46 20 36 26 30C32 40 40 44 48 48Z', C.cream),
    fill('M96 50C108 44 110 34 104 28C98 38 90 42 82 46Z', C.cream),
    fill('M64 42C94 42 104 66 100 92C96 118 86 132 64 132C42 132 30 118 28 92C24 66 34 42 64 42Z', C.white),
    fill('M70 42C94 42 104 62 101 88C90 96 72 92 68 78C66 64 66 52 70 42Z', C.ink),
    fill(oval(62, 122, 38, 24), C.pink),
    fill(oval(46, 116, 5, 6.5, 14), C.mouth),
    fill(oval(74, 116, 5, 6.5, -14), C.mouth),
    line('M38 130Q60 146 84 130', C.mouth, 5),
    ...eye(47, 82, { r: 13, dx: -3.5, dy: 3 }),
    ...eye(82, 80, { r: 13, dx: -3.5, dy: 3 }),
    line('M32 64L56 72', C.ink, 6.5),
    line('M96 60L74 70', C.white, 6.5),
  ],
};

const PETALS = [[0, -9], [8.5, -3], [5.5, 7], [-5.5, 7], [-8.5, -3]] as const;
const geranium = (x: number, y: number): readonly Shape[] => [...PETALS.map(([dx, dy]) => fill(dot(x + dx, y + dy, 6), C.red)), fill(dot(x, y, 3.6), C.yellow)];

/** Shut, and proud of it. A letter hangs out of the slot like a tongue. */
const puerta: Drawing = {
  box: [-4, -6, 230, 216],
  shapes: [
    fill(box(0, 188, 186, 14, 5), '#d9c3ad'),
    fill('M10 192V86C10 32 48 2 93 2C138 2 176 32 176 86V192Z', '#fff1dd'),
    line('M93 6V22M48 20L56 34M138 20L130 34M20 58L34 64M166 58L152 64', '#e2c6a8', 4),
    fill('M28 192V88C28 46 58 22 93 22C128 22 158 46 158 88V192Z', C.door),
    line('M60 34V188M93 26V188M126 34V188', C.doorDark, 3.5),
    fill(dot(66, 82, 21), C.doorDark),
    fill(dot(120, 82, 21), C.doorDark),
    ...eye(66, 82, { r: 15, dx: -4, dy: 3 }),
    ...eye(120, 82, { r: 15, dx: -4, dy: 3 }),
    line('M42 58L82 70M144 58L104 70', C.ink, 8),
    fill(box(60, 118, 66, 20, 8), C.gold),
    fill(box(67, 124, 52, 8, 4), C.ink),
    fill('M74 129H112L110 166Q93 172 76 166Z', C.cream),
    line('M75 131L93 148L111 131', '#d9b48e', 3),
    fill(dot(93, 150, 6), C.red),
    fill(dot(142, 142, 9.5), C.gold),
    fill(dot(139, 139, 3), C.white),
    ...([[184, 158, 30, 250], [196, 158, 34, 285], [204, 160, 28, 320], [178, 160, 26, 215]] as const).map(([x, y, size, deg], i) => fill(leaf(x, y, size, deg, 0.5), i % 2 ? C.leaf : C.leafLight)),
    ...geranium(180, 134),
    ...geranium(202, 122),
    ...geranium(212, 144),
    fill('M172 162H216L209 200H179Z', '#d9693c'),
    fill(box(168, 156, 52, 12, 5), '#e87f4d'),
  ],
};

/** Hair of an ice cream: how far it stands out of the scoop, and where. */
const HAIRS = ['M58 38C46 28 44 14 54 8', 'M78 22C72 8 80 -4 90 0', 'M126 24C136 12 134 -2 122 -4', 'M146 44C162 40 170 26 162 16', 'M154 68C172 70 182 60 180 48', 'M46 62C30 62 20 52 24 40', 'M50 82C34 88 24 82 22 72', 'M150 86C166 94 178 88 180 78'] as const;

/** An ice cream made of the same thing as the sound. */
const jelado: Drawing = {
  box: [-2, -20, 206, 234],
  shapes: [
    fill(oval(102, 200, 84, 12), C.berryDark),
    fill(oval(100, 198, 74, 8.5), C.berry),
    fill('M58 104H142L108 198Q100 208 92 198Z', C.waffle),
    line('M72 106L112 184M94 106L122 160M116 106L132 134M128 106L88 184M106 106L78 160M84 106L68 134', C.waffleDark, 3.5),
    ...HAIRS.map((d) => line(d, C.hairDark, 5)),
    fill('M44 92C40 40 66 14 100 14C134 14 160 40 156 92C158 114 140 118 134 104C130 128 112 130 108 110C102 122 90 122 86 110C82 136 62 134 62 108C54 118 42 110 44 92Z', C.berry),
    line('M62 52C68 36 80 28 92 26', C.white, 7, 0.75),
    line('M126 34C134 38 140 46 142 54M60 74C56 82 56 90 58 96M138 72C142 80 142 88 140 94M104 24C110 28 114 34 114 40', C.hairDark, 4),
    ...eye(82, 62, { r: 15, dx: 4, dy: 3 }),
    ...eye(118, 62, { r: 15, dx: -4, dy: 3 }),
    line('M64 40L90 46M136 40L110 46', C.ink, 6),
    fill('M78 88Q88 82 100 86Q112 82 122 88Q118 102 100 102Q82 102 78 88Z', C.mouth),
    fill('M92 94Q100 90 110 94C112 106 110 116 101 116C92 116 90 106 92 94Z', C.tongue),
    line('M84 104C92 108 98 100 104 108C108 112 112 108 116 110', C.hairDark, 3.4),
  ],
};

const MOSQUITO = [176, 40, 40, 26, 14] as const;
/** V-v-vaso: whatever was in the glass is now in the mosquito. */
const vaso: Drawing = {
  box: [-2, -30, 234, 240],
  shapes: [
    fill('M44 74L58 192Q98 206 138 192L152 74Z', C.wing, 0.8),
    fill('M51 122L59 190Q98 203 137 190L145 122Z', C.honey),
    fill(oval(98, 122, 47, 9), C.honeyLight),
    fill(dot(78, 150, 5), C.honeyLight),
    fill(dot(112, 166, 6), C.honeyLight),
    fill(dot(92, 180, 4), C.honeyLight),
    line('M60 86L70 178', C.white, 8, 0.75),
    fill('M18 82A34 34 0 0 1 80 58L50 92Z', C.honey),
    fill('M25 81A27 27 0 0 1 73 62L50 86Z', C.honeyLight),
    line('M50 88L31 70M50 88L48 57', C.honey, 3),
    line('M44 74Q98 90 152 74', C.wingDark, 5),
    line('M150 26C160 4 186 -14 206 -14', C.ink, 0.01),
    fill(oval(168, 0, 12, 34, 40), C.wing),
    fill(oval(146, -2, 12, 32, 8), C.wing),
    line('M142 48L128 78M152 52L148 84M164 58L170 88', C.ratDark, 4.5),
    fill(oval(...MOSQUITO), C.honey),
    line('M160 20Q154 38 162 58M178 16Q172 40 182 64M196 20Q192 42 200 62', C.ratDark, 5),
    fill(oval(140, 32, 20, 17), C.ratDark),
    line('M94 44L88 142', C.ratDark, 5),
    fill(oval(106, 28, 25, 23), C.rat),
    line('M104 8C98 -8 88 -14 78 -14M112 8C112 -8 118 -18 128 -20', C.ratDark, 3.6),
    ...eye(94, 26, { r: 12, dx: -2, dy: 4 }),
    ...eye(120, 24, { r: 12, dx: -2, dy: 4 }),
    ...lid(94, 26, 12, 0, 2, C.ratDark),
    ...lid(120, 24, 12, 0, -2, C.ratDark),
  ],
};

/** A leg of a horse, from the belly to the hoof; `near` is on our side. */
const horseLeg = (x: number, near: boolean): readonly Shape[] => [
  fill(`M${x - 13} 122H${x + 13}C${x + 11} 146 ${x + 6} 152 ${x + 8} 162C${x + 9} 172 ${x + 7} 180 ${x + 8} 190H${x - 8}C${x - 7} 180 ${x - 9} 172 ${x - 8} 162C${x - 6} 152 ${x - 11} 146 ${x - 13} 122Z`, near ? C.wood : C.woodDark),
  fill(`M${x - 10} 184H${x + 10}L${x + 14} 201H${x - 15}Z`, C.ink),
];
/** Half a horse is a mackerel with a saddle. It has seen worse riders. */
const caballa: Drawing = {
  box: [-4, -16, 284, 228],
  shapes: [
    ...horseLeg(72, false),
    ...horseLeg(158, false),
    ...horseLeg(98, true),
    ...horseLeg(184, true),
    fill('M208 82C228 70 240 44 262 34C268 60 256 78 252 90C262 104 272 120 268 146C244 138 228 116 206 104Z', C.mackerelDark),
    fill('M156 40C172 12 194 6 210 14C204 34 204 54 212 80Z', C.mackerelDark),
    fill(leaf(62, 46, 40, 256, 0.32), C.mackerelDark),
    fill(leaf(46, 52, 38, 238, 0.32), C.mackerel),
    fill('M4 92C24 48 82 24 134 30C178 34 204 60 222 92C200 126 160 146 112 144C58 142 20 126 4 92Z', C.mackerel),
    fill('M6 96C30 100 66 106 106 104C152 104 190 98 220 94C198 126 158 146 112 144C60 142 22 126 6 96Z', C.belly),
    line('M178 46Q166 60 176 72T170 96M198 62Q188 72 196 82T192 98', C.mackerelDark, 6),
    line('M78 60C90 80 88 106 74 126', C.mackerelDark, 5),
    fill('M52 50C46 34 52 20 64 24C66 8 84 2 90 14C100 2 116 6 114 20C126 22 126 36 116 40C122 54 112 66 104 58C102 72 90 76 84 64C78 76 64 72 66 58C60 62 54 58 52 50Z', C.mane),
    line('M64 32C72 38 72 48 68 54M88 22C94 34 92 48 86 58M108 30C108 40 106 48 102 52', C.wood, 4),
    fill('M96 36C98 62 102 84 96 104H156C162 82 160 56 156 38C136 28 114 28 96 36Z', C.red),
    line('M97 38C99 62 103 84 97 104M156 40C160 60 162 82 156 104', C.yellow, 5),
    line('M126 104V143', C.woodDark, 8),
    fill('M100 32C96 20 104 12 112 20C122 28 138 28 146 18C154 10 164 18 158 32C142 44 114 44 100 32Z', C.woodDark),
    line('M34 60C26 84 32 104 46 116C74 122 92 110 104 92M10 108L46 116', C.woodDark, 5),
    fill(dot(46, 116, 6.5), C.gold),
    ...eye(50, 82, { r: 15, dx: -4, dy: 3 }),
    ...lid(50, 82, 15, -1, 0, C.mackerelDark),
    line('M8 98Q22 96 32 104', C.ink, 5),
  ],
};

/** Too big for any finger. */
const joya: Drawing = {
  box: [-10, -10, 220, 224],
  shapes: [
    fill(oval(100, 200, 58, 8), '#e2a45c'),
    line(dot(100, 148, 45), C.goldDark, 19),
    line(dot(100, 147, 46), C.gold, 14),
    line('M66 124C60 136 58 150 62 164', C.cream, 5),
    fill('M70 96L82 122H118L130 96Z', C.goldDark),
    fill('M34 46L62 12H138L166 46L100 122Z', C.gem),
    fill('M34 46L62 12L74 46Z', C.gemLight),
    fill('M62 12H138L126 46H74Z', C.gemLight),
    fill('M100 12L126 46H74Z', C.gem),
    fill('M138 12L166 46H126Z', C.gemDark),
    fill('M34 46H74L100 122Z', C.gem),
    fill('M74 46H126L100 122Z', C.gemLight),
    fill('M126 46H166L100 122Z', C.gemDark),
    line('M60 74L74 98L88 112M140 74L126 98L112 112', C.gold, 10),
    line('M56 28L66 18', C.white, 6),
    ...([[22, 18, 17], [178, 78, 19], [18, 96, 11], [176, 10, 11], [152, 180, 10]] as const).map(([x, y, r]) => fill(twinkle(x, y, r), C.gold)),
  ],
};

const ROLLS = [[80, 58, 80], [64, 82, 112], [48, 108, 144], [32, 136, 176], [16, 166, 208]] as const;
/** V-v-volcán: a volcano that hums. */
const volcan: Drawing = {
  box: [-10, -30, 262, 242],
  shapes: [
    fill('M84 60C86 34 72 20 52 18C46 17 44 8 52 5C78 -2 96 12 102 30C100 8 106 -12 124 -22C134 -26 140 -16 134 -10C124 0 124 18 128 32C136 14 154 4 178 10C188 13 186 24 178 24C160 24 154 40 156 60Z', C.honey),
    line('M64 11C80 12 92 24 96 38M126 -14C116 -2 114 14 114 28M168 16C152 16 144 28 142 40', C.honeyLight, 4.5),
    ...([[38, 30, 8], [152, -10, 8], [198, 36, 8], [82, -8, 7]] as const).map(([x, y, r]) => fill(drop(x, y, r), C.honey)),
    ...ROLLS.map(([x, y, w], i) => fill(box(x, y, w, 35, 17), i % 2 ? C.strawDark : C.straw)),
    fill(oval(120, 60, 36, 10), C.mouth),
    fill('M86 60C94 44 146 44 154 60C164 66 160 92 152 92C144 92 148 76 140 76C132 76 138 118 126 118C114 118 120 80 110 78C102 78 106 102 96 102C86 102 92 74 84 74C78 74 78 64 86 60Z', C.honey),
    line('M98 58C108 53 122 52 134 55', C.honeyLight, 5),
    fill('M88 201V176A32 32 0 0 1 152 176V201Z', C.mouth),
    ...eye(108, 178, { r: 11, dx: -3, dy: 2 }),
    ...eye(134, 178, { r: 11, dx: -3, dy: 2 }),
    line('M94 162L114 170M148 162L128 170', C.gold, 5.5),
    ...bee(24, 64, 1.05),
    ...bee(214, 72, 1.05, 1),
    ...bee(30, 122, 0.85),
    ...bee(222, 122, 0.8, 1),
  ],
};

/** It has the cheese, the belly and all the time in the world. */
const rata: Drawing = {
  box: [-6, -4, 226, 216],
  shapes: [
    line('M150 188C196 196 216 168 200 146C188 132 172 142 180 156', C.pink, 9),
    fill('M98 78C146 78 174 122 170 168C168 202 28 202 26 168C22 122 50 78 98 78Z', C.rat),
    fill(oval(94, 154, 46, 42), C.ratLight),
    fill(oval(60, 196, 26, 9), C.pink),
    fill(oval(134, 196, 26, 9), C.pink),
    fill(dot(44, 34, 30), C.rat),
    fill(dot(146, 32, 30), C.rat),
    fill(dot(43, 36, 19), C.pink),
    fill(dot(147, 34, 19), C.pink),
    fill('M96 22C132 22 152 48 150 74C148 104 122 118 94 118C66 118 42 104 40 74C38 48 60 22 96 22Z', C.rat),
    fill(oval(90, 92, 38, 24), C.ratLight),
    fill('M80 104H102L100 122Q91 126 82 122Z', C.white),
    line('M91 106V121', C.steelDark, 2.4),
    line('M60 98Q76 110 91 103Q108 110 126 92', C.ink, 5),
    fill(oval(88, 78, 11, 8), C.pink),
    line('M46 88L18 82M46 96L20 100M132 86L162 78M132 94L162 98', C.ratDark, 3),
    ...eye(72, 62, { r: 14, dx: -3, dy: 3 }),
    ...eye(110, 60, { r: 14, dx: -3, dy: 3 }),
    ...lid(72, 62, 14, 0, -2, C.ratDark),
    ...lid(110, 60, 14, -2, 2, C.ratDark),
    line('M94 38L122 34', C.ink, 6),
    fill('M30 160L112 124L126 170L42 190Z', C.cheese),
    fill('M30 160L112 124L116 138L33 170Z', C.honeyLight),
    ...([[62, 174, 7], [90, 160, 9], [108, 170, 5]] as const).map(([x, y, r]) => fill(oval(x, y, r, r * 0.9), C.goldDark)),
    line('M36 126C28 140 32 154 46 160', C.ratDark, 15),
    line('M158 126C164 142 146 152 122 152', C.ratDark, 15),
    fill(dot(48, 162, 9), C.pink),
    fill(dot(120, 153, 9), C.pink),
  ],
};

export const OBSTACLES_ES = { jola, vaca, puerta, jelado, vaso, caballa, joya, volcan, rata } as const satisfies Readonly<Record<string, Drawing>>;
