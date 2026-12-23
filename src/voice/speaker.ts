import type { Course } from '../drills/drills';
import type { TakeAudio } from '../judge/judgeWord';

/** Accents worth copying, best first. */
const PREFERRED: Readonly<Record<Course, readonly string[]>> = {
  en: ['en-US', 'en-GB', 'en'],
  es: ['es-ES', 'es-MX', 'es-US', 'es'],
};
/** Slightly slow, so the first sound can be heard. */
const RATE = 0.82;

const normal = (lang: string): string => lang.replace('_', '-').toLowerCase();

/** The device's own voice for a language. Voices that work offline win. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], course: Course): SpeechSynthesisVoice | null {
  for (const lang of PREFERRED[course]) {
    const matching = voices.filter((v) => normal(v.lang).startsWith(lang.toLowerCase()));
    const best = matching.find((v) => v.localService && v.default) ?? matching.find((v) => v.localService) ?? matching[0];
    if (best) return best;
  }
  return null;
}

export function canSpeak(course: Course): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && pickVoice(window.speechSynthesis.getVoices(), course) !== null;
}

/** Browsers load their voices a moment after the page. Older Safari has them but no event about it. */
export function onVoicesChanged(listener: () => void): () => void {
  const synth = window.speechSynthesis as Partial<SpeechSynthesis> | undefined;
  synth?.addEventListener?.('voiceschanged', listener);
  return () => synth?.removeEventListener?.('voiceschanged', listener);
}

/** Lets the last of the loudspeaker sound leave the room. */
const ECHO_MS = 80;
let quietFrom = 0;
let playback: AudioBufferSourceNode | null = null;

const markQuiet = (): void => {
  quietFrom = performance.now() + ECHO_MS;
};

/** Since when the app itself has been silent (performance.now() clock): anything earlier may be its own voice. */
export function quietSince(): number {
  return quietFrom;
}

/** The app is about to make a sound until this moment (performance.now() clock). */
export function soundsUntil(moment: number): void {
  quietFrom = Math.max(quietFrom, moment + ECHO_MS);
}

/** Stops whatever the app is saying or playing, so that a recording hears only the learner. */
export function hush(): void {
  const speaking = 'speechSynthesis' in window && window.speechSynthesis.speaking;
  if (!speaking && !playback) return;
  if (speaking) window.speechSynthesis.cancel();
  playback?.stop();
  playback = null;
  markQuiet();
}

/** Says a word the way it should sound, with the speech engine built into the device. */
export function speakWord(word: string, course: Course): void {
  if (!('speechSynthesis' in window)) return;
  const voice = pickVoice(window.speechSynthesis.getVoices(), course);
  if (!voice) return;
  hush();
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = RATE;
  utterance.onend = markQuiet;
  window.speechSynthesis.speak(utterance);
}

const TARGET_PEAK = 0.8;
const MAX_GAIN = 12;

/** Plays the learner's own recording back, brought up to a normal volume. */
export function playTake(audio: TakeAudio): void {
  hush();
  const context = new AudioContext();
  const buffer = context.createBuffer(1, audio.pcm.length, audio.rate);
  buffer.getChannelData(0).set(audio.pcm);
  const peak = audio.pcm.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const gain = context.createGain();
  gain.gain.value = peak === 0 ? 1 : Math.min(MAX_GAIN, TARGET_PEAK / peak);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(gain).connect(context.destination);
  source.onended = () => {
    if (playback === source) {
      playback = null;
      markQuiet();
    }
    void context.close();
  };
  playback = source;
  source.start();
}
