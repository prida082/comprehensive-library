import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { StatusBadge } from './ui.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, setTheme, lang, setLang, t } = useSettings();
  const navigate = useNavigate();

  const links = [
    { to: '/', label: t('nav.catalog'), end: true },
    { to: '/shelf', label: t('nav.shelf') },
    { to: '/settings', label: t('nav.settings') },
  ];
  const staffLinks = [
    { to: '/admin', label: t('nav.dashboard') },
    { to: '/manage', label: t('nav.manage') },
    { to: '/desk', label: t('nav.desk') },
    { to: '/members', label: t('nav.members') },
  ];
  const visibleLinks = user.role === 'librarian' || user.role === 'admin' ? [...links.slice(0, 2), ...staffLinks, links[2]] : links;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 font-bold">
            <span className="text-xl">📚</span>
            <span className="hidden sm:block">{t('app.name')}</span>
          </button>

          <nav className="flex flex-1 flex-wrap items-center gap-1">
            {visibleLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {/* theme toggle */}
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
              className="rounded-lg px-2.5 py-1.5 text-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            {/* language toggle */}
            <div className="flex overflow-hidden rounded-lg border border-slate-300 text-xs font-semibold dark:border-slate-700">
              {[['th', 'TH'], ['en', 'EN']].map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setLang(v)}
                  className={`px-2 py-1.5 ${lang === v ? 'bg-blue-700 text-white' : 'bg-white text-slate-500 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="text-right">
              <div className="text-sm font-semibold leading-tight">{user.full_name}</div>
              <div className="flex justify-end">
                <StatusBadge value={user.role} />
              </div>
            </div>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="btn-secondary btn-sm"
            >
              {t('c.logout')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
        {t('app.footer')}
      </footer>
    </div>
  );
}
