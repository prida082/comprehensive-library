import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, avatarUrl, coverUrl, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { Cover, EmptyState, Modal, Spinner, StatusBadge, useToast } from '../components/ui.jsx';
import RatingStars from '../components/RatingStars.jsx';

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
  const [reviews, setReviews] = useState(null);
  const [related, setRelated] = useState([]);
  const [myRating, setMyRating] = useState(0);
  const [myComment, setMyComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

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

      api(`/books/${id}/reviews`).then((d) => {
        setReviews(d);
        if (d.mine) {
          setMyRating(d.mine.rating);
          setMyComment(d.mine.comment || '');
        }
      }).catch(() => setReviews({ items: [], avg: 0, count: 0, mine: null, can_review: false }));
      api(`/books/${id}/related`).then((d) => setRelated(d.items)).catch(() => {});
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

  const toggleFavorite = async () => {
    setBusy(true);
    try {
      const d = await api(`/favorites/${book.id}`, { method: book.favorited ? 'DELETE' : 'POST' });
      setBook((b) => ({ ...b, favorited: d.favorited }));
      toast(d.favorited ? t('fv.saved') : t('fv.removed'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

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

  const saveReview = async () => {
    if (!myRating) return toast(t('rv.noRating'), 'error');
    setSavingReview(true);
    try {
      const d = await api(`/books/${book.id}/reviews`, { method: 'POST', json: { rating: myRating, comment: myComment } });
      toast(t('rv.saved'), 'success');
      setReviews((r) => ({ ...r, mine: d.review, avg: d.avg, count: d.count }));
      setBook((b) => ({ ...b, avg_rating: d.avg, review_count: d.count }));
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setSavingReview(false);
    }
  };

  const deleteReview = async () => {
    if (!reviews?.mine || !window.confirm(t('rv.deleteConfirm'))) return;
    try {
      await api(`/books/${book.id}/reviews/${reviews.mine.id}`, { method: 'DELETE' });
      toast(t('rv.deleted'), 'success');
      setMyRating(0);
      setMyComment('');
      await load();
    } catch (e) {
      toast(e.message, 'error');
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

        {/* min-w-0: let this grid item shrink below the copies table's min width —
            otherwise the 640px table forces the whole page wider than a phone screen */}
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold">{book.title}</h1>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{book.author}</p>
              {book.review_count > 0 && (
                <div className="mt-1.5">
                  <RatingStars value={book.avg_rating} count={book.review_count} />
                </div>
              )}
            </div>
            <button
              onClick={toggleFavorite}
              disabled={busy}
              title={book.favorited ? t('fv.remove') : t('fv.add')}
              className="shrink-0 rounded-full px-3 py-1.5 text-2xl transition-transform hover:scale-110"
            >
              {book.favorited ? '❤️' : '🤍'}
            </button>
          </div>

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
                    <th className="th">{t('br.name')}</th>
                    <th className="th">{t('bd.location')}</th>
                    <th className="th">{t('bd.status')}</th>
                    <th className="th"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {book.items.map((i) => (
                    <tr key={i.id}>
                      <td className="td font-mono text-xs">{i.barcode}</td>
                      <td className="td">{i.branch_name || t('br.main')}</td>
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

          {/* ---------- reviews ---------- */}
          <div className="mt-8">
            <h2 className="mb-3 font-semibold">{t('rv.section', { n: reviews?.count ?? 0 })}</h2>

            {/* my review form */}
            {reviews && (
              reviews.can_review || reviews.mine ? (
                <div className="card mb-4 p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{reviews.mine ? t('rv.mine') : t('rv.write')}</h3>
                    <div className="flex items-center gap-3">
                      <RatingStars value={myRating} onChange={setMyRating} size="text-xl" />
                      {reviews.mine && (
                        <button onClick={deleteReview} className="text-xs text-red-400 hover:text-red-600">{t('c.delete')}</button>
                      )}
                    </div>
                  </div>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder={t('rv.placeholder')}
                    value={myComment}
                    onChange={(e) => setMyComment(e.target.value)}
                  />
                  <div className="mt-2 flex justify-end">
                    <button className="btn-primary btn-sm" disabled={savingReview} onClick={saveReview}>{t('rv.post')}</button>
                  </div>
                </div>
              ) : (
                <p className="mb-4 rounded-lg bg-slate-50 px-4 py-2.5 text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  {t('rv.needBorrow')}
                </p>
              )
            )}

            {/* review list */}
            {reviews && reviews.items.length === 0 && <p className="text-sm text-slate-400">{t('rv.none')}</p>}
            <ul className="space-y-3">
              {(reviews?.items || []).map((r) => (
                <li key={r.id} className="card flex gap-3 p-4">
                  {r.avatar_path ? (
                    <img src={avatarUrl(r.avatar_path)} alt={r.full_name} className="h-9 w-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-700 to-blue-500 text-sm font-bold text-white">
                      {(r.full_name || '?').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">{r.full_name}</span>
                      <RatingStars value={r.rating} size="text-xs" />
                      <span className="text-[11px] text-slate-400">{fmtDate(r.updated_at)}</span>
                    </div>
                    {r.comment && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.comment}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* ---------- related ---------- */}
          {related.length > 0 && (
            <div className="mt-10">
              <h2 className="mb-3 font-semibold">{t('rl.section')}</h2>
              <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
                {related.slice(0, 6).map((b) => (
                  <BookCardMini key={b.id} book={b} />
                ))}
              </div>
            </div>
          )}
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

// compact card for related books (no favorite toggle — keep detail page light)
function BookCardMini({ book }) {
  const { t } = useSettings();
  return (
    <Link to={`/books/${book.id}`} className="card group overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative aspect-[2/3] overflow-hidden bg-slate-200 dark:bg-slate-800">
        {coverUrl(book.cover_path) ? (
          <img src={coverUrl(book.cover_path)} alt={book.title} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-800 to-blue-500 p-3 text-center">
            <span className="text-xs font-semibold text-white">{book.title}</span>
          </div>
        )}
      </div>
      <div className="p-2">
        <h3 className="line-clamp-2 text-xs font-semibold leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400">{book.title}</h3>
        <div className="mt-1 flex items-center justify-between">
          <RatingStars value={book.avg_rating || 0} count={book.review_count} size="text-[10px]" />
          <span className={`text-[10px] font-semibold ${book.copies_available > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {t('cat.avail', { a: book.copies_available, t: book.copies_total })}
          </span>
        </div>
      </div>
    </Link>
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
