/**
 * The parts of the stage that SceneMotion plays, as numbers. They are drawn from the numbers alone: so it is always known
 * where a part is without asking the page, and a full turn stays a full turn.
 */
type Draw = (value: readonly number[]) => Keyframe;

const thrown: Draw = ([x, y, deg, size, seen]) => ({ transform: `translate(${x}px, ${y}px) rotate(${deg}deg) scale(${size})`, opacity: seen });

export const LOOK = {
  lift: ([y]) => ({ transform: `translateY(${y}px)` }),
  spin: ([deg]) => ({ transform: `rotate(${deg}deg)` }),
  squash: ([x, y]) => ({ transform: `scale(${x}, ${y})` }),
  shadow: ([size]) => ({ transform: `scale(${size})` }),
  camera: ([x, y]) => ({ transform: `translate(${x}px, ${y}px)` }),
  cloud: ([size, seen]) => ({ transform: `scale(${size})`, opacity: seen }),
  'obstacle-body': thrown,
  sign: (value) => {
    const { transform, opacity } = thrown(value);
    return { transform: `translateX(-50%) ${String(transform)}`, opacity };
  },
  light: ([y, size, seen]) => ({ transform: `translateY(${y}px) scale(${size})`, opacity: seen }),
} as const satisfies Readonly<Record<string, Draw>>;

export type Part = keyof typeof LOOK;

/** How the style sheets draw them while nothing plays. */
export const REST: Readonly<Record<Part, readonly number[]>> = {
  lift: [0],
  spin: [0],
  squash: [1, 1],
  shadow: [1],
  camera: [0, 0],
  cloud: [0.3, 0],
  'obstacle-body': [0, 0, 0, 1, 1],
  sign: [0, 0, -3, 1, 1],
  light: [0, 1, 1],
};

/** At rest, but not to be seen. */
export const faded = (part: 'obstacle-body' | 'sign' | 'light'): readonly number[] => [...REST[part].slice(0, -1), 0];
