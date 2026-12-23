import { useEffect } from 'react';
import { CAT_FILES } from './art/catParts';
import { trophyFiles } from './art/worn';
import type { RunWord } from './runWords';

/** Fetches every picture of the run while the cat is still asleep, so that nothing pops up late in the game. */
export function useArt(words: readonly RunWord[]): void {
  useEffect(() => {
    const files = [...CAT_FILES, '/run/bang.webp', ...words.flatMap(({ obstacle }) => [`/run/${obstacle}.webp`, ...trophyFiles(obstacle)])];
    const pictures = files.map((src) => Object.assign(new Image(), { src }));
    pictures.forEach((picture) => void picture.decode().catch(() => undefined)); // the page shows it later anyway
  }, [words]);
}
