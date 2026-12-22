import type { CSSProperties, ReactNode } from 'react';
import { RECAP_FLASHES, SHOTS, shotAt, type Shot, type ShotId } from '../timeline';
import { COPY, type Lang } from './copy';
import { easeInCubic, easeOutCubic, hash01, progress } from './motion';
import { Device, End, Logo } from './scenes/closing';
import { GLITCH_S, glitchFrame, Hear, Say, Title } from './scenes/cold';
import { Cards, Dare, Friend, Message } from './scenes/growth';
import { Ear, Lips, Practice, Proof, Record as RecordShot, Spanish, Verdict } from './scenes/montage';
import type { ShotProps } from './scenes/shot';
import type { Session } from './session';

interface VideoProps {
  /** Seconds since the start of the video. */
  readonly t: number;
  readonly lang: Lang;
  readonly session: Session;
}

type PlainShot = Exclude<ShotId, 'recap'>;

const VIEW: Readonly<Record<PlainShot, (props: ShotProps) => ReactNode>> = {
  say: Say,
  hear: Hear,
  title: Title,
  lips: Lips,
  ear: Ear,
  record: RecordShot,
  verdict: Verdict,
  proof: Proof,
  spanish: Spanish,
  practice: Practice,
  cards: Cards,
  dare: Dare,
  message: Message,
  friend: Friend,
  device: Device,
  logo: Logo,
  end: End,
};

/** Shots that arrive on a whip pan. The cold open, the title, the strobe and the end cut hard, on the beat. */
const WHIPPED: ReadonlySet<ShotId> = new Set<ShotId>(['lips', 'ear', 'record', 'verdict', 'proof', 'spanish', 'practice', 'cards', 'dare', 'message', 'friend', 'device']);
const WHIP = { in: 0.13, out: 0.08, blurIn: 70, blurOut: 46, travelIn: 220, travelOut: 150 } as const;

/** The strobe before the logo: the video in ten frames, each held at a moment of its shot (seconds). */
const RECAP: ReadonlyArray<readonly [PlainShot, number]> = [
  ['lips', 1.5],
  ['ear', 1.2],
  ['verdict', 1.75],
  ['proof', 1.0],
  ['spanish', 1.1],
  ['practice', 2.5],
  ['cards', 1.7],
  ['spanish', 2.6],
  ['friend', 1.9],
  ['hear', 1.5],
];
const RECAP_SLOWDOWN = 0.3;
/** Halftone shots keep their dot screen still (see pushIn in shot.ts), so the strobe does not zoom them. */
const HALFTONE: ReadonlySet<PlainShot> = new Set<PlainShot>(['say', 'hear', 'lips']);
const FADE_IN_S = 0.2;

interface Look {
  readonly style: CSSProperties;
  /** Horizontal blur of the whip filter, and the red/cyan offset of the split filter (pixels). */
  readonly blur: number;
  readonly split: number;
}

const STILL: Look = { style: {}, blur: 0, split: 0 };

function whipLook(shot: Shot, local: number): Look {
  const index = SHOTS.indexOf(shot);
  const next = SHOTS[index + 1];
  const length = shot.end - shot.start;
  if (WHIPPED.has(shot.id) && local < WHIP.in) {
    const k = 1 - easeOutCubic(progress(local, 0, WHIP.in));
    const dir = index % 2 === 0 ? -1 : 1;
    return { blur: WHIP.blurIn * k, split: 0, style: { filter: 'url(#whip)', transform: `translateX(${dir * WHIP.travelIn * k}px) scale(${1 + 0.24 * k})` } };
  }
  if (next && WHIPPED.has(next.id) && local > length - WHIP.out) {
    const k = easeInCubic(progress(local, length - WHIP.out, WHIP.out));
    const dir = index % 2 === 0 ? 1 : -1;
    return { blur: WHIP.blurOut * k, split: 0, style: { filter: 'url(#whip)', transform: `translateX(${dir * WHIP.travelOut * k}px) scale(${1 + 0.17 * k})` } };
  }
  return STILL;
}

function frameAt(shot: Shot, local: number): { readonly id: PlainShot; readonly t: number; readonly look: Look } {
  if (shot.id !== 'recap') {
    const glitch = shot.id === 'hear' && local < GLITCH_S;
    const look = glitch ? { style: { filter: 'url(#split)' }, blur: 0, split: (hash01(glitchFrame(local) * 3) - 0.5) * 56 } : whipLook(shot, local);
    const fade = shot.id === 'say' ? { opacity: progress(local, 0, FADE_IN_S) } : {};
    return { id: shot.id, t: local, look: { ...look, style: { ...look.style, ...fade } } };
  }
  const flash = RECAP_FLASHES.reduce((last, at, i) => (local >= at ? i : last), 0);
  const [id, hold] = RECAP[flash] ?? RECAP[0]!;
  const start = RECAP_FLASHES[flash] ?? 0;
  const length = (RECAP_FLASHES[flash + 1] ?? shot.end - shot.start) - start;
  const since = local - start;
  const punch = HALFTONE.has(id) ? 1 : 1.12 - 0.12 * easeOutCubic(progress(since, 0, length));
  const split = 22 * (1 - progress(since, 0, 0.1));
  return { id, t: hold + since * RECAP_SLOWDOWN, look: { blur: 0, split, style: { transform: `scale(${punch})`, filter: split > 0 ? 'url(#split)' : undefined } } };
}

/** The two filters of the cut: a horizontal motion blur for whip pans and a red/cyan split for glitches. */
function CutFilters({ blur, split }: { readonly blur: number; readonly split: number }) {
  return (
    <svg className="cut-filters" width="0" height="0" aria-hidden="true">
      <defs>
        <filter id="whip" x="-20%" y="0" width="140%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={`${blur.toFixed(2)} 0`} edgeMode="duplicate" />
        </filter>
        <filter id="split" x="-5%" y="0" width="110%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feOffset in="red" dx={split.toFixed(2)} result="redShifted" />
          <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cyan" />
          <feOffset in="cyan" dx={(-split).toFixed(2)} result="cyanShifted" />
          <feBlend in="redShifted" in2="cyanShifted" mode="screen" />
        </filter>
      </defs>
    </svg>
  );
}

/** One frame of the launch video: the shot on screen at `t`, at its own clock, with the cut's transition on top. */
export function Video({ t, lang, session }: VideoProps) {
  const { shot, local } = shotAt(t);
  const frame = frameAt(shot, local);
  const View = VIEW[frame.id];
  return (
    <main className="video" data-shot={shot.id}>
      <CutFilters blur={frame.look.blur} split={frame.look.split} />
      <div className="cut" style={frame.look.style}>
        <View key={frame.id} t={frame.t} copy={COPY[lang]} lang={lang} session={session} />
      </div>
    </main>
  );
}
