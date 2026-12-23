import type { ObstacleId } from '../src/run/runWords';
import { C } from './colors';
import { OBSTACLES_ES } from './obstaclesEs';
import { box, cloud, dot, drop, fill, leaf, line, oval, type Drawing, type Shape } from './shape';

/** All of them stand on the ground at y = 200. */
const water = (from: number, to: number): readonly Shape[] => {
  const mid = (from + to) / 2;
  const half = (to - from) / 2;
  return [
    fill(oval(mid, 200, half, 17), C.waterDark),
    fill(oval(mid, 197, half - 7, 12), C.water),
    line(`M${mid - half * 0.6} 196q8 -5 16 0t16 0`, C.waterLight, 4),
    line(`M${mid + half * 0.2} 202q8 -5 16 0t16 0`, C.waterLight, 4),
  ];
};

/** A boat going under: "sink" explained without a word. */
const sink: Drawing = {
  box: [0, 40, 260, 180],
  shapes: [
    fill(oval(130, 200, 128, 18), C.waterDark),
    line('M150 60L128 150', C.woodDark, 8),
    fill('M146 66C186 78 196 104 190 132C172 126 150 124 132 128Z', C.white),
    fill('M146 66C158 70 168 75 175 82L139 104Z', C.red),
    fill('M52 118L196 172C190 196 176 206 150 208L96 206C74 192 58 162 52 118Z', C.red),
    fill('M52 118L196 172L192 186L56 136Z', C.white),
    fill('M4 200C24 188 40 206 62 196C84 186 98 206 122 196C146 186 162 206 186 196C208 188 226 204 256 200C252 214 200 220 130 220C60 220 10 214 4 200Z', C.water),
    line('M40 210q9 -5 18 0t18 0', C.waterLight, 4),
    line('M168 211q9 -5 18 0t18 0', C.waterLight, 4),
    line(dot(214, 168, 8), C.waterLight, 4),
    line(dot(228, 146, 5), C.waterLight, 3.5),
    line(dot(34, 172, 6), C.waterLight, 3.5),
  ],
};

const vest: Drawing = {
  box: [0, 20, 200, 190],
  shapes: [
    line('M18 200V52', C.woodDark, 11),
    line('M182 200V52', C.woodDark, 11),
    line('M18 58Q100 78 182 58', C.ink, 4),
    fill('M52 62L82 58C84 84 116 84 118 58L148 62C146 86 152 100 162 108L160 186C140 194 60 194 40 186L38 108C48 100 54 86 52 62Z', C.teal),
    fill('M82 58C84 84 116 84 118 58L128 59C126 78 112 98 100 118C88 98 74 78 72 59Z', C.tealDark),
    line('M100 118V190', C.tealDark, 5),
    fill(dot(110, 134, 5.5), C.yellow),
    fill(dot(110, 156, 5.5), C.yellow),
    fill(dot(110, 178, 5.5), C.yellow),
    ...[62, 138].flatMap((x) => [120, 152].map((y) => fill(`M${x} ${y - 13}L${x + 11} ${y}L${x} ${y + 13}L${x - 11} ${y}Z`, C.yellow, 0.85))),
    fill(box(58, 50, 10, 22, 4), C.wood),
    fill(box(132, 50, 10, 22, 4), C.wood),
  ],
};

/** A cloud that has picked this spot and nothing else. */
const wet: Drawing = {
  box: [0, 0, 220, 222],
  shapes: [
    ...water(14, 206),
    ...([[52, 150], [88, 170], [120, 148], [150, 172], [176, 146]] as const).map(([x, y]) => fill(drop(x, y, 8), C.water)),
    line('M72 192q-8 -8 -14 -9M102 192q8 -8 14 -9M136 192q-7 -8 -13 -8M164 192q8 -9 15 -9', C.waterLight, 4),
    fill(cloud(20, 14, 1), C.rain),
    fill(oval(76, 52, 17, 8, -24), C.white, 0.5),
    line('M70 62L92 71M140 62L118 71', C.ink, 6),
    fill(oval(85, 82, 7, 9), C.ink),
    fill(oval(126, 82, 7, 9), C.ink),
    fill(dot(87.5, 78.5, 2.8), C.white),
    fill(dot(128.5, 78.5, 2.8), C.white),
    line('M95 102Q106 92 117 102', C.ink, 5),
  ],
};

