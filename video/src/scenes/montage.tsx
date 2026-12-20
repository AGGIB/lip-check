import { HalftoneFace, mouthReadout } from '../canvases';
import { ui } from '../copy';
import { easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo, enter, lerp, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { WordStage, type StageState } from '../phone/screens';
import { Brackets, CapHead } from './kit';
import { cleanWord, FRAME, LOOKS, mistakeWord, pushIn, type ShotProps } from './shot';

const TIER_KEY = { native: 'final.tier.native', close: 'final.tier.close', accent: 'final.tier.accent', strong: 'final.tier.strong' } as const;

/** The phone in the product shots: right of centre, the heading keeps the left. */
const PHONE_AT = { x: 1360, y: 548, scale: 1.15 } as const;
/** The verdict sheet with the correction made: the state every later product shot starts from. */
const JUDGED: StageState = { footageAt: 1.3, recording: false, recordingFor: 0, tap: null, sheet: 1, strike: 1, fix: 1 };

/** Where in the clip the "reads your lips" shot starts (seconds). */
const READS_FROM = 0.3;

/** "Reads your lips": the whole face as dots, and the 478 tracked points landing on it. */
export function Reads({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const found = easeOutCubic(progress(t, 0.15, 1.1));
  const seconds = READS_FROM + t * 0.25;
  return (
    <div className="scene scene--orange">
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={seconds} width={FRAME.w} height={FRAME.h} zoom={pushIn(footage, 6.3, READS_FROM, seconds, 0.004)} mouthX={0.66} mouthY={0.58} look={LOOKS.poster} cell={14} mesh={found} contour={enter(t, 1.0, 0.3)} />
      </div>
      <div className="wash wash--orange" />
      <CapHead t={t} lines={copy.reads.head} fine={copy.reads.fine} fineAt="below" />
      <dl className="stat" style={{ opacity: enter(t, 0.2, 0.3) }}>
        <div>
          <dt>{Math.round(478 * found)}</dt>
          <dd>{copy.points}</dd>
        </div>
        <div>
          <dt>30</dt>
          <dd>{copy.perSecond}</dd>
        </div>
      </dl>
    </div>
  );
}

/** The macro shot's framing: the mouth right of centre, clear of the heading and the readout. */
const MACRO = { zoom: 2.2, x: 0.66, y: 0.55, from: 1.14 } as const;

/** "Frame by frame": the lips in slow motion through the sound, with real measurements of the tracked mouth. */
export function Macro({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const seconds = MACRO.from + t * 0.11;
  const zoom = pushIn(footage, MACRO.zoom, MACRO.from, seconds, 0.012);
  const mouth = FRAME.w / zoom;
  const readout = mouthReadout(footage, seconds);
  return (
    <div className="scene scene--night">
      <div className="bleed">
        <HalftoneFace footage={footage} seconds={seconds} width={FRAME.w} height={FRAME.h} zoom={zoom} mouthX={MACRO.x} mouthY={MACRO.y} look={LOOKS.ember} cell={20} contour={1} />
      </div>
      <div className="wash wash--night wash--top" />
      <Brackets x={FRAME.w * MACRO.x - mouth * 0.6} y={FRAME.h * MACRO.y - mouth * 0.31} w={mouth * 1.2} h={mouth * 0.62} lock={enter(t, 0.1, 0.5)} />
      <CapHead t={t} lines={copy.macro.head} fine={copy.macro.fine} tone="light" fineAt="across" />
      <dl className="readout" style={{ opacity: enter(t, 0.25, 0.3) }}>
        <div>
          <dt>{copy.frame}</dt>
          <dd>{String(Math.floor(seconds * footage.fps)).padStart(3, '0')}</dd>
        </div>
        <div>
          <dt>{copy.width}</dt>
          <dd>{(readout?.width ?? 1).toFixed(2)}</dd>
        </div>
        <div>
          <dt>{copy.opening}</dt>
          <dd>{(readout?.opening ?? 0).toFixed(2)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** "Say one word": the app as it is, recording WELL. */
export function Record({ t, copy, session }: ShotProps) {
  const word = mistakeWord(session);
  const tapAt = 0.3;
  const state: StageState = {
    footageAt: lerp(0.8, 1.32, progress(t, tapAt, 1.7 - tapAt)),
    recording: t >= tapAt + 0.08,
    recordingFor: Math.max(0, t - tapAt - 0.08),
    tap: t >= tapAt && t < tapAt + 0.45 ? progress(t, tapAt, 0.45) : null,
    sheet: 0,
    strike: 0,
    fix: 0,
  };
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.record.head} fine={copy.record.fine} fineAt="below" />
      <Phone {...PHONE_AT} scale={PHONE_AT.scale * (1 + 0.03 * (t / 2))}>
        <WordStage word={word} state={state} />
      </Phone>
    </div>
  );
}

/** "Catches the accent": the sheet comes up and the camera pushes in on the teacher's correction. */
export function Verdict({ t, copy, session }: ShotProps) {
  const word = mistakeWord(session);
  const push = easeInOutCubic(progress(t, 0.35, 1.5));
  const state: StageState = {
    ...JUDGED,
    sheet: easeOutExpo(progress(t, 0, 0.5)),
    strike: easeOutCubic(progress(t, 0.55, 0.32)),
    fix: easeOutBack(progress(t, 0.85, 0.4)),
  };
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.verdict.head} fine={copy.verdict.fine} fineAt="below" />
      <Phone {...PHONE_AT} scale={lerp(PHONE_AT.scale, 1.95, push)} origin="50% 50%">
        <WordStage word={word} state={state} />
      </Phone>
    </div>
  );
}

/** The proof shot pushes in on the two evidence tiles of the verdict sheet; the phone moves right to clear the heading. */
const PROOF = { x: 1430, scale: 2.7, origin: '50% 55.2%' } as const;

/** "Shows the proof": tight on the evidence, the learner's lips beside the shape the sound needs. */
export function Proof({ t, copy, session }: ShotProps) {
  const word = mistakeWord(session);
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.proof.head} fine={copy.proof.fine} fineAt="below" />
      <Phone {...PHONE_AT} x={PROOF.x} scale={PROOF.scale + 0.12 * (t / 2)} origin={PROOF.origin}>
        <WordStage word={word} state={JUDGED} />
      </Phone>
    </div>
  );
}

