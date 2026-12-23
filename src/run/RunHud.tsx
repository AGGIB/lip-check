import { CloseIcon } from '../components/icons';
import { useI18n } from '../i18n/I18n';
import type { Challenge } from '../share/challenge';
import { pointsSoFar, type Outcome, type RunState } from './runState';
import { useCount } from './useCount';

interface RunHudProps {
  /** Null before the run: only the way out is there. */
  readonly state: RunState | null;
  readonly challenge: Challenge | null;
  readonly onExit: () => void;
}

type Light = 'ahead' | 'now' | 'caught' | 'late' | 'lost';

function lightOf(tries: readonly Outcome[], i: number, { index, phase }: RunState): Light {
  const over = i < index || phase === 'done' || (i === index && phase === 'outcome' && tries.length > 0);
  if (!over) return i === index ? 'now' : 'ahead';
  const [first] = tries;
  if (first?.kind === 'fly') return 'caught';
  return tries.some((t) => t.kind === 'fly' || t.kind === 'clip') ? 'late' : 'lost';
}

/** The new number lands with a bounce, and counts up to itself on the way. */
function Points({ value }: { readonly value: number }) {
  const shown = useCount(value);
  return <span key={value}>{shown}</span>;
}

/** The way out, a light for every word, and the points on their way to a hundred. */
export function RunHud({ state, challenge, onExit }: RunHudProps) {
  const { t } = useI18n();
  const exit = (
    <button type="button" className="hud__exit" aria-label={t('run.exit')} onClick={onExit}>
      <CloseIcon />
    </button>
  );
  if (!state) return <header className="hud">{exit}</header>;
  const total = state.tries.length;
  const points = pointsSoFar(state);
  return (
    <header className="hud">
      {exit}
      <ol className="hud__lights" aria-label={t('run.word', { n: Math.min(state.index + 1, total), total })}>
        {state.tries.map((tries, i) => (
          <li key={i} data-light={lightOf(tries, i, state)} />
        ))}
      </ol>
      <p className="hud__points" aria-label={t('run.points', { n: points })}>
        <Points value={points} />
        {challenge ? <small>{t('run.rival', { name: challenge.name || t('intro.friend'), score: challenge.score })}</small> : null}
      </p>
    </header>
  );
}
