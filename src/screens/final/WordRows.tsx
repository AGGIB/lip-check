import { wordParts, type Drill } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { TakeResult } from '../../lips/analyzeTake';
import { rowLabel } from '../test/verdict';

interface WordRowsProps {
  readonly drills: readonly Drill[];
  readonly results: readonly (TakeResult | null)[];
}

function toneOf(result: TakeResult | null): 'good' | 'bad' | 'almost' | 'neutral' {
  if (result?.status === 'ok') return 'good';
  if (result?.status !== 'mistake') return 'neutral';
  return result.errorKind === 'notEnough' ? 'almost' : 'bad';
}

/** Word by word: what was said, what was heard, how much it scored. */
export function WordRows({ drills, results }: WordRowsProps) {
  const { t } = useI18n();
  return (
    <ol className="rows" aria-label={t('final.words')}>
      {drills.map((drill, i) => {
        const result = results[i] ?? null;
        const label = rowLabel(drill, result);
        const { before, sound, after } = wordParts(drill);
        return (
          <li key={drill.id} className={`row row--${toneOf(result)}`}>
            <span className="row__word" lang={drill.course}>
              {before}
              <span className="row__sound">{sound}</span>
              {after}
            </span>
            <span className="row__status">{t(label.key, label.vars)}</span>
            <span className="row__score">{result && result.status !== 'unclear' ? result.score : '–'}</span>
          </li>
        );
      })}
    </ol>
  );
}
