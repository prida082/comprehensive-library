import { useCallback, useEffect, useState } from 'react';
import { api, fmtDateTime } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { EmptyState, Modal, Spinner, useToast } from '../components/ui.jsx';

export default function BranchesPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const [branches, setBranches] = useState(null);
  const [transfers, setTransfers] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', address: '' });
  const [transferOpen, setTransferOpen] = useState(false);
  const [transfer, setTransfer] = useState({ itemId: '', toBranchId: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [b, tr] = await Promise.all([api('/branches'), api('/branches/transfers')]);
    setBranches(b.items);
    setTransfers(tr.items);
  }, []);

  useEffect(() => {
    load().catch((e) => toast(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addBranch = async () => {
    setBusy(true);
    try {
      await api('/branches', { method: 'POST', json: form });
      toast(t('br.added'), 'success');
      setAddOpen(false);
      setForm({ name: '', address: '' });
      load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteBranch = async (branch) => {
    if (!window.confirm(t('br.deleteConfirm', { n: branch.name }))) return;
    try {
      await api(`/branches/${branch.id}`, { method: 'DELETE' });
      toast(t('br.deleted'), 'success');
      load();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const doTransfer = async () => {
    setBusy(true);
    try {
      await api('/branches/transfers', {
        method: 'POST',
        json: { itemId: parseInt(transfer.itemId), toBranchId: transfer.toBranchId ? parseInt(transfer.toBranchId) : null },
      });
      toast(t('br.transferred'), 'success');
      setTransferOpen(false);
      setTransfer({ itemId: '', toBranchId: '' });
      load();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('br.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('br.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => setTransferOpen(true)}>{t('br.transfer')}</button>
          <button className="btn-primary" onClick={() => setAddOpen(true)}>{t('br.add')}</button>
        </div>
      </div>

      {branches === null && <Spinner />}
      {branches && branches.length === 0 && <EmptyState icon="🏛️" title={t('br.add')} />}

      {branches && branches.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[560px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="th">{t('br.name')}</th>
                <th className="th">{t('br.address')}</th>
                <th className="th">{t('br.items')}</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {branches.map((b) => (
                <tr key={b.id}>
                  <td className="td font-semibold">{b.name}</td>
                  <td className="td text-sm text-slate-500 dark:text-slate-400">{b.address || '-'}</td>
                  <td className="td">{b.items_count}</td>
                  <td className="td text-right">
                    <button className="text-xs text-red-400 hover:text-red-600" onClick={() => deleteBranch(b)}>{t('c.delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* recent transfers */}
      <div className="card mt-8 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h2 className="font-semibold">{t('br.recent')}</h2>
        </div>
        {transfers !== null && transfers.length === 0 && (
          <p className="px-5 py-6 text-center text-sm text-slate-400">{t('br.noTransfers')}</p>
        )}
        {transfers && transfers.length > 0 && (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="th">{t('mg.book')}</th>
                <th className="th">{t('mg.barcode')}</th>
                <th className="th">{t('br.transfer')}</th>
                <th className="th">{t('mb.joined')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {transfers.map((tr) => (
                <tr key={tr.id}>
                  <td className="td max-w-[240px] truncate">{tr.book_title}</td>
                  <td className="td font-mono text-xs">{tr.barcode}</td>
                  <td className="td text-sm">
                    {tr.from_branch || t('br.main')} → <strong>{tr.to_branch || t('br.main')}</strong>
                    <div className="text-xs text-slate-400">{t('rm.by', { n: tr.transferred_by_name || '—' })}</div>
                  </td>
                  <td className="td text-xs text-slate-400">{fmtDateTime(tr.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>

      {/* add branch modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={t('br.add')}>
        <div className="space-y-3">
          <div>
            <label className="label">{t('br.nameF')}</label>
            <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('br.addressF')}</label>
            <input className="input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setAddOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy || !form.name.trim()} onClick={addBranch}>{t('c.save')}</button>
        </div>
      </Modal>

      {/* transfer modal */}
      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title={t('br.transfer')}>
        <div className="space-y-3">
          <div>
            <label className="label">{t('br.item')}</label>
            <input
              className="input font-mono"
              placeholder="LIB-001-001"
              value={transfer.itemBarcode || ''}
              onChange={(e) => setTransfer((s) => ({ ...s, itemBarcode: e.target.value }))}
              onBlur={async (e) => {
                const bc = e.target.value.trim();
                if (!bc) return;
                try {
                  const d = await api(`/items/by-barcode/${encodeURIComponent(bc)}`);
                  setTransfer((s) => ({ ...s, itemId: d.item.id, itemBarcode: d.item.barcode, itemTitle: d.item.title, currentBranch: d.item.branch_id }));
                } catch (err) {
                  toast(err.message, 'error');
                }
              }}
            />
            {transfer.itemTitle && <p className="mt-1 text-xs text-slate-400">{transfer.itemTitle}</p>}
          </div>
          <div>
            <label className="label">{t('br.to')}</label>
            <select className="input" value={transfer.toBranchId} onChange={(e) => setTransfer((s) => ({ ...s, toBranchId: e.target.value }))}>
              <option value="">{t('br.main')}</option>
              {(branches || []).map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setTransferOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy || !transfer.itemId} onClick={doTransfer}>{t('br.doTransfer')}</button>
        </div>
      </Modal>
    </div>
  );
}
