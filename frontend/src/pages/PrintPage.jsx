import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { barcodeSvg } from '../lib/barcode.js';
import { EmptyState, Spinner } from '../components/ui.jsx';

// Print-friendly report views (staff). Browsers' "Save as PDF" handles Thai text
// natively, so printing beats generating PDFs server-side.
export default function PrintPage() {
  const { what } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useSettings();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = `Print — ${what}`;
  }, [what]);

  useEffect(() => {
    (async () => {
      try {
        if (what === 'labels') {
          const bookId = params.get('bookId');
          const book = await api(`/books/${bookId}`);
          setData({ book, items: book.items });
        } else if (what === 'books') {
          setData(await api('/books?limit=48'));
        } else if (what === 'members') {
          setData(await api('/reports/members'));
        } else if (what === 'overdue') {
          setData(await api('/reports/overdue'));
        } else {
          setError('unknown report');
        }
      } catch (e) {
        setError(e.message);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [what, params]);

  if (error) return <EmptyState icon="⚠️" title={error} />;
  if (!data) return <Spinner />;

  const printed = t('pr.date', { d: new Date().toLocaleString() });

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-white dark:text-slate-900">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          header, footer { display: none !important; }
          body { background: white; }
        }
      `}</style>

      <div className="mx-auto max-w-4xl p-6">
        {/* toolbar (hidden when printing) */}
        <div className="no-print mb-6 flex items-center justify-between">
          <button onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:underline">← {t('c.back')}</button>
          <button onClick={() => window.print()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            {t('pr.print')}
          </button>
        </div>

        {what === 'labels' ? <Labels data={data} t={t} /> : <Report what={what} data={data} t={t} printed={printed} />}
      </div>
    </div>
  );
}

function ReportHeader({ title, printed }) {
  return (
    <div className="mb-4 border-b-2 border-slate-800 pb-3">
      <h1 className="text-xl font-bold">📚 {title}</h1>
      <p className="text-xs text-slate-500">{printed}</p>
    </div>
  );
}

/* ---------- data tables ---------- */

function Report({ what, data, t, printed }) {
  // /export/:what only returns CSV; for print views fetch JSON equivalents
  return (
    <>
      <ReportHeader
        title={what === 'books' ? t('mg.title') : what === 'members' ? t('mb.title') : what === 'loans' ? t('dk.title') : t('ad.overdueTitle')}
        printed={printed}
      />
      {what === 'books' && <BooksTable items={data.items} t={t} />}
      {what === 'members' && <MembersTable items={data.items} t={t} />}
      {what === 'overdue' && <OverdueTable items={data.items} t={t} />}
    </>
  );
}

function BooksTable({ items, t }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-300 text-left">
          <th className="py-1.5 pr-2">#</th>
          <th className="py-1.5 pr-2">{t('mg.book')}</th>
          <th className="py-1.5 pr-2">{t('bd.isbn')}</th>
          <th className="py-1.5 pr-2">{t('mg.category')}</th>
          <th className="py-1.5 pr-2">{t('mg.copies')}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((b, i) => (
          <tr key={b.id} className="border-b border-slate-100">
            <td className="py-1.5 pr-2 text-slate-400">{i + 1}</td>
            <td className="py-1.5 pr-2">
              <div className="font-medium">{b.title}</div>
              <div className="text-xs text-slate-500">{b.author}</div>
            </td>
            <td className="py-1.5 pr-2 font-mono text-xs">{b.isbn || '-'}</td>
            <td className="py-1.5 pr-2">{b.category || '-'}</td>
            <td className="py-1.5 pr-2">{b.copies_available}/{b.copies_total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MembersTable({ items, t }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-300 text-left">
          <th className="py-1.5 pr-2">#</th>
          <th className="py-1.5 pr-2">{t('ad.member')}</th>
          <th className="py-1.5 pr-2">{t('reg.email')}</th>
          <th className="py-1.5 pr-2">{t('mb.type')}</th>
          <th className="py-1.5 pr-2">{t('mb.status')}</th>
          <th className="py-1.5 pr-2">{t('mb.borrowing')}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((u, i) => (
          <tr key={u.id} className="border-b border-slate-100">
            <td className="py-1.5 pr-2 text-slate-400">{i + 1}</td>
            <td className="py-1.5 pr-2">
              <div className="font-medium">{u.full_name}</div>
              <div className="text-xs text-slate-500">@{u.username}</div>
            </td>
            <td className="py-1.5 pr-2 text-xs">{u.email}</td>
            <td className="py-1.5 pr-2">{t(`type.${u.member_type}`)}</td>
            <td className="py-1.5 pr-2">{t(`st.${u.status}`)}</td>
            <td className="py-1.5 pr-2">{u.active_loans ?? '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OverdueTable({ items, t }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-slate-300 text-left">
          <th className="py-1.5 pr-2">{t('ad.member')}</th>
          <th className="py-1.5 pr-2">{t('ad.book')}</th>
          <th className="py-1.5 pr-2">{t('ad.due')}</th>
          <th className="py-1.5 pr-2">{t('ad.accrued')}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((l) => (
          <tr key={l.id} className="border-b border-slate-100">
            <td className="py-1.5 pr-2">
              <div className="font-medium">{l.full_name}</div>
              <div className="text-xs text-slate-500">@{l.username} · {l.email}</div>
            </td>
            <td className="py-1.5 pr-2">
              {l.title}
              <div className="font-mono text-xs text-slate-500">{l.barcode}</div>
            </td>
            <td className="py-1.5 pr-2">
              {fmtDate(l.due_date + 'T00:00:00')}
              <div className="text-xs text-red-600">{t('sh.overdue', { n: l.overdue_days })}</div>
            </td>
            <td className="py-1.5 pr-2 font-semibold">{l.accrued_fine} บาท</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------- barcode labels ---------- */

function Labels({ data, t }) {
  const { book, items } = data;
  return (
    <>
      <h1 className="mb-1 text-lg font-bold">{t('pr.labelsTitle', { t: book.title })}</h1>
      <p className="mb-4 text-xs text-slate-500">{t('pr.total', { n: items.length })}</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item) => {
          const svg = barcodeSvg(item.barcode, { height: 40, moduleWidth: 1.6 });
          return (
            <div key={item.id} className="rounded-lg border border-slate-300 p-3 text-center">
              <div className="mb-1 truncate text-[11px] font-semibold" title={book.title}>{book.title}</div>
              <div className="mb-2 truncate text-[10px] text-slate-500">
                {item.location || ''}{item.branch_name ? ` · ${item.branch_name}` : ''}
              </div>
              {svg && <div className="flex justify-center [&>svg]:h-10 [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />}
              <div className="mt-1 font-mono text-[10px] tracking-widest">{item.barcode}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
