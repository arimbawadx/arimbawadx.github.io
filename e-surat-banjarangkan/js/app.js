let state = { surat: [], settings: {} };
const toBase64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

const parseDateKey = (ddMmYyyy) => {
  const p = (ddMmYyyy || '').split('/');
  return p.length === 3 ? `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}` : '';
};

function setSyncBadge(text) {
  const q = getOutbox().length;
  document.getElementById('syncBadge').textContent = q ? `${text} (${q})` : text;
}

function getFilteredRows() {
  const kat = document.getElementById('kategoriSelect').value;
  const minM = document.getElementById('minMonth').value;
  const maxM = document.getElementById('maxMonth').value;
  const kw = (document.getElementById('searchInput').value || '').toLowerCase().trim();
  const sort = document.getElementById('sortSelect').value;

  return state.surat
    .filter(r => kat === 'Semua' || r.kategori === kat)
    .filter(r => {
      const ym = parseDateKey(r.tanggal).slice(0, 7);
      if (minM && ym && ym < minM) return false;
      if (maxM && ym && ym > maxM) return false;
      return true;
    })
    .filter(r => !kw || `${r.nomor} ${r.pihak} ${r.perihal}`.toLowerCase().includes(kw))
    .sort((a, b) => sort === 'asc'
      ? parseDateKey(a.tanggal).localeCompare(parseDateKey(b.tanggal))
      : parseDateKey(b.tanggal).localeCompare(parseDateKey(a.tanggal)));
}

function render() {
  const kat = document.getElementById('kategoriSelect').value;
  const base = kat === 'Semua' ? state.surat : state.surat.filter(r => r.kategori === kat);
  const masuk = base.filter(r => r.kategori === 'Surat Masuk').length;
  const keluar = base.filter(r => r.kategori === 'Surat Keluar').length;

  document.getElementById('totalSurat').textContent = base.length;
  document.getElementById('countMasuk').textContent = masuk;
  document.getElementById('countKeluar').textContent = keluar;

  const recent = [...base].sort((a, b) => parseDateKey(b.tanggal).localeCompare(parseDateKey(a.tanggal))).slice(0, 6);
  document.getElementById('recentList').innerHTML = recent.map(cardHtml).join('') || '<p class="item-sub">Belum ada data.</p>';

  const filtered = getFilteredRows();
  document.getElementById('arsipList').innerHTML = filtered.map(cardHtml).join('') || '<p class="item-sub">Tidak ada surat sesuai filter.</p>';
}

