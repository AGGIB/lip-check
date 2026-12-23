import { describe, expect, test } from 'vitest';
import { EAR, LiveEar, type HeardWord, type Opinion } from './liveEar';

const RATE = 16000;
const BLOCK = 320; // 20 ms
const room = (i: number): number => 0.0006 * Math.sin(i * 12.9898 + (i % 7));

/** Plays words (start, length in ms) in a quiet room and records what the ear reports and when. */
function listen(words: readonly (readonly [number, number])[], opinion: (heard: HeardWord) => Opinion, options: { arm?: readonly number[]; until?: number; wholeWord?: boolean } = {}) {
  const log: { at: number; what: 'voice' | 'verdict'; start?: number; opinion?: Opinion }[] = [];
  let now = 0;
  const ear = new LiveEar({
    rate: RATE,
    judge: opinion,
    onVoice: (start) => log.push({ at: now, what: 'voice', start }),
    onVerdict: (verdict) => log.push({ at: now, what: 'verdict', opinion: verdict }),
  });
  const arm = options.arm ?? [0];
  for (let at = 0; at < ((options.until ?? 2000) / 1000) * RATE; at += BLOCK) {
    arm.filter((t) => t >= now && t < now + 20).forEach((t) => ear.arm(t, options.wholeWord ?? false));
    now += 20;
    ear.push(Float32Array.from({ length: BLOCK }, (_, i) => {
      const t = ((at + i) * 1000) / RATE;
      const said = words.some(([from, length]) => t >= from && t < from + length);
      return room(at + i) + (said ? 0.3 * Math.sin((2 * Math.PI * 300 * (at + i)) / RATE) + 0.1 * Math.sin((2 * Math.PI * 2100 * (at + i)) / RATE) : 0);
    }), now);
  }
  return log;
}

const sure: Opinion = { status: 'ok', sureness: 0.95 };
const unsure: Opinion = { status: 'mistake', sureness: 0.5 };

describe('LiveEar', () => {
  test('notices the voice almost at once and answers while the word is still being said', () => {
    const [voice, verdict, ...rest] = listen([[600, 700]], () => sure);
    expect(voice?.what).toBe('voice');
    expect(voice!.at - 600).toBeLessThanOrEqual(140);
    expect(Math.abs(voice!.start! - 600)).toBeLessThan(25);
    expect(verdict?.what).toBe('verdict');
    expect(verdict!.at - 600).toBeGreaterThanOrEqual(EAR.settleMs);
    expect(verdict!.at - 600).toBeLessThan(EAR.settleMs + 60);
    expect(rest).toEqual([]);
  });

  test('takes a little longer when it is not sure', () => {
    const verdict = listen([[600, 900]], () => unsure).find((e) => e.what === 'verdict');
    expect(verdict!.at - 600).toBeGreaterThanOrEqual(EAR.latestMs);
    expect(verdict!.at - 600).toBeLessThan(EAR.latestMs + 60);
  });

  test('does not settle while the answer keeps changing', () => {
    let n = 0;
    const verdict = listen([[600, 900]], () => ((n += 1) % 2 ? sure : { status: 'mistake', sureness: 0.05 })).find((e) => e.what === 'verdict');
    expect(verdict!.at - 600).toBeGreaterThanOrEqual(EAR.latestMs);
  });

  test('answers as soon as a very short word is over', () => {
    const verdict = listen([[600, 200]], () => unsure).find((e) => e.what === 'verdict');
    expect(verdict!.at - 800).toBeGreaterThanOrEqual(EAR.quietMs);
    expect(verdict!.at - 800).toBeLessThan(EAR.quietMs + 60);
  });

  test('waits for the end of the word when the sound to judge is there', () => {
    const verdict = listen([[600, 700]], () => sure, { wholeWord: true }).find((e) => e.what === 'verdict');
    expect(verdict!.at).toBeGreaterThanOrEqual(1300 + EAR.wholeQuietMs);
    expect(verdict!.at).toBeLessThan(1300 + EAR.wholeQuietMs + 60);
  });

  test('does not take the closure of a T for the end of the word: "ra-to" said slowly is one word', () => {
    const heard: number[] = [];
    const slowly = [[600, 260], [1010, 260]] as const; // 150 ms of silence in between
    const log = listen(slowly, ({ span }) => (heard.push(span.end - span.start), sure), { wholeWord: true });
    expect(log.map((e) => e.what)).toEqual(['voice', 'verdict']);
    expect(log[1]!.at).toBeGreaterThanOrEqual(1270 + EAR.wholeQuietMs);
    expect(heard.at(-1), 'rows from the first syllable to the last').toBeGreaterThan(60);
  });

  test('ignores what was said before it was asked to listen, and listens again when asked again', () => {
    const log = listen([[300, 300], [1200, 400], [2400, 400]], () => sure, { arm: [900, 2000], until: 3200 });
    expect(log.map((e) => e.what)).toEqual(['voice', 'verdict', 'voice', 'verdict']);
    expect(Math.abs(log[0]!.start! - 1200)).toBeLessThan(25);
    expect(Math.abs(log[2]!.start! - 2400)).toBeLessThan(25);
  });

  test('hears a word that starts the moment it begins to listen', () => {
    const log = listen([[0, 500], [900, 500]], () => sure, { arm: [890] });
    expect(log[0]?.what).toBe('voice');
    expect(Math.abs(log[0]!.start! - 900)).toBeLessThan(25);
  });

  test('stays quiet in a quiet room and once told to stop', () => {
    expect(listen([], () => sure)).toEqual([]);
    expect(listen([[600, 500]], () => sure, { arm: [] })).toEqual([]);
  });
});
