import type { CSSProperties } from 'react';
import { ShareClip } from '../canvases';
import { ui } from '../copy';
import { easeInOutCubic, easeOutBack, easeOutCubic, enter, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { FriendResult } from '../phone/screens';
import { CapHead, TapRing } from './kit';
import type { ShotProps } from './shot';

interface Tile {
  /** Where in the share clip the tile starts (ms) and how fast it plays. */
  readonly from: number;
  readonly speed: number;
  /** Centre in frame pixels, width in pixels, tilt in degrees. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly tilt: number;
  readonly front?: boolean;
}

/** Three moments of the same clip: the caught word, the score card, the clean word. */
const TILES: readonly Tile[] = [
  { from: 1500, speed: 800, x: 1180, y: 650, width: 310, tilt: -6 },
  { from: 8700, speed: 1000, x: 1490, y: 560, width: 410, tilt: 2, front: true },
  { from: 6300, speed: 800, x: 1800, y: 690, width: 310, tilt: 7 },
];

/** "Made for your stories": the app's own 9:16 clip, drawn by the app's renderer. */
export function Share({ t, copy, session }: ShotProps) {
  return (
    <div className="scene scene--orange">
      <CapHead t={t} lines={copy.share.head} fine={copy.share.fine} fineAt="below" />
      <div className="tiles">
        {TILES.map((tile, i) => {
          const p = enter(t, 0.04 + i * 0.09, 0.7);
          const drift = t * (tile.front ? 8 : 18);
          const style: CSSProperties = {
            left: tile.x - tile.width / 2,
            top: tile.y,
            width: tile.width,
            zIndex: tile.front ? 2 : 1,
            transform: `translateY(calc(-50% + ${(1 - p) * 520 - drift}px)) rotate(${tile.tilt * (0.4 + 0.6 * p)}deg)`,
          };
          return (
            <div key={tile.from} className="tile" style={style}>
              <ShareClip content={session.clip} scenes={session.clipScenes} ms={tile.from + t * tile.speed} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TYPE = { from: 0.22, to: 0.9 } as const;
const TAP_AT = 1.15;

/** "Dare a friend": the app's own challenge card in macro, a name typed in and the button pressed. */
export function Dare({ t, copy, lang }: ShotProps) {
  const name = copy.challengeFrom;
  const typed = name.slice(0, Math.round(name.length * progress(t, TYPE.from, TYPE.to - TYPE.from)));
  const caret = t < TAP_AT && (t < TYPE.to || Math.floor(t * 4) % 2 === 0);
  const pressed = t >= TAP_AT && t < TAP_AT + 0.16;
  const sent = t >= TAP_AT + 0.22;
  const push = easeInOutCubic(progress(t, 0, 2));
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.dare.head} fine={copy.dare.fine} fineAt="below" />
      <div className="dare" style={{ transform: `translate(-50%, -50%) scale(${2.15 + 0.2 * push}) rotate(${-4 + 1.5 * push}deg)` }}>
        <section className="challenge">
          <h2 className="challenge__title">{ui(lang, 'final.challenge')}</h2>
          <div className="field">
            <span className="field__label">{ui(lang, 'final.name')}</span>
            <span className="field__input dare__input" style={{ borderColor: sent ? undefined : 'var(--orange)' }}>
              {typed}
              {caret ? <i className="dare__caret" /> : null}
            </span>
          </div>
          <div className="dare__action">
            <span className="btn btn--ghost" style={pressed ? { transform: 'scale(0.96)', background: 'rgba(28, 22, 18, 0.1)' } : undefined}>
              {ui(lang, 'final.send')}
            </span>
            <TapRing x={147} y={26} p={progress(t, TAP_AT, 0.45)} size={70} />
          </div>
          <p className="challenge__status">{sent ? ui(lang, 'final.copied') : ''}</p>
        </section>
      </div>
    </div>
  );
}

/** The link lands: the message a friend gets, word for word what the app shares. */
export function Message({ t, copy, lang, session }: ShotProps) {
  const name = copy.challengeFrom;
  const pop = easeOutBack(progress(t, 0.04, 0.42));
  const link = enter(t, 0.3, 0.4);
  return (
    <div className="scene scene--night">
      <div className="bubble bubble--macro" style={{ opacity: Math.min(1, pop * 2.5), transform: `scale(${(0.72 + 0.28 * pop) * (2 + 0.06 * (t / 2))})` }}>
        <p className="bubble__from">{name}</p>
        <p className="bubble__text">{ui(lang, 'final.shareText', { score: session.summary.score })}</p>
        <div className="bubble__link" style={{ opacity: link, transform: `translateY(${(1 - link) * 14}px)` }}>
          <b>{ui(lang, 'final.shareTitle')}</b>
          <span>{ui(lang, 'intro.challenge', { name })}</span>
          <TapRing x={190} y={38} p={progress(t, 1.3, 0.5)} size={76} />
        </div>
      </div>
    </div>
  );
}

/** "They answer back": the friend's result, their score against the sender's. */
export function Friend({ t, copy, session }: ShotProps) {
  const count = easeOutCubic(progress(t, 0.3, 1.0));
  return (
    <div className="scene scene--orange">
      <CapHead t={t} lines={copy.rematch.head} fine={copy.rematch.fine} fineAt="below" />
      <Phone x={1360} y={548} scale={1.15 + 0.05 * (t / 3)} tone="paper">
        <FriendResult session={session} name={copy.challengeFrom} count={count} />
      </Phone>
    </div>
  );
}
