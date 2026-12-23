/**
 * The sheet of the home screen as this phone laid it out the last time. The script in the head of index.html paints it
 * at that height before the code is here, so its edge does not jump for a learner who comes back to a shelf of sounds
 * either. Written "390:421.3": the width of the window, then the height of the sheet in it.
 */
const KEY = 'lipcheck.sheet';

type Notes = Pick<Storage, 'getItem' | 'setItem'>;

export function rememberSheet(width: number, height: number, storage: () => Notes = () => window.localStorage): void {
  const note = `${Math.round(width)}:${Math.round(height * 10) / 10}`;
  try {
    const notes = storage();
    if (notes.getItem(KEY) !== note) notes.setItem(KEY, note);
  } catch {
    // storage is closed or full: the next visit paints the sheet of a first one
  }
}
