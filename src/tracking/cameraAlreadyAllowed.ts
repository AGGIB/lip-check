/** Whether the camera has worked in this visit. The browser does not ask twice, but Safari does not say so. */
let opened = false;
/** What the browser said the last time we asked it. */
let answer = false;

export const cameraHasOpened = (): void => {
  opened = true;
};

/** The same as below as far as we know, for a screen that cannot wait. */
export const cameraProbablyAllowed = (): boolean => opened || answer;

/** Whether the browser will open the camera without asking. False when it cannot tell (older Firefox and Safari). */
export async function cameraAlreadyAllowed(): Promise<boolean> {
  if (opened) return true;
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
    answer = status.state === 'granted';
    return answer;
  } catch {
    return false; // the permission name is unknown here: show our own screen first
  }
}
