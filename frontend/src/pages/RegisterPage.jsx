import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { useToast } from '../components/ui.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const { t } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '', memberType: 'student' });
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await register(form);
      toast(t('login.welcome'), 'success');
      navigate('/', { replace: true });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-blue-900 via-blue-800 to-slate-900 p-4">
      <div className="card w-full max-w-md p-8">
        <div className="mb-6 text-center">
          <div className="text-4xl">📖</div>
          <h1 className="mt-2 text-xl font-bold">{t('reg.title')}</h1>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label">{t('reg.fullName')}</label>
            <input className="input" value={form.fullName} onChange={set('fullName')} required placeholder={t('reg.namePh')} />
          </div>
          <div>
            <label className="label">{t('reg.username')}</label>
            <input className="input" value={form.username} onChange={set('username')} required placeholder={t('reg.usernamePh')} pattern="[A-Za-z0-9_.-]+" />
          </div>
          <div>
            <label className="label">{t('reg.email')}</label>
            <input className="input" type="email" value={form.email} onChange={set('email')} required placeholder="you@example.com" />
          </div>
          <div>
            <label className="label">{t('reg.password')}</label>
            <input className="input" type="password" value={form.password} onChange={set('password')} required minLength={6} />
          </div>
          <div>
            <label className="label">{t('reg.type')}</label>
            <select className="input" value={form.memberType} onChange={set('memberType')}>
              <option value="student">{t('reg.student')}</option>
              <option value="teacher">{t('reg.teacher')}</option>
              <option value="general">{t('reg.general')}</option>
            </select>
          </div>
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? t('reg.saving') : t('reg.btn')}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('reg.haveAccount')} <Link to="/login" className="font-semibold text-blue-700 hover:underline dark:text-blue-400">{t('login.btn')}</Link>
        </p>
      </div>
    </div>
  );
}
