/** The clock all animations of the page go by. */
export const clock = (): number => Number(document.timeline.currentTime ?? performance.now());

/**
 * Starts an animation at this very moment of the clock, and not with the first frame that shows it: whatever was moving goes
 * on without a hitch, even when the page is late with that frame.
 */
export function playFrom(now: number, el: HTMLElement, frames: Keyframe[], timing: KeyframeAnimationOptions): Animation {
  const animation = el.animate(frames, timing);
  animation.startTime = now;
  return animation;
}
