/** A camera made of a canvas. Every track it hands out is kept in `window.tracks`. */
export const fakeCamera = ({ delayMs, micBlocked }: { readonly delayMs: number; readonly micBlocked: boolean }): void => {
  const tracks: MediaStreamTrack[] = [];
  Object.assign(window, { tracks });
  navigator.permissions.query = () => Promise.resolve({ state: 'prompt' } as PermissionStatus);
  navigator.mediaDevices.getUserMedia = async (asked) => {
    if (micBlocked && asked?.audio) throw new DOMException('microphone blocked', 'NotAllowedError');
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    const canvas = document.createElement('canvas');
    canvas.getContext('2d')?.fillRect(0, 0, 10, 10);
    const stream = canvas.captureStream(10);
    tracks.push(...stream.getTracks());
    return stream;
  };
};
export const trackStates = (): string[] => (window as unknown as { tracks: MediaStreamTrack[] }).tracks.map((track) => track.readyState);
