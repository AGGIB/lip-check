import type { CSSProperties, ReactNode } from 'react';
import { ShareClip } from '../canvases';
import { ui } from '../copy';
import { easeInOutCubic, easeOutBack, enter, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { FriendResult } from '../phone/screens';
import { Card } from '../prints';
import { CapHead, TapRing } from './kit';
import type { ShotProps } from './shot';

interface TileProps {
  readonly t: number;
  /** Order of arrival. */
  readonly index: number;
  /** Centre in frame pixels, width in pixels, tilt in degrees. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly tilt: number;
  readonly front?: boolean;
  readonly children: ReactNode;
}

function Tile({ t, index, x, y, width, tilt, front = false, children }: TileProps) {
  const p = enter(t, 0.04 + index * 0.1, 0.7);
  const drift = t * (front ? 8 : 18);
  const style: CSSProperties = {
    left: x - width / 2,
    top: y,
    width,
    zIndex: front ? 2 : 1,
    transform: `translateY(calc(-50% + ${(1 - p) * 620 - drift}px)) rotate(${tilt * (0.4 + 0.6 * p)}deg)`,
  };
  return (
    <div className="tile" style={style}>
      {children}
    </div>
  );
}

/** Where in the share clip the tile starts (ms): VELL, corrected. */
const CLIP_FROM = 2700;

/** "Who is your accent": the English card, the Spanish one and the story clip, all drawn by the app's renderers. */
export function Cards({ t, copy, session }: ShotProps) {
  return (
    <div className="scene scene--night">
      <CapHead t={t} lines={copy.cards.head} fine={copy.cards.fine} tone="light" fineAt="below" />
      <div className="tiles">
        <Tile t={t} index={1} x={1010} y={650} width={420} tilt={-8}>
          <Card card={session.spanish.card} reveal={progress(t, 0.3, 0.9)} />
        </Tile>
        <Tile t={t} index={2} x={1704} y={636} width={318} tilt={7}>
          <ShareClip content={session.clip} scenes={session.clipScenes} ms={CLIP_FROM + t * 420} />
        </Tile>
        <Tile t={t} index={0} x={1366} y={540} width={572} tilt={2} front>
          <Card card={session.learner.card} reveal={progress(t, 0.1, 1)} />
        </Tile>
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
    <div className="scene scene--orange">
      <CapHead t={t} lines={copy.dare.head} fine={copy.dare.fine} fineAt="below" />
      <div className="dare" style={{ transform: `translate(-50%, -50%) scale(${2.05 + 0.16 * push}) rotate(${-4 + 1.5 * push}deg)` }}>
        <section className="challenge">
          <h2 className="challenge__title">{ui(lang, 'final.challenge')}</h2>
          <p className="challenge__body">{ui(lang, 'final.challengeBody')}</p>
          <div className="field">
            <span className="field__label">{ui(lang, 'final.name')}</span>
            <span className="field__input dare__input" style={{ borderColor: sent ? undefined : 'var(--orange)' }}>
              {typed}
              {caret ? <i className="dare__caret" /> : null}
            </span>
          </div>
          <div className="dare__action">
            <span className="btn btn--ink" style={pressed ? { transform: 'scale(0.96)', background: '#3d3026' } : undefined}>
              {ui(lang, 'final.copy')}
            </span>
            <TapRing x={147} y={28} p={progress(t, TAP_AT, 0.45)} size={70} />
          </div>
          <p className="challenge__status" style={{ visibility: sent ? 'visible' : 'hidden' }}>
            {ui(lang, 'final.copied')}
          </p>
        </section>
      </div>
    </div>
  );
}

/** The link lands: the message a friend gets, word for word what the app shares. */
export function Message({ t, copy, lang, session }: ShotProps) {
  const name = copy.challengeFrom;
  const { score, headline } = session.learner.card;
  const pop = easeOutBack(progress(t, 0.04, 0.42));
  const link = enter(t, 0.26, 0.35);
  return (
    <div className="scene scene--night">
      <div className="bubble bubble--macro" style={{ opacity: Math.min(1, pop * 2.5), transform: `scale(${(0.72 + 0.28 * pop) * (1.9 + 0.06 * (t / 1.5))})` }}>
        <p className="bubble__from">{name}</p>
        <p className="bubble__text">{ui(lang, 'final.shareText', { score, persona: headline })}</p>
        <div className="bubble__link" style={{ opacity: link, transform: `translateY(${(1 - link) * 14}px)` }}>
          <b>{ui(lang, 'clip.brand')}</b>
          <span>{ui(lang, 'intro.challenge', { name })}</span>
          <TapRing x={190} y={38} p={progress(t, 0.95, 0.45)} size={76} />
        </div>
      </div>
    </div>
  );
}

/** "They answer back": the friend's report, their score against the sender's. */
export function Friend({ t, copy, session }: ShotProps) {
  return (
    <div className="scene scene--orange">
      <CapHead t={t} lines={copy.rematch.head} fine={copy.rematch.fine} fineAt="below" />
      <Phone x={1360} y={544} scale={1.12 + 0.03 * (t / 2.5)} tone="paper">
        <FriendResult session={session} name={copy.challengeFrom} reveal={progress(t, 0.2, 1.1)} />
      </Phone>
    </div>
  );
}
