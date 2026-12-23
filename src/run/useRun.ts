import { useEffect, useReducer, useRef, useState } from 'react';
import { useLatest } from '../app/useLatest';
import { DEFAULT_TUNING } from '../judge/decide';
import { judgeHeard, type TakeAudio } from '../judge/judgeWord';
import type { TakeResult } from '../lips/analyzeTake';
import { LIP_MODEL } from '../lips/model';
import type { Baseline } from '../lips/types';
import type { TrackedFrame } from '../tracking/takeRecorder';
import type { LipSession } from '../tracking/useLipSession';
import { LiveEar, type Opinion } from '../voice/liveEar';
import type { SoundModel } from '../voice/soundModel';
import { hush, quietSince } from '../voice/speaker';
import { airTime, clipSpan } from './airTime';
import { approachMs, initialRun, runReducer, type Outcome, type RunState } from './runState';
import type { ObstacleId, RunWord } from './runWords';
import { SETTLE_MS, type SceneMotion } from './scene/SceneMotion';
import { playOutcome } from './sfx';

interface Verdict extends Opinion {
  readonly result: TakeResult;
}

interface RunOptions {
  readonly words: readonly RunWord[];
  readonly session: LipSession;
  /** Null: the learner plays without a face, the voice decides alone. */
  readonly baseline: Baseline | null;
  readonly voice: SoundModel | null;
  readonly motion: SceneMotion | null;
  /** False while the cat sleeps, or while nobody can play: the microphone is off, the page is out of sight. */
  readonly active: boolean;
}

export interface Run {
  readonly state: RunState;
  /** Everything the cat has crashed into, in that order. */
  readonly outfits: readonly ObstacleId[];
  /** The learner's own first try at each word. */
  readonly clips: ReadonlyMap<number, TakeAudio>;
}

const KEEP_FRAMES_MS = 3000;
/** A word that starts in the very last moment still counts: the ear needs this long to notice a voice. */
const GRACE_MS = 260;
/** The trophy goes on behind the cloud of the crash. */
const DRESS_MS = 330;
/** Stands in for the resting lips when there is no face; no frame is ever compared with it. */
const NO_LIPS: Baseline = { mouthWidth: 0.56, innerGap: 0.02, upperLip: 0.07, lowerLip: 0.1, protrusion: 0 };
const MODELS = { lips: LIP_MODEL, tuning: DEFAULT_TUNING };

/** Runs the game: the ear drives the rules, the rules drive the stage. */
export function useRun({ words, session, baseline, voice, motion, active }: RunOptions): Run {
  const [state, dispatch] = useReducer(runReducer, words.length, initialRun);
  const [outfits, setOutfits] = useState<readonly ObstacleId[]>([]);
  const frames = useRef<readonly TrackedFrame[]>([]);
  const clips = useRef(new Map<number, TakeAudio>());
  const ear = useRef<LiveEar<Verdict> | null>(null);
  const spokenAt = useRef(0);
  const judgedAt = useRef(0);
  /** The ending the stage has played already. */
  const staged = useRef<Outcome | null>(null);
  const { meter, tracker } = session;
  const word = words[state.index]!;
  const now = useLatest({ word, baseline, motion });

  useEffect(
    () =>
      tracker?.subscribe((frame) => {
        frames.current = [...frames.current.filter((f) => f.t > frame.t - KEEP_FRAMES_MS), frame];
      }),
    [tracker],
  );

  useEffect(() => {
    if (!meter || !voice) return undefined;
    const listener = new LiveEar<Verdict>({
      rate: meter.rate,
      judge: (heard) => {
        const { word: current, baseline: rest } = now.current;
        const take = { frames: rest ? frames.current : [], baseline: rest ?? NO_LIPS };
        const result = judgeHeard(take, heard, current.drill, voice, MODELS);
        return { status: result.status, sureness: result.pExpected, result };
      },
      // Straight to the stage: he is in the air before React has heard of it.
      onVoice: (startedAt) => {
        spokenAt.current = startedAt;
        now.current.motion?.leap(airTime(now.current.word.drill.sound).wholeWord);
        dispatch({ type: 'VOICE' });
      },
      onVerdict: ({ result }) => {
        judgedAt.current = performance.now();
        dispatch({ type: 'HEARD', result });
      },
    });
    ear.current = listener;
    const stop = meter.onSound((block, endsAt) => listener.push(block, endsAt));
    return () => {
      stop();
      ear.current = null;
    };
  }, [meter, voice, now]);

  // Called away in the middle of a word: it starts afresh when the learner is back.
  useEffect(() => {
    if (active) return;
    ear.current?.disarm();
    dispatch({ type: 'RESUME' });
  }, [active]);

  const { phase, round, index, outcome, combo } = state;
  const tried = state.tries[index]?.length ?? 0;
  useEffect(() => {
    if (!active || !motion || !meter || !voice) return undefined;
    const timers: number[] = [];
    const later = (ms: number, act: () => void): void => void timers.push(window.setTimeout(act, ms));
    const air = airTime(now.current.word.drill.sound);

    if (phase === 'approach') {
      const ms = approachMs(index, tried, words.length);
      hush();
      const reachedAt = ms === null ? null : ms + GRACE_MS;
      motion.approach(reachedAt);
      ear.current?.arm(Math.max(performance.now(), quietSince()), air.wholeWord);
      if (reachedAt !== null) later(reachedAt, () => dispatch({ type: 'REACHED' }));
    } else if (phase === 'air') {
      later(air.lostMs, () => dispatch({ type: 'RESUME' })); // the microphone went away in the middle of the word
    } else if (phase === 'outcome' && outcome) {
      ear.current?.disarm();
      const { kind } = outcome;
      // Back from another app in the middle of it: played once more, the road would run back to the obstacle it has passed.
      if (staged.current !== outcome) {
        staged.current = outcome;
        motion.settle(kind, now.current.word.obstacle);
        playOutcome(kind, combo, now.current.word.obstacle);
      }
      if (kind === 'crash') later(DRESS_MS, () => setOutfits((worn) => (worn.includes(now.current.word.obstacle) ? worn : [...worn, now.current.word.obstacle])));
      later(SETTLE_MS[kind], () => {
        const spoken = outcome.result !== null && kind !== 'again'; // not a cough
        const clip = spoken && !clips.current.has(index) ? meter.recorded(...clipSpan(now.current.word.drill.sound, spokenAt.current, judgedAt.current)) : null;
        if (clip) clips.current.set(index, clip);
        dispatch({ type: 'SETTLED' });
      });
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
    // `round` starts the same word afresh; the counters inside belong to the phase that has just begun.
  }, [active, motion, meter, voice, phase, round]);

  return { state, outfits, clips: clips.current };
}
