/** Debounced "can we see the lips" flag for the live chip, so one dropped frame doesn't flash a warning. */
export interface Presence {
  readonly lost: boolean;
  readonly missing: number;
  readonly seen: number;
}

export const PRESENCE = {
  /** ≈0.25 s at 30 fps without a face before warning. */
  lostAfter: 8,
  foundAfter: 2,
} as const;

export const INITIAL_PRESENCE: Presence = { lost: false, missing: 0, seen: 0 };

export function stepPresence(state: Presence, hasFace: boolean): Presence {
  const missing = hasFace ? 0 : state.missing + 1;
  const seen = hasFace ? state.seen + 1 : 0;
  const lost = state.lost ? seen < PRESENCE.foundAfter : missing >= PRESENCE.lostAfter;
  return { lost, missing, seen };
}
