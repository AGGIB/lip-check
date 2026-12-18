export type FileShareOutcome = 'shared' | 'downloaded' | 'cancelled';
export type LinkShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

const REVOKE_AFTER_MS = 10_000;

const isAbort = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError';

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Native share sheet (straight to TikTok / Instagram / Telegram on phones); a download where files can't be shared. */
export async function shareFile(file: File, text: string, title: string): Promise<FileShareOutcome> {
  const data: ShareData = { files: [file], text, title };
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (error: unknown) {
      if (isAbort(error)) return 'cancelled';
      // Share sheet unavailable after all (e.g. lost user activation): save the file instead.
    }
  }
  downloadFile(file);
  return 'downloaded';
}

/** Share sheet where available, otherwise the clipboard. 'failed' means the caller should show the link to copy by hand. */
export async function shareLink(url: string, text: string, title: string): Promise<LinkShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ url, text, title });
      return 'shared';
    } catch (error: unknown) {
      if (isAbort(error)) return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed'; // clipboard blocked (insecure context, permissions): the UI falls back to a visible link
  }
}
