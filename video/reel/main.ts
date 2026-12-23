import '../../src/styles/fonts.css';
import { film } from './film';
import { look } from './look';
import { modelSheet } from './model';
import { shelf } from './shelf';

/** What the page offers to render.ts: put the film at a moment, develop one picture. */
export interface Film {
  readonly width: number;
  readonly height: number;
  readonly duration: number;
  readonly draw: (t: number, samples: number) => void | Promise<void>;
}

declare global {
  interface Window {
    film?: Film;
  }
}

const query = new URLSearchParams(window.location.search);
const canvas = document.createElement('canvas');
document.body.append(canvas);

async function open(): Promise<Film> {
  // Letters are cut out of the brand's typeface, so it has to be here first.
  await Promise.all([document.fonts.load('900 200px "Unbounded Variable"', 'THINK'), document.fonts.load('800 158px "Unbounded Variable"', 'скажи'), document.fonts.load('800 60px "Onest Variable"', 'кот sink'), document.fonts.load('900 60px "Onest Variable"', 'кот sink'), document.fonts.load('700 60px "Onest Variable"', 'кот sink')]);
  const scene = query.get('scene') ?? 'film';
  if (scene === 'film') return film(canvas, query);
  if (scene === 'model') return modelSheet(canvas, query);
  if (scene === 'look') return look(canvas, query);
  if (scene === 'shelf') return shelf(canvas, query);
  throw new Error(`no scene ${scene}`);
}

open().then(
  (film) => {
    window.film = film;
    document.body.dataset['ready'] = 'true';
  },
  (error: unknown) => {
    document.body.dataset['error'] = error instanceof Error ? (error.stack ?? error.message) : String(error);
  },
);
