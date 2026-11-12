import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { Cover, dueInfo, EmptyState, Modal, Spinner, StatusBadge, useToast } from '../components/ui.jsx';

export default function LoansDeskPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const [activeLoans, setActiveLoans] = useState(null);
  const [overdue, setOverdue] = useState([]);
  const [unpaidFines, setUnpaidFines] = useState([]);
  const [barcode, setBarcode] = useState('');
  const [itemScan, setItemScan] = useState(null); // { item, activeLoan }
  const [memberName, setMemberName] = useState('');
  const [member, setMember] = useState(null);
  const [payLoan, setPayLoan] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scanItem = async () => {
    if (!barcode.trim()) return;
    setItemScan(null);
    try {
      const d = await api(`/items/by-barcode/${encodeURIComponent(barcode.trim())}`);
      setItemScan(d);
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

  const checkout = async () => {
    if (!itemScan || !member) return;
    setBusy(true);
    try {
      const { loan } = await api('/loans', { method: 'POST', json: { itemId: itemScan.item.id, userId: member.id } });
      toast(t('dk.checkedOut', { n: member.full_name, t: itemScan.item.title, d: fmtDate(loan.due_date + 'T00:00:00') }), 'success');
      setItemScan(null);
      setBarcode('');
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
      toast(t('dk.paidOk', { a: payAmount, m: t(`dk.${payMethod}`) }), 'success');
      setPayLoan(null);
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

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
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && scanItem()}
              />
              <button className="btn-secondary" onClick={scanItem}>{t('dk.find')}</button>
            </div>
            {itemScan && (
              <div className="mt-3 flex items-center gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                <Cover path={itemScan.item.cover_path} title={itemScan.item.title} className="h-14 w-10" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{itemScan.item.title}</div>
                  <div className="font-mono text-xs text-slate-400">{itemScan.item.barcode} · {itemScan.item.location}</div>
                </div>
                <StatusBadge value={itemScan.item.status} />
                {itemScan.activeLoan && (
                  <div className="text-right text-xs text-amber-600">
                    {t('dk.heldBy')}<br />{itemScan.activeLoan.full_name}
                  </div>
                )}
              </div>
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

        <div className="mt-4 flex justify-end">
          <button
            className="btn-primary"
            disabled={busy || !itemScan || !member || itemScan.item.status !== 'available' || itemScan.activeLoan}
            onClick={checkout}
          >
            {t('dk.out')}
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
              <option value="qr">{t('dk.qr')}</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setPayLoan(null)}>{t('c.cancel')}</button>
          <button className="btn-primary" onClick={payFine}>{t('dk.confirmPay')}</button>
        </div>
      </Modal>
    </div>
  );
}
