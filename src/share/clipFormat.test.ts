import { describe, expect, it } from 'vitest';
import { clipFileName, pickClipFormat } from './clipFormat';

describe('pickClipFormat', () => {
  it('prefers MP4, which TikTok, Instagram and iOS Photos all accept', () => {
    expect(pickClipFormat(() => true)).toEqual({ mimeType: 'video/mp4;codecs=avc1.42E01E', type: 'video/mp4', extension: 'mp4' });
  });

  it('falls back to WebM where the browser can only record that', () => {
    const webmOnly = (m: string) => m.startsWith('video/webm');
    expect(pickClipFormat(webmOnly)).toEqual({ mimeType: 'video/webm;codecs=vp9', type: 'video/webm', extension: 'webm' });
  });

  it('returns null when the browser cannot record video at all', () => {
    expect(pickClipFormat(() => false)).toBeNull();
  });
});

describe('clipFileName', () => {
  it('puts the score in the name so the file is recognisable in a gallery', () => {
    expect(clipFileName(64, 'mp4')).toBe('lip-check-64.mp4');
  });
});
