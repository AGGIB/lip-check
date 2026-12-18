import { analytics, FUNNEL_ORDER } from '../analytics/track';
import { TopBar } from '../components/TopBar';
import { useI18n } from '../i18n/I18n';
import './funnel.css';

interface FunnelScreenProps {
  readonly onBack: () => void;
}

/** Internal view (#/funnel) of the growth loop's local counters — how a reviewer sees the instrumentation working. */
export function FunnelScreen({ onBack }: FunnelScreenProps) {
  const { t } = useI18n();
  const counts = analytics.readFunnel();
  const max = Math.max(1, ...FUNNEL_ORDER.map((event) => counts[event] ?? 0));
  const empty = FUNNEL_ORDER.every((event) => !counts[event]);

  return (
    <div className="funnel">
      <TopBar />
      <section className="funnel__body" aria-labelledby="funnel-title">
        <h1 id="funnel-title" className="funnel__title">
          {t('funnel.title')}
        </h1>
        <p className="funnel__note">{t('funnel.note')}</p>
        {analytics.persisted() ? null : <p className="funnel__note">{t('funnel.memoryOnly')}</p>}
        {empty ? (
          <p className="funnel__empty">{t('funnel.empty')}</p>
        ) : (
          <ol className="funnel__list">
            {FUNNEL_ORDER.map((event) => {
              const count = counts[event] ?? 0;
              return (
                <li key={event} className="funnel__row">
                  <span className="funnel__event">{event}</span>
                  <span className="funnel__bar" aria-hidden="true">
                    <span style={{ transform: `scaleX(${count / max})` }} />
                  </span>
                  <span className="funnel__count">{count}</span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <footer className="funnel__actions">
        <button type="button" className="btn btn--ghost" onClick={onBack}>
          {t('funnel.back')}
        </button>
      </footer>
    </div>
  );
}
