import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/AppSettings.jsx';

// ---------------------------------------------------------------- toasts
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((list) => [...list, { id, message, type }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`card px-4 py-3 text-sm font-medium shadow-lg ${
              t.type === 'error' ? 'border-red-200 bg-red-50 text-red-700' : t.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'text-slate-700'
            }`}
          >
            {t.type === 'error' ? '⚠️ ' : t.type === 'success' ? '✅ ' : 'ℹ️ '}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ---------------------------------------------------------------- small building blocks
export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 py-10" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`card w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} shadow-xl`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
            ✕
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ label }) {
  const { t } = useSettings();
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-400 dark:text-slate-500">
      <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
      </svg>
      {label ?? t('c.loading')}
    </div>
  );
}

export function EmptyState({ icon = '📭', title, hint }) {
  return (
    <div className="py-16 text-center">
      <div className="text-4xl">{icon}</div>
      <p className="mt-3 font-semibold text-slate-600 dark:text-slate-300">{title}</p>
      {hint && <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">{hint}</p>}
    </div>
  );
}

// status → tailwind classes (labels come from i18n via `st.` keys)
const STATUS_CLASSES = {
  available: 'bg-emerald-100 text-emerald-700',
  checked_out: 'bg-amber-100 text-amber-700',
  reserved: 'bg-violet-100 text-violet-700',
  maintenance: 'bg-slate-200 text-slate-600',
  lost: 'bg-red-100 text-red-700',
  waiting: 'bg-amber-100 text-amber-700',
  ready: 'bg-emerald-100 text-emerald-700',
  fulfilled: 'bg-slate-200 text-slate-600',
  cancelled: 'bg-slate-200 text-slate-500',
  active: 'bg-blue-100 text-blue-700',
  returned: 'bg-slate-200 text-slate-600',
  blocked: 'bg-red-100 text-red-700',
  pdf: 'bg-red-100 text-red-700',
  epub: 'bg-sky-100 text-sky-700',
  audio: 'bg-fuchsia-100 text-fuchsia-700',
  student: 'bg-sky-100 text-sky-700',
  teacher: 'bg-violet-100 text-violet-700',
  general: 'bg-slate-200 text-slate-600',
  admin: 'bg-blue-800 text-white',
  librarian: 'bg-blue-100 text-blue-700',
  member: 'bg-emerald-100 text-emerald-700',
};

export function StatusBadge({ value, overdue }) {
  const { t } = useSettings();
  const cls = STATUS_CLASSES[value] || 'bg-slate-200 text-slate-600';
  // try status key first, then role/type keys, then show raw value
  const label = t(`st.${value}`) !== `st.${value}` ? t(`st.${value}`) : t(`type.${value}`) !== `type.${value}` ? t(`type.${value}`) : t(`role.${value}`) !== `role.${value}` ? t(`role.${value}`) : value;
  return <span className={`badge ${overdue ? 'bg-red-100 text-red-700' : cls}`}>{overdue ? t('st.overdue') : label}</span>;
}

export function StatCard({ icon, label, value, sub, tone = 'blue' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
    violet: 'bg-violet-50 text-violet-700',
  };
  return (
    <div className="card flex items-center gap-4 p-4">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${tones[tone]}`}>{icon}</div>
      <div className="min-w-0">
        <div className="text-2xl font-bold leading-tight">{value}</div>
        <div className="truncate text-xs text-slate-500">{label}</div>
        {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
      </div>
    </div>
  );
}

export function BarChart({ data, height = 160 }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d) => (
        <div key={d.day} className="group relative flex flex-1 flex-col items-center justify-end" title={`${d.day}: ${d.count} รายการ`}>
          <div className="absolute -top-6 hidden rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-white group-hover:block">
            {d.count}
          </div>
          <div
            className="w-full rounded-t bg-blue-500/80 transition-all group-hover:bg-blue-600"
            style={{ height: `${(d.count / max) * (height - 24)}px`, minHeight: d.count > 0 ? 4 : 2 }}
          />
          <div className="mt-1 text-[9px] text-slate-400">{d.day.slice(8)}</div>
        </div>
      ))}
    </div>
  );
}

export function Cover({ path, title, className = 'w-16 h-24' }) {
  const url = path ? `/covers/${String(path).replace(/^covers\//, '')}` : null;
  if (!url) {
    return (
      <div className={`${className} flex items-center justify-center rounded-lg bg-gradient-to-br from-blue-700 to-blue-500 p-1 text-center`}>
        <span className="line-clamp-3 text-[10px] font-semibold leading-tight text-white">{title}</span>
      </div>
    );
  }
  return <img src={url} alt={title} className={`${className} rounded-lg border border-slate-200 object-cover`} />;
}

// countdown helper: returns {overdue, days} — callers translate the label
export function dueInfo(dueDate) {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const days = Math.round((new Date(`${dueDate}T00:00:00`) - new Date(`${todayStr}T00:00:00`)) / 86400000);
  if (days < 0) return { overdue: true, days: -days };
  return { overdue: false, days };
}
