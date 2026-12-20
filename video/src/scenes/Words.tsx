import { EvidenceStill } from '../../../src/screens/test/EvidenceStill';
import '../../../src/screens/test/result-sheet.css';
import { ui, type Copy, type Lang } from '../copy';
import { easeOutCubic, enter, progress } from '../motion';
import type { Session } from '../session';
import { Line } from './kit';

const FOCUS_COLOR = { good: '#0E9F62', bad: '#D61F57', neutral: '#FF6A13' } as const;
const TIER_KEY = { native: 'final.tier.native', close: 'final.tier.close', accent: 'final.tier.accent', strong: 'final.tier.strong' } as const;
const CARDS_AT = [1.0, 1.5, 2.0];

interface WordsProps {
  readonly t: number;
  readonly copy: Copy;
  readonly lang: Lang;
  readonly session: Session;
}

/** Three words, three verdicts, one score: what the test gives back in 30 seconds. */
export function Words({ t, copy, lang, session }: WordsProps) {
  const count = easeOutCubic(progress(t, 3.0, 1.2));
  return (
    <div className="scene scene--night">
      <div className="words__title">
        {copy.threeWords.map((line, i) => (
          <p key={line} className="display">
            <Line t={t} at={i * 0.5}>
              {line}
            </Line>
          </p>
        ))}
      </div>
      <div className="score" style={{ opacity: enter(t, 2.8, 0.4) }}>
        <p className="score__label">{copy.scoreLabel}</p>
        <p className="score__number">{Math.round(session.summary.score * count)}</p>
        <p className="score__tier" style={{ opacity: enter(t, 4.2, 0.4) }}>
          {ui(lang, TIER_KEY[session.summary.tier])}
        </p>
      </div>
      <ol className="cards" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {session.words.map((w, i) => {
          const p = enter(t, CARDS_AT[i] ?? 0, 0.7);
          const tone = w.verdict.tone === 'good' ? 'good' : 'bad';
          return (
            <li key={w.drill.id} className={`card card--${tone}`} style={{ opacity: p, transform: `translateY(${(1 - p) * 80}px)` }}>
              <EvidenceStill frame={w.take.frames[w.result.keyFrameIndex]} focus={w.verdict.focus} focusColor={FOCUS_COLOR[tone]} label={w.drill.word} />
              <div className="card__row">
                <p className="card__word">
                  <span className="card__sound">{w.drill.word.slice(0, w.drill.soundLetters).toUpperCase()}</span>
                  {w.drill.word.slice(w.drill.soundLetters).toUpperCase()}
                </p>
                <span className="card__score">{w.result.score}</span>
              </div>
              <p className="card__verdict">{w.row}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
