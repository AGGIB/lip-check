import { afterEach, describe, expect, it, vi } from 'vitest';
import { hush, onVoicesChanged, pickVoice, quietSince, speakWord } from './speaker';
import { voicePrint } from './voicePrint';

const voice = (lang: string, localService = true, isDefault = false): SpeechSynthesisVoice =>
  ({ lang, localService, default: isDefault, name: lang, voiceURI: lang });

describe('pickVoice', () => {
  it('prefers American English and Spanish from Spain, on the device', () => {
    const voices = [voice('en-AU'), voice('en-US', false), voice('en-US'), voice('es-MX'), voice('es-ES')];
    expect(pickVoice(voices, 'en')).toBe(voices[2]);
    expect(pickVoice(voices, 'es')).toBe(voices[4]);
  });

  it('understands Android language tags and falls back to any accent', () => {
    expect(pickVoice([voice('en_GB')], 'en')?.lang).toBe('en_GB');
    expect(pickVoice([voice('es-AR')], 'es')?.lang).toBe('es-AR');
    expect(pickVoice([voice('ru-RU')], 'en')).toBeNull();
  });
});

describe('hush', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stops the native sample and marks the moment the room is quiet again', () => {
    const synth = { speaking: false, getVoices: () => [voice('en-US')], cancel: vi.fn(() => void (synth.speaking = false)), speak: () => void (synth.speaking = true) };
    vi.stubGlobal('window', { speechSynthesis: synth });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });

    hush();
    expect(synth.cancel).not.toHaveBeenCalled();
    speakWord('well', 'en');
    const tapped = performance.now();
    hush();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(quietSince()).toBeGreaterThan(tapped);
  });
});

describe('onVoicesChanged', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('listens where the browser tells, and stops listening', () => {
    const synth = new EventTarget();
    vi.stubGlobal('window', { speechSynthesis: synth });
    const changed = vi.fn();
    const stop = onVoicesChanged(changed);
    synth.dispatchEvent(new Event('voiceschanged'));
    stop();
    synth.dispatchEvent(new Event('voiceschanged'));
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('does without the event where the browser has none, as older Safari', () => {
    vi.stubGlobal('window', { speechSynthesis: {} });
    expect(() => onVoicesChanged(vi.fn())()).not.toThrow();
    vi.stubGlobal('window', {});
    expect(() => onVoicesChanged(vi.fn())()).not.toThrow();
  });
});

describe('voicePrint', () => {
  const rate = 16000;
  const word = (hz: number): Float32Array =>
    Float32Array.from({ length: rate * 1.2 }, (_, i) => (i > 0.4 * rate && i < 0.8 * rate ? 0.3 * Math.sin((2 * Math.PI * hz * i) / rate) : 0));

  it('is empty without speech and between 0 and 1 with it', () => {
    expect(voicePrint(null)).toEqual([]);
    expect(voicePrint({ pcm: new Float32Array(rate), rate, startedAt: 0 })).toEqual([]);
    const print = voicePrint({ pcm: word(300), rate, startedAt: 0 });
    expect(print.length).toBeGreaterThan(10);
    expect(print.flat().every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('differs between a low and a high voice', () => {
    const loudest = (hz: number): number => {
      const row = voicePrint({ pcm: word(hz), rate, startedAt: 0 })[12] ?? [];
      return row.indexOf(Math.max(...row));
    };
    expect(loudest(300)).toBeLessThan(loudest(3000));
  });
});
