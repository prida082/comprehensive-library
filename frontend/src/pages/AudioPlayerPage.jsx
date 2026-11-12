import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, streamUrl } from '../api.js';
import { useSettings } from '../context/AppSettings.jsx';
import Watermark from '../components/Watermark.jsx';
import { Spinner, useToast } from '../components/ui.jsx';

export default function AudioPlayerPage() {
  const { fileId } = useParams();
  const { t } = useSettings();
  const { toast } = useToast();
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);
  const secondsRef = useRef(0);

  const saveProgress = useCallback(async (extra = {}) => {
    const audio = audioRef.current;
    if (!audio || !audio.duration) return;
    try {
      await api(`/digital/progress/${fileId}`, {
        method: 'POST',
        json: {
          position: audio.currentTime,
          total: audio.duration,
          percent: Math.round((audio.currentTime / audio.duration) * 100),
          ...extra,
        },
      });
    } catch {
      /* ignore */
    }
  }, [fileId]);

  useEffect(() => {
    (async () => {
      try {
        await api(`/digital/files/${fileId}/access`); // must hold an active digital loan
      } catch (e) {
        setError(e.message);
        return;
      }
      const { progress } = await api(`/digital/progress/${fileId}`).catch(() => ({ progress: null }));
      const audio = audioRef.current;
      if (audio && progress?.position > 0) {
        audio.currentTime = progress.position;
      }
      setReady(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId]);

  useEffect(() => {
    const timer = setInterval(() => {
      const audio = audioRef.current;
      if (!audio || audio.paused) return;
      secondsRef.current += 5;
      if (secondsRef.current >= 15) {
        saveProgress({ seconds: secondsRef.current });
        secondsRef.current = 0;
      }
    }, 5000);
    return () => {
      clearInterval(timer);
      if (secondsRef.current > 0) saveProgress({ seconds: secondsRef.current });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveProgress]);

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
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold">{t('au.title')}</h1>
      <div className="card relative p-8 text-center">
        <Watermark />
        <div className={`mx-auto mb-6 flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-violet-600 text-5xl shadow-lg ${playing ? 'animate-pulse' : ''}`}>
          🎧
        </div>

        <audio
          ref={audioRef}
          src={streamUrl(fileId, 'audiobook.wav')}
          controls
          className="w-full"
          onPlay={() => setPlaying(true)}
          onPause={() => {
            setPlaying(false);
            saveProgress();
          }}
          onEnded={() => {
            saveProgress({ percent: 100 });
            toast(t('au.done'), 'success');
          }}
        />

        {!ready && <Spinner label={t('au.prep')} />}
        <p className="mt-4 text-xs text-slate-400 dark:text-slate-500">{t('au.note')}</p>
      </div>
    </div>
  );
}
