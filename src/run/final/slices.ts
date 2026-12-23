/** The work of one frame. On a slow phone the rest of it waits for the next one. */
const SLICE_MS = 8;

/** A pause that costs nothing while there is still time in this frame. */
export function slices(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS) return;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    since = performance.now();
  };
}
