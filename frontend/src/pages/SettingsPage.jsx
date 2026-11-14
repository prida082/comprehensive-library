import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { Spinner, useToast } from '../components/ui.jsx';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { theme, setTheme, lang, setLang, t } = useSettings();
  const { toast } = useToast();
  const isStaff = user.role === 'librarian' || user.role === 'admin';

  // profile
  const [profile, setProfile] = useState({ fullName: user.full_name, email: user.email });
  const [savingProfile, setSavingProfile] = useState(false);
  // password
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPw: '' });
  const [savingPw, setSavingPw] = useState(false);
  // system settings + rules (staff)
  const [sys, setSys] = useState(null);
  const [rules, setRules] = useState(null);
  const [savingSys, setSavingSys] = useState(false);
  const [savingRules, setSavingRules] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    api('/settings')
      .then((d) => {
        setSys(d.settings);
        setRules(d.rules);
      })
      .catch((e) => toast(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff]);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      const { user: updated } = await api('/auth/me', { method: 'PUT', json: profile });
      setUser(updated);
      toast(t('se.profileSaved'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    if (pw.newPassword !== pw.confirmPw) {
      toast(t('se.pwMismatch'), 'error');
      return;
    }
    setSavingPw(true);
    try {
      await api('/auth/password', { method: 'PUT', json: pw });
      setPw({ currentPassword: '', newPassword: '', confirmPw: '' });
      toast(t('se.pwChanged'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingPw(false);
    }
  };

  const saveSystem = async () => {
    setSavingSys(true);
    try {
      const d = await api('/settings', { method: 'PUT', json: sys });
      setSys(d.settings);
      toast(t('se.sysSaved'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingSys(false);
    }
  };

  const saveRules = async () => {
    setSavingRules(true);
    try {
      const d = await api('/settings/rules', { method: 'PUT', json: { rules } });
      setRules(d.rules);
      toast(t('se.rulesSaved'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingRules(false);
    }
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">{t('se.title')}</h1>

      {/* ---------- appearance (available to everyone) ---------- */}
      <section className="card mb-6 p-5">
        <h2 className="mb-4 font-semibold">{t('se.appearance')}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label">{t('se.theme')}</label>
            <div className="flex gap-2">
              {[['light', t('se.light')], ['dark', t('se.dark')]].map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setTheme(v)}
                  className={`btn flex-1 ${theme === v ? 'bg-blue-700 text-white' : 'btn-secondary'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">{t('se.language')}</label>
            <div className="flex gap-2">
              {[['th', t('se.thai')], ['en', t('se.english')]].map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setLang(v)}
                  className={`btn flex-1 ${lang === v ? 'bg-blue-700 text-white' : 'btn-secondary'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- profile ---------- */}
      <section className="card mb-6 p-5">
        <h2 className="mb-4 font-semibold">{t('se.profile')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">{t('se.fullName')}</label>
            <input className="input" value={profile.fullName} onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('se.email')}</label>
            <input className="input" type="email" value={profile.email} onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button className="btn-primary" disabled={savingProfile || !profile.fullName || !profile.email} onClick={saveProfile}>
            {savingProfile ? t('c.loading') : t('se.saveProfile')}
          </button>
        </div>
      </section>

      {/* ---------- password ---------- */}
      <section className="card mb-6 p-5">
        <h2 className="mb-4 font-semibold">{t('se.pw')}</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label">{t('se.currentPw')}</label>
            <input className="input" type="password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('se.newPw')}</label>
            <input className="input" type="password" value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('se.confirmPw')}</label>
            <input className="input" type="password" value={pw.confirmPw} onChange={(e) => setPw((p) => ({ ...p, confirmPw: e.target.value }))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            className="btn-primary"
            disabled={savingPw || !pw.currentPassword || pw.newPassword.length < 6 || !pw.confirmPw}
            onClick={changePassword}
          >
            {t('se.changePw')}
          </button>
        </div>
      </section>

      {/* ---------- staff: system settings ---------- */}
      {isStaff && (
        sys === null || rules === null ? <Spinner /> : (
          <>
            <section className="card mb-6 p-5">
              <h2 className="mb-4 font-semibold">{t('se.staff')}</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">{t('se.concurrent')}</label>
                  <input className="input" type="number" min="1" max="365" value={sys.digital_concurrent_limit}
                    onChange={(e) => setSys((s) => ({ ...s, digital_concurrent_limit: e.target.value }))} />
                </div>
                <div>
                  <label className="label">{t('se.digitalDays')}</label>
                  <input className="input" type="number" min="1" max="365" value={sys.digital_loan_days}
                    onChange={(e) => setSys((s) => ({ ...s, digital_loan_days: e.target.value }))} />
                </div>
                <div>
                  <label className="label">{t('se.holdHours')}</label>
                  <input className="input" type="number" min="1" max="365" value={sys.reservation_hold_hours}
                    onChange={(e) => setSys((s) => ({ ...s, reservation_hold_hours: e.target.value }))} />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <button className="btn-primary" disabled={savingSys} onClick={saveSystem}>
                  {t('se.saveSys')}
                </button>
              </div>
            </section>

            <section className="card mb-6 p-5">
              <h2 className="mb-4 font-semibold">{t('se.payment')}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">{t('se.promptpayId')}</label>
                  <input className="input font-mono" placeholder="0812345678" value={sys.promptpay_id || ''}
                    onChange={(e) => setSys((s) => ({ ...s, promptpay_id: e.target.value }))} />
                </div>
                <div>
                  <label className="label">{t('se.promptpayName')}</label>
                  <input className="input" value={sys.promptpay_name || ''}
                    onChange={(e) => setSys((s) => ({ ...s, promptpay_name: e.target.value }))} />
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <button className="btn-primary" disabled={savingSys} onClick={saveSystem}>{t('c.save')}</button>
              </div>
            </section>

            <section className="card mb-6 p-5">
              <h2 className="mb-1 font-semibold">{t('se.aiSection')}</h2>
              <p className="mb-4 text-xs text-slate-400">{t('se.aiHint')}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">{t('se.aiEnabled')}</label>
                  <div className="flex gap-2">
                    {[['1', 'ON'], ['0', 'OFF']].map(([v, label]) => (
                      <button key={v} onClick={() => setSys((s) => ({ ...s, ai_enabled: v }))}
                        className={`btn flex-1 ${String(sys.ai_enabled) === v ? 'bg-blue-700 text-white' : 'btn-secondary'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label">{t('se.aiModel')}</label>
                  <input className="input" value={sys.ai_model || ''} onChange={(e) => setSys((s) => ({ ...s, ai_model: e.target.value }))} />
                </div>
                <div>
                  <label className="label">{t('se.aiBaseUrl')}</label>
                  <input className="input" value={sys.ai_base_url || ''} onChange={(e) => setSys((s) => ({ ...s, ai_base_url: e.target.value }))} />
                </div>
                <div>
                  <label className="label">{t('se.aiKey')}</label>
                  <input className="input" type="password" placeholder={sys.ai_api_key_set ? t('se.aiKeySet') : 'sk-...'}
                    onChange={(e) => setSys((s) => ({ ...s, ai_api_key: e.target.value }))} />
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <button className="btn-primary" disabled={savingSys} onClick={saveSystem}>{t('c.save')}</button>
              </div>
            </section>

            <section className="card mb-6 p-5">
              <h2 className="mb-4 font-semibold">{t('se.rules')}</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full min-w-[640px]">
                  <thead className="bg-slate-50 dark:bg-slate-800/60">
                    <tr>
                      <th className="th">{t('se.typeCol')}</th>
                      <th className="th">{t('se.maxLoans')}</th>
                      <th className="th">{t('se.loanDays')}</th>
                      <th className="th">{t('se.renewDays')}</th>
                      <th className="th">{t('se.maxRenews')}</th>
                      <th className="th">{t('se.fine')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rules.map((r, idx) => (
                      <tr key={r.member_type}>
                        <td className="td font-semibold">
                          {t(`type.${r.member_type}`)}
                          <div className="text-xs font-normal text-slate-400">{r.member_type}</div>
                        </td>
                        {['max_loans', 'loan_days', 'renew_days', 'max_renews'].map((f, i) => (
                          <td key={f} className="td">
                            <input
                              className="w-20 rounded border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                              type="number" min="0" max="365" value={rules[idx][f]}
                              onChange={(e) => setRules((rs) => rs.map((x) => (x.member_type === r.member_type ? { ...x, [f]: e.target.value } : x)))}
                            />
                          </td>
                        ))}
                        <td className="td">
                          <input
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                            type="number" min="0" step="0.5" value={rules[idx].fine_per_day}
                            onChange={(e) => setRules((rs) => rs.map((x) => (x.member_type === r.member_type ? { ...x, fine_per_day: e.target.value } : x)))}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex justify-end">
                <button className="btn-primary" disabled={savingRules} onClick={saveRules}>
                  {t('se.saveRules')}
                </button>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
