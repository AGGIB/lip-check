import { CorrectionWord } from '../../../src/components/CorrectionWord';
import { SPEECH_OF } from '../../../src/render/speaking';
import { HalftoneFace } from '../canvases';
import { ui } from '../copy';
import { easeInOutCubic, easeOutBack, easeOutCubic, easeOutExpo, enter, lerp, progress } from '../motion';
import { Phone } from '../phone/Phone';
import { WordStage, type StageState } from '../phone/screens';
import { Card, SpeakingPrint, Spectrum, TrackedPrint } from '../prints';
import { CapHead, Halo, shake } from './kit';
import { COLORS, FRAME, heardSoFar, LOOKS, mistakeWord, pushIn, type ShotProps } from './shot';
import type { CSSProperties } from 'react';

/** The phone in the product shots: right of centre, the heading keeps the left. */
const PHONE_AT = { x: 1360, y: 548, scale: 1.15 } as const;
/** The verdict sheet with the correction made: the state every later product shot starts from. */
const JUDGED: StageState = { footageAt: 1.3, voice: null, recordingFor: 0, tap: null, sheet: 1, strike: 1, fix: 1 };

/** Where in the clip the "watches your lips" shot starts (seconds). */
const LIPS_FROM = 0.3;

/** "Watches your lips": the whole face as print dots, the 478 tracked points landing on it, the lips as contour lines. */
export function Lips({ t, copy, session }: ShotProps) {
  const { footage } = mistakeWord(session);
  const found = easeOutCubic(progress(t, 0.15, 1.1));
  const seconds = LIPS_FROM + t * 0.25;
  return (
    <div className="scene scene--paper">
      <div className="bleed">
        <HalftoneFace
          footage={footage}
          seconds={seconds}
          width={FRAME.w}
          height={FRAME.h}
          zoom={pushIn(footage, 5.6, LIPS_FROM, seconds, 0.004)}
          mouthX={0.66}
          mouthY={0.6}
          look={LOOKS.print}
          cell={14}
          mesh={found}
          meshColor={COLORS.orange}
          contour={enter(t, 0.9, 0.3)}
          lineColor={COLORS.orange}
        />
      </div>
      <div className="wash wash--paper" />
      <CapHead t={t} lines={copy.lips.head} fine={copy.lips.fine} fineAt="below" />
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

/** "white" in the GRID clip: the lips on screen and the voice around them are the same moment of the same recording. */
const WHITE = { footage: 's1_pwwy3s', from: 0.82, to: 1.17 } as const;
const EAR = { width: FRAME.w, height: FRAME.h, x: 1310, y: 540, half: 236, rings: 22, gap: 0.1, swing: 3, look: { line: COLORS.orange, cavity: COLORS.night, width: 5, far: 0.2 } } as const;

/** "Hears the sound": the word as the listening model gets it, and the same voice bending the lines around the lips. */
export function Ear({ t, copy, session }: ShotProps) {
  const heard = progress(t, 0.15, 1.45);
  const footage = session.footage.get(WHITE.footage);
  if (!footage) throw new Error(`no footage ${WHITE.footage}`);
  return (
    <div className="scene scene--night">
      <div className="bleed">
        <TrackedPrint {...EAR} footage={footage} seconds={lerp(WHITE.from, WHITE.to, heard)} voice={heardSoFar(session, heard)} />
      </div>
      <CapHead t={t} lines={copy.ear.head} fine={copy.ear.fine} tone="light" fineAt="across" halo />
      <div className="spectrum">
        <Spectrum rows={session.voice.spectrum} heard={heard} width={720} height={432} color={COLORS.paper} rest="#4A3A30" />
      </div>
    </div>
  );
}

/** "Say one word": the app as it is, with the shape to copy, then recording WELL. */
export function Record({ t, copy, session }: ShotProps) {
  const word = mistakeWord(session);
  const tapAt = 0.5;
  const recording = t >= tapAt + 0.08;
  const said = progress(t, tapAt + 0.08, 1.2);
  const state: StageState = {
    footageAt: lerp(0.8, 1.32, progress(t, tapAt, 1.8 - tapAt)),
    voice: recording ? heardSoFar(session, said) : null,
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
      <Phone {...PHONE_AT} y={PHONE_AT.y + 30 * push} scale={lerp(PHONE_AT.scale, 1.9, push)} origin="50% 42%">
        <WordStage word={word} state={state} />
      </Phone>
    </div>
  );
}

/** The proof shot pushes in on the two evidence tiles of the verdict sheet; the phone moves right to clear the heading. */
const PROOF = { x: 1430, y: 584, scale: 2.5, origin: '50% 58%' } as const;

/** "Shows the proof": tight on the evidence, the learner's lips beside the shape the sound needs. */
export function Proof({ t, copy, session }: ShotProps) {
  const word = mistakeWord(session);
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.proof.head} fine={copy.proof.fine} fineAt="below" />
      <Phone {...PHONE_AT} x={PROOF.x} y={PROOF.y} scale={PROOF.scale + 0.12 * (t / 1.5)} origin={PROOF.origin}>
        <WordStage word={word} state={JUDGED} />
      </Phone>
    </div>
  );
}

