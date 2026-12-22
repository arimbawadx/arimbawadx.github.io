const API_CONFIG = {
  ENDPOINT: 'https://script.google.com/macros/s/AKfycbyftntGX1GTuZWMihpX8vBp1M3ExG7i8-4DUkXrRQnB3O7HgBGjlf0ecpUYkifqfBIT3w/exec',
  CACHE_KEY: 'esurat_cache_v2',
  OUTBOX_KEY: 'esurat_outbox_v2',
  TOKEN_KEY: 'esurat_token_v2',
  TOKEN_TTL_MS: 1000 * 60 * 60 * 12 // 12 jam
};

function saveAuthSession(token, user = '') {
  const payload = {
    token,
    user,
    expiresAt: Date.now() + API_CONFIG.TOKEN_TTL_MS
  };
  localStorage.setItem(API_CONFIG.TOKEN_KEY, JSON.stringify(payload));
}

function getAuthSession() {
  try {
    const raw = localStorage.getItem(API_CONFIG.TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.token || !parsed.expiresAt || Date.now() > parsed.expiresAt) {
      clearAuthSession();
      return null;
    }
    return parsed;
  } catch {
    clearAuthSession();
    return null;
  }
}

function clearAuthSession() {
  localStorage.removeItem(API_CONFIG.TOKEN_KEY);
  sessionStorage.removeItem(API_CONFIG.TOKEN_KEY);
}

async function callApi(action, payload = {}) {
  const session = getAuthSession();
  const token = session ? session.token : '';
  const res = await fetch(API_CONFIG.ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, ...payload })
  });
  const data = await res.json();
  if (data.unauthorized) {
    clearAuthSession();
    location.reload();
  }
  return data;
}

function getLocalCache() {
  try { return JSON.parse(localStorage.getItem(API_CONFIG.CACHE_KEY) || 'null'); }
  catch { return null; }
}

function setLocalCache(data) {
  localStorage.setItem(API_CONFIG.CACHE_KEY, JSON.stringify({ ...data, updatedAt: Date.now() }));
}

function getOutbox() {
  try { return JSON.parse(localStorage.getItem(API_CONFIG.OUTBOX_KEY) || '[]'); }
  catch { return []; }
}

function pushOutbox(item) {
  const q = getOutbox();
  q.push({ id: crypto.randomUUID(), ...item });
  localStorage.setItem(API_CONFIG.OUTBOX_KEY, JSON.stringify(q));
}

async function flushOutbox() {
  if (!navigator.onLine) return;
  const q = getOutbox();
  if (!q.length) return;
  const remaining = [];
  for (const job of q) {
    try {
      const r = await callApi(job.action, {
        payload: job.payload,
        sheetName: job.sheetName,
        rowIndex: job.rowIndex
      });
      if (!r.ok) remaining.push(job);
    } catch {
      remaining.push(job);
    }
  }
  localStorage.setItem(API_CONFIG.OUTBOX_KEY, JSON.stringify(remaining));
}
