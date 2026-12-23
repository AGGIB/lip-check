import { useEffect, useState } from 'react';
import { DEMO_ART } from '../art/stageArt';
import type { OutcomeKind } from '../runState';
import type { ObstacleId } from '../runWords';
import { SETTLE_MS, type SceneMotion } from '../scene/SceneMotion';
import type { SunTone } from '../sun/Sun';
import { art, artReady } from '../useArt';

interface Step {
  readonly says: string;
  readonly kind: Extract<OutcomeKind, 'fly' | 'crash'>;
  readonly obstacle: ObstacleId;
  readonly sound: string;
}

/** The whole game without a word of explanation: said right he flies, said with an accent he does not. */
export const DEMO: readonly Step[] = [
  { says: 'think', kind: 'fly', obstacle: 'sink', sound: 'TH' },
  { says: 'sink', kind: 'crash', obstacle: 'sink', sound: 'TH' },
  { says: 'west', kind: 'fly', obstacle: 'vest', sound: 'W' },
  { says: 'vest', kind: 'crash', obstacle: 'vest', sound: 'W' },
];

export interface Demo {
  readonly step: Step;
  readonly speaking: boolean;
  readonly tone: SunTone;
  readonly outfits: readonly ObstacleId[];
}

const TIMES = { come: 2500, speakBefore: 800, voice: 130, verdict: 360, dress: 330, sulk: 500 } as const;

/** What the demo plays on. */
export interface DemoStage {
  readonly motion: Pick<SceneMotion, 'approach' | 'leap' | 'settle'>;
  readonly show: (change: (demo: Demo) => Demo) => void;
  readonly wait: (ms: number) => Promise<void>;
  /** Resolves true when every picture of the demo can be shown, false when they did not come in time. */
  readonly dressed: () => Promise<boolean>;
  /** True once the home screen is gone. */
  readonly left: () => boolean;
}

/**
 * Plays the demo over and over until the home screen is left. The stage comes in with his happy face only, and a jump,
 * a landing and a fall show the other pictures of DEMO_ART: it waits for them, and without them it does not play at all.
 * A cat without a head is worse than one that only stands there.
 */
export async function playDemo({ motion, show, wait, dressed, left }: DemoStage): Promise<void> {
  if (!(await dressed()) || left()) return;
  for (let i = 0; !left(); i = (i + 1) % DEMO.length) {
    const step = DEMO[i]!;
    show((d) => ({ step, speaking: false, tone: 'plain', outfits: i === 0 ? [] : d.outfits }));
    await wait(20); // the new obstacle is in the page before it starts to move
    motion.approach(TIMES.come);
    await wait(TIMES.come - TIMES.speakBefore);
    show((d) => ({ ...d, speaking: true }));
    await wait(TIMES.voice);
    motion.leap();
    await wait(TIMES.verdict);
    motion.settle(step.kind, step.obstacle);
    show((d) => ({ ...d, tone: step.kind === 'fly' ? 'good' : 'bad' }));
    await wait(TIMES.dress);
    if (step.kind === 'crash') show((d) => ({ ...d, outfits: [...d.outfits, step.obstacle] }));
    await wait(SETTLE_MS[step.kind] - TIMES.dress + (step.kind === 'crash' ? TIMES.sulk : 0));
  }
}

/** Plays the demo over and over while the home screen is open. */
export function useDemo(motion: SceneMotion | null): Demo {
  const [demo, setDemo] = useState<Demo>({ step: DEMO[0]!, speaking: false, tone: 'plain', outfits: [] });

  useEffect(() => {
    if (!motion) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      motion.approach(null);
      return undefined;
    }
    let timer = 0;
    let left = false;
    const wait = (ms: number): Promise<void> =>
      new Promise((resolve) => {
        timer = window.setTimeout(resolve, ms);
      });
    // artReady stops waiting after a while: what has come by then decides
    const dressed = (): Promise<boolean> => artReady(DEMO_ART).then(() => art.has(DEMO_ART));
    void playDemo({ motion, show: setDemo, wait, dressed, left: () => left });
    return () => {
      left = true;
      window.clearTimeout(timer); // the waiting promise is dropped together with the loop
    };
  }, [motion]);

  return demo;
}