const SPANISH_PRINT = { width: FRAME.w, height: FRAME.h, x: 1400, y: 430, half: 236, rings: 24, gap: 0.11, swing: 1.3, look: { line: COLORS.ink, cavity: COLORS.ink, width: 5, far: 0.6 } } as const;
/** JOLA for three beats, then AMIGA for three (seconds). */
const SECOND_WORD_AT = 1.5;

/** "Now in Spanish": the yellow course. A silent H that was breathed, then an O that turned a friend into a girl. */
export function Spanish({ t, copy, lang, session }: ShotProps) {
  const second = t >= SECOND_WORD_AT;
  const local = second ? t - SECOND_WORD_AT : t;
  const sound = second ? 'O' : 'H';
  const word = session.spanish.words.find((w) => w.drill.sound === sound);
  const correction = word?.verdict.correction;
  if (!word || !correction) throw new Error(`no staged Spanish mistake for ${sound}`);
  const { means, body } = word.verdict;
  const note = means ? ui(lang, 'res.means', { word: means.word, meaning: means.meaning[lang] }) : ui(lang, body);
  const jolt = shake(local, 0, second ? 20 : 0);
  const marks = { '--strike': 1 - easeOutCubic(progress(local, 0.42, 0.25)), '--fix': easeOutBack(progress(local, 0.62, 0.35)) } as CSSProperties;
  return (
    <div className="scene scene--yellow">
      <div className="bleed">
        <SpeakingPrint {...SPANISH_PRINT} speech={SPEECH_OF[sound]} ms={second ? 900 + local * 600 : 300 + local * 800} />
      </div>
      <CapHead t={t} lines={copy.spanish.head} halo />
      <Halo>
        <div className="mark" style={{ ...marks, transform: `translate(${jolt.x}px, ${jolt.y}px)` }}>
          <p className="mark__label">{ui(lang, 'res.heard')}</p>
          <CorrectionWord {...correction} tone="inverse" label={word.drill.word} />
          <p className="mark__note" style={{ opacity: enter(local, 0.6, 0.3) }}>
            {note}
          </p>
        </div>
      </Halo>
    </div>
  );
}

const ROUND = { firstAt: 0.25, step: 0.25, cardAt: 1.45 } as const;

/** "Fix it in 5 words": the round ticks by on the beat, then the card with the old score struck out. */
export function Practice({ t, copy, session }: ShotProps) {
  const { words, card } = session.practice;
  const up = enter(t, ROUND.cardAt, 0.6);
  return (
    <div className="scene scene--paper">
      <CapHead t={t} lines={copy.practice.head} fine={copy.practice.fine} fineAt="below" />
      <ol className="round">
        {words.map(({ drill, result }, i) => {
          const at = ROUND.firstAt + i * ROUND.step;
          const p = enter(t, at, 0.35);
          const tone = result.status === 'ok' ? 'good' : 'almost';
          return (
            <li key={drill.id} className={`round__word round__word--${tone}`} style={{ opacity: p, transform: `translateX(${(1 - p) * 60}px)` }}>
              <span>{drill.word}</span>
              <b>{result.score}</b>
            </li>
          );
        })}
      </ol>
      <div className="round__card" style={{ transform: `translateY(${(1 - up) * 1000}px) rotate(${3 + 5 * (1 - up)}deg)` }}>
        <Card card={card} reveal={progress(t, ROUND.cardAt + 0.1, 0.9)} />
      </div>
    </div>
  );
}
