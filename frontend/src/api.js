const TOKEN_KEY = 'lib_token';
const USER_KEY = 'lib_user';
const SERVER_KEY = 'lib_server';

// Base URL of the library server — empty string = same origin (web/dev).
// The Android APK sets this on the login screen, e.g. http://192.168.1.10:5000
export const getServerBase = () => (localStorage.getItem(SERVER_KEY) || '').replace(/\/+$/, '');

export const setServerBase = (url) => {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem(SERVER_KEY, clean);
  else localStorage.removeItem(SERVER_KEY);
};

// Running inside the Capacitor mobile shell?
export const isNative = () => typeof window !== 'undefined' && !!window.Capacitor;

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
};
export const setStoredUser = (u) =>
  u ? localStorage.setItem(USER_KEY, JSON.stringify(u)) : localStorage.removeItem(USER_KEY);

export async function api(path, opts = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body = opts.body;
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.json);
  }
  const res = await fetch(getServerBase() + '/api' + path, { method: opts.method || 'GET', headers, body });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = j.error || msg;
    } catch {
      /* keep statusText */
    }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Download an authenticated file (e.g. CSV export) as a blob
export async function apiDownload(path, filename) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(getServerBase() + '/api' + path, { headers });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = j.error || msg;
    } catch {
      /* keep statusText */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// The cosmetic filename lets client libraries (e.g. EPUB.js) detect the format.
export const streamUrl = (fileId, filename = 'file') =>
  `${getServerBase()}/api/files/${fileId}/stream/${encodeURIComponent(filename)}?token=${encodeURIComponent(getToken() || '')}`;

// Token-free stream path — for libraries that send credentials via headers instead
// (EPUB.js breaks when the URL has a query string, so it must use requestHeaders).
export const streamPath = (fileId, filename = 'file') =>
  `${getServerBase()}/api/files/${fileId}/stream/${encodeURIComponent(filename)}`;

export const coverUrl = (path) => (path ? `${getServerBase()}/covers/${String(path).replace(/^covers\//, '')}` : null);

export const avatarUrl = (path) => (path ? `${getServerBase()}/avatars/${String(path).replace(/^avatars\//, '')}` : null);

export const fmtDate = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
};

export const fmtDateTime = (iso) => {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
};