const KNOBS = 11;
/** A germ on the march, with a thermometer for a spear: "sick" explained without a word. */
const sick: Drawing = {
  box: [0, 0, 222, 210],
  shapes: [
    fill(oval(74, 196, 22, 9), C.germDark),
    fill(oval(126, 196, 22, 9), C.germDark),
    ...Array.from({ length: KNOBS }, (_, i): readonly Shape[] => {
      const a = ((i / KNOBS) * 2 + 0.68) * Math.PI;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      return [line(`M${100 + 56 * x} ${116 + 56 * y}L${100 + 76 * x} ${116 + 76 * y}`, C.germDark, 9), fill(dot(100 + 82 * x, 116 + 82 * y, 11.5), C.germLight)];
    }).flat(),
    fill(dot(100, 116, 63), C.germ),
    ...([[66, 88, 9], [138, 150, 11], [120, 72, 6], [58, 146, 7], [146, 100, 5]] as const).map(([x, y, r]) => fill(oval(x, y, r, r * 0.8, -20), C.germDark, 0.55)),
    line('M200 40V152', C.white, 17),
    line('M200 84V152', C.red, 6),
    fill(dot(200, 162, 13), C.red),
    line('M206 60h-6M206 78h-6M206 96h-6', C.steelDark, 3),
    line('M156 128Q176 138 197 126', C.germDark, 12),
    fill(oval(80, 108, 16, 19), C.white),
    fill(oval(120, 108, 16, 19), C.white),
    fill(dot(85, 112, 7.5), C.ink),
    fill(dot(125, 112, 7.5), C.ink),
    fill(dot(87.5, 109, 2.6), C.white),
    fill(dot(127.5, 109, 2.6), C.white),
    line('M60 82L94 94M142 82L108 94', C.ink, 7),
    fill('M72 138Q100 150 130 136Q126 164 100 166Q76 164 72 138Z', C.mouth),
    fill('M88 143L100 145L95 155Z', C.white),
    fill('M108 145L119 141L115 152Z', C.white),
  ],
};

const veal: Drawing = {
  box: [0, 10, 210, 200],
  shapes: [
    fill('M44 60C64 18 132 14 166 44C200 74 200 128 176 160C152 194 92 204 56 186C22 168 14 118 44 60Z', C.cream),
    fill('M56 70C74 36 130 32 156 56C184 82 184 124 164 150C142 178 96 186 66 170C38 154 32 116 56 70Z', '#ff6b6b'),
    fill('M66 82C82 54 124 50 146 70C168 92 166 122 150 142C130 164 100 170 78 158C54 144 48 114 66 82Z', '#ff8b85'),
    line('M66 128C84 118 92 134 112 124C128 116 136 96 154 100', C.cream, 7, 0.9),
    line('M84 154C96 146 106 154 120 146', C.cream, 6, 0.9),
    fill(oval(94, 84, 24, 19, -14), C.cream),
    fill(oval(94, 84, 12, 9, -14), '#e9c9a6'),
    line('M176 26L148 74', C.steelDark, 7),
    line('M186 14L176 26M196 22L178 30M176 8L172 24', C.steelDark, 5),
  ],
};

const SPINES = [[86, 92], [112, 104], [90, 122], [114, 136], [88, 152], [112, 168], [54, 106], [146, 92]] as const;
const west: Drawing = {
  box: [0, 0, 200, 210],
  shapes: [
    fill(oval(100, 200, 70, 9), '#e2a45c'),
    line('M100 200V84', C.leaf, 46),
    line('M100 140H60Q46 140 46 124V104', C.leaf, 26),
    line('M100 124H138Q154 124 154 108V86', C.leaf, 26),
    line('M112 196V88', C.leafDark, 14, 0.55),
    ...SPINES.map(([x, y]) => line(`M${x} ${y}l6 -7M${x} ${y}l-6 -7`, C.cream, 3)),
    fill('M42 62C60 46 78 54 100 54C122 54 140 46 158 62C150 78 124 82 100 82C76 82 50 78 42 62Z', C.wood),
    fill('M66 60C66 30 74 14 88 20C96 24 104 24 112 20C126 14 134 30 134 60C116 68 84 68 66 60Z', C.wood),
    fill('M66 60C66 56 66 52 67 48C88 56 112 56 133 48C134 52 134 56 134 60C116 68 84 68 66 60Z', C.red),
    line('M100 62L104 60', C.yellow, 8),
  ],
};