/** "And what you nail": a clean V gets its green mark. */
export function Clean({ t, copy, session }: ShotProps) {
  const word = cleanWord(session);
  const state: StageState = { ...JUDGED, footageAt: 1.36, sheet: easeOutExpo(progress(t, 0, 0.4)) };
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.clean.head} fine={copy.clean.fine} fineAt="below" />
      <Phone {...PHONE_AT} scale={1.7 + 0.08 * (t / 1.5)} origin="50% 58%">
        <WordStage word={word} state={state} />
      </Phone>
    </div>
  );
}

/** "One accent score": the number counts up, with the judged words that made it. */
export function Score({ t, copy, lang, session }: ShotProps) {
  const count = easeOutCubic(progress(t, 0.12, 0.9));
  const judged = session.words.filter((w) => w.result.status !== 'unclear');
  return (
    <div className="scene scene--night">
      <CapHead t={t} lines={copy.score.head} fine={copy.score.fine} tone="light" fineAt="below" />
      <div className="bigscore">
        <p className="bigscore__number" style={{ transform: `scale(${1.12 - 0.12 * count})` }}>
          {Math.round(session.summary.score * count)}
        </p>
        <p className="bigscore__tier" style={{ opacity: enter(t, 1.0, 0.3) }}>
          {ui(lang, TIER_KEY[session.summary.tier])}
        </p>
      </div>
      <ol className="chips">
        {judged.map((w, i) => {
          const p = enter(t, 0.5 + i * 0.18, 0.45);
          return (
            <li key={w.drill.id} className={`chip2 chip2--${w.verdict.tone}`} style={{ opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
              <span className="chip2__word">
                <b>{w.drill.word.slice(0, w.drill.soundLetters)}</b>
                {w.drill.word.slice(w.drill.soundLetters)}
              </span>
              <span className="chip2__row">{w.row}</span>
              <span className="chip2__score">{w.result.score}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
