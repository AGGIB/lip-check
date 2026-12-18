import { describe, expect, it } from 'vitest';
import { CLIP, clipDuration, clipScenes, frameForProgress, sceneAt } from './clipTimeline';

describe('clipScenes', () => {
  it('opens with the title, shows every word, and ends on the score', () => {
    const scenes = clipScenes(3);
    expect(scenes.map((s) => s.kind)).toEqual(['title', 'word', 'word', 'word', 'score']);
    expect(scenes.filter((s) => s.kind === 'word').map((s) => (s.kind === 'word' ? s.index : -1))).toEqual([0, 1, 2]);
  });

  it('lays scenes back to back with no gaps', () => {
    const scenes = clipScenes(3);
    scenes.slice(1).forEach((scene, i) => expect(scene.start).toBe(scenes[i]?.end));
    expect(clipDuration(scenes)).toBe(CLIP.titleMs + 3 * CLIP.wordMs + CLIP.scoreMs);
  });

  it('stays short enough to share as a story', () => {
    expect(clipDuration(clipScenes(3))).toBeLessThanOrEqual(12_000);
  });
});

describe('sceneAt', () => {
  const scenes = clipScenes(3);

  it('finds the scene playing at a time and how far into it we are', () => {
    const at = sceneAt(scenes, CLIP.titleMs + CLIP.wordMs / 2);
    expect(at?.scene.kind).toBe('word');
    expect(at?.progress).toBeCloseTo(0.5);
  });

  it('holds the last scene on its final frame and returns null past the end', () => {
    const end = clipDuration(scenes);
    expect(sceneAt(scenes, end)?.scene.kind).toBe('score');
    expect(sceneAt(scenes, end)?.progress).toBe(1);
    expect(sceneAt(scenes, end + 1)).toBeNull();
    expect(sceneAt(scenes, -1)).toBeNull();
  });
});

describe('frameForProgress', () => {
  it('plays the analysed window first, then holds on the evidence frame', () => {
    expect(frameForProgress([10, 30], 22, 0)).toBe(10);
    expect(frameForProgress([10, 30], 22, CLIP.playShare / 2)).toBe(20);
    expect(frameForProgress([10, 30], 22, CLIP.playShare + 0.01)).toBe(22);
    expect(frameForProgress([10, 30], 22, 1)).toBe(22);
  });

  it('falls back to the window end without an evidence frame, and to -1 without a window', () => {
    expect(frameForProgress([10, 30], -1, 0.9)).toBe(30);
    expect(frameForProgress([0, -1], -1, 0.3)).toBe(-1);
  });
});
