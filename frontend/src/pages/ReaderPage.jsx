import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api, streamUrl, fmtDateTime } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import Watermark from '../components/Watermark.jsx';
import { Modal, Spinner, useToast } from '../components/ui.jsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const THEMES = {
  light: { name: 'rd.normal', canvasFilter: 'none', bg: 'bg-white' },
  sepia: { name: 'rd.sepia', canvasFilter: 'sepia(0.45) saturate(0.9)', bg: 'bg-amber-50' },
  dark: { name: 'rd.dark', canvasFilter: 'invert(0.92) hue-rotate(180deg) contrast(0.95)', bg: 'bg-slate-900' },
};

export default function ReaderPage() {
  const { fileId } = useParams();
  const { t } = useSettings();
  const { toast } = useToast();
  const [doc, setDoc] = useState(null);
  const [fileInfo, setFileInfo] = useState(null);
  const [page, setPage] = useState(1);
  const [scale, setScale] = useState(0);
  const [theme, setTheme] = useState('light');
  const [highlights, setHighlights] = useState([]);
  const [highlightOpen, setHighlightOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [rendering, setRendering] = useState(false);

  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const docRef = useRef(null);
  const renderTaskRef = useRef(null);
  const pageRef = useRef(1);
  const pagesRef = useRef(1);
  const secondsRef = useRef(0);

  // ------- load document + resume progress -------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { file } = await api(`/digital/files/${fileId}/access`);
        setFileInfo(file);
        const { progress } = await api(`/digital/progress/${fileId}`);
        const pdf = await pdfjsLib.getDocument({ url: streamUrl(fileId, 'book.pdf') }).promise;
        if (cancelled) {
          pdf.destroy();
          return;
        }
        docRef.current = pdf;
        pagesRef.current = pdf.numPages;
        setDoc(pdf);
        const resume = Math.min(Math.max(1, Math.round(progress.position || 1)), pdf.numPages);
        pageRef.current = resume;
        setPage(resume);
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      docRef.current?.destroy();
      docRef.current = null;
    };
  }, [fileId]);

  // ------- render current page -------
  const renderPage = useCallback(async () => {
    const pdf = docRef.current;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!pdf || !canvas || !wrap) return;

    const pageNumber = pageRef.current;
    const pdfPage = await pdf.getPage(pageNumber);
    const base = pdfPage.getViewport({ scale: 1 });
    const fit = (wrap.clientWidth - 24) / base.width;
    const effective = Math.max(0.3, scale || fit);

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const viewport = pdfPage.getViewport({ scale: effective * dpr });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${Math.round(base.width * effective)}px`;
    canvas.style.height = `${Math.round(base.height * effective)}px`;

    renderTaskRef.current?.cancel();
    const task = pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport });
    renderTaskRef.current = task;
    setRendering(true);
    try {
      await task.promise;
    } catch (e) {
      if (e?.name !== 'RenderingCancelledException') throw e;
    } finally {
      setRendering(false);
    }
    if (!scale) setScale(effective);
  }, [scale]);

  useEffect(() => {
    renderPage().catch((e) => setError(e.message || String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page, scale]);

  // ------- save progress (position + reading time) -------
  const saveProgress = useCallback(async (extra = {}) => {
    const total = pagesRef.current;
    const pos = pageRef.current;
    try {
      await api(`/digital/progress/${fileId}`, {
        method: 'POST',
        json: { position: pos, total, percent: Math.round((pos / total) * 100), ...extra },
      });
    } catch {
      /* offline-friendly: ignore */
    }
  }, [fileId]);

  useEffect(() => {
    const timer = setInterval(() => {
      secondsRef.current += 15;
      saveProgress({ seconds: 15 });
    }, 15000);
    return () => {
      clearInterval(timer);
      if (secondsRef.current > 0) saveProgress({ seconds: secondsRef.current });
      secondsRef.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  const goTo = (n) => {
    const clamped = Math.min(Math.max(1, n), pagesRef.current);
    pageRef.current = clamped;
    setPage(clamped);
    saveProgress();
  };

  // ------- highlights -------
  const loadHighlights = useCallback(async () => {
    try {
      const d = await api(`/digital/highlights?ebookFileId=${fileId}`);
      setHighlights(d.items.filter((h) => h.page));
    } catch {
      /* ignore */
    }
  }, [fileId]);

  useEffect(() => {
    loadHighlights();
  }, [loadHighlights]);

  const addHighlight = async () => {
    try {
      await api('/digital/highlights', {
        method: 'POST',
        json: { ebookFileId: fileId, page: pageRef.current, text: t('rd.notePage', { n: pageRef.current }), note: note || null },
      });
      setNote('');
      setHighlightOpen(false);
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

  const themeCfg = THEMES[theme];

  return (
    <div className="flex min-h-[calc(100vh-140px)] flex-col">
      {/* toolbar */}
      <div className="card mb-3 flex flex-wrap items-center gap-2 px-3 py-2">
        <Link to="/shelf" className="btn-secondary btn-sm">{t('rd.close')}</Link>
        <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">{fileInfo?.original_name || 'E-Book (PDF)'}</div>
        {rendering && <span className="text-xs text-slate-400">{t('rd.rendering')}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => goTo(page - 1)}>◀</button>
          <span className="text-sm">
            {t('rd.page')} <input
              className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center text-sm dark:border-slate-700 dark:bg-slate-900"
              value={page}
              onChange={(e) => parseInt(e.target.value) > 0 && goTo(parseInt(e.target.value))}
            /> / {doc?.numPages || '?'}
          </span>
          <button className="btn-secondary btn-sm" disabled={doc && page >= doc.numPages} onClick={() => goTo(page + 1)}>▶</button>
          <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button className="btn-secondary btn-sm" onClick={() => setScale((s) => Math.max(0.3, (s || 1) - 0.2))}>−</button>
          <span className="text-xs text-slate-500 dark:text-slate-400">{Math.round((scale || 1) * 100)}%</span>
          <button className="btn-secondary btn-sm" onClick={() => setScale((s) => Math.min(4, (s || 1) + 0.2))}>＋</button>
          <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <select className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" value={theme} onChange={(e) => setTheme(e.target.value)}>
            {Object.entries(THEMES).map(([k, v]) => (
              <option key={k} value={k}>{t(v.name)}</option>
            ))}
          </select>
          <button className="btn-secondary btn-sm" onClick={() => setHighlightOpen(true)}>{t('rd.note')}</button>
        </div>
      </div>

      <div className="flex flex-1 gap-4">
        {/* reading area */}
        <div className="card relative flex-1 overflow-hidden">
          <div ref={wrapRef} className={`flex min-h-[70vh] justify-center overflow-auto p-3 ${themeCfg.bg}`}>
            <canvas
              ref={canvasRef}
              className="shadow-md"
              style={{ filter: themeCfg.canvasFilter, borderRadius: 4 }}
            />
          </div>
          <Watermark />
          {/* reading progress bar */}
          {doc && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-200 dark:bg-slate-800">
              <div className="h-full bg-blue-600 transition-all" style={{ width: `${(page / doc.numPages) * 100}%` }} />
            </div>
          )}
        </div>

        {/* highlights panel */}
        <aside className="card hidden w-72 shrink-0 overflow-y-auto p-4 lg:block">
          <h3 className="font-semibold">{t('rd.myNotes')}</h3>
          {highlights.length === 0 && <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">{t('rd.noNotes')}</p>}
          <ul className="mt-3 space-y-3">
            {highlights.map((h) => (
              <li key={h.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                <div className="flex items-center justify-between">
                  <span className="badge bg-blue-100 text-blue-700">{t('rd.pNo', { n: h.page })}</span>
                  <button className="text-xs text-red-400 hover:text-red-600" onClick={() => removeHighlight(h.id)}>{t('c.delete')}</button>
                </div>
                {h.note && <p className="mt-2 text-slate-600 dark:text-slate-300">{h.note}</p>}
                <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">{fmtDateTime(h.created_at)}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <Modal open={highlightOpen} onClose={() => setHighlightOpen(false)} title={t('rd.addNote', { n: page })}>
        <label className="label">{t('rd.myNotes')}</label>
        <textarea className="input" rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('rd.notePh')} />
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setHighlightOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" onClick={addHighlight}>{t('rd.saveNote')}</button>
        </div>
      </Modal>
    </div>
  );
}
