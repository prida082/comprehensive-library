import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, coverUrl, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import BookCard from '../components/BookCard.jsx';
import { Cover, dueInfo, EmptyState, Spinner, StatusBadge, useToast } from '../components/ui.jsx';

export default function MyShelfPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const [tab, setTab] = useState('active');
  const [loans, setLoans] = useState(null);
  const [reservations, setReservations] = useState(null);
  const [digital, setDigital] = useState(null);
  const [favorites, setFavorites] = useState(null);

  const loadLoans = useCallback(async () => {
    setLoans(await api(`/loans?status=${tab === 'active' ? 'active' : 'returned'}`));
  }, [tab]);

  const loadOthers = useCallback(() => {
    api('/reservations').then((d) => setReservations(d.items)).catch(() => setReservations([]));
    api('/digital/loans/mine').then((d) => setDigital(d.items)).catch(() => setDigital([]));
    api('/favorites').then((d) => setFavorites(d.items)).catch(() => setFavorites([]));
  }, []);

  useEffect(() => {
    setLoans(null);
    loadLoans().catch((e) => toast(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    loadOthers();
  }, [loadOthers]);

  const doReturn = async (loanId) => {
    try {
      const { fine, overdue_days } = await api(`/loans/${loanId}/return`, { method: 'POST' });
      toast(fine > 0 ? t('sh.returnedWithFine', { n: overdue_days, a: fine }) : t('sh.returnedOk'), 'success');
      loadLoans();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doRenew = async (loanId) => {
    try {
      const { loan } = await api(`/loans/${loanId}/renew`, { method: 'POST' });
      toast(t('sh.renewedOk', { d: fmtDate(loan.due_date + 'T00:00:00') }), 'success');
      loadLoans();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doCancelReservation = async (id) => {
    try {
      await api(`/reservations/${id}`, { method: 'DELETE' });
      toast(t('sh.cancelledOk'), 'success');
      loadOthers();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const releaseDigital = async (id) => {
    try {
      await api(`/digital/loans/${id}/release`, { method: 'POST' });
      toast(t('sh.releasedOk'), 'success');
      loadOthers();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const tabs = [[ 'active', t('sh.tabActive')], ['returned', t('sh.tabHistory')], ['reservations', t('sh.tabRes')], ['digital', t('sh.tabDigital')], ['favorites', t('fv.tab')]];

  const fmtRoute = { pdf: (id) => `/read/pdf/${id}`, epub: (id) => `/read/epub/${id}`, audio: (id) => `/listen/${id}` };

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">{t('sh.title')}</h1>

      <div className="mb-6 flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* physical loans */}
      {loans && (tab === 'active' || tab === 'returned') && (
        loans.items.length === 0 ? (
          <EmptyState
            icon="📚"
            title={tab === 'active' ? t('sh.noActive') : t('sh.noHistory')}
            hint={t('sh.hintPick')}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {loans.items.map((l) => {
              const info = tab === 'active' ? dueInfo(l.due_date) : null;
              return (
                <div key={l.id} className="card flex gap-4 p-4">
                  <Cover path={l.cover_path} title={l.title} className="h-28 w-20 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/books/${l.book_id}`} className="line-clamp-2 font-semibold hover:text-blue-700 dark:hover:text-blue-400">{l.title}</Link>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{l.author}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500">{l.barcode}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {tab === 'active' ? (
                        <>
                          <span className={`badge ${info.overdue ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {info.overdue ? t('sh.overdue', { n: info.days }) : info.days === 0 ? t('sh.dueToday') : t('sh.left', { n: info.days })}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">{t('sh.due', { d: fmtDate(l.due_date + 'T00:00:00') })}</span>
                        </>
                      ) : (
                        <>
                          <StatusBadge value="returned" />
                          <span className="text-slate-500 dark:text-slate-400">{t('sh.returnedOn', { d: fmtDate(l.returned_at) })}</span>
                          {l.fine_amount > 0 && (
                            <span className={`badge ${l.fine_paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                              {t('sh.fine', { a: l.fine_amount })}{l.fine_paid ? t('sh.finePaid') : t('sh.fineUnpaid')}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    {tab === 'active' && (
                      <div className="mt-3 flex gap-2">
                        <button className="btn-secondary btn-sm" onClick={() => doRenew(l.id)}>{t('sh.renew')}</button>
                        <button className="btn-primary btn-sm" onClick={() => doReturn(l.id)}>{t('sh.return')}</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* reservations */}
      {tab === 'reservations' && (
        reservations === null ? <Spinner /> :
        reservations.length === 0 ? (
          <EmptyState icon="⏳" title={t('sh.noRes')} hint={t('sh.hintRes')} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {reservations.map((r) => (
              <div key={r.id} className="card flex gap-4 p-4">
                <Cover path={r.cover_path} title={r.title} className="h-24 w-16 shrink-0" />
                <div className="flex-1">
                  <Link to={`/books/${r.book_id}`} className="font-semibold hover:text-blue-700 dark:hover:text-blue-400">{r.title}</Link>
                  <div className="mt-2 flex items-center gap-2">
                    <StatusBadge value={r.status} />
                    {r.status === 'waiting' && <span className="text-xs text-slate-500 dark:text-slate-400">{t('sh.pos', { n: r.queue_position })}</span>}
                    {r.status === 'ready' && <span className="text-xs text-red-500">{t('sh.pickupUntil', { d: fmtDate(r.expires_at) })}</span>}
                  </div>
                  {['waiting', 'ready'].includes(r.status) && (
                    <button className="btn-danger btn-sm mt-3" onClick={() => doCancelReservation(r.id)}>{t('sh.cancelRes')}</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* favorites */}
      {tab === 'favorites' && (
        favorites === null ? <Spinner /> :
        favorites.length === 0 ? (
          <EmptyState icon="❤️" title={t('fv.empty')} hint={t('fv.hint')} />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {favorites.map((b) => (
              <BookCard key={b.id} book={b} onFavChange={(id, fav) => !fav && setFavorites((list) => (list || []).filter((x) => x.id !== id))} />
            ))}
          </div>
        )
      )}

      {/* digital loans */}
      {tab === 'digital' && (
        digital === null ? <Spinner /> :
        digital.length === 0 ? (
          <EmptyState icon="📱" title={t('sh.noDigital')} hint={t('sh.hintDigital')} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {digital.map((l) => (
              <div key={l.id} className="card flex gap-4 p-4">
                <Cover path={l.cover_path} title={l.title} className="h-24 w-16 shrink-0" />
                <div className="flex-1">
                  <Link to={`/books/${l.book_id}`} className="font-semibold hover:text-blue-700 dark:hover:text-blue-400">{l.title}</Link>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge value={l.format} />
                    {l.active ? (
                      l.expires_at > new Date().toISOString() ? (
                        <span className="badge bg-blue-100 text-blue-700">{t('sh.expires', { d: fmtDate(l.expires_at) })}</span>
                      ) : (
                        <span className="badge bg-red-100 text-red-700">{t('sh.expired')}</span>
                      )
                    ) : (
                      <span className="badge bg-slate-200 text-slate-600">{t('sh.released')}</span>
                    )}
                  </div>
                  {l.active && l.expires_at > new Date().toISOString() && (
                    <div className="mt-3 flex gap-2">
                      <Link className="btn-primary btn-sm" to={fmtRoute[l.format](l.ebook_file_id)}>
                        {l.format === 'audio' ? t('sh.listenCont') : t('sh.readCont')}
                      </Link>
                      <button className="btn-secondary btn-sm" onClick={() => releaseDigital(l.id)}>{t('sh.release')}</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
