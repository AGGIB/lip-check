export interface ClipFormat {
  /** What MediaRecorder is asked for. */
  readonly mimeType: string;
  /** The file's type, without codec parameters. */
  readonly type: string;
  readonly extension: 'mp4' | 'webm';
}

const CANDIDATES: readonly ClipFormat[] = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E', type: 'video/mp4', extension: 'mp4' },
  { mimeType: 'video/mp4', type: 'video/mp4', extension: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9', type: 'video/webm', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', type: 'video/webm', extension: 'webm' },
  { mimeType: 'video/webm', type: 'video/webm', extension: 'webm' },
];

/** Best format this browser can record. MP4 first: it uploads everywhere and opens in iOS Photos. */
export function pickClipFormat(isSupported: (mimeType: string) => boolean): ClipFormat | null {
  return CANDIDATES.find((c) => isSupported(c.mimeType)) ?? null;
}

export function clipFileName(score: number, extension: ClipFormat['extension']): string {
  return `lip-check-${score}.${extension}`;
}
