import { useEffect, useState } from 'react';
import type { OutcomeKind } from '../runState';
import type { ObstacleId } from '../runWords';
import { SETTLE_MS, type SceneMotion } from '../scene/SceneMotion';
import type { SunTone } from '../sun/Sun';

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

    const play = async (): Promise<void> => {
      for (let i = 0; !left; i = (i + 1) % DEMO.length) {
        const step = DEMO[i]!;
        setDemo((d) => ({ step, speaking: false, tone: 'plain', outfits: i === 0 ? [] : d.outfits }));
        await wait(20); // the new obstacle is in the page before it starts to move
        motion.approach(TIMES.come);
        await wait(TIMES.come - TIMES.speakBefore);
        setDemo((d) => ({ ...d, speaking: true }));
        await wait(TIMES.voice);
        motion.leap();
        await wait(TIMES.verdict);
        motion.settle(step.kind, step.obstacle);
        setDemo((d) => ({ ...d, tone: step.kind === 'fly' ? 'good' : 'bad' }));
        await wait(TIMES.dress);
        if (step.kind === 'crash') setDemo((d) => ({ ...d, outfits: [...d.outfits, step.obstacle] }));
        await wait(SETTLE_MS[step.kind] - TIMES.dress + (step.kind === 'crash' ? TIMES.sulk : 0));
      }
    };
    void play();
    return () => {
      left = true;
      window.clearTimeout(timer); // the waiting promise is dropped together with the loop
    };
  }, [motion]);

  return demo;
}
