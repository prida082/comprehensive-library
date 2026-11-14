import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, apiDownload, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { BarChart, Cover, dueInfo, EmptyState, Spinner, StatCard, StatusBadge, useToast } from '../components/ui.jsx';

export default function AdminDashboardPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [overdue, setOverdue] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api('/reports/dashboard'), api('/reports/overdue')])
      .then(([d, o]) => {
        setData(d);
        setOverdue(o.items);
      })
      .catch((e) => setError(e.message));
  }, []);

  const exportCsv = async (what) => {
    try {
      await apiDownload(`/export/${what}`, `${what}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast(t('ex.downloaded'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (error) return <EmptyState icon="⚠️" title={error} />;
  if (!data) return <Spinner />;

  const totals = data.totals;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('ad.title')}</h1>
        <div className="flex gap-2">
          <button className="btn-secondary btn-sm" onClick={() => exportCsv('loans')}>{t('ex.csv')} · {t('dk.active')}</button>
          <button className="btn-secondary btn-sm" onClick={() => exportCsv('overdue')}>{t('ex.csv')} · {t('st.overdue')}</button>
          <button className="btn-secondary btn-sm" onClick={() => exportCsv('books')}>{t('ex.csv')} · {t('mg.book')}</button>
          <button className="btn-secondary btn-sm" onClick={() => navigate('/print/overdue')}>{t('ex.pdf')}</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard icon="📚" label={t('ad.books')} value={totals.books} sub={t('ad.copiesSub', { n: totals.copies, a: totals.copies_available })} />
        <StatCard icon="👥" label={t('ad.members')} value={totals.members} tone="violet" />
        <StatCard icon="📖" label={t('ad.active')} value={totals.active_loans} tone="amber" sub={t('ad.activeSub', { n: totals.overdue_loans })} />
        <StatCard icon="📱" label={t('ad.digital')} value={totals.digital_files} tone="emerald" sub={t('ad.digitalSub', { n: totals.active_digital_loans })} />
        <StatCard icon="⏳" label={t('ad.waiting')} value={totals.waiting_reservations} tone="violet" />
        <StatCard icon="💰" label={t('ad.fines')} value={`${totals.outstanding_fines.toLocaleString()} ${t('c.baht')}`} tone="red" />
        <StatCard icon="⏱️" label={t('ad.reading')} value={t('ad.minutes', { n: data.reading_minutes })} tone="blue" />
        <StatCard icon="🔄" label={t('ad.week')} value={data.circulation.slice(-7).reduce((s, d) => s + d.count, 0)} tone="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card min-w-0 p-5">
          <h2 className="mb-4 font-semibold">{t('ad.chart')}</h2>
          <BarChart data={data.circulation} />
        </div>

        <div className="card min-w-0 p-5">
          <h2 className="mb-4 font-semibold">{t('ad.topBooks')}</h2>
          <ol className="space-y-3">
            {data.topBooks.map((b, i) => (
              <li key={b.id} className="flex items-center gap-3">
                <span className="w-6 text-center text-sm font-bold text-slate-400">{i + 1}</span>
                <Cover path={b.cover_path} title={b.title} className="h-12 w-9" />
                <Link to={`/books/${b.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-blue-700 dark:hover:text-blue-400">{b.title}</Link>
                <span className="badge bg-blue-100 text-blue-700">{t('ad.times', { n: b.borrow_count })}</span>
              </li>
            ))}
            {data.topBooks.length === 0 && <p className="text-sm text-slate-400">{t('ad.noData')}</p>}
          </ol>
        </div>

        <div className="card min-w-0 p-5">
          <h2 className="mb-4 font-semibold">{t('ad.topDigital')}</h2>
          <ol className="space-y-3">
            {data.topDigital.map((b, i) => (
              <li key={`${b.book_id}-${b.format}`} className="flex items-center gap-3">
                <span className="w-6 text-center text-sm font-bold text-slate-400">{i + 1}</span>
                <Cover path={b.cover_path} title={b.title} className="h-12 w-9" />
                <div className="min-w-0 flex-1">
                  <Link to={`/books/${b.book_id}`} className="block truncate text-sm font-medium hover:text-blue-700 dark:hover:text-blue-400">{b.title}</Link>
                  <StatusBadge value={b.format} />
                </div>
                <span className="badge bg-fuchsia-100 text-fuchsia-700">{t('ad.times', { n: b.read_count })}</span>
              </li>
            ))}
            {data.topDigital.length === 0 && <p className="text-sm text-slate-400">{t('ad.noData')}</p>}
          </ol>
        </div>

        <div className="card min-w-0 p-5">
          <h2 className="mb-4 font-semibold">{t('ad.overdueTitle')}</h2>
          {overdue.length === 0 ? (
            <p className="py-6 text-center text-sm text-emerald-600">{t('ad.noOverdue')}</p>
          ) : (
            <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="th">{t('ad.member')}</th>
                  <th className="th">{t('ad.book')}</th>
                  <th className="th">{t('ad.due')}</th>
                  <th className="th">{t('ad.accrued')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {overdue.map((l) => {
                  const info = dueInfo(l.due_date);
                  return (
                    <tr key={l.id}>
                      <td className="td">
                        <div className="font-medium">{l.full_name}</div>
                        <div className="text-xs text-slate-400">@{l.username}</div>
                      </td>
                      <td className="td max-w-[180px] truncate">{l.title}</td>
                      <td className="td">
                        <span className="text-xs text-red-600">
                          {info.overdue ? t('sh.overdue', { n: info.days }) : info.days === 0 ? t('sh.dueToday') : t('sh.left', { n: info.days })}
                        </span>
                        <div className="text-[10px] text-slate-400">{fmtDate(l.due_date + 'T00:00:00')}</div>
                      </td>
                      <td className="td font-semibold text-red-600">{l.accrued_fine} {t('c.baht')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
        </div>
      </div>
    </div>
  );
}
