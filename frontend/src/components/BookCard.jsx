import { Link } from 'react-router-dom';
import { coverUrl } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { StatusBadge } from './ui.jsx';

export default function BookCard({ book }) {
  const { t } = useSettings();
  return (
    <Link to={`/books/${book.id}`} className="card group overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative aspect-[2/3] overflow-hidden bg-slate-200 dark:bg-slate-800">
        {coverUrl(book.cover_path) ? (
          <img
            src={coverUrl(book.cover_path)}
            alt={book.title}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-800 to-blue-500 p-4 text-center">
            <span className="text-sm font-semibold text-white">{book.title}</span>
          </div>
        )}
        {book.digital_count > 0 && (
          <span className="badge absolute left-2 top-2 bg-blue-800/90 text-white">{t('cat.hasEbook')}</span>
        )}
        {book.copies_available === 0 && (
          <span className="badge absolute right-2 top-2 bg-red-600/90 text-white">{t('cat.out')}</span>
        )}
      </div>
      <div className="p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug group-hover:text-blue-700 dark:group-hover:text-blue-400">
          {book.title}
        </h3>
        <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{book.author}</p>
        <div className="mt-2 flex items-center justify-between">
          <StatusBadge value={book.category || 'general'} />
          <span className={`text-xs font-semibold ${book.copies_available > 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {t('cat.avail', { a: book.copies_available, t: book.copies_total })}
          </span>
        </div>
      </div>
    </Link>
  );
}
