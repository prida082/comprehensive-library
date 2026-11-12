import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, coverUrl, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { Cover, EmptyState, Modal, Spinner, StatusBadge, useToast } from '../components/ui.jsx';

const FORMAT_ROUTE = { pdf: (id) => `/read/pdf/${id}`, epub: (id) => `/read/epub/${id}`, audio: (id) => `/listen/${id}` };
const FORMAT_LABEL = { pdf: 'bd.readNow', epub: 'bd.readNow', audio: 'bd.listenNow' };

export default function BookDetailPage() {
  const { id } = useParams();
  const { t } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [book, setBook] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [access, setAccess] = useState({}); // fileId → { can_stream }
  const [myReservations, setMyReservations] = useState([]);
  const [reserveOpen, setReserveOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const b = await api(`/books/${id}`);
      setBook(b);
      const entries = await Promise.all(
        b.files.map(async (f) => [f.id, await api(`/digital/files/${f.id}/access`).catch(() => ({ can_stream: false }))])
      );
      setAccess(Object.fromEntries(entries));
      const mine = await api('/reservations').catch(() => ({ items: [] }));
      setMyReservations(mine.items.filter((r) => r.book_id === b.id && ['waiting', 'ready'].includes(r.status)));
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) return <EmptyState icon="⚠️" title={error} />;
  if (!book) return <Spinner />;

  const available = book.items.filter((i) => i.status === 'available');
  const alreadyReserved = myReservations.length > 0;

  const borrow = async (itemId) => {
    setBusy(true);
    try {
      const { loan } = await api('/loans', { method: 'POST', json: { itemId } });
      toast(t('bd.borrowedOk', { d: fmtDate(loan.due_date + 'T00:00:00') }), 'success');
      await load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const reserve = async () => {
    setBusy(true);
    try {
      const { reservation } = await api('/reservations', { method: 'POST', json: { bookId: book.id } });
      toast(`${t('sh.pos', { n: reservation.queue_position })}`, 'success');
      setReserveOpen(false);
      await load();
    } catch (e) {
      toast(e.message, 'error');
      setReserveOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const borrowDigital = async (fileId) => {
    setBusy(true);
    try {
      await api('/digital/loans', { method: 'POST', json: { ebookFileId: fileId } });
      toast(t('bd.borrowDigital'), 'success');
      navigate(FORMAT_ROUTE[book.files.find((f) => f.id === fileId)?.format](fileId));
    } catch (e) {
      if (e.status === 409 && e.message.includes('ยืมสื่อนี้อยู่แล้ว')) {
        navigate(FORMAT_ROUTE[book.files.find((f) => f.id === fileId)?.format](fileId));
      } else {
        toast(e.message, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button onClick={() => navigate(-1)} className="mb-4 text-sm text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400">
        {t('c.back')} ←
      </button>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <div>
          {coverUrl(book.cover_path) ? (
            <img src={coverUrl(book.cover_path)} alt={book.title} className="w-full rounded-xl border border-slate-200 shadow dark:border-slate-800" />
          ) : (
            <div className="flex aspect-[2/3] items-center justify-center rounded-xl bg-gradient-to-br from-blue-800 to-blue-500 p-4 text-center font-semibold text-white">
              {book.title}
            </div>
          )}
        </div>

        <div>
          <h1 className="text-2xl font-bold">{book.title}</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{book.author}</p>

          <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/60 sm:grid-cols-3">
            <Meta label={t('bd.isbn')} value={book.isbn} />
            <Meta label={t('bd.category')} value={book.category} />
            <Meta label={t('bd.ddc')} value={book.ddc} />
            <Meta label={t('bd.publisher')} value={book.publisher} />
            <Meta label={t('bd.year')} value={book.pub_year} />
            <Meta label={t('bd.language')} value={book.language} />
          </div>

          {book.description && <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">{book.description}</p>}

          {/* ---------- digital ---------- */}
          {book.files.length > 0 && (
            <div className="mt-6">
              <h2 className="mb-3 font-semibold">{t('bd.digital')}</h2>
              <div className="flex flex-wrap gap-3">
                {book.files.map((f) => {
                  const canStream = access[f.id]?.can_stream;
                  return (
                    <div key={f.id} className="card flex items-center gap-3 p-3">
                      <StatusBadge value={f.format} />
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {f.format === 'audio' && f.duration_seconds ? t('bd.seconds', { n: Math.round(f.duration_seconds) }) : f.pages ? t('bd.pages', { n: f.pages }) : '—'}
                      </div>
                      {canStream ? (
                        <Link className="btn-primary btn-sm" to={FORMAT_ROUTE[f.format](f.id)}>
                          {t(FORMAT_LABEL[f.format])}
                        </Link>
                      ) : (
                        <button className="btn-secondary btn-sm" disabled={busy} onClick={() => borrowDigital(f.id)}>
                          {t('bd.borrowDigital')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{t('bd.drmNote')}</p>
            </div>
          )}

          {/* ---------- physical ---------- */}
          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">{t('bd.copies', { n: book.items.length })}</h2>
              <div className="flex gap-2">
                {available.length > 0 && (
                  <button className="btn-primary btn-sm" disabled={busy} onClick={() => borrow(available[0].id)}>
                    {t('bd.borrow')}
                  </button>
                )}
                {available.length === 0 && !alreadyReserved && (
                  <button className="btn-secondary btn-sm" disabled={busy} onClick={() => setReserveOpen(true)}>
                    {t('bd.reserve')}
                  </button>
                )}
              </div>
            </div>
            {alreadyReserved && (
              <div className="mb-3 rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                {myReservations[0].status === 'ready' ? t('bd.myResReady') : t('bd.myResQueue', { n: myReservations[0].queue_position })}
              </div>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full min-w-[640px]">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="th">{t('bd.barcode')}</th>
                    <th className="th">{t('bd.location')}</th>
                    <th className="th">{t('bd.status')}</th>
                    <th className="th"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {book.items.map((i) => (
                    <tr key={i.id}>
                      <td className="td font-mono text-xs">{i.barcode}</td>
                      <td className="td">{i.location || '-'}</td>
                      <td className="td"><StatusBadge value={i.status} /></td>
                      <td className="td text-right">
                        {i.status === 'available' && (
                          <button className="btn-secondary btn-sm" disabled={busy} onClick={() => borrow(i.id)}>
                            {t('bd.borrowThis')}
                          </button>
                        )}
                        {i.status === 'reserved' && i.barcode === myReservations[0]?.held_barcode && (
                          <button className="btn-primary btn-sm" disabled={busy} onClick={() => borrow(i.id)}>
                            {t('bd.pickup')}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {book.reservations_waiting > 0 && (
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">{t('bd.waitingCount', { n: book.reservations_waiting })}</p>
            )}
          </div>
        </div>
      </div>

      <Modal open={reserveOpen} onClose={() => setReserveOpen(false)} title={t('bd.reserveTitle')}>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('bd.reserveInfo', { title: book.title })}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setReserveOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy} onClick={reserve}>{t('bd.reserveConfirm')}</button>
        </div>
      </Modal>
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</div>
      <div className="font-medium text-slate-700 dark:text-slate-200">{value || '-'}</div>
    </div>
  );
}
