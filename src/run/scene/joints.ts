import { clock, playFrom } from './play';

/** The inner element plays the pose. The outer one turns round the same point and is only there to pass from one pose to the next. */
interface Joint {
  readonly outer: HTMLElement;
  readonly inner: HTMLElement;
}

const PASS_MS = 150;
const PASS_EASE = 'cubic-bezier(0.3, 0.6, 0.3, 1)';

const matrixOf = (el: HTMLElement): DOMMatrix => new DOMMatrix(getComputedStyle(el).transform);

export function jointsIn(root: HTMLElement): readonly Joint[] {
  return [...root.querySelectorAll<HTMLElement>('[data-joint]')].map((outer) => ({ outer, inner: outer.firstElementChild as HTMLElement }));
}

/**
 * Swaps the pose without a jerk. Each limb is somewhere in its swing when the next pose begins: what is missing between the
 * two goes to the outer element, which lets go of it within a few frames while the new pose is already playing.
 */
export function swapPose(joints: readonly Joint[], swap: () => void): void {
  const before = joints.map(({ outer, inner }) => matrixOf(outer).multiply(matrixOf(inner)));
  swap();
  const rest = joints.map(({ inner }, i) => before[i]!.multiply(matrixOf(inner).inverse()));
  const now = clock();
  joints.forEach(({ outer }, i) => {
    const old = outer.getAnimations();
    playFrom(now, outer, [{ transform: rest[i]!.toString() }, { transform: 'none' }], { duration: PASS_MS, easing: PASS_EASE });
    old.forEach((a) => a.cancel());
  });
}
