/**
 * The two heavy files face tracking needs: about 7 MB on the first visit. The app downloads them itself, because
 * MediaPipe would neither start before the camera opens nor say how far it has got.
 */
const BASE = import.meta.env.BASE_URL;

/**
 * `bytes` is the exact unpacked size. `sent` is roughly what travels compressed: the engine shrinks to a quarter, the
 * model hardly at all, so a percentage of unpacked bytes would run and then stall.
 */
export const CAMERA_FILES = {
  engine: { path: 'mediapipe/wasm/vision_wasm_internal.wasm', bytes: 14_754_812, sent: 3_800_000 },
  model: { path: 'models/face_landmarker.task', bytes: 3_758_596, sent: 3_300_000 },
} as const;

type FileName = keyof typeof CAMERA_FILES;
type Received = Readonly<Record<FileName, number>>;
type FetchFile = (url: string, init?: RequestInit) => Promise<Response>;

export interface CameraFiles {
  readonly engineUrl: string;
  readonly modelBytes: Uint8Array;
}

/** The files did not arrive: the network is to blame, not the phone. */
export class CameraDownloadError extends Error {
  constructor(cause: unknown) {
    super(`camera files did not load: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = 'CameraDownloadError';
  }
}

interface CameraFilesDownload {
  /** Starts the download, or joins the one that is running or done. A failed one can be started again. */
  readonly load: () => Promise<CameraFiles>;
  /** 0 to 100; 100 only when everything is here. */
  readonly percent: () => number;
  readonly subscribe: (listener: () => void) => () => void;
}

const NOTHING: Received = { engine: 0, model: 0 };
const TOTAL_SENT = CAMERA_FILES.engine.sent + CAMERA_FILES.model.sent;

function percentOf(received: Received): number {
  const sent = (name: FileName): number => CAMERA_FILES[name].sent * Math.min(1, received[name] / CAMERA_FILES[name].bytes);
  return Math.min(99, Math.floor((100 * (sent('engine') + sent('model'))) / TOTAL_SENT));
}

async function readAll(response: Response, type: string, onReceived: (bytes: number) => void): Promise<Blob> {
  if (!response.ok || !response.body) throw new Error(`camera file ${response.url} answered ${response.status}`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const reader = response.body.getReader();
  let received = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    chunks.push(next.value);
    received += next.value.byteLength;
    onReceived(received);
  }
  return new Blob(chunks, { type });
}

export function createCameraFiles(fetchFile: FetchFile): CameraFilesDownload {
  const listeners = new Set<() => void>();
  let running: Promise<CameraFiles> | null = null;
  let percent = 0;

  const show = (next: number): void => {
    if (next === percent) return;
    percent = next;
    listeners.forEach((listener) => listener());
  };

  const download = async (): Promise<CameraFiles> => {
    const attempt = new AbortController();
    let received = NOTHING;
    const get = async (name: FileName, type: string): Promise<Blob> => {
      // Low priority: the screen the learner is looking at goes first.
      const response = await fetchFile(`${BASE}${CAMERA_FILES[name].path}`, { priority: 'low', signal: attempt.signal });
      return readAll(response, type, (bytes) => {
        if (attempt.signal.aborted) return;
        received = { ...received, [name]: bytes };
        show(percentOf(received));
      });
    };
    try {
      const [engine, model] = await Promise.all([get('engine', 'application/wasm'), get('model', 'application/octet-stream')]);
      const modelBytes = new Uint8Array(await model.arrayBuffer());
      show(100);
      return { engineUrl: URL.createObjectURL(engine), modelBytes };
    } catch (error: unknown) {
      attempt.abort(); // the other file is useless now and would slow a retry down
      running = null;
      show(0);
      throw new CameraDownloadError(error);
    }
  };

  return {
    load: () => (running ??= download()),
    percent: () => percent,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const cameraFiles = createCameraFiles((url, init) => fetch(url, init));
