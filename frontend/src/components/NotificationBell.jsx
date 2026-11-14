import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, fmtDateTime } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';

const ICONS = {
  res_ready: '📚', due_today: '⏰', due_soon: '⏳', overdue: '🚨',
  digital_expiring: '📱', fine: '💰', welcome: '👋',
};

/**
 * Bell button in the header — polls unread count, opens a dropdown of recent
 * notifications. Clicking one marks it read and follows its link.
 */
export default function NotificationBell() {
  const { t } = useSettings();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);

  const refreshCount = useCallback(() => {
    api('/notifications/unread-count').then((d) => setUnread(d.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, 30000);
    return () => clearInterval(timer);
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setItems(null);
      try {
        const d = await api('/notifications');
        setItems(d.items);
        setUnread(d.unread);
      } catch {
        setItems([]);
      }
    }
  };

  const markAll = async () => {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
    setUnread(0);
    setItems((list) => (list || []).map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })));
  };

  const openItem = async (n) => {
    if (!n.read_at) {
      api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {});
      setUnread((u) => Math.max(0, u - 1));
      setItems((list) => (list || []).map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };

  const label = (n) => {
    const key = `nt.${n.type}`;
    const translated = t(key, n.data || {});
    return translated !== key ? translated : n.body || n.title;
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        aria-label={t('nt.title')}
        className="relative rounded-lg px-2.5 py-1.5 text-lg transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
            <span className="text-sm font-semibold">{t('nt.title')}</span>
            <button onClick={markAll} className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">
              {t('nt.markAll')}
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items === null && <p className="px-4 py-8 text-center text-sm text-slate-400">{t('c.loading')}</p>}
            {items && items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-400">{t('nt.empty')}</p>}
            {items &&
              items.map((n) => (
                <button
                  key={n.id}
                  onClick={() => openItem(n)}
                  className={`flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/60 ${
                    n.read_at ? '' : 'bg-blue-50/60 dark:bg-blue-900/20'
                  }`}
                >
                  <span className="text-xl leading-none">{ICONS[n.type] || '🔔'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug">{label(n)}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{fmtDateTime(n.created_at)}</span>
                  </span>
                  {!n.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
