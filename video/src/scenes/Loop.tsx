import { ui, type Copy, type Lang } from '../copy';
import { easeOutBack, enter, lerp, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { ClipViewer, FriendResult } from '../phone/screens';
import type { Session } from '../session';
import { Stack } from './kit';

/**
 * The share clip, cut down: the title mark, the first word's verdict, the score.
 * Each segment maps scene time (s) to clip time (ms).
 */
const CLIP_CUTS = [
  { from: 0.0, to: 1.0, clipFrom: 200, clipTo: 1450 },
  { from: 1.0, to: 2.2, clipFrom: 1700, clipTo: 3700 },
  { from: 2.2, to: 3.0, clipFrom: 8800, clipTo: 10300 },
] as const;

function clipMs(t: number): number {
  const cut = CLIP_CUTS.find((c) => t < c.to) ?? CLIP_CUTS[CLIP_CUTS.length - 1];
  if (!cut) return 0;
  return lerp(cut.clipFrom, cut.clipTo, progress(t, cut.from, cut.to - cut.from));
}

interface LoopProps {
  readonly t: number;
  readonly copy: Copy;
  readonly lang: Lang;
  readonly session: Session;
}

/** The growth loop: a share clip for the feed, a challenge link for a friend, and the friend's rematch score. */
export function Loop({ t, copy, lang, session }: LoopProps) {
  const arrive = enter(t, 0, 0.6);
  const bubble = easeOutBack(progress(t, 3.15, 0.45));
  const friend = enter(t, 3.7, 0.7);
  return (
    <div className="scene scene--paper">
      <Stack t={t} at={[0.2, 3.0]} lines={copy.loopTitle} className="captions captions--narrow" />
      <Phone x={1010} y={540 + (1 - arrive) * 90} scale={0.9} style={{ opacity: arrive }}>
        <ClipViewer session={session} ms={clipMs(t)} />
      </Phone>
      <Phone x={1660 + (1 - friend) * 260} y={540} scale={0.9} tone="paper" style={{ opacity: friend }}>
        <FriendResult session={session} name={copy.challengeFrom} count={progress(t, 4.1, 1.0)} />
      </Phone>
      <div
        className="bubble"
        style={{ left: 975, top: 640, opacity: Math.min(1, bubble), transform: `scale(${0.6 + 0.4 * bubble})`, transformOrigin: '0% 100%' }}
      >
        <p className="bubble__from">{copy.challengeFrom}</p>
        <p className="bubble__text">{copy.challengeText}</p>
        <div className="bubble__link">
          <b>{ui(lang, 'final.shareTitle')}</b>
          <span>{ui(lang, 'intro.challenge', { name: copy.challengeFrom })}</span>
        </div>
      </div>
    </div>
  );
}
