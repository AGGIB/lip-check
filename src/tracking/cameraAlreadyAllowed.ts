/** Whether the browser will open the camera without asking. False when it cannot tell (older Firefox and Safari). */
export async function cameraAlreadyAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
    return status.state === 'granted';
  } catch {
    return false; // the permission name is unknown here: show our own screen first
  }
}
