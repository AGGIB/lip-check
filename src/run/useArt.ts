import { useEffect, useState } from 'react';
import { reportError } from '../app/reportError';
import { atMost, createArtStore } from './art/artStore';
import { runArt } from './art/stageArt';
import type { RunWord } from './runWords';

/** After that a stage with a gap in it is better than an empty one. */
const PATIENCE_MS = 8000;

async function openPicture(src: string): Promise<HTMLImageElement> {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
}

/** All pictures of the run, for the stage and for the card alike. */
export const art = createArtStore(openPicture, (file, reason) => reportError(`loading ${file}`, reason));

/** Resolves when all of them can be shown at once, or when nobody would want to wait any longer. */
export const artReady = (files: readonly string[]): Promise<void> => atMost(art.load(files), PATIENCE_MS);

/** False until the stage can come in whole. Without it the cat would arrive leg by leg on a slow line. */
export function useArtReady(files: readonly string[]): boolean {
  const [ready, setReady] = useState(() => art.has(files));
  useEffect(() => {
    if (ready) return undefined;
    let left = false;
    void artReady(files).then(() => {
      if (!left) setReady(true);
    });
    return () => {
      left = true;
    };
  }, [files, ready]);
  return ready;
}

/** Fetches every picture of the run while the cat is still asleep, so that nothing pops up late in the game. */
export function useArt(words: readonly RunWord[]): void {
  useEffect(() => {
    void art.load(runArt(words));
  }, [words]);
}
