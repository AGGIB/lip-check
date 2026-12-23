import { Studio, type Finish } from './engine/studio';
import type { Film } from './main';
import { Captions, CAPTIONS, VOICE, type Caption } from './story/captions';
import { DURATION, FLIGHT, FPS, LESSON, PHONE, SINK, VET, WHALE } from './story/cues';
import { FRAME } from './story/stagecraft';
import { Story } from './story/story';

const FINISH: Finish = { exposure: 1.02, bloom: 0.055, vignette: 0.1, saturation: 1.07 };
/** Half of the time between two pictures, as in a film camera. */
const SHUTTER = 0.5 / FPS;
const FOOTAGE = 84;
/** Where things move so fast that every quick picture needs its own moment, or the blur falls apart into steps. */
const QUICK: readonly (readonly [number, number])[] = [
  [SINK.hit - 0.5, SINK.hit + 0.35],
  [VET.panic - 0.05, VET.panic + 0.2],
  [VET.hit - 0.35, VET.hit + 0.35],
  [WHALE.hit - 0.4, WHALE.hit + 0.6],
  [LESSON.gold - 0.05, LESSON.gold + 0.4],
  [FLIGHT.from, FLIGHT.leap + 0.25],
  [FLIGHT.land - 0.25, PHONE.from + 0.7],
];

async function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** What is written: everything, nothing with &bare=1, or with &cover=1 only the opening line, for the picture people see before they press play. */
function written(query: URLSearchParams): readonly Caption[] {
  if (query.has('bare')) return [];
  return query.has('cover') ? CAPTIONS.slice(0, 1).map((c) => ({ ...c, to: 99 })) : [...CAPTIONS, ...VOICE];
}

/** The whole reel: ?scene=film */
export async function film(canvas: HTMLCanvasElement, query: URLSearchParams): Promise<Film> {
  const footage = await Promise.all(Array.from({ length: FOOTAGE }, (_, i) => picture(`/video/out/reel-footage/${String(i + 1).padStart(3, '0')}.jpg`)));
  const studio = new Studio(canvas, FRAME.width, FRAME.height, Number(query.get('shadow') ?? 4096));
  const story = new Story(studio, footage, Number(query.get('hairs') ?? 18));
  const captions = new Captions(document.body, written(query));
  return {
    ...FRAME,
    duration: DURATION,
    draw: (t, samples) => {
      const quick = QUICK.some(([from, to]) => t >= from && t < to);
      studio.shoot((now) => story.at(now), t, SHUTTER, samples, FINISH, quick ? samples : 8);
      captions.show(t);
    },
  };
}
