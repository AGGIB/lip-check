import type { ObstacleId } from '../runWords';

export type Bit = 'star' | 'puff' | 'drop' | 'goo' | 'juice' | 'button' | 'sand' | 'scrap' | 'grape' | 'fur' | 'bee' | 'plank' | 'cream' | 'honey' | 'gem' | 'cheese';

/** What flies off an obstacle when the cat goes through it. */
export const DEBRIS: Readonly<Record<ObstacleId, Bit>> = {
  ...{ sink: 'drop', vest: 'button', wet: 'drop', sick: 'goo', veal: 'juice', west: 'sand', tin: 'scrap', vine: 'grape', whale: 'drop' },
  ...{ jola: 'fur', vaca: 'bee', puerta: 'plank', jelado: 'cream', vaso: 'honey', caballa: 'drop', joya: 'gem', volcan: 'honey', rata: 'cheese' },
};

interface Burst {
  readonly look: Bit;
  readonly count: number;
  /** Where it starts, in units from the cat's feet. Up is negative. */
  readonly x: number;
  readonly y: number;
  readonly spread: number;
  readonly rise: number;
  /** Units the ground leaves them behind by the time they have flown `ms`. */
  readonly drift: (ms: number) => number;
}

const RISE = 'cubic-bezier(0.16, 0.84, 0.3, 1)';
const FALL = 'cubic-bezier(0.5, 0, 0.9, 0.55)';
const TOP = 0.4;

/** Where a piece goes: sideways by `dx`, up to `top`, turning by `spin`. */
interface Flight extends Burst {
  readonly dx: number;
  readonly top: number;
  readonly spin: number;
  readonly duration: number;
}

/** A hard piece flies up and falls down. */
const thrown = ({ x, y, dx, top, spin, rise, duration, drift }: Flight): Keyframe[] => [
  { transform: `translate(${x}px, ${y}px) scale(0.4)`, opacity: 1, easing: RISE },
  { transform: `translate(${x + dx * 0.6 - drift(duration * TOP)}px, ${y + top}px) rotate(${spin * 0.5}deg) scale(1.1)`, opacity: 1, offset: TOP, easing: FALL },
  { transform: `translate(${x + dx - drift(duration)}px, ${y + top + rise * 1.8}px) rotate(${spin}deg) scale(0.7)`, opacity: 0 },
];

/** Dust rolls away over the ground, opens up and is gone. */
const blown = ({ x, y, dx, top, duration, drift }: Flight): Keyframe[] => [
  { transform: `translate(${x + dx * 0.25}px, ${y}px) scale(0.5)`, opacity: 0.95, easing: RISE },
  { transform: `translate(${x + dx - drift(duration)}px, ${y + top}px) scale(1.5)`, opacity: 0 },
];

/** Small pieces that burst apart. */
export function scatter(layer: HTMLElement, burst: Burst): void {
  const { look, count, spread, rise } = burst;
  const dust = look === 'puff';
  const bits = Array.from({ length: count }, () => Object.assign(document.createElement('i'), { className: `bit bit--${look}` }));
  layer.append(...bits);
  bits.forEach((bit, i) => {
    const side = (i + 0.5) / count - 0.5 + (Math.random() - 0.5) * 0.3;
    const duration = dust ? 380 + Math.random() * 180 : 520 + Math.random() * 380;
    const flight: Flight = { ...burst, dx: side * 2 * spread, top: -rise * (0.5 + Math.random()), spin: side * 520, duration };
    const animation = bit.animate(dust ? blown(flight) : thrown(flight), { duration, fill: 'forwards' });
    animation.onfinish = () => bit.remove();
  });
}
