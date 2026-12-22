import { analytics } from '../../analytics/track';
import { OKI_APP_URL } from '../../app/links';
import { CorrectionWord } from '../../components/CorrectionWord';
import { SOUND_LABEL, type Sound } from '../../drills/drills';
import { useI18n } from '../../i18n/I18n';
import type { Correction } from '../test/verdict';

interface OkiCtaProps {
  /** The sound to fix first, or null when every judged word was clean. */
  readonly weak: Sound | null;
  readonly mark: Correction | null;
}

/** Where the loop pays off: the learner's own mistake, and daily lessons for it inside Oki. */
export function OkiCta({ weak, mark }: OkiCtaProps) {
  const { t } = useI18n();
  return (
    <section className="oki" aria-labelledby="oki-title">
      {mark ? (
        <CorrectionWord
          before={mark.before}
          wrong={mark.wrong}
          fix={mark.fix}
          rest={mark.rest}
          tone="inverse"
          size="title"
          label={`${mark.before}${mark.wrong}${mark.rest} → ${mark.before}${mark.fix}${mark.rest}`}
        />
      ) : null}
      <h2 id="oki-title" className="oki__title">
        {weak ? t('final.cta.title', { sound: SOUND_LABEL[weak] }) : t('final.cta.cleanTitle')}
      </h2>
      <p className="oki__body">{t(weak ? 'final.cta.body' : 'final.cta.clean')}</p>
      <a
        className="btn btn--ink"
        href={OKI_APP_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => analytics.track('cta_app_click', { sound: weak ?? 'none' })}
      >
        {t('final.cta.button')}
      </a>
    </section>
  );
}
