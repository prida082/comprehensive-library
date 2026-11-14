import { useEffect, useState } from 'react';
import { api, avatarUrl, fmtDate } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { useToast, StatCard, Spinner, StatusBadge, EmptyState } from '../components/ui.jsx';

export default function ProfilePage() {
  const { t } = useSettings();
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loans, setLoans] = useState([]);
  const [digitalCount, setDigitalCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);

  // reading challenge
  const [challenge, setChallenge] = useState(null);
  const [target, setTarget] = useState('');

  // editable profile fields
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');

  // password form
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([
      api('/loans?status=all').catch(() => ({ items: [] })),
      api('/digital/loans/mine').catch(() => []),
      api('/challenges/me').catch(() => null),
    ]).then(([loanRes, digRes, ch]) => {
      if (!alive) return;
      setLoans(loanRes.items || loanRes || []);
      const dig = Array.isArray(digRes) ? digRes : digRes.items || [];
      setDigitalCount(dig.filter((d) => d.active === 1 || d.active === true).length);
      if (ch) {
        setChallenge(ch);
        setTarget(ch.target || 12);
      }
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const activeLoans = loans.filter((l) => l.status === 'active');
  const overdue = activeLoans.filter((l) => l.is_overdue);
  const unpaidFine = activeLoans.reduce((s, l) => s + (l.fine_due || 0), 0);

  const recent = [...loans].sort((a, b) => new Date(b.borrowed_at) - new Date(a.borrowed_at)).slice(0, 5);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) return toast(t('pf.fillRequired'), 'error');
    setSaving(true);
    try {
      const { user: updated } = await api('/auth/me', { method: 'PUT', json: { fullName: fullName.trim(), email: email.trim() } });
      setUser(updated);
      toast(t('pf.profileSaved'), 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (newPw !== confirmPw) return toast(t('pf.pwMismatch'), 'error');
    if (newPw.length < 6) return toast(t('reg.password'), 'error');
    setPwSaving(true);
    try {
      await api('/auth/password', { method: 'PUT', json: { currentPassword: currentPw, newPassword: newPw } });
      toast(t('pf.pwSaved'), 'success');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const onPickAvatar = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(png|jpe?g|webp|gif)$/i.test(file.name)) return toast(t('pf.avatarType'), 'error');
    if (file.size > 2 * 1024 * 1024) return toast(t('pf.avatarTooLarge'), 'error');
    setAvatarSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { user: updated } = await api('/upload/avatar', { method: 'POST', body: fd });
      setUser(updated);
      toast(t('pf.avatarSaved'), 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setAvatarSaving(false);
    }
  };

  const removeAvatar = async () => {
    setAvatarSaving(true);
    try {
      const { user: updated } = await api('/upload/avatar', { method: 'DELETE' });
      setUser(updated);
      toast(t('pf.avatarRemoved'), 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setAvatarSaving(false);
    }
  };

  const saveTarget = async () => {
    try {
      const ch = await api('/challenges/me', { method: 'PUT', json: { target: Number(target) } });
      setChallenge((c) => ({ ...c, target: ch.target, joined: true }));
      toast(t('ch.setTarget'), 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-2xl font-bold">{t('pf.title')}</h1>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* ---- Left: profile info + edit ---- */}
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-5 text-center">
            <div className="relative mx-auto h-20 w-20">
              {user?.avatar_path ? (
                <img
                  src={avatarUrl(user.avatar_path)}
                  alt={user.full_name}
                  className={`h-20 w-20 rounded-full object-cover transition-opacity ${avatarSaving ? 'opacity-50' : ''}`}
                />
              ) : (
                <div className={`flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-blue-700 to-blue-500 text-3xl font-bold text-white transition-opacity ${avatarSaving ? 'opacity-50' : ''}`}>
                  {(user?.full_name || '?').charAt(0).toUpperCase()}
                </div>
              )}
              <label
                title={t('pf.avatarChange')}
                className={`absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-base shadow-sm transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 ${avatarSaving ? 'pointer-events-none' : ''}`}
              >
                📷
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={onPickAvatar}
                  disabled={avatarSaving}
                />
              </label>
            </div>
            <h2 className="mt-3 text-lg font-bold">{user?.full_name}</h2>
            <p className="text-sm text-slate-500">@{user?.username}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <StatusBadge value={user?.role} />
              <StatusBadge value={user?.member_type} />
              <StatusBadge value={user?.status} />
            </div>
            {user?.avatar_path && (
              <button
                type="button"
                onClick={removeAvatar}
                disabled={avatarSaving}
                className="mt-2 text-xs text-red-500 transition-colors hover:text-red-600 hover:underline"
              >
                {t('pf.avatarRemove')}
              </button>
            )}
            <p className="mt-3 text-xs text-slate-400">{t('pf.joined')}: {fmtDate(user?.created_at)}</p>
          </div>

          <form onSubmit={saveProfile} className="card space-y-4 p-5">
            <h3 className="font-semibold">{t('pf.info')}</h3>
            <div>
              <label className="label">{t('reg.fullName')}</label>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="label">{t('reg.email')}</label>
              <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="label">{t('reg.username')}</label>
              <input className="input bg-slate-50 text-slate-400 dark:bg-slate-800" value={user?.username || ''} disabled />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={saving}>
              {saving ? t('reg.saving') : t('pf.save')}
            </button>
          </form>
        </div>

        {/* ---- Right: stats + password + history (min-w-0 so the wide history
             table doesn't stretch the page on phones) ---- */}
        <div className="min-w-0 space-y-6 lg:col-span-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatCard icon="📖" label={t('pf.activeLoans')} value={activeLoans.length} tone="blue" />
            <StatCard icon="📚" label={t('pf.totalLoans')} value={loans.length} tone="emerald" />
            <StatCard icon="⏰" label={t('pf.overdue')} value={overdue.length} tone={overdue.length ? 'red' : 'slate'} />
            <StatCard icon="💰" label={t('pf.fines')} value={`${unpaidFine.toFixed(0)} ${t('c.baht')}`} tone={unpaidFine ? 'amber' : 'slate'} />
            <StatCard icon="📱" label={t('pf.digital')} value={digitalCount} tone="violet" />
          </div>

          {/* ---------- reading challenge ---------- */}
          {challenge && (
            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">{t('ch.title', { y: challenge.year })}</h3>
                {challenge.target && challenge.books_read >= challenge.target && (
                  <span className="badge bg-emerald-100 text-emerald-700">{t('ch.done')}</span>
                )}
              </div>

              {challenge.joined && challenge.target ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-blue-700 dark:text-blue-400">{challenge.books_read}</span>
                    <span className="text-slate-400">/ {challenge.target} {t('ch.targetLabel')}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, (challenge.books_read / challenge.target) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {challenge.books_read >= challenge.target ? t('ch.done') : t('ch.left', { n: challenge.target - challenge.books_read })}
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('ch.join')}</p>
              )}

              <div className="mt-3 flex items-end gap-2">
                <div className="w-28">
                  <label className="label">{t('ch.targetLabel')}</label>
                  <input className="input py-1.5" type="number" min="1" max="365" value={target} onChange={(e) => setTarget(e.target.value)} />
                </div>
                <button className="btn-secondary btn-sm mb-0.5" disabled={!target || Number(target) < 1} onClick={saveTarget}>
                  {t('ch.setTarget')}
                </button>
              </div>

              <h4 className="mb-2 mt-4 text-sm font-semibold">{t('ch.badges')}</h4>
              {challenge.badges.length === 0 ? (
                <p className="text-xs text-slate-400">{t('ch.noBadges')}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {challenge.badges.map((b) => (
                    <span key={b} className="badge bg-amber-100 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-900/40 dark:text-amber-200 dark:ring-amber-800">
                      {t(`bgd.${b}`)}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <form onSubmit={changePassword} className="card space-y-4 p-5">
            <h3 className="font-semibold">{t('pf.changePw')}</h3>
            <div>
              <label className="label">{t('pf.currentPw')}</label>
              <input type="password" className="input" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} autoComplete="current-password" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">{t('pf.newPw')}</label>
                <input type="password" className="input" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" />
              </div>
              <div>
                <label className="label">{t('pf.confirmPw')}</label>
                <input type="password" className="input" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
              </div>
            </div>
            <button type="submit" className="btn-secondary w-full" disabled={pwSaving}>
              {pwSaving ? t('reg.saving') : t('pf.changePw')}
            </button>
          </form>

          <div className="card p-5">
            <h3 className="mb-4 font-semibold">{t('pf.history')}</h3>
            {recent.length === 0 ? (
              <EmptyState icon="📭" title={t('pf.noHistory')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px]">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <th className="th">{t('mg.book')}</th>
                      <th className="th">{t('sh.due')}</th>
                      <th className="th">{t('c.actions') || 'สถานะ'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                    {recent.map((l) => (
                      <tr key={l.id}>
                        <td className="td">
                          <div className="font-medium">{l.title}</div>
                          <div className="text-xs text-slate-400">{l.author}</div>
                        </td>
                        <td className="td text-sm">{fmtDate(l.due_date)}</td>
                        <td className="td">
                          <StatusBadge value={l.is_overdue ? 'overdue' : l.status} overdue={l.is_overdue} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
