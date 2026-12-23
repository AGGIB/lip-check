import { flushSync } from 'react-dom';
import { holdVideos } from './stills';
import './glide.css';

/**
 * How one screen gives way to the next, see glide.css.
 * curtain: the sheet slides off the stage and the stage grows, or the other way round.
 * frame: the stage shrinks into the picture of the report, or grows out of it.
 * fade: the two have nothing in common.
 */
export type Glide = 'curtain' | 'frame' | 'fade';

/**
 * The part of a screen with the cat's world in it. A run that is still empty has none yet, and one that waits behind a
 * question or a trouble is not on show.
 */
const STAGE = '.home__stage, .dawn, .run:not([aria-busy], :has(~ .run__question, ~ .run__trouble))';
/** That world, and how high in it the road lies on which he stands: see scene.css. */
const [WORLD, ROAD] = ['.scene__world--actors', 74 / 330];
const [FROM, SINK, SKY, GROUND] = ['--glide-from', '--glide-sink', '--glide-sky', '--glide-ground'];

interface Stage {
  readonly bottom: number;
  /** The road above the lower edge, and how large the world is drawn. Null: there is nothing on the stage yet. */
  readonly world: { readonly road: number; readonly size: number } | null;
  /** The colour at its upper edge. */
  readonly sky: string;
}

function findStage(): Stage | null {
  const stage = document.querySelector(STAGE);
  if (!stage) return null;
  const { bottom } = stage.getBoundingClientRect();
  const world = stage.querySelector(WORLD)?.getBoundingClientRect();
  return {
    bottom,
    world: world ? { road: bottom - world.bottom + world.height * ROAD, size: world.height } : null,
    sky: getComputedStyle(stage).getPropertyValue('--sky-top'),
  };
}

/** Two worlds of one size meet at the road, and the cat in them stays one cat. Others meet at the edge of the stage. */
function sinkOf(before: Stage, after: Stage): number {
  if (!before.world || !after.world || Math.abs(before.world.size - after.world.size) > 1) return 0;
  return before.world.road - after.world.road;
}

/** The change that was asked for last. Null: no screen is changing. */
let latest: Promise<void> | null = null;

/**
 * Comes when no screen is changing any more. Until then the last picture of the old one is still on show, so its camera
 * stays on, and whatever takes time leaves the page to the movement.
 */
export async function glideOver(): Promise<void> {
  await latest;
}

/** One frame paints what is on the page now, and the next one comes when that is on the screen. */
const painted = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** Starts at once, or as soon as the picture of the camera is held. */
async function move(look: Glide, change: () => void): Promise<void> {
  const letGo = holdVideos();
  if (letGo) await painted();
  const root = document.documentElement;
  const before = findStage();
  root.dataset.glide = look;
  root.style.setProperty(SKY, before?.sky ?? 'transparent');
  if (!before) root.style.setProperty(GROUND, 'transparent'); // a stage that comes from nowhere fades in over the old screen
  const transition = document.startViewTransition(() => {
    flushSync(change);
    letGo?.();
    const after = findStage();
    const sink = before && after ? sinkOf(before, after) : 0;
    root.style.setProperty(SINK, `${sink}px`);
    root.style.setProperty(FROM, `${before && after ? before.bottom - after.bottom - sink : 0}px`);
  });
  transition.ready.catch(() => undefined); // cut short: the screen itself has changed all the same
  await transition.finished.catch(() => undefined);
}

/** Changes the screen. Where the browser can, the change is a movement; where it cannot, it just happens. */
export function glide(look: Glide, change: () => void): void {
  if (document.hidden || !('startViewTransition' in document)) {
    change();
    return;
  }
  const moved = move(look, change);
  latest = moved;
  void moved.then(() => {
    if (latest !== moved) return; // the next one is on already
    latest = null;
    const { dataset, style } = document.documentElement;
    delete dataset.glide;
    [FROM, SINK, SKY, GROUND].forEach((name) => style.removeProperty(name));
  });
}
