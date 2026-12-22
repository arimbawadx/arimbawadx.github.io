const API_CONFIG = {
  // Ganti dengan URL Web App Google Apps Script Anda
  ENDPOINT: 'https://script.google.com/macros/s/AKfycbyftntGX1GTuZWMihpX8vBp1M3ExG7i8-4DUkXrRQnB3O7HgBGjlf0ecpUYkifqfBIT3w/exec',
  CACHE_KEY: 'esurat_cache_v2',
  OUTBOX_KEY: 'esurat_outbox_v2',
  TOKEN_KEY: 'esurat_token_v2'
};

async function callApi(action, payload = {}) {
  const token = sessionStorage.getItem(API_CONFIG.TOKEN_KEY) || '';
  const res = await fetch(API_CONFIG.ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, ...payload })
  });
  const data = await res.json();
  if (data.unauthorized) {
    sessionStorage.removeItem(API_CONFIG.TOKEN_KEY);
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
      const r = await callApi(job.action, { payload: job.payload, rowIndex: job.rowIndex });
      if (!r.ok) remaining.push(job);
    } catch {
      remaining.push(job);
    }
  }
  localStorage.setItem(API_CONFIG.OUTBOX_KEY, JSON.stringify(remaining));
}
