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

  // AI search
  const [aiQuery, setAiQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiResults, setAiResults] = useState(null); // { items, ai_used }

  // recommendations
  const [recs, setRecs] = useState(null);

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
    api('/recommendations').then((d) => setRecs(d)).catch(() => setRecs({ items: [], based_on: { categories: [] } }));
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

  const runAiSearch = async () => {
    const q = aiQuery.trim();
    if (!q || aiSearching) return;
    setAiSearching(true);
    try {
      const d = await api('/ai/search', { method: 'POST', json: { query: q } });
      setAiResults(d);
    } catch (e) {
      setAiResults({ items: [], ai_used: false, error: e.message });
    } finally {
      setAiSearching(false);
    }
  };

  return (
    <div>
      {/* ---------- AI search ---------- */}
      <div className="card mb-6 p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input flex-1"
            placeholder={t('ai.searchPh')}
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runAiSearch()}
          />
          <button className="btn-primary sm:w-32" disabled={aiSearching || !aiQuery.trim()} onClick={runAiSearch}>
            {aiSearching ? t('ai.searching') : t('ai.searchBtn')}
          </button>
        </div>
        {aiResults && (
          <div className="mt-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">{t('ai.results', { n: aiResults.items.length })}</h2>
              <div className="flex items-center gap-2">
                {!aiResults.ai_used && <span className="badge bg-slate-100 text-slate-500 dark:bg-slate-800">{t('ai.offHint')}</span>}
                <button onClick={() => setAiResults(null)} className="text-xs text-slate-400 hover:text-slate-600">✕</button>
              </div>
            </div>
            {aiResults.items.length === 0 ? (
              <EmptyState icon="🔍" title={t('cat.none')} hint={t('cat.noneHint')} />
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                {aiResults.items.map((b) => (
                  <BookCard key={b.id} book={b} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------- recommendations ---------- */}
      {recs && recs.items.length > 0 && (
        <div className="mb-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">{t('rc.section')}</h2>
            <span className="text-xs text-slate-400">
              {recs.based_on?.categories?.length ? t('rc.basedOn') : t('rc.popular')}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {recs.items.slice(0, 6).map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </div>
      )}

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
