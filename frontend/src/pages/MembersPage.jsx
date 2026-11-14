import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, apiDownload } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { EmptyState, Spinner, StatusBadge, useToast } from '../components/ui.jsx';

export default function MembersPage() {
  const { user: me } = useAuth();
  const { t } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [users, setUsers] = useState(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setUsers(null);
    try {
      const params = new URLSearchParams();
      if (roleFilter) params.set('role', roleFilter);
      if (search) params.set('search', search);
      const d = await api(`/users?${params}`);
      setUsers(d.items);
    } catch (e) {
      setError(e.message);
    }
  }, [roleFilter, search]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  const update = async (u, patch) => {
    try {
      await api(`/users/${u.id}`, { method: 'PUT', json: patch });
      toast(t('mg.updated'), 'success');
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('mb.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('mb.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <input className="input w-56" placeholder={t('mb.searchPh')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input w-40" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">{t('mb.allRoles')}</option>
            <option value="member">{t('role.member')}</option>
            <option value="librarian">{t('role.librarian')}</option>
            <option value="admin">{t('role.admin')}</option>
          </select>
          <button
            className="btn-secondary"
            onClick={async () => {
              try {
                await apiDownload('/export/members', `members-${new Date().toISOString().slice(0, 10)}.csv`);
                toast(t('ex.downloaded'), 'success');
              } catch (e) {
                toast(e.message, 'error');
              }
            }}
          >
            {t('ex.csv')}
          </button>
          <button className="btn-secondary" onClick={() => navigate('/print/members')}>{t('ex.pdf')}</button>
        </div>
      </div>

      {error && <EmptyState icon="⚠️" title={error} />}
      {!users && !error && <Spinner />}
      {users && users.length === 0 && <EmptyState icon="👥" title={t('mb.none')} />}

      {users && users.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="th">{t('ad.member')}</th>
                <th className="th">{t('mb.role')}</th>
                <th className="th">{t('mb.type')}</th>
                <th className="th">{t('mb.status')}</th>
                <th className="th">{t('mb.borrowing')}</th>
                <th className="th">{t('mb.joined')}</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id} className={u.status === 'blocked' ? 'bg-red-50/50 dark:bg-red-900/10' : ''}>
                  <td className="td">
                    <div className="font-semibold">{u.full_name}</div>
                    <div className="text-xs text-slate-400">@{u.username} · {u.email}</div>
                  </td>
                  <td className="td"><StatusBadge value={u.role} /></td>
                  <td className="td">
                    <select
                      className="rounded border border-slate-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      value={u.member_type}
                      onChange={(e) => update(u, { member_type: e.target.value })}
                    >
                      <option value="student">{t('type.student')}</option>
                      <option value="teacher">{t('type.teacher')}</option>
                      <option value="general">{t('type.general')}</option>
                    </select>
                  </td>
                  <td className="td"><StatusBadge value={u.status} /></td>
                  <td className="td text-sm">{t('mb.items', { n: u.active_loans })}</td>
                  <td className="td text-xs text-slate-400">{new Date(u.created_at).toLocaleDateString('th-TH')}</td>
                  <td className="td">
                    <div className="flex justify-end gap-2">
                      {u.id !== me.id && (
                        <button
                          className={u.status === 'active' ? 'btn-danger btn-sm' : 'btn-success btn-sm'}
                          onClick={() => update(u, { status: u.status === 'active' ? 'blocked' : 'active' })}
                        >
                          {u.status === 'active' ? t('mb.block') : t('mb.unblock')}
                        </button>
                      )}
                      {me.role === 'admin' && u.id !== me.id && (
                        <select
                          className="rounded border border-slate-200 px-1 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          value={u.role}
                          onChange={(e) => update(u, { role: e.target.value })}
                        >
                          <option value="member">member</option>
                          <option value="librarian">librarian</option>
                          <option value="admin">admin</option>
                        </select>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
