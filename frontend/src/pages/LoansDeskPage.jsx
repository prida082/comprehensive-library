import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { Cover, dueInfo, EmptyState, Modal, Spinner, StatusBadge, useToast } from '../components/ui.jsx';
import { promptPayPayload } from '../lib/promptpay.js';

export default function LoansDeskPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const [activeLoans, setActiveLoans] = useState(null);
  const [overdue, setOverdue] = useState([]);
  const [unpaidFines, setUnpaidFines] = useState([]);
  const [barcode, setBarcode] = useState('');
  const [scanned, setScanned] = useState([]); // [{ id, item }]
  const [memberName, setMemberName] = useState('');
  const [member, setMember] = useState(null);
  const [sessionCount, setSessionCount] = useState(0);
  const [payLoan, setPayLoan] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, o, r] = await Promise.all([
      api('/loans?status=active'),
      api('/reports/overdue'),
      api('/loans?status=returned'),
    ]);
    setActiveLoans(a.items);
    setOverdue(o.items);
    setUnpaidFines(r.items.filter((l) => l.fine_amount > 0 && !l.fine_paid));
  }, []);

  useEffect(() => {
    load().catch((e) => toast(e.message, 'error'));
    api('/settings').then((d) => setSettings(d.settings)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scanItem = async () => {
    const bc = barcode.trim();
    if (!bc) return;
    setBarcode('');
    if (scanned.some((s) => s.item.barcode === bc.toUpperCase())) {
      toast(t('dk.dupScan'), 'error');
      return;
    }
    try {
      const d = await api(`/items/by-barcode/${encodeURIComponent(bc)}`);
      if (d.activeLoan) {
        toast(`${d.item.title} — ${t('dk.heldBy')}: ${d.activeLoan.full_name}`, 'error');
        return;
      }
      if (d.item.status !== 'available') {
        toast(`${d.item.title} — ${t(`st.${d.item.status}`)}`, 'error');
        return;
      }
      setScanned((list) => [...list, d]);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const findMember = async () => {
    if (!memberName.trim()) return;
    setMember(null);
    try {
      const d = await api(`/users?search=${encodeURIComponent(memberName.trim())}&role=member`);
      const u = d.items.find((x) => x.username === memberName.trim().toLowerCase()) || d.items[0];
      if (!u) {
        toast(t('mb.none'), 'error');
        return;
      }
      setMember(u);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const checkoutAll = async () => {
    if (!member || scanned.length === 0) return;
    setBusy(true);
    try {
      const d = await api('/loans/batch', { method: 'POST', json: { items: scanned.map((s) => s.item.id), userId: member.id } });
      const ok = d.results.filter((r) => r.ok);
      const failed = d.results.filter((r) => !r.ok);
      if (ok.length) {
        toast(`${t('dk.checkedSummary', { n: ok.length })} — ${t('dk.due')} ${fmtDate(ok[0].loan.due_date + 'T00:00:00')}`, 'success');
        setSessionCount((c) => c + ok.length);
      }
      failed.forEach((r) => toast(r.error, 'error'));
      setScanned([]);
      load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const doReturn = async (loanId) => {
    try {
      const { fine, overdue_days, reserved_for } = await api(`/loans/${loanId}/return`, { method: 'POST' });
      toast(
        fine > 0
          ? t('dk.returnedFine', { n: overdue_days, a: fine })
          : reserved_for
            ? t('dk.returnedHeld', { n: reserved_for })
            : t('dk.returnedOk'),
        'success'
      );
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doRenew = async (loanId) => {
    try {
      const { loan } = await api(`/loans/${loanId}/renew`, { method: 'POST' });
      toast(t('sh.renewedOk', { d: fmtDate(loan.due_date + 'T00:00:00') }), 'success');
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const payFine = async () => {
    try {
      await api(`/loans/${payLoan.id}/pay`, { method: 'POST', json: { amount: Number(payAmount), method: payMethod } });
      toast(t('dk.paidOk', { a: payAmount, m: payMethod === 'qr' ? t('dk.promptpay') : t(`dk.${payMethod}`) }), 'success');
      setPayLoan(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  // PromptPay QR payload for the current fine
  const ppPayload = payMethod === 'qr' && settings?.promptpay_id
    ? promptPayPayload(settings.promptpay_id, Number(payAmount) || 0)
    : null;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">{t('dk.title')}</h1>

      {/* ---------- checkout ---------- */}
      <div className="card mb-6 p-5">
        <h2 className="mb-4 font-semibold">{t('dk.checkout')}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <label className="label">{t('dk.scan')}</label>
            <div className="flex gap-2">
              <input
                className="input font-mono"
                placeholder={t('dk.barcodePh')}
                value={barcode}
                autoFocus
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && scanItem()}
              />
              <button className="btn-secondary" onClick={scanItem}>{t('dk.find')}</button>
            </div>

            {/* scanned list */}
            {scanned.length > 0 && (
              <ul className="mt-3 space-y-2">
                {scanned.map((s) => (
                  <li key={s.item.id} className="flex items-center gap-3 rounded-lg bg-white p-2.5 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                    <Cover path={s.item.cover_path} title={s.item.title} className="h-12 w-8" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{s.item.title}</div>
                      <div className="font-mono text-xs text-slate-400">{s.item.barcode}</div>
                    </div>
                    <button
                      className="text-xs text-red-400 hover:text-red-600"
                      onClick={() => setScanned((list) => list.filter((x) => x.item.id !== s.item.id))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {sessionCount > 0 && scanned.length === 0 && (
              <p className="mt-3 text-xs text-emerald-600">{t('dk.batchNote')} · {t('dk.checkedSummary', { n: sessionCount })}</p>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <label className="label">{t('dk.member')}</label>
            <div className="flex gap-2">
              <input
                className="input"
                placeholder={t('dk.memberPh')}
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && findMember()}
              />
              <button className="btn-secondary" onClick={findMember}>{t('dk.find')}</button>
            </div>
            {member && (
              <div className="mt-3 rounded-lg bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold">{member.full_name}</div>
                    <div className="text-xs text-slate-400">@{member.username}</div>
                  </div>
                  <div className="text-right">
                    <StatusBadge value={member.member_type} />
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('dk.borrowing', { n: member.active_loans })}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-slate-400">{t('dk.batchNote')}</p>
          <button
            className="btn-primary"
            disabled={busy || !member || scanned.length === 0}
            onClick={checkoutAll}
          >
            {t('dk.out')} ({scanned.length})
          </button>
        </div>
      </div>

      {/* ---------- active loans ---------- */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h2 className="font-semibold">{t('dk.active', { n: activeLoans?.length ?? '…', o: overdue.length })}</h2>
        </div>
        {!activeLoans ? (
          <Spinner />
        ) : activeLoans.length === 0 ? (
          <EmptyState icon="🛎️" title={t('dk.noActive')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="th">{t('mg.book')}</th>
                  <th className="th">{t('dk.borrower')}</th>
                  <th className="th">{t('dk.due')}</th>
                  <th className="th">{t('dk.status')}</th>
                  <th className="th">{t('dk.fine')}</th>
                  <th className="th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...activeLoans].sort((a, b) => (a.is_overdue === b.is_overdue ? 0 : a.is_overdue ? -1 : 1)).map((l) => {
                  const info = dueInfo(l.due_date);
                  return (
                    <tr key={l.id} className={l.is_overdue ? 'bg-red-50/60 dark:bg-red-900/20' : ''}>
                      <td className="td">
                        <div className="flex items-center gap-2">
                          <Cover path={l.cover_path} title={l.title} className="h-10 w-7" />
                          <div className="min-w-0">
                            <div className="max-w-[220px] truncate font-medium">{l.title}</div>
                            <div className="font-mono text-[10px] text-slate-400">{l.barcode}</div>
                          </div>
                        </div>
                      </td>
                      <td className="td">
                        <div className="font-medium">{l.full_name}</div>
                        <div className="text-xs text-slate-400">@{l.username} · {t(`type.${l.member_type}`)}</div>
                      </td>
                      <td className="td text-sm">{fmtDate(l.due_date + 'T00:00:00')}</td>
                      <td className="td"><StatusBadge value="active" overdue={l.is_overdue} /></td>
                      <td className="td">
                        {l.fine_amount > 0 ? (
                          l.fine_paid ? (
                            <span className="badge bg-emerald-100 text-emerald-700">{t('dk.paid')}</span>
                          ) : (
                            <button className="btn-danger btn-sm" onClick={() => { setPayLoan(l); setPayAmount(String(l.fine_amount)); }}>
                              💰 {l.fine_amount} {t('c.baht')}
                            </button>
                          )
                        ) : info.overdue ? (
                          <span className="text-xs text-red-500">{t('dk.accrued')}</span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="td">
                        <div className="flex justify-end gap-2">
                          <button className="btn-secondary btn-sm" onClick={() => doRenew(l.id)}>{t('dk.renew')}</button>
                          <button className="btn-success btn-sm" onClick={() => doReturn(l.id)}>{t('dk.return')}</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- unpaid fines ---------- */}
      {unpaidFines.length > 0 && (
        <div className="card mt-6 overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
            <h2 className="font-semibold">{t('dk.unpaidTitle', { n: unpaidFines.length })}</h2>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="th">{t('mg.book')}</th>
                <th className="th">{t('dk.borrower')}</th>
                <th className="th">{t('sh.tabHistory')}</th>
                <th className="th">{t('dk.fine')}</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {unpaidFines.map((l) => (
                <tr key={l.id} className="bg-amber-50/50 dark:bg-amber-900/10">
                  <td className="td">
                    <div className="flex items-center gap-2">
                      <Cover path={l.cover_path} title={l.title} className="h-10 w-7" />
                      <div>
                        <div className="max-w-[220px] truncate font-medium">{l.title}</div>
                        <div className="font-mono text-[10px] text-slate-400">{l.barcode}</div>
                      </div>
                    </div>
                  </td>
                  <td className="td">
                    <div className="font-medium">{l.full_name}</div>
                    <div className="text-xs text-slate-400">@{l.username}</div>
                  </td>
                  <td className="td text-sm">{fmtDate(l.returned_at)}</td>
                  <td className="td font-semibold text-red-600">{l.fine_amount} {t('c.baht')}</td>
                  <td className="td text-right">
                    <button className="btn-danger btn-sm" onClick={() => { setPayLoan(l); setPayAmount(String(l.fine_amount)); }}>
                      {t('dk.collect')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      {/* ---------- pay fine modal ---------- */}
      <Modal open={!!payLoan} onClose={() => setPayLoan(null)} title={t('dk.payTitle')}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('dk.payOf', { n: payLoan?.full_name, t: payLoan?.title })}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="label">{t('dk.amount')}</label>
            <input className="input" type="number" min="0" step="0.5" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
          </div>
          <div>
            <label className="label">{t('dk.method')}</label>
            <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="cash">{t('dk.cash')}</option>
              <option value="transfer">{t('dk.transfer')}</option>
              <option value="qr">{t('dk.promptpay')}</option>
            </select>
          </div>
        </div>

        {payMethod === 'qr' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/60">
            {ppPayload ? (
              <>
                <div className="mx-auto w-fit rounded-lg bg-white p-3">
                  <QRCodeSVG value={ppPayload} size={180} level="M" />
                </div>
                <p className="mt-3 text-sm font-semibold">{t('dk.scanHint', { a: Number(payAmount || 0).toFixed(2) })}</p>
                {settings?.promptpay_name && (
                  <p className="text-xs text-slate-400">{t('dk.payee', { n: settings.promptpay_name })}</p>
                )}
              </>
            ) : (
              <p className="py-4 text-sm text-amber-600">{t('dk.noPromptpay')}</p>
            )}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setPayLoan(null)}>{t('c.cancel')}</button>
          <button className="btn-primary" onClick={payFine}>{t('dk.confirmPay')}</button>
        </div>
      </Modal>
    </div>
  );
}
