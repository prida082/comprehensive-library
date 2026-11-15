import React from 'react';
import { translations } from '../i18n.js';

// Catch-all render error boundary. Without this, one crashing component
// whitescreens the entire SPA (we hit exactly that with a bad import once).
// Reads the current language straight from localStorage — it must work even
// when the crash happens inside the providers themselves.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ui] render error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    const lang = localStorage.getItem('lib_lang') === 'en' ? 'en' : 'th';
    const t = (k, params) => {
      let s = translations[lang][k] ?? translations.th[k] ?? k;
      if (params) for (const [key, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 dark:bg-slate-950">
        <div className="card max-w-lg p-8 text-center">
          <div className="text-5xl">😵</div>
          <h1 className="mt-4 text-xl font-bold">{t('eb.title')}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('eb.body')}</p>
          <pre className="mt-4 max-h-32 overflow-auto rounded-lg bg-slate-100 p-3 text-left text-xs text-slate-500 dark:bg-slate-800">
            {String(this.state.error?.message || this.state.error)}
          </pre>
          <button className="btn-primary mt-5" onClick={() => window.location.reload()}>
            🔄 {t('eb.reload')}
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
