import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, apiDownload, coverUrl } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import { Cover, EmptyState, Modal, Spinner, StatusBadge, useToast } from '../components/ui.jsx';

const EMPTY_FORM = {
  title: '', author: '', isbn: '', publisher: '', pubYear: '', ddc: '',
  category: '', language: 'ไทย', description: '', coverPath: '',
};

export default function ManageBooksPage() {
  const { t } = useSettings();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [books, setBooks] = useState(null);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null = new book
  const [form, setForm] = useState(EMPTY_FORM);
  const [detail, setDetail] = useState(null); // expanded book (copies & media)
  const [detailData, setDetailData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [branches, setBranches] = useState([]);
  const [lookingUp, setLookingUp] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);

  const loadBooks = useCallback(async () => {
    const params = new URLSearchParams({ limit: '48' });
    if (search) params.set('search', search);
    const d = await api(`/books?${params}`);
    setBooks(d.items);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => loadBooks().catch((e) => toast(e.message, 'error')), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadBooks]);

  useEffect(() => {
    api('/branches').then((d) => setBranches(d.items)).catch(() => {});
  }, []);

  const lookupIsbn = async () => {
    const isbn = String(form.isbn || '').replace(/[^0-9Xx]/g, '');
    if (isbn.length < 10) return toast(t('mg.lookupNone'), 'error');
    setLookingUp(true);
    try {
      const d = await api(`/books/lookup-isbn/${encodeURIComponent(isbn)}`);
      setForm((f) => ({
        ...f,
        title: d.title || f.title,
        author: d.author || f.author,
        publisher: d.publisher || f.publisher,
        pubYear: d.pubYear || f.pubYear,
        category: d.categories?.[0] || f.category,
        description: d.description || f.description,
      }));
      if (d.coverUrl) {
        try {
          const c = await api('/books/import-cover', { method: 'POST', json: { url: d.coverUrl } });
          setForm((f) => ({ ...f, coverPath: c.path }));
          toast(t('mg.coverDownloaded'), 'success');
        } catch {
          /* cover is optional */
        }
      }
      toast(t('mg.lookupDone'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setLookingUp(false);
    }
  };

  const aiDescribe = async () => {
    setAiBusy(true);
    try {
      const d = await api('/ai/describe', { method: 'POST', json: { title: form.title, author: form.author, category: form.category } });
      setForm((f) => ({ ...f, description: d.description }));
      toast(t('mg.aiDescribed'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const exportCsv = async (what) => {
    try {
      await apiDownload(`/export/${what}`, `${what}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast(t('ex.downloaded'), 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const openDetail = async (book) => {
    setDetail(book);
    setDetailData(null);
    const d = await api(`/books/${book.id}`);
    setDetailData(d);
  };

  const openEdit = (book) => {
    setEditing(book);
    setForm(
      book
        ? {
            title: book.title || '', author: book.author || '', isbn: book.isbn || '',
            publisher: book.publisher || '', pubYear: book.pub_year || '', ddc: book.ddc || '',
            category: book.category || '', language: book.language || 'ไทย',
            description: book.description || '', coverPath: book.cover_path || '',
          }
        : EMPTY_FORM
    );
    setFormOpen(true);
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const uploadCover = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { path } = await api('/upload/cover', { method: 'POST', body: fd });
      setForm((f) => ({ ...f, coverPath: path }));
      toast(t('mg.coverUploaded'), 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const saveBook = async () => {
    setBusy(true);
    try {
      if (editing) {
        await api(`/books/${editing.id}`, { method: 'PUT', json: form });
        toast(t('mg.updated'), 'success');
      } else {
        await api('/books', { method: 'POST', json: form });
        toast(t('mg.added'), 'success');
      }
      setFormOpen(false);
      loadBooks();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteBook = async (book) => {
    if (!window.confirm(t('mg.delConfirm', { t: book.title }))) return;
    try {
      await api(`/books/${book.id}`, { method: 'DELETE' });
      toast(t('mg.deleted'), 'success');
      setDetail(null);
      loadBooks();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const addCopies = async (count) => {
    try {
      await api(`/books/${detail.id}/items`, { method: 'POST', json: { count, location: detailData.items[0]?.location || null } });
      toast(t('mg.copiesAdded', { n: count }), 'success');
      openDetail(detail);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const updateItem = async (itemId, patch) => {
    try {
      await api(`/items/${itemId}`, { method: 'PUT', json: patch });
      openDetail(detail);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const deleteItem = async (itemId) => {
    try {
      await api(`/items/${itemId}`, { method: 'DELETE' });
      openDetail(detail);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const uploadMedia = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await api(`/upload/media?bookId=${detail.id}`, { method: 'POST', body: fd });
      toast(t('mg.mediaUploaded'), 'success');
      openDetail(detail);
    } catch (err) {
      toast(err.message, 'error');
    }
    e.target.value = '';
  };

  const deleteMedia = async (fileId) => {
    if (!window.confirm(t('mg.delMediaConfirm'))) return;
    try {
      await api(`/upload/media/${fileId}`, { method: 'DELETE' });
      toast(t('mg.deleted'), 'success');
      openDetail(detail);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('mg.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('mg.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input className="input w-64" placeholder={t('mg.searchPh')} value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="btn-secondary" onClick={() => exportCsv('books')}>{t('ex.csv')}</button>
          <button className="btn-secondary" onClick={() => navigate('/print/books')}>{t('ex.pdf')}</button>
          <button className="btn-primary" onClick={() => openEdit(null)}>{t('mg.add')}</button>
        </div>
      </div>

      {!books && <Spinner />}
      {books && books.length === 0 && <EmptyState icon="📚" title={t('mg.noBooks')} />}

      {books && books.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                <th className="th">{t('mg.book')}</th>
                <th className="th">{t('mg.category')}</th>
                <th className="th">{t('mg.copies')}</th>
                <th className="th">{t('mg.media')}</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {books.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="td">
                    <div className="flex items-center gap-3">
                      <Cover path={b.cover_path} title={b.title} className="h-12 w-9" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{b.title}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{b.author}</div>
                      </div>
                    </div>
                  </td>
                  <td className="td"><StatusBadge value={b.category || 'general'} /></td>
                  <td className="td">
                    <span className={b.copies_available > 0 ? 'text-emerald-600' : 'text-red-500'}>
                      {b.copies_available}/{b.copies_total}
                    </span>
                  </td>
                  <td className="td">{b.digital_count > 0 ? t('mg.mediaFile', { n: b.digital_count }) : '-'}</td>
                  <td className="td">
                    <div className="flex justify-end gap-2">
                      <button className="btn-secondary btn-sm" onClick={() => openDetail(b)}>{t('c.manage')}</button>
                      <button className="btn-secondary btn-sm" onClick={() => openEdit(b)}>{t('c.edit')}</button>
                      <button className="btn-danger btn-sm" onClick={() => deleteBook(b)}>{t('c.delete')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- add/edit modal ---------- */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? t('mg.editTitle', { t: editing.title }) : t('mg.addTitle')} wide>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">{t('mg.titleF')}</label>
            <input className="input" value={form.title} onChange={set('title')} />
          </div>
          <div>
            <label className="label">{t('mg.authorF')}</label>
            <input className="input" value={form.author} onChange={set('author')} />
          </div>
          <div>
            <label className="label">{t('mg.isbnF')}</label>
            <div className="flex gap-2">
              <input className="input" placeholder={t('mg.isbnPh')} value={form.isbn} onChange={set('isbn')} />
              <button
                className="btn-secondary shrink-0"
                disabled={lookingUp || !form.isbn.trim()}
                onClick={lookupIsbn}
                title={t('mg.lookup')}
              >
                {lookingUp ? t('mg.lookuping') : t('mg.lookup')}
              </button>
            </div>
          </div>
          <div>
            <label className="label">{t('mg.publisherF')}</label>
            <input className="input" value={form.publisher} onChange={set('publisher')} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="label">{t('mg.yearF')}</label>
              <input className="input" value={form.pubYear} onChange={set('pubYear')} />
            </div>
            <div>
              <label className="label">{t('mg.ddcF')}</label>
              <input className="input" value={form.ddc} onChange={set('ddc')} />
            </div>
            <div>
              <label className="label">{t('mg.langF')}</label>
              <input className="input" value={form.language} onChange={set('language')} />
            </div>
          </div>
          <div>
            <label className="label">{t('mg.catF')}</label>
            <input className="input" value={form.category} onChange={set('category')} placeholder={t('mg.catPh')} />
          </div>
          <div>
            <label className="label">{t('mg.coverF')}</label>
            <input type="file" accept="image/*" className="input py-1.5" onChange={uploadCover} />
            {form.coverPath && <img src={coverUrl(form.coverPath)} alt="cover" className="mt-2 h-20 rounded" />}
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label className="label">{t('mg.descF')}</label>
              <button
                className="btn-secondary btn-sm mb-1"
                disabled={aiBusy || !form.title.trim()}
                onClick={aiDescribe}
                title={t('mg.aiDescribe')}
              >
                {aiBusy ? t('mg.aiDescribing') : t('mg.aiDescribe')}
              </button>
            </div>
            <textarea className="input" rows={3} value={form.description} onChange={set('description')} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setFormOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy || !form.title || !form.author} onClick={saveBook}>
            {busy ? t('mg.saving') : t('c.save')}
          </button>
        </div>
      </Modal>

      {/* ---------- manage copies & media modal ---------- */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={t('mg.manageTitle', { t: detail?.title })} wide>
        {!detailData ? (
          <Spinner />
        ) : (
          <div className="space-y-6">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">{t('mg.copiesN', { n: detailData.items.length })}</h3>
                <div className="flex gap-2">
                  <button
                    className="btn-secondary btn-sm"
                    disabled={detailData.items.length === 0}
                    onClick={() => window.open(`/print/labels?bookId=${detail.id}`, '_blank')}
                  >
                    {t('ex.labels')}
                  </button>
                  <button className="btn-secondary btn-sm" onClick={() => addCopies(1)}>{t('mg.add1')}</button>
                  <button className="btn-secondary btn-sm" onClick={() => addCopies(3)}>{t('mg.add3')}</button>
                </div>
              </div>
              <div className="overflow-x-auto"><table className="w-full min-w-[720px] rounded-lg border border-slate-100 dark:border-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th className="th">{t('mg.barcode')}</th>
                    <th className="th">{t('br.name')}</th>
                    <th className="th">{t('mg.shelf')}</th>
                    <th className="th">{t('mg.status')}</th>
                    <th className="th">{t('mg.condition')}</th>
                    <th className="th"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                  {detailData.items.map((i) => (
                    <tr key={i.id}>
                      <td className="td font-mono text-xs">{i.barcode}</td>
                      <td className="td">
                        <select
                          className="rounded border border-slate-200 px-1 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          value={i.branch_id || ''}
                          onChange={(e) => updateItem(i.id, { branchId: e.target.value ? parseInt(e.target.value) : null })}
                        >
                          <option value="">{t('br.main')}</option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>{b.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="td">
                        <input
                          className="w-24 rounded border border-slate-200 px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          defaultValue={i.location || ''}
                          onBlur={(e) => e.target.value !== i.location && updateItem(i.id, { location: e.target.value })}
                        />
                      </td>
                      <td className="td">
                        <select
                          className="rounded border border-slate-200 px-1 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          value={i.status}
                          disabled={i.status === 'checked_out'}
                          onChange={(e) => updateItem(i.id, { status: e.target.value })}
                        >
                          {['available', 'reserved', 'maintenance', 'lost'].map((s) => (
                            <option key={s} value={s}>{t(`st.${s}`)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="td">
                        <select
                          className="rounded border border-slate-200 px-1 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                          defaultValue={i.condition}
                          onChange={(e) => updateItem(i.id, { condition: e.target.value })}
                        >
                          {['good', 'worn', 'damaged'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="td text-right">
                        <button className="text-xs text-red-400 hover:text-red-600" onClick={() => deleteItem(i.id)}>{t('c.delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">{t('mg.mediaN', { n: detailData.files.length })}</h3>
                <label className="btn-secondary btn-sm cursor-pointer">
                  {t('mg.uploadMedia')}
                  <input type="file" className="hidden" onChange={uploadMedia} />
                </label>
              </div>
              {detailData.files.length === 0 && <p className="text-sm text-slate-400">{t('mg.noMedia')}</p>}
              <ul className="space-y-2">
                {detailData.files.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                    <StatusBadge value={f.format} />
                    <span className="min-w-0 flex-1 truncate text-sm">{f.original_name}</span>
                    <span className="text-xs text-slate-400">{(f.size_bytes / 1024).toFixed(0)} KB</span>
                    <button className="text-xs text-red-400 hover:text-red-600" onClick={() => deleteMedia(f.id)}>{t('c.delete')}</button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </Modal>
    </div>
  );
}
