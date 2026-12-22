import type { TakeResult } from '../lips/analyzeTake';
import type { MissingSupport } from '../tracking/cameraSupport';

export type FlowPhase = 'permission' | 'calibrating' | 'word' | 'result' | 'final';
export type CameraError = 'denied' | 'unavailable' | MissingSupport;

export interface FlowState {
  readonly phase: FlowPhase;
  readonly wordIndex: number;
  readonly wordCount: number;
  /** Latest attempt per word (null = not attempted yet). */
  readonly results: readonly (TakeResult | null)[];
  readonly attempts: readonly number[];
  readonly cameraError: CameraError | null;
}

export type FlowAction =
  | { readonly type: 'CAMERA_READY' }
  | { readonly type: 'CAMERA_FAILED'; readonly error: CameraError }
  | { readonly type: 'CALIBRATED' }
  | { readonly type: 'RECALIBRATE' }
  | { readonly type: 'TAKE_DONE'; readonly result: TakeResult }
  | { readonly type: 'RETRY' }
  | { readonly type: 'NEXT' }
  | { readonly type: 'RESTART' };

export function initialFlow(wordCount: number): FlowState {
  return {
    phase: 'permission',
    wordIndex: 0,
    wordCount,
    results: Array.from({ length: wordCount }, () => null),
    attempts: Array.from({ length: wordCount }, () => 0),
    cameraError: null,
  };
}

const replaceAt = <T,>(items: readonly T[], index: number, value: T): T[] =>
  items.map((item, i) => (i === index ? value : item));

export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case 'CAMERA_READY':
      return state.phase === 'permission' ? { ...state, phase: 'calibrating', cameraError: null } : state;
    case 'CAMERA_FAILED':
      return state.phase === 'permission' ? { ...state, cameraError: action.error } : state;
    case 'CALIBRATED':
      return state.phase === 'calibrating' ? { ...state, phase: 'word' } : state;
    case 'RECALIBRATE':
      return state.phase === 'word' || state.phase === 'result' ? { ...state, phase: 'calibrating' } : state;
    case 'TAKE_DONE':
      if (state.phase !== 'word') return state;
      return {
        ...state,
        phase: 'result',
        results: replaceAt(state.results, state.wordIndex, action.result),
        attempts: replaceAt(state.attempts, state.wordIndex, (state.attempts[state.wordIndex] ?? 0) + 1),
      };
    case 'RETRY':
      return state.phase === 'result' ? { ...state, phase: 'word' } : state;
    case 'NEXT':
      if (state.phase !== 'result') return state;
      return state.wordIndex + 1 >= state.wordCount
        ? { ...state, phase: 'final' }
        : { ...state, phase: 'word', wordIndex: state.wordIndex + 1 };
    case 'RESTART':
      return { ...initialFlow(state.wordCount), phase: 'calibrating' };
  }
}
