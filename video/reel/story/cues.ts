/**
 * Every moment of the reel, in seconds. The picture, the captions and the sound all read them from here, so a joke can be
 * moved in one place. Cuts lie on the beat: 120 beats a minute, half a second each.
 */
export const FPS = 30;
export const DURATION = 22.5;
export const BEAT = 0.5;

/** "I think" comes out as "I sink", and a washbasin lands on the cat. */
export const SINK = { from: 0, say: 0.5, slip: 0.75, whistle: 1.1, notice: 1.2, hit: 2.0, stare: 2.4, brag: 2.5, drips: [2.95, 3.35] } as const;
/** "It is so wet" comes out as "vet": every cat knows that word. The cone lands on his neck. */
export const VET = { from: 3.5, say: 3.7, slip: 4.25, panic: 4.45, hit: 5.25, stare: 5.65, what: 6.2, drips: [6.7] } as const;
/** "A white veil" comes out as "whale". Silence, a shadow, a tiny umbrella. */
export const WHALE = { from: 7.0, say: 7.2, slip: 7.65, shadow: 8.1, lookUp: 8.5, umbrella: 9.15, hit: 10.0, grin: 10.6, spout: 10.9, flag: 11.35 } as const;
/** The cat shows how: the tip of the tongue between the teeth. Then the same voice says it right. */
export const LESSON = { from: 12.5, show: 12.85, hiss: [12.95, 13.7], say: 13.95, gold: 14.1 } as const;
/** Said right, he flies, and takes the coin of the sound on the way. */
export const FLIGHT = { from: 15.0, leap: 15.25, top: 16.2, coin: 16.5, land: 17.35 } as const;
/** The real game on a phone. */
export const PHONE = { from: 17.5, tap: 18.0 } as const;
/** The invitation, and the next thing already falls: the reel starts over. */
export const END = { from: 20.0, title: 20.15, link: 20.6, whistle: 21.45, notice: 21.6 } as const;
