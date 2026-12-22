/** Growth funnel events. Names mirror the loop: view → try → result → share → friend opens → friend plays → app. */
export type AnalyticsEvent =
  | 'intro_view'
  | 'start_click'
  | 'camera_granted'
  | 'camera_denied'
  | 'calibrated'
  | 'take_recorded'
  | 'test_completed'
  | 'practice_start'
  | 'practice_completed'
  | 'share_clip_created'
  | 'share_clicked'
  | 'challenge_link_copied'
  | 'challenge_opened'
  | 'challenge_completed'
  | 'cta_app_click';

export const FUNNEL_ORDER: readonly AnalyticsEvent[] = [
  'intro_view',
  'start_click',
  'camera_granted',
  'calibrated',
  'test_completed',
  'practice_start',
  'practice_completed',
  'share_clip_created',
  'share_clicked',
  'challenge_link_copied',
  'challenge_opened',
  'challenge_completed',
  'cta_app_click',
];

export type EventProps = Readonly<Record<string, string | number | boolean>>;

export interface AnalyticsEntry {
  readonly event: AnalyticsEvent;
  readonly at: number;
  readonly props: EventProps;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface Tracker {
  track(event: AnalyticsEvent, props?: EventProps): void;
  readFunnel(): Readonly<Partial<Record<AnalyticsEvent, number>>>;
  entries(): readonly AnalyticsEntry[];
  /** False once persisting to the store has failed (private mode, quota) — counts then live in memory only. */
  persisted(): boolean;
}

const STORAGE_KEY = 'lipcheck.funnel.v1';

export function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function loadCounts(store: KeyValueStore): Partial<Record<AnalyticsEvent, number>> {
  try {
    const parsed: unknown = JSON.parse(store.getItem(STORAGE_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    const valid = Object.entries(parsed).filter(([, v]) => typeof v === 'number' && Number.isFinite(v));
    return Object.fromEntries(valid) as Partial<Record<AnalyticsEvent, number>>;
  } catch {
    return {}; // corrupted or unreadable storage: start the funnel from zero
  }
}

/**
 * Local-first funnel tracking. `sink` is the hook for a real backend (Amplitude, Mixpanel, …) when this ships inside Oki.
 */
export function createTracker(
  store: KeyValueStore,
  now: () => number = Date.now,
  sink?: (entry: AnalyticsEntry) => void,
): Tracker {
  let counts = loadCounts(store);
  let log: readonly AnalyticsEntry[] = Object.freeze([]);
  let ok = true;

  return {
    track(event, props = {}) {
      const entry: AnalyticsEntry = Object.freeze({ event, at: now(), props: { ...props } });
      log = Object.freeze([...log, entry]);
      counts = { ...counts, [event]: (counts[event] ?? 0) + 1 };
      try {
        store.setItem(STORAGE_KEY, JSON.stringify(counts));
      } catch {
        ok = false;
      }
      sink?.(entry);
    },
    readFunnel: () => counts,
    entries: () => log,
    persisted: () => ok,
  };
}

function browserStore(): KeyValueStore {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Safari private mode can throw on access — fall through to memory.
  }
  return memoryStore();
}

export const analytics: Tracker = createTracker(browserStore());
