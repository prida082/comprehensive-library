import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ePub from 'epubjs';
import { api, streamPath, getToken, fmtDateTime } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import Watermark from '../components/Watermark.jsx';
import { Modal, Spinner, useToast } from '../components/ui.jsx';

const THEME_STYLES = {
  light: { body: { background: '#ffffff', color: '#1a1a1a' } },
  sepia: { body: { background: '#f7ecd9', color: '#4a3c28' } },
  dark: { body: { background: '#1e293b', color: '#e2e8f0' } },
};

export default function EpubReaderPage() {
  const { fileId } = useParams();
  const { t } = useSettings();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [theme, setTheme] = useState('light');
  const [toc, setToc] = useState([]);
  const [highlights, setHighlights] = useState([]);
  const [percent, setPercent] = useState(0);
  const [chapterTitle, setChapterTitle] = useState('');
  const [selection, setSelection] = useState(null); // { cfiRange, text }
  const [note, setNote] = useState('');
  const [color, setColor] = useState('yellow');

  const containerRef = useRef(null);
  const bookRef = useRef(null);
  const renditionRef = useRef(null);
  const themeRef = useRef('light');
  const secondsRef = useRef(0);
  const locationRef = useRef(null);

  const saveProgress = useCallback(async (extra = {}) => {
    if (!locationRef.current) return;
    try {
      await api(`/digital/progress/${fileId}`, { method: 'POST', json: { ...locationRef.current, ...extra } });
    } catch {
      /* ignore */
    }
  }, [fileId]);

  const loadHighlights = useCallback(async () => {
    try {
      const d = await api(`/digital/highlights?ebookFileId=${fileId}`);
      setHighlights(d.items);
      const rendition = renditionRef.current;
      if (rendition) {
        for (const h of d.items) {
          if (!h.cfi) continue;
          try {
            rendition.annotations.add(
              'highlight',
              h.cfi,
              {},
              () => {},
              `hl-${h.color || 'yellow'}`,
              { fill: h.color || 'yellow', 'fill-opacity': '0.3', 'mix-blend-mode': 'multiply' }
            );
          } catch {
            /* invalid cfi — skip */
          }
        }
      }
    } catch {
      /* ignore */
    }
  }, [fileId]);

  useEffect(() => {
    let cancelled = false;
    let localBook = null;
    let localRendition = null;

    const run = async () => {
      try {
        const { progress } = await api(`/digital/progress/${fileId}`);
        if (cancelled) return;

        const book = ePub(streamPath(fileId, 'book.epub'), {
          requestHeaders: { Authorization: `Bearer ${getToken()}` },
        });
        localBook = book;
        const rendition = book.renderTo(containerRef.current, {
          width: '100%',
          height: '100%',
          spread: 'none',
        });
        localRendition = rendition;
        renditionRef.current = rendition;
        rendition.themes.fontSize('16px');
        rendition.themes.register('light', THEME_STYLES.light);
        rendition.themes.register('sepia', THEME_STYLES.sepia);
        rendition.themes.register('dark', THEME_STYLES.dark);
        rendition.themes.select('light');

        rendition.on('relocated', (loc) => {
          if (!loc || !loc.start) return;
          locationRef.current = {
            position: loc.start.cfi,
            total: loc.locations?.total || progress?.total || 0,
            percent: Math.round((book.locations?.percentageFromCfi?.(loc.start.cfi) || 0) * 100),
          };
          setPercent(locationRef.current.percent);
          const href = loc.start.href;
          const item = book.spine?.get(href);
          setChapterTitle(item?.id?.replace?.(/.xhtml$/, '') || '');
        });

        rendition.on('selected', async (cfiRange) => {
          try {
            const range = await book.getRange(cfiRange);
            const text = range.toString().trim().slice(0, 600);
            if (text) setSelection({ cfiRange, text });
          } catch {
            /* ignore */
          }
        });

        const resumeCfi = progress?.position && String(progress.position).startsWith('epubcfi') ? progress.position : undefined;
        await Promise.race([
          rendition.display(resumeCfi),
          new Promise((_, reject) => setTimeout(() => reject(new Error(t('ep.slow'))), 25000)),
        ]);
        if (cancelled) return;

        setLoading(false);
        loadHighlights();

        book.loaded.navigation.then((nav) => { if (!cancelled) setToc(nav?.toc || []); }).catch(() => {});
        book.ready.then(() => book.locations.generate(1000)).catch(() => {});
      } catch (e) {
        if (!cancelled) setError(e.message || String(e));
        setLoading(false);
      }
    };
    run();

    return () => {
      cancelled = true;
      if (secondsRef.current > 0) saveProgress({ seconds: secondsRef.current });
      try { localRendition?.destroy?.(); } catch { /* ignore */ }
      try { localBook?.destroy?.(); } catch { /* ignore */ }
      if (renditionRef.current === localRendition) renditionRef.current = null;
      if (bookRef.current === localBook) bookRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  // reading-time tracker
  useEffect(() => {
    const timer = setInterval(() => {
      secondsRef.current += 15;
      saveProgress({ seconds: 15 });
    }, 15000);
    return () => clearInterval(timer);
  }, [saveProgress]);

  const applyTheme = (th) => {
    setTheme(th);
    themeRef.current = th;
    renditionRef.current?.themes.select(th);
  };

  const saveHighlight = async () => {
    if (!selection) return;
    try {
      await api('/digital/highlights', {
        method: 'POST',
        json: { ebookFileId: fileId, cfi: selection.cfiRange, text: selection.text, note: note || null, color },
      });
      try {
        renditionRef.current.annotations.add(
          'highlight',
          selection.cfiRange,
          {},
          () => {},
          `hl-${color}`,
          { fill: color, 'fill-opacity': '0.3', 'mix-blend-mode': 'multiply' }
        );
      } catch {
        /* ignore */
      }
      setSelection(null);
      setNote('');
      toast(t('rd.saved'), 'success');
      loadHighlights();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const removeHighlight = async (id) => {
    try {
      await api(`/digital/highlights/${id}`, { method: 'DELETE' });
      loadHighlights();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  if (error) {
    return (
      <div className="py-20 text-center">
        <div className="text-4xl">🔒</div>
        <p className="mt-3 font-semibold">{error}</p>
        <Link className="btn-primary mt-4 inline-flex" to="/shelf">{t('rd.goShelf')}</Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-140px)] flex-col">
      <div className="card mb-3 flex flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/shelf" className="btn-secondary btn-sm">{t('rd.close')}</Link>
        <button className="btn-secondary btn-sm" onClick={() => renditionRef.current?.prev()}>{t('ep.prev')}</button>
        <button className="btn-secondary btn-sm" onClick={() => renditionRef.current?.next()}>{t('ep.next')}</button>
        <select
          className="max-w-[180px] rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          value=""
          onChange={(e) => e.target.value && renditionRef.current?.display(e.target.value)}
        >
          <option value="">{t('ep.toc')}</option>
          {toc.map((item, i) => (
            <option key={i} value={item.href}>{item.label?.trim().slice(0, 40) || t('ep.chapter', { n: i + 1 })}</option>
          ))}
        </select>
        <select className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" value={theme} onChange={(e) => applyTheme(e.target.value)}>
          <option value="light">{t('rd.normal')}</option>
          <option value="sepia">{t('rd.sepia')}</option>
          <option value="dark">{t('rd.dark')}</option>
        </select>
        <select
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          value=""
          onChange={(e) => {
            if (e.target.value) renditionRef.current?.themes.fontSize(e.target.value);
          }}
        >
          <option value="">{t('ep.size')}</option>
          {['14px', '16px', '18px', '20px', '22px'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <div className="ml-auto text-xs text-slate-500 dark:text-slate-400">
          {chapterTitle && <span className="mr-3">{chapterTitle}</span>}
          {t('ep.progress', { n: percent })}
        </div>
      </div>

      <div className="flex flex-1 gap-4">
        <div className="card relative min-w-0 flex-1 overflow-hidden" style={{ background: THEME_STYLES[theme].body.background }}>
          {loading && <div className="absolute inset-0 z-50"><Spinner /></div>}
          <div ref={containerRef} className="h-[calc(100vh-260px)] min-h-[400px] w-full" />
          <Watermark />
        </div>

        <aside className="card hidden w-72 shrink-0 overflow-y-auto p-4 lg:block">
          <h3 className="font-semibold">{t('rd.myNotes')}</h3>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{t('ep.selectHint')}</p>
          {highlights.length === 0 && <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">{t('ep.noNotes')}</p>}
          <ul className="mt-3 space-y-3">
            {highlights.map((h) => (
              <li key={h.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-3 text-slate-600 dark:text-slate-300">“{h.text}”</p>
                  <button className="text-xs text-red-400 hover:text-red-600" onClick={() => removeHighlight(h.id)}>{t('c.delete')}</button>
                </div>
                {h.note && <p className="mt-1.5 rounded bg-white px-2 py-1 text-xs dark:bg-slate-900">{h.note}</p>}
                <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">{fmtDateTime(h.created_at)}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <Modal open={!!selection} onClose={() => setSelection(null)} title={t('ep.addHl')}>
        <p className="max-h-24 overflow-y-auto rounded-lg bg-amber-50 p-3 text-sm italic text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">“{selection?.text}”</p>
        <div className="mt-3 flex gap-2">
          {['yellow', 'green', 'blue', 'pink'].map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`h-7 w-7 rounded-full ring-2 ${color === c ? 'ring-slate-700 dark:ring-white' : 'ring-transparent'}`}
              style={{ background: c }}
              aria-label={c}
            />
          ))}
        </div>
        <label className="label mt-3">{t('ep.noteOpt')}</label>
        <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setSelection(null)}>{t('c.cancel')}</button>
          <button className="btn-primary" onClick={saveHighlight}>{t('c.save')}</button>
        </div>
      </Modal>
    </div>
  );
}
