const API_URL = 'https://script.google.com/macros/s/AKfycbzHDJnX5-tYG-XI8H1-KzDcMVFrlYduXNDHNX2bt1L3ELTpUQ5UWEhehcHmpUc9v0_nWQ/exec';

async function apiGetAll() {
  const res = await fetch(`${API_URL}?action=getAll`);
  return await res.json();
}

async function apiPost(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}
