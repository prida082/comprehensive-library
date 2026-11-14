import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, fmtDate } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/AppSettings.jsx';
import { EmptyState, Modal, Spinner, useToast } from '../components/ui.jsx';

const OPEN = '08:00';
const CLOSE = '21:00';
const SLOT_HOURS = 2; // 2-hour grid slots

function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function slots() {
  const out = [];
  for (let h = parseInt(OPEN); h + SLOT_HOURS <= parseInt(CLOSE); h += SLOT_HOURS) {
    out.push([`${String(h).padStart(2, '0')}:00`, `${String(h + SLOT_HOURS).padStart(2, '0')}:00`]);
  }
  return out;
}

export default function RoomsPage() {
  const { t } = useSettings();
  const { user } = useAuth();
  const { toast } = useToast();
  const isStaff = user?.role === 'librarian' || user?.role === 'admin';

  const [rooms, setRooms] = useState(null);
  const [date, setDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [bookings, setBookings] = useState({}); // roomId → bookings[]
  const [mine, setMine] = useState([]);
  const [purposeOpen, setPurposeOpen] = useState(null); // { roomId, start, end }
  const [purpose, setPurpose] = useState('');
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [roomForm, setRoomForm] = useState({ name: '', capacity: 4, description: '' });
  const [busy, setBusy] = useState(false);

  const loadRooms = useCallback(async () => {
    const d = await api('/rooms');
    setRooms(d.items);
    return d.items;
  }, []);

  const loadBookings = useCallback(async (list) => {
    const entries = await Promise.all(list.map(async (r) => [r.id, (await api(`/rooms/${r.id}/bookings?date=${date}`).catch(() => ({ items: [] }))).items]));
    setBookings(Object.fromEntries(entries));
  }, [date]);

  const loadMine = useCallback(() => {
    api('/rooms/mine/all').then((d) => setMine(d.items)).catch(() => setMine([]));
  }, []);

  useEffect(() => {
    let alive = true;
    loadRooms()
      .then((list) => alive && loadBookings(list))
      .catch((e) => alive && toast(e.message, 'error'));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const myUser = JSON.parse(localStorage.getItem('lib_user') || 'null');

  const slotState = (room, s, e) => {
    const row = (bookings[room.id] || []).find((b) => b.start_time < e && b.end_time > s);
    if (!row) return { state: 'free' };
    if (row.user_id === myUser?.id) return { state: 'mine', booking: row };
    return { state: 'booked', booking: row };
  };

  const openBook = (room, s, e) => {
    setPurpose('');
    setPurposeOpen({ roomId: room.id, start: s, end: e, roomName: room.name });
  };

  const confirmBook = async () => {
    if (!purposeOpen) return;
    setBusy(true);
    try {
      await api(`/rooms/${purposeOpen.roomId}/bookings`, {
        method: 'POST',
        json: { date, startTime: purposeOpen.start, endTime: purposeOpen.end, purpose: purpose || undefined },
      });
      toast(t('rm.success'), 'success');
      setPurposeOpen(null);
      await loadBookings(rooms);
      loadMine();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancelBooking = async (bk) => {
    try {
      await api(`/rooms/bookings/${bk.id}`, { method: 'DELETE' });
      toast(t('rm.cancelled'), 'success');
      await loadBookings(rooms);
      loadMine();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const saveRoom = async () => {
    setBusy(true);
    try {
      await api('/rooms', { method: 'POST', json: roomForm });
      toast(t('mg.updated'), 'success');
      setRoomFormOpen(false);
      setRoomForm({ name: '', capacity: 4, description: '' });
      await loadRooms().then((list) => loadBookings(list));
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleRoom = async (room) => {
    try {
      await api(`/rooms/${room.id}`, { method: 'PUT', json: { active: !room.active } });
      await loadRooms().then((list) => loadBookings(list));
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const dateChips = useMemo(() => [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(new Date().toISOString().slice(0, 10), n)), []);
  const chipLabel = (d) => {
    if (d === dateChips[0]) return t('rm.today');
    if (d === dateChips[1]) return t('rm.tomorrow');
    return new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('rm.title')}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('rm.subtitle')} · {t('rm.hours')}</p>
        </div>
        {isStaff && <button className="btn-primary" onClick={() => setRoomFormOpen(true)}>{t('rm.addRoom')}</button>}
      </div>

      {/* date picker */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <label className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('rm.pickDate')}:</label>
        {dateChips.map((d) => (
          <button
            key={d}
            onClick={() => setDate(d)}
            className={`badge px-3 py-1.5 ${date === d ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'}`}
          >
            {chipLabel(d)}
          </button>
        ))}
        <input type="date" className="input w-auto py-1.5" value={date} min={dateChips[0]} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>

      {rooms === null && <Spinner />}
      {rooms && rooms.length === 0 && <EmptyState icon="🚪" title={t('rm.noRooms')} />}

      <div className="grid gap-6 lg:grid-cols-2">
        {rooms && rooms.map((room) => (
          <div key={room.id} className={`card p-5 ${!room.active ? 'opacity-60' : ''}`}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold">{room.name}</h2>
                <p className="text-xs text-slate-400">
                  {t('rm.capacity', { n: room.capacity })}
                  {!room.active && ` · ${t('rm.inactive')}`}
                </p>
                {room.description && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{room.description}</p>}
              </div>
              {isStaff && (
                <button className="btn-secondary btn-sm shrink-0" onClick={() => toggleRoom(room)}>
                  {room.active ? t('rm.active') : t('rm.inactive')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {slots().map(([s, e]) => {
                const { state } = slotState(room, s, e);
                const cls =
                  state === 'free'
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800'
                    : state === 'mine'
                      ? 'bg-blue-100 text-blue-700 ring-1 ring-blue-300 dark:bg-blue-900/50 dark:text-blue-300 dark:ring-blue-800'
                      : 'bg-slate-100 text-slate-400 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700';
                return (
                  <button
                    key={s}
                    disabled={!room.active || state !== 'free'}
                    onClick={() => openBook(room, s, e)}
                    className={`rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition-colors disabled:cursor-not-allowed ${cls}`}
                    title={state === 'booked' ? t('rm.by', { n: slotState(room, s, e).booking?.full_name || '' }) : ''}
                  >
                    {t('rm.bookedAt', { s, e })}
                    <span className="mt-0.5 block text-[10px] font-normal">
                      {state === 'free' ? t('rm.book') : state === 'mine' ? t('rm.mine') : t('rm.booked')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* my bookings */}
      <div className="card mt-8 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h2 className="font-semibold">{t('rm.myBookings')}</h2>
        </div>
        {mine.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-slate-400">{t('rm.noMine')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {mine.map((bk) => {
              const past = bk.date < new Date().toISOString().slice(0, 10);
              return (
                <li key={bk.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <span className="font-semibold">{bk.room_name}</span>
                    <span className="ml-2 text-sm text-slate-500 dark:text-slate-400">
                      {fmtDate(bk.date + 'T00:00:00')} · {t('rm.bookedAt', { s: bk.start_time, e: bk.end_time })}
                    </span>
                    {bk.purpose && <div className="text-xs text-slate-400">{bk.purpose}</div>}
                  </div>
                  {!past && (
                    <button className="btn-danger btn-sm" onClick={() => cancelBooking(bk)}>{t('rm.cancel')}</button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* purpose modal */}
      <Modal open={!!purposeOpen} onClose={() => setPurposeOpen(null)} title={`${t('rm.book')} — ${purposeOpen?.roomName || ''}`}>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {fmtDate(date + 'T00:00:00')} · {purposeOpen && t('rm.bookedAt', { s: purposeOpen.start, e: purposeOpen.end })}
        </p>
        <div className="mt-3">
          <label className="label">{t('rm.purpose')}</label>
          <input className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setPurposeOpen(null)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy} onClick={confirmBook}>{t('rm.book')}</button>
        </div>
      </Modal>

      {/* add room modal (staff) */}
      <Modal open={roomFormOpen} onClose={() => setRoomFormOpen(false)} title={t('rm.addRoom')}>
        <div className="space-y-3">
          <div>
            <label className="label">{t('rm.nameF')}</label>
            <input className="input" value={roomForm.name} onChange={(e) => setRoomForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('rm.capF')}</label>
            <input className="input" type="number" min="1" value={roomForm.capacity} onChange={(e) => setRoomForm((f) => ({ ...f, capacity: e.target.value }))} />
          </div>
          <div>
            <label className="label">{t('rm.descF')}</label>
            <textarea className="input" rows={2} value={roomForm.description} onChange={(e) => setRoomForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setRoomFormOpen(false)}>{t('c.cancel')}</button>
          <button className="btn-primary" disabled={busy || !roomForm.name.trim()} onClick={saveRoom}>{t('c.save')}</button>
        </div>
      </Modal>
    </div>
  );
}
