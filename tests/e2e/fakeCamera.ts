interface FakeCamera {
  /** The browser keeps asking until `openCamera`. */
  readonly held?: boolean;
  readonly micBlocked?: boolean;
}

/** A camera made of a canvas and a microphone in a silent room. Every track they hand out is kept in `window.tracks`. */
export const fakeCamera = ({ held = false, micBlocked = false }: FakeCamera): void => {
  const tracks: MediaStreamTrack[] = [];
  let letIn = (): void => undefined;
  const allowed = held ? new Promise<void>((resolve) => (letIn = resolve)) : Promise.resolve();
  Object.assign(window, { tracks, letIn });
  navigator.permissions.query = () => Promise.resolve({ state: 'prompt' } as PermissionStatus);
  navigator.mediaDevices.getUserMedia = async (asked) => {
    if (micBlocked && asked?.audio) throw new DOMException('microphone blocked', 'NotAllowedError');
    await allowed;
    const canvas = document.createElement('canvas');
    canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
    const room = asked?.audio ? new AudioContext().createMediaStreamDestination().stream.getTracks() : [];
    const stream = new MediaStream([...canvas.captureStream(10).getTracks(), ...room]);
    tracks.push(...stream.getTracks());
    return stream;
  };
};

export const openCamera = (): void => (window as unknown as { letIn: () => void }).letIn();

/**
 * The app asks for the camera right after a tap, and explains itself first when a link has opened it without one.
 * Playwright looks at a page in a way that counts as a tap, too; with this only real ones do.
 */
export const onlyRealTaps = (): void => {
  let tapped = false;
  addEventListener('pointerdown', () => void (tapped = true), { capture: true });
  Object.defineProperty(navigator, 'userActivation', { get: () => ({ hasBeenActive: tapped, isActive: tapped }) });
};

/** Desktop Chrome has no share sheet for links in a test run: use the clipboard path, as most laptops do. */
export const noShareSheet = (): void => void Reflect.deleteProperty(Navigator.prototype, 'share');

export const trackStates = (kind: string): string[] =>
  (window as unknown as { tracks: MediaStreamTrack[] }).tracks.filter((track) => track.kind === kind).map((track) => track.readyState);