function cardHtml(r) {
  const fileBtn = r.link && r.link !== '-' ? `<a class="btn-ghost" href="${r.link}" target="_blank" rel="noopener">Berkas</a>` : '';
  return `
    <article class="item-card">
      <div>
        <div class="item-title">${escapeHtml(r.perihal || '-')}</div>
        <div class="item-sub">${escapeHtml(r.kategori)} • ${escapeHtml(r.nomor)} • ${escapeHtml(r.pihak)} • ${escapeHtml(r.tanggal)}</div>
      </div>
      <div class="item-actions">
        ${fileBtn}
        <button class="btn-ghost" onclick="openEdit(${r.rowIndex})">Edit</button>
        <button class="btn-danger" onclick="removeSurat(${r.rowIndex})">Hapus</button>
      </div>
    </article>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

async function syncData() {
  setSyncBadge('Menyinkronkan...');
  const cached = getLocalCache();
  if (cached) {
    state.surat = cached.surat || [];
    state.settings = cached.settings || {};
    fillSettingsForm();
    render();
  }
  await flushOutbox();
  const res = await callApi('getBootstrap');
  if (res.ok) {
    state.surat = res.surat || [];
    state.settings = res.settings || {};
    setLocalCache(state);
    fillSettingsForm();
    render();
    setSyncBadge('Tersinkron');
  } else {
    setSyncBadge('Offline/Cache');
  }
}

function fillSettingsForm() {
  const s = state.settings || {};
  document.getElementById('gunakanTtd').value = s.gunakanTtd || 'Aktif';
  document.getElementById('jabatanBandesa').value = s.jabatanBandesa || '';
  document.getElementById('namaBandesa').value = s.namaBandesa || '';
  document.getElementById('jabatanPenyarikan').value = s.jabatanPenyarikan || '';
  document.getElementById('namaPenyarikan').value = s.namaPenyarikan || '';
}

window.openEdit = (rowIndex) => {
  const r = state.surat.find(x => x.rowIndex === rowIndex);
  if (!r) return;
  document.getElementById('modalTitle').textContent = 'Edit Surat';
  document.getElementById('editRowIndex').value = r.rowIndex;
  document.getElementById('fKategori').value = r.kategori;
  document.getElementById('fNomor').value = r.nomor;
  document.getElementById('fPihak').value = r.pihak;
  const iso = parseDateKey(r.tanggal);
  document.getElementById('fTanggal').value = iso;
  document.getElementById('fPerihal').value = r.perihal;
  document.getElementById('uploadGroup').classList.add('hidden');
  document.getElementById('suratModal').showModal();
};

window.removeSurat = async (rowIndex) => {
  if (!confirm('Hapus data surat ini?')) return;
  state.surat = state.surat.filter(x => x.rowIndex !== rowIndex);
  setLocalCache(state);
  render();
  if (navigator.onLine) await callApi('deleteSurat', { rowIndex });
  else pushOutbox({ action: 'deleteSurat', rowIndex });
};

document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

  if (sessionStorage.getItem(API_CONFIG.TOKEN_KEY)) {
    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    syncData();
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await callApi('login', {
      username: document.getElementById('loginUser').value.trim(),
      password: document.getElementById('loginPass').value
    });
    if (res.ok) {
      sessionStorage.setItem(API_CONFIG.TOKEN_KEY, res.token);
      document.getElementById('loginView').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      syncData();
    } else {
      document.getElementById('loginMsg').textContent = res.message || 'Login gagal.';
    }
  });

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.getElementById('fabAdd').addEventListener('click', () => {
    document.getElementById('modalTitle').textContent = 'Input Surat Baru';
    document.getElementById('suratForm').reset();
    document.getElementById('editRowIndex').value = '';
    document.getElementById('uploadGroup').classList.remove('hidden');
    document.getElementById('suratModal').showModal();
  });

  document.getElementById('btnCloseModal').addEventListener('click', () => document.getElementById('suratModal').close());

  document.getElementById('suratForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rowIndex = document.getElementById('editRowIndex').value;
    const rawIso = document.getElementById('fTanggal').value;
    const [y, m, d] = rawIso.split('-');
    const payload = {
      rowIndex,
      kategori: document.getElementById('fKategori').value,
      nomor: document.getElementById('fNomor').value.trim(),
      pihak: document.getElementById('fPihak').value.trim(),
      tanggal: `${d}/${m}/${y}`,
      perihal: document.getElementById('fPerihal').value.trim()
    };

    const file = document.getElementById('fFile').files[0];
    if (!rowIndex && file) {
      const b64 = await toBase64(file);
      payload.fileData = b64.split(',')[1];
      payload.fileName = file.name;
      payload.mimeType = file.type;
    }

    document.getElementById('suratModal').close();
    const action = rowIndex ? 'editSurat' : 'createSurat';
    if (navigator.onLine) {
      await callApi(action, { payload });
      await syncData();
    } else {
      pushOutbox({ action, payload });
      setSyncBadge('Antrean');
    }
  });

  ['kategoriSelect','minMonth','maxMonth','searchInput','sortSelect'].forEach(id => {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });

  document.getElementById('btnResetRange').addEventListener('click', () => {
    document.getElementById('minMonth').value = '';
    document.getElementById('maxMonth').value = '';
    render();
  });

  document.getElementById('btnPdf').addEventListener('click', () => {
    exportSuratPdf({
      rows: getFilteredRows(),
      kategori: document.getElementById('kategoriSelect').value,
      minMonth: document.getElementById('minMonth').value,
      maxMonth: document.getElementById('maxMonth').value,
      settings: state.settings
    });
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const kopF = document.getElementById('kopFile').files[0];
    const ttd1F = document.getElementById('ttdBandesaFile').files[0];
    const ttd2F = document.getElementById('ttdPenyarikanFile').files[0];
    const payload = {
      gunakanTtd: document.getElementById('gunakanTtd').value,
      jabatanBandesa: document.getElementById('jabatanBandesa').value.trim(),
      namaBandesa: document.getElementById('namaBandesa').value.trim(),
      jabatanPenyarikan: document.getElementById('jabatanPenyarikan').value.trim(),
      namaPenyarikan: document.getElementById('namaPenyarikan').value.trim(),
      kopBase64: kopF ? await toBase64(kopF) : '',
      ttdBandesaBase64: ttd1F ? await toBase64(ttd1F) : '',
      ttdPenyarikanBase64: ttd2F ? await toBase64(ttd2F) : ''
    };
    const r = await callApi('saveSettings', { payload });
    alert(r.message || 'Tersimpan.');
    await syncData();
  });

  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await callApi('updateLogin', {
      username: document.getElementById('newUser').value.trim(),
      password: document.getElementById('newPass').value
    });
    alert(r.message || 'Selesai.');
  });

  document.getElementById('btnLogout').addEventListener('click', () => {
    sessionStorage.removeItem(API_CONFIG.TOKEN_KEY);
    location.reload();
  });

  document.getElementById('syncBadge').addEventListener('click', syncData);
  window.addEventListener('online', syncData);
});