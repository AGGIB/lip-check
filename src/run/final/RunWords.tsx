import { MicIcon, SoundIcon } from '../../components/icons';
import { wordParts } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { TakeAudio } from '../../judge/judgeWord';
import type { TakeResult } from '../../lips/analyzeTake';
import { rowLabel } from '../../screens/test/verdict';
import { playTake, speakWord } from '../../voice/speaker';
import { useNativeVoice } from '../../voice/useNativeVoice';
import type { RunWord } from '../runWords';

interface RunWordsProps {
  readonly words: readonly RunWord[];
  readonly results: readonly (TakeResult | null)[];
  readonly clips: ReadonlyMap<number, TakeAudio>;
}

type Tone = 'good' | 'almost' | 'bad' | 'neutral';

function toneOf(result: TakeResult | null): Tone {
  if (result?.status === 'ok') return 'good';
  if (result?.status !== 'mistake') return 'neutral';
  return result.errorKind === 'notEnough' ? 'almost' : 'bad';
}

/** Word by word: what came out, the learner's own voice, and how it should sound. */
export function RunWords({ words, results, clips }: RunWordsProps) {
  const { t, locale } = useI18n();
  const hasVoice = useNativeVoice(words[0]?.drill.course ?? 'en');
  return (
    <section className="heard" aria-labelledby="heard-title">
      <h2 id="heard-title" className="heard__title">
        {t('run.final.words')}
      </h2>
      <ol className="heard__list">
        {words.map(({ drill, obstacle }, i) => {
          const result = results[i] ?? null;
          const tone = toneOf(result);
          const label = rowLabel(drill, result);
          const { before, sound, after } = wordParts(drill);
          const clip = clips.get(i);
          return (
            <li key={drill.id} className="heard__row" data-tone={tone}>
              {tone === 'bad' ? (
                <img className="heard__thing" src={`/run/${obstacle}.webp`} alt="" loading="lazy" />
              ) : (
                <span className="heard__light" aria-hidden="true">
                  {sound.toUpperCase()}
                </span>
              )}
              <p className="heard__word">
                <span lang={drill.course}>
                  {before}
                  <b>{sound}</b>
                  {after}
                </span>
                <small>{t(label.key, label.vars)}</small>
              </p>
              <button type="button" className="heard__play" disabled={!clip} aria-label={t('run.final.mineOf', { word: drill.word })} onClick={() => clip && playTake(clip)}>
                <MicIcon size={20} />
                <span aria-hidden="true">{t('run.final.mine')}</span>
              </button>
              <button type="button" className="heard__play" disabled={!hasVoice} aria-label={t('run.final.nativeOf', { word: drill.word, meaning: drill.meaning[locale] })} onClick={() => speakWord(drill.word, drill.course)}>
                <SoundIcon size={20} />
                <span aria-hidden="true">{t('run.final.native')}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
