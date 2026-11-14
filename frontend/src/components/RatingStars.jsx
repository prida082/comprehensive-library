// Star rating — read-only display or interactive input.
export default function RatingStars({ value = 0, onChange, size = 'text-base', count }) {
  const stars = [1, 2, 3, 4, 5];
  if (!onChange) {
    return (
      <span className={`inline-flex items-center gap-0.5 ${size}`} title={count !== undefined ? `${value} (${count})` : String(value)}>
        {stars.map((s) => (
          <span key={s} className={s <= Math.round(value) ? 'text-amber-400' : 'text-slate-300 dark:text-slate-600'}>★</span>
        ))}
        {count !== undefined && <span className="ml-1 text-xs text-slate-400">({count})</span>}
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 ${size}`}>
      {stars.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onChange(s)}
          className={`transition-transform hover:scale-110 ${s <= value ? 'text-amber-400' : 'text-slate-300 hover:text-amber-200 dark:text-slate-600'}`}
          aria-label={`${s} stars`}
        >
          ★
        </button>
      ))}
    </span>
  );
}
