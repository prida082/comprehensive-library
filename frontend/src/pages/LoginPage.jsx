import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api, getServerBase, setServerBase, isNative } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { useToast } from '../components/ui.jsx';

const DEMO_ACCOUNTS = [
  ['admin', 'admin123', 'login.demoAdmin'],
  ['librarian', 'librarian123', 'login.demoLibrarian'],
  ['student1', 'student123', 'login.demoStudent'],
  ['teacher1', 'teacher123', 'login.demoTeacher'],
  ['member1', 'member123', 'login.demoMember'],
];

export default function LoginPage() {
  const { login, user } = useAuth();
  const { t, lang, setLang, theme, setTheme } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [serverUrl, setServerUrl] = useState(getServerBase());
  const [serverBusy, setServerBusy] = useState(false);

  const saveServer = async () => {
    const url = serverUrl.trim();
    if (url && !/^https?:\/\/.+/i.test(url)) return toast(t('login.serverFail'), 'error');
    setServerBusy(true);
    setServerBase(url);
    try {
      await api('/health');
      toast(t('login.serverOk'), 'success');
    } catch {
      toast(t('login.serverFail'), 'error');
    } finally {
      setServerBusy(false);
    }
  };

  const doLogin = async (u = username, p = password) => {
    setBusy(true);
    try {
      const me = await login(u, p);
      toast(`${t('login.welcome')} ${me.full_name}`, 'success');
      navigate(location.state?.from || '/', { replace: true });
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-slate-900 p-4">
      <div className="absolute right-4 top-4 flex gap-2">
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-lg text-white hover:bg-white/20"
          title={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <div className="flex overflow-hidden rounded-lg text-xs font-semibold">
          {[['th', 'TH'], ['en', 'EN']].map(([v, label]) => (
            <button
              key={v}
              onClick={() => setLang(v)}
              className={`px-2.5 py-1.5 ${lang === v ? 'bg-white text-blue-900' : 'bg-white/10 text-white hover:bg-white/20'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="card w-full max-w-md p-8">
        <div className="mb-6 text-center">
          <div className="text-4xl">📚</div>
          <h1 className="mt-2 text-xl font-bold">{t('login.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('login.subtitle')}</p>
        </div>

        <details open={isNative()} className="mb-4 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <summary className="cursor-pointer text-xs font-semibold text-slate-500 dark:text-slate-400">⚙️ {t('login.server')}</summary>
          <div className="mt-2 flex gap-2">
            <input
              className="input text-sm"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder={t('login.serverPh')}
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="button" onClick={saveServer} disabled={serverBusy} className="btn-secondary shrink-0">
              {serverBusy ? '…' : t('login.serverSave')}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-slate-400">{t('login.serverHint')}</p>
        </details>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            doLogin();
          }}
          className="space-y-4"
        >
          <div>
            <label className="label">{t('login.username')}</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={t('login.usernamePh')} autoFocus />
          </div>
          <div>
            <label className="label">{t('login.password')}</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </div>
          <button className="btn-primary w-full" disabled={busy || !username || !password}>
            {busy ? t('login.loggingIn') : t('login.btn')}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('login.noAccount')} <Link to="/register" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">{t('login.register')}</Link>
        </p>

        <div className="mt-6 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="mb-2 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">{t('login.demo')}</p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map(([u, p, key]) => (
              <button key={u} type="button" disabled={busy} onClick={() => doLogin(u, p)} className="btn-secondary btn-sm justify-between">
                <span>{t(key)}</span>
                <code className="text-[10px] text-slate-400">{u}</code>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
