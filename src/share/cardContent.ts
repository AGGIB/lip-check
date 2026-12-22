import type { Course, Drill } from '../drills/drills';
import type { TakeResult } from '../lips/analyzeTake';
import type { Point } from '../lips/types';
import { facePose, trackedMouth } from '../render/drawLips';
import { mouthShape, type Mouth } from '../render/lipShapes';
import { TARGET_MOUTH } from '../render/speaking';
import { misheard } from '../drills/drills';
import type { RecordedTake } from '../tracking/takeRecorder';
import { voicePrint } from '../voice/voicePrint';

export interface CardWord {
  readonly word: string;
  /** clean, not judged, or what a native speaker heard instead. */
  readonly state: 'clean' | 'almost' | 'unclear' | 'mistake';
  readonly heard: string | null;
}

/** The learner's own print: their lips at the judged moment and their voice saying that word. */
export interface CardPrint {
  readonly mouth: Mouth;
  readonly voice: readonly (readonly number[])[];
}

export interface CardContent {
  readonly course: Course;
  readonly score: number;
  /** Score before the practice round; drawn struck through next to the new one. */
  readonly before: number | null;
  readonly headline: string;
  readonly quote: string;
  readonly words: readonly CardWord[];
  readonly print: CardPrint;
  readonly brand: string;
  readonly courseName: string;
  readonly host: string;
}

type Results = readonly (TakeResult | null)[];

/** Centred on the mouth, head tilt removed, mirrored like the selfie the learner knows; 1 = half the mouth's width. */
export function normaliseMouth(points: readonly Point[]): Mouth | null {
  const mirror = (p: Point): Point => ({ x: -p.x, y: p.y });
  const mouth = trackedMouth(points, mirror);
  const pose = facePose(points, mirror);
  if (!mouth || !pose) return null;
  const [c, s] = [Math.cos(-pose.angle), Math.sin(-pose.angle)];
  const turned = (p: Point): Point => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
  const outer = mouth.outer.map(turned);
  const [xs, ys] = [outer.map((p) => p.x), outer.map((p) => p.y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const half = (right - left) / 2;
  if (half <= 0) return null;
  const place = (p: Point): Point => ({ x: (p.x - (left + right) / 2) / half, y: (p.y - (top + bottom) / 2) / half });
  return { outer: outer.map(place), inner: mouth.inner.map((p) => place(turned(p))) };
}

/** The print of the word that says most about the learner: `lead` if it was judged, otherwise the first one that was. */
export function cardPrint(drills: readonly Drill[], results: Results, takes: ReadonlyMap<number, RecordedTake>, lead: number): CardPrint {
  const judged = (i: number): boolean => (results[i]?.keyFrameIndex ?? -1) >= 0;
  const index = judged(lead) ? lead : drills.findIndex((_, i) => judged(i));
  const take = takes.get(index);
  const points = take?.frames[results[index]?.keyFrameIndex ?? -1]?.points;
  const sound = drills[index]?.sound ?? drills[0]?.sound ?? 'W';
  return {
    mouth: (points ? normaliseMouth(points) : null) ?? mouthShape(TARGET_MOUTH[sound]),
    voice: voicePrint(take?.audio ?? null),
  };
}

export function cardWords(drills: readonly Drill[], results: Results): readonly CardWord[] {
  return drills.map((drill, i) => {
    const r = results[i];
    if (!r || r.status === 'unclear') return { word: drill.word, state: 'unclear', heard: null };
    if (r.status === 'ok') return { word: drill.word, state: 'clean', heard: null };
    const kind = r.errorKind ?? 'notEnough';
    return kind === 'notEnough' ? { word: drill.word, state: 'almost', heard: null } : { word: drill.word, state: 'mistake', heard: misheard(drill, kind).word };
  });
}
