/** HTMLMediaElement.HAVE_CURRENT_DATA: there is a picture to show. */
const HAS_PICTURE = 2;

function lay(video: HTMLVideoElement): HTMLCanvasElement | null {
  if (video.readyState < HAS_PICTURE) return null;
  const still = document.createElement('canvas');
  [still.width, still.height] = [video.videoWidth, video.videoHeight];
  still.className = video.className;
  still.style.cssText = video.style.cssText;
  still.getContext('2d')?.drawImage(video, 0, 0);
  video.after(still);
  return still;
}

/**
 * Lays a still picture over every camera on the page: Safari puts a video out for a moment when it sorts its layers for a
 * change of screens, and for good when the element leaves the page, which still is on show then. Answers with the way to
 * take the pictures off again. Null: no camera shows anything.
 */
export function holdVideos(): (() => void) | null {
  const stills = [...document.querySelectorAll('video')].flatMap((video) => lay(video) ?? []);
  return stills.length > 0 ? () => stills.forEach((still) => still.remove()) : null;
}
