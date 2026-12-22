import { COURSES, SOUNDS, type Course, type Sound } from '../drills/drills';

/** Everything a friend needs to see "Aidos scored 64 — beat it". Lives in the URL; there is no backend. */
export interface Challenge {
  readonly v: 1;
  readonly name: string;
  /** Which language was checked. Links made before Spanish existed have none: they are English. */
  readonly course: Course;
  readonly score: number;
  readonly sounds: Readonly<Partial<Record<Sound, number>>>;
}

const MAX_TOKEN_LENGTH = 512;
const MAX_NAME_LENGTH = 24;

export function sanitizeName(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} .\-_']/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (token.length % 4)) % 4);
  try {
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null; // malformed base64 or UTF-8: treated as "no challenge"
  }
}

const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;

function parseSounds(raw: unknown, course: Course): Partial<Record<Sound, number>> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  const valid = entries.every(([k, v]) => (SOUNDS[course] as readonly string[]).includes(k) && isScore(v));
  return valid ? (Object.fromEntries(entries) as Partial<Record<Sound, number>>) : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null; // truncated link
  }
}

export function encodeChallenge(c: Challenge): string {
  return toBase64Url(JSON.stringify(c));
}

/** Parses an untrusted token from a link. Anything unexpected → null (the app then opens normally). */
export function decodeChallenge(token: string): Challenge | null {
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;
  const text = fromBase64Url(token);
  const raw = text === null ? null : parseJson(text);
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.name !== 'string' || !isScore(r.score)) return null;
  const course = r.course === undefined ? 'en' : COURSES.find((c) => c === r.course);
  if (!course) return null;
  const sounds = parseSounds(r.sounds, course);
  if (!sounds) return null;
  return { v: 1, name: sanitizeName(r.name), course, score: r.score, sounds };
}

export function challengeUrl(base: string, c: Challenge): string {
  const clean = base.split('#')[0] ?? base;
  return `${clean}#/c/${encodeChallenge(c)}`;
}
