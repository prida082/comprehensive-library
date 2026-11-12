import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import BookCard from '../components/BookCard.jsx';
import { EmptyState, Spinner } from '../components/ui.jsx';

export default function CatalogPage() {
  const { t } = useSettings();
  const [books, setBooks] = useState(null);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [error, setError] = useState(null);
  const debounceRef = useRef(null);
  const [query, setQuery] = useState('');

  // debounce search input
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(debounceRef.current);
  }, [search]);

  useEffect(() => {
    api('/books/categories').then((d) => setCategories(d.categories)).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setBooks(null);
    const params = new URLSearchParams({ page: String(page), limit: '12' });
    if (query) params.set('search', query);
    if (category) params.set('category', category);
    api(`/books?${params}`)
      .then((d) => {
        if (!alive) return;
        setBooks(d.items);
        setMeta({ total: d.total, pages: d.pages });
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [query, category, page]);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t('cat.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('cat.count', { n: meta.total })}</p>
        </div>
        <input
          className="input sm:max-w-xs"
          placeholder={t('cat.searchPh')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <button
          onClick={() => { setCategory(''); setPage(1); }}
          className={`badge px-3 py-1.5 ${category === '' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'}`}
        >
          {t('cat.all')}
        </button>
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => { setCategory(c); setPage(1); }}
            className={`badge px-3 py-1.5 ${category === c ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'}`}
          >
            {c}
          </button>
        ))}
      </div>

      {error && <p className="py-8 text-center text-red-500">{error}</p>}
      {!books && !error && <Spinner />}

      {books && books.length === 0 && (
        <EmptyState icon="🔍" title={t('cat.none')} hint={t('cat.noneHint')} />
      )}

      {books && books.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {books.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>

          {meta.pages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-3">
              <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t('cat.prev')}
              </button>
              <span className="text-sm text-slate-500 dark:text-slate-400">{t('cat.page', { p: page, n: meta.pages })}</span>
              <button className="btn-secondary btn-sm" disabled={page >= meta.pages} onClick={() => setPage((p) => p + 1)}>
                {t('cat.next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
