# Oki Run: the accent check becomes a game

## Why
Feedback from the person who judges the assignment: too talkative, not interactive. The learner agreed on the fix: instant
reactions, animation and game mechanics *while* the word is being said, so that it feels like a challenge, not a test.
Lighter look, the Oki mascot as the hero, and no copy of okilang.app (another candidate already submitted one).

Done means: open the link, tap one button, say nine words in under a minute, laugh at least once, know which sound to fix,
want to send the result. Nothing to press between the words.

## The idea: your accent is the obstacle
The Oki cat runs. Ahead stands the thing you would say with an accent: for WEST it is a vest. Say "west" and the cat flies
over it, say "vest" and he is in the vest. He keeps what he crashed into (a cowboy hat, a steak on a black eye, a can on
the ear), and the battered cat is the picture people send.

The learner's face is the sun of this world: it rises when the camera starts, and the voice makes its rays. Above every
obstacle glows the sound to say: the cat jumps for the light, and a clean word lets him catch it.

## Reactions, in the order they happen
| When | What |
|---|---|
| always | the cat's mouth, blink and head tilt repeat the learner's |
| lips take the right shape (W, V) | the cat crouches and charges |
| voice starts, +0.15 s | leap, the world slows down, rays, letters light up one by one |
| +0.3–0.5 s, still speaking | verdict: catches the light / clips / crashes; the word turns into what was heard |
| after a crash | three-word tip and the same obstacle again, at once |

## Approaches considered
1. **Runner with a live verdict (chosen).** Needs a listener that answers mid-word; measured: 300 ms are enough.
2. Keep record → verdict and decorate it with the mascot. Cheap, but still a test, and that is what the other entry is.
3. Loudness games (Scream Go Hero). Funny, but teaches nothing about the accent.

What was taken from where: voice as the jump and people filming themselves from
[Scream Go Hero](https://knowyourmeme.com/memes/subcultures/scream-go-hero), the mouth as a controller from
[PacCam](https://eieio.games/blog/paccam), anticipation, squash and a short stop at the crash from
[writing on game feel](https://hackread.com/the-juice-factor-designing-game-feel/).

## Rules
Nine English words, three per sound, traps on both sides (WEST/VEST, then VEST/WEST). The first obstacle waits and
is the tutorial; then the approach shortens from 4.2 to 3 s. A crash gives one second try, the word scores the mean of
the two. Silence uses up a try. A word the ear could not understand does not: it is asked again, three times at most, and
then left out of the score. The score climbs to 100, same scale as the challenge links that are already out there
(format v1).

## Look
Early morning in the foothills of Almaty: cream to apricot sky, lilac mountains, yurts, tulips, plum ink instead of black.
The hero is the official mascot from okilang.app and nobody else: his own pictures, cut into head, body, arms, legs and
tail (`scripts/cut-cat.mjs`), so that he can run and still look like himself. A cat of our own was tried and rejected. The
world and the obstacles are painted by code (`art/`) in the same soft manner. Unbounded and Onest stay.

## The way in and out
- The first screen plays the game by itself; one button starts it. Challenge, courses and progress stay where they were.
- The browser asks for the camera right after that tap. A screen of our own comes first only if nothing was tapped (a
  shared link that opens straight in the run), or after a refusal, and it is dressed as the same world before sunrise.
- The report is the picture first (the cat in everything he crashed into), then the words with "me" and "how it should be".
- A call, a lock screen or another app in the middle: the run waits and goes on from the same word.

## How it is built
- `src/voice/liveMel.ts`, `liveEar.ts`: the same spectrogram and network as before, fed block by block.
- `src/run/runState.ts`: a pure reducer; the stage only plays what it says.
- Cat, obstacles and outfits are pictures in layers, the same files on the stage and on the canvas of the card.
- Motion is Web Animations on transforms only: face tracking blocks the main thread for a part of every frame.
- Sounds are synthesised and play only after the verdict, so the microphone never hears them.

## Not in this step
Spanish obstacles, practice as a run, a share video with the learner's voice. The old flow stays for these until the
example is approved.
