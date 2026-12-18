/** The share clip: a 9:16 story that replays each word with the lips the AI saw and ends on the score. */
export const CLIP = {
  width: 720,
  height: 1280,
  fps: 30,
  titleMs: 1500,
  wordMs: 2400,
  scoreMs: 3000,
  /** Share of a word scene spent replaying the attempt before holding on the evidence frame. */
  playShare: 0.6,
} as const;

export type ClipScene =
  | { readonly kind: 'title'; readonly start: number; readonly end: number }
  | { readonly kind: 'word'; readonly index: number; readonly start: number; readonly end: number }
  | { readonly kind: 'score'; readonly start: number; readonly end: number };

export interface SceneAt {
  readonly scene: ClipScene;
  /** 0..1 within the scene. */
  readonly progress: number;
}

export function clipScenes(wordCount: number): readonly ClipScene[] {
  const words = Array.from({ length: wordCount }, (_, index): ClipScene => {
    const start = CLIP.titleMs + index * CLIP.wordMs;
    return { kind: 'word', index, start, end: start + CLIP.wordMs };
  });
  const scoreStart = CLIP.titleMs + wordCount * CLIP.wordMs;
  return [{ kind: 'title', start: 0, end: CLIP.titleMs }, ...words, { kind: 'score', start: scoreStart, end: scoreStart + CLIP.scoreMs }];
}

export function clipDuration(scenes: readonly ClipScene[]): number {
  return scenes[scenes.length - 1]?.end ?? 0;
}

/** The scene on screen at `t` ms. The very last instant holds the final scene; outside the clip → null. */
export function sceneAt(scenes: readonly ClipScene[], t: number): SceneAt | null {
  const last = scenes[scenes.length - 1];
  if (!last || t < 0 || t > last.end) return null;
  const scene = scenes.find((s) => t >= s.start && t < s.end) ?? last;
  return { scene, progress: Math.min(1, (t - scene.start) / (scene.end - scene.start)) };
}

/** Which recorded frame to show: replay the analysed window, then hold on the frame the verdict is based on. */
export function frameForProgress(window: readonly [number, number], keyFrameIndex: number, progress: number): number {
  const [start, end] = window;
  if (end < start) return keyFrameIndex;
  if (progress < CLIP.playShare) return start + Math.round(((end - start) * progress) / CLIP.playShare);
  return keyFrameIndex >= 0 ? keyFrameIndex : end;
}
