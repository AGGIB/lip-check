/**
 * How the card comes in: `reveal` runs from 0 to 1. Every way below ends at exactly 1, where the part is in the place it
 * has in the finished picture, and none of them ever goes past it.
 */
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const easeOut = (x: number): number => 1 - (1 - clamp01(x)) ** 3;

/** The cat falls, and settles after one small hop. */
export function fallen(reveal: number): number {
  const p = clamp01(reveal * 1.5);
  if (p < 0.62) return (p / 0.62) ** 2;
  if (p === 1) return 1;
  const hop = (p - 0.62) / 0.38;
  return 1 - 0.09 * Math.sin(Math.PI * hop) * (1 - hop * 0.4);
}

/** The cat of a clean run flies in from the left. */
export const flown = (reveal: number): number => easeOut(reveal * 1.2);

/** Obstacle number `i` slides in from the right. */
export const arrived = (reveal: number, i: number): number => easeOut(reveal * 1.6 - 0.12 * i - 0.1);

/** Ray number `i` of the sun grows. */
export const grown = (reveal: number, i: number, rays: number): number => easeOut(reveal * 1.4 - (i / rays) * 0.4);

/** The number in the sun counts up. */
export const counted = (reveal: number): number => easeOut(reveal * 1.2);

/** Light number `i`, a sound the learner has caught, is there or not. */
export const isLit = (reveal: number, i: number): boolean => reveal > 0.35 + i * 0.15;
