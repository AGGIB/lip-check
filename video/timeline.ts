/**
 * The launch video's timeline, shared by the picture (video/src) and the soundtrack (video/audio), so cuts land on
 * the beat. 120 BPM: one beat = 0.5 s, one bar = 2 s.
 */
export const BPM = 120;
export const BEAT_S = 60 / BPM;
export const BAR_S = BEAT_S * 4;
export const FPS = 30;

export type SceneId = 'hook' | 'lips' | 'reveal' | 'demo' | 'words' | 'loop' | 'privacy' | 'end';

export interface Scene {
  readonly id: SceneId;
  readonly start: number;
  readonly end: number;
}

const bars = (n: number): number => n * BAR_S;

/** Scene boundaries in seconds, on bar lines. */
export const SCENES: readonly Scene[] = [
  { id: 'hook', start: 0, end: bars(2) },
  { id: 'lips', start: bars(2), end: bars(4) },
  { id: 'reveal', start: bars(4), end: bars(6) },
  { id: 'demo', start: bars(6), end: bars(10) },
  { id: 'words', start: bars(10), end: bars(13) },
  { id: 'loop', start: bars(13), end: bars(16) },
  { id: 'privacy', start: bars(16), end: bars(18) },
  { id: 'end', start: bars(18), end: bars(21) },
];

export const DURATION_S = SCENES[SCENES.length - 1]?.end ?? 0;

export function sceneAt(t: number): { readonly scene: Scene; readonly local: number } {
  const scene = SCENES.find((s) => t >= s.start && t < s.end) ?? SCENES[SCENES.length - 1];
  if (!scene) throw new Error('timeline has no scenes');
  return { scene, local: t - scene.start };
}

export function sceneStart(id: SceneId): number {
  const scene = SCENES.find((s) => s.id === id);
  if (!scene) throw new Error(`no scene ${id}`);
  return scene.start;
}

/** Moments the soundtrack accents (seconds): the "vell" glitch in the hook, the logo hit, the final hit. */
export const ACCENTS = {
  glitch: 2.0,
  reveal: sceneStart('reveal'),
  finale: sceneStart('end'),
} as const;
