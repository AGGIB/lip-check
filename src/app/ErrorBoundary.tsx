import { Component, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18n';
import { reportError } from './reportError';

function Broken() {
  const { t } = useI18n();
  return (
    <section className="broken" role="alert">
      <h1 className="broken__title">{t('error.title')}</h1>
      <p>{t('error.body')}</p>
      <button type="button" className="btn btn--ink" onClick={() => window.location.reload()}>
        {t('error.reload')}
      </button>
    </section>
  );
}

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

/** A screen that failed to load or draw (a dropped connection, a new release under an open tab) offers a reload, not a blank page. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { readonly failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    reportError('showing a screen', error);
  }

  override render(): ReactNode {
    return this.state.failed ? <Broken /> : this.props.children;
  }
}