const tin: Drawing = {
  box: [0, 0, 200, 210],
  shapes: [
    fill('M118 74C116 40 130 14 156 8C158 24 154 34 148 42C158 44 168 52 172 62C154 70 136 72 118 74Z', C.steelDark),
    fill('M44 72C30 30 62 4 98 8C130 12 138 34 134 60Z', C.steel),
    line('M58 56C54 32 74 20 98 22', C.white, 5, 0.8),
    fill('M30 80H170V186C170 200 30 200 30 186Z', C.steel),
    fill(oval(100, 80, 70, 14), C.steelDark),
    fill(oval(100, 82, 58, 9), C.ink, 0.75),
    fill('M30 104C70 116 130 116 170 104V170C130 182 70 182 30 170Z', C.yellow),
    fill('M62 142C76 122 112 122 128 140L146 128V156L128 146C112 162 76 162 62 142Z', C.red),
    fill(dot(80, 139, 4), C.white),
    line('M30 104C70 116 130 116 170 104M30 170C70 182 130 182 170 170', C.steelDark, 4),
  ],
};

const GRAPES = [[0, 0], [15, 0], [30, 0], [7, 13], [22, 13], [15, 26]] as const;
const bunch = (x: number, y: number): readonly Shape[] =>
  GRAPES.flatMap(([dx, dy]) => [fill(dot(x + dx, y + dy, 9.5), C.grape), fill(dot(x + dx - 3, y + dy - 3, 3), C.white, 0.55)]);
const vine: Drawing = {
  box: [0, 0, 200, 210],
  shapes: [
    line('M34 202V26', C.wood, 11),
    line('M166 202V26', C.wood, 11),
    line('M22 52H178M22 112H178', C.wood, 9),
    line('M36 200C20 150 84 146 72 104C62 66 118 72 116 36C114 12 156 10 166 34', C.leafDark, 8),
    line('M164 200C186 156 116 150 132 112C142 86 180 92 176 66', C.leafDark, 7),
    ...([[42, 160, 46, 150], [66, 128, 44, 20], [70, 96, 46, 200], [96, 72, 44, -30], [118, 42, 44, 160], [146, 18, 40, 20], [150, 150, 44, 10], [134, 116, 42, 190], [168, 84, 34, 100], [30, 60, 36, 230]] as const).map(([x, y, size, deg], i) =>
      fill(leaf(x, y, size, deg, 0.5), i % 2 ? C.leaf : C.leafLight),
    ),
    ...bunch(84, 152),
    ...bunch(26, 84),
    ...bunch(134, 60),
  ],
};

const whale: Drawing = {
  box: [0, 0, 300, 220],
  shapes: [
    line('M118 70C116 50 100 34 82 38', C.water, 9),
    line('M124 70C126 50 142 34 160 38', C.water, 9),
    line('M121 72V30', C.waterLight, 7),
    fill('M20 206C14 130 60 74 136 76C196 78 224 116 234 160C240 150 238 132 226 116C250 112 262 122 266 134C274 122 288 116 298 122C296 146 280 158 264 162C258 190 246 202 236 208Z', C.whale),
    fill('M20 206C20 186 24 168 32 150C70 160 104 178 116 208Z', C.cream),
    line('M44 162L38 204M62 168L60 206M80 178L82 206', C.whale, 4, 0.7),
    fill('M150 160C176 152 196 166 200 190C180 194 160 184 150 160Z', C.whaleDark),
    fill(oval(84, 136, 8, 10), C.ink),
    fill(dot(87, 132, 3.4), C.white),
    line('M30 156C46 162 58 160 66 154', C.ink, 5),
    fill(oval(146, 98, 26, 9, 14), C.white, 0.28),
    ...water(0, 280),
  ],
};

export const OBSTACLES: Readonly<Record<ObstacleId, Drawing>> = { sink, vest, wet, sick, veal, west, tin, vine, whale, ...OBSTACLES_ES };
