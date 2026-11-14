import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { avatarUrl } from '../api.js';
import { StatusBadge } from './ui.jsx';
import NotificationBell from './NotificationBell.jsx';

function UserAvatar({ user, size = 'h-9 w-9 text-sm' }) {
  if (user?.avatar_path) {
    return <img src={avatarUrl(user.avatar_path)} alt={user?.full_name || ''} className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <div className={`${size} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-700 to-blue-500 font-bold text-white`}>
      {(user?.full_name || '?').charAt(0).toUpperCase()}
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, setTheme, lang, setLang, t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();

  const isStaff = user.role === 'librarian' || user.role === 'admin';

  const memberLinks = [
    { to: '/', label: t('nav.catalog'), end: true },
    { to: '/shelf', label: t('nav.shelf') },
    { to: '/rooms', label: t('nav.rooms') },
  ];
  const staffLinks = [
    { to: '/admin', label: t('nav.dashboard') },
    { to: '/manage', label: t('nav.manage') },
    { to: '/desk', label: t('nav.desk') },
    { to: '/members', label: t('nav.members') },
    { to: '/branches', label: t('nav.branches') },
  ];
  const settingsLink = { to: '/settings', label: t('nav.settings') };

  // Staff dropdown (desktop) state
  const [staffOpen, setStaffOpen] = useState(false);
  const staffRef = useRef(null);

  // Mobile hamburger menu state
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuPanelRef = useRef(null);

  // Close popovers on route change
  useEffect(() => {
    setStaffOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  // Click-outside to close both popovers.
  // NOTE: the mobile slide-down panel lives outside menuRef, so it has its own
  // ref — otherwise a fast touch closes the menu on mousedown and the link
  // unmounts before its click ever fires.
  useEffect(() => {
    if (!staffOpen && !menuOpen) return;
    const onDown = (e) => {
      if (staffOpen && staffRef.current && !staffRef.current.contains(e.target)) setStaffOpen(false);
      if (
        menuOpen && menuRef.current && !menuRef.current.contains(e.target) &&
        !(menuPanelRef.current && menuPanelRef.current.contains(e.target))
      ) setMenuOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && (setStaffOpen(false), setMenuOpen(false));
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [staffOpen, menuOpen]);

  const staffActive = staffLinks.some((l) => location.pathname.startsWith(l.to));

  const linkClass = (isActive) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-700 text-white'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 font-bold">
            <span className="text-xl">📚</span>
            <span className="hidden sm:block">{t('app.name')}</span>
          </button>

          {/* ---- Desktop nav (md and up) ---- */}
          <nav className="hidden flex-1 flex-wrap items-center gap-1 md:flex">
            {memberLinks.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => linkClass(isActive)}>
                {l.label}
              </NavLink>
            ))}

            {isStaff && (
              <div className="relative" ref={staffRef}>
                <button
                  onClick={() => setStaffOpen((o) => !o)}
                  aria-haspopup="menu"
                  aria-expanded={staffOpen}
                  className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    staffActive
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  🛠️ {t('nav.staff')}
                  <span className={`text-xs transition-transform ${staffOpen ? 'rotate-180' : ''}`}>▾</span>
                </button>

                {staffOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full z-40 mt-1 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="border-b border-slate-100 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:border-slate-800">
                      {t('nav.staffSection')}
                    </div>
                    {staffLinks.map((l) => (
                      <NavLink key={l.to} to={l.to} role="menuitem" onClick={() => setStaffOpen(false)} className={mobileLinkClass}>
                        {l.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )}

            <NavLink to={settingsLink.to} className={({ isActive }) => linkClass(isActive)}>
              {settingsLink.label}
            </NavLink>
          </nav>

          {/* ---- Right side: notifications / theme / lang / user (desktop) ---- */}
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <NotificationBell />
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
              className="rounded-lg px-2.5 py-1.5 text-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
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
            <Link to="/profile" className="flex items-center gap-2 text-right transition-opacity hover:opacity-70" title={t('pf.nav')}>
              <UserAvatar user={user} />
              <div>
                <div className="text-sm font-semibold leading-tight">{user.full_name}</div>
                <div className="flex justify-end">
                  <StatusBadge value={user.role} />
                </div>
              </div>
            </Link>
            <button onClick={doLogout} className="btn-secondary btn-sm">
              {t('c.logout')}
            </button>
          </div>

          {/* ---- Mobile compact controls + hamburger ---- */}
          <div className="ml-auto flex items-center gap-1 md:hidden" ref={menuRef}>
            <NotificationBell />
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
              className="rounded-lg px-2 py-1.5 text-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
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
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Menu"
              aria-expanded={menuOpen}
              className="rounded-lg px-2.5 py-1.5 text-xl transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {/* ---- Mobile slide-down menu panel ---- */}
        {menuOpen && (
          <div ref={menuPanelRef} className="border-t border-slate-100 bg-white px-4 py-3 md:hidden dark:border-slate-800 dark:bg-slate-900">
            <nav className="flex flex-col gap-1">
              {memberLinks.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                  {l.label}
                </NavLink>
              ))}

              {isStaff && (
                <div className="mt-1">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {t('nav.staffSection')}
                  </div>
                  {staffLinks.map((l) => (
                    <NavLink key={l.to} to={l.to} onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                      {l.label}
                    </NavLink>
                  ))}
                </div>
              )}

              <NavLink to={settingsLink.to} onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                {settingsLink.label}
              </NavLink>
              <NavLink to="/profile" onClick={() => setMenuOpen(false)} className={mobileLinkClass}>
                {t('pf.nav')}
              </NavLink>
            </nav>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserAvatar user={user} />
                <div>
                  <div className="text-sm font-semibold">{user.full_name}</div>
                  <div className="mt-0.5">
                    <StatusBadge value={user.role} />
                  </div>
                </div>
              </div>
              <button onClick={doLogout} className="btn-secondary btn-sm">
                {t('c.logout')}
              </button>
            </div>
          </div>
        )}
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
