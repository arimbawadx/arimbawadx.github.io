let state = { sheets: [], surat: [], settings: {} };
let monthlyChartInstance = null;
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const toBase64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

const parseDateKey = (ddMmYyyy) => {
  const p = (ddMmYyyy || '').split('/');
  if (p.length !== 3) return '';
  const [d, m, y] = p;
  if (!/^\d{4}$/.test(y)) return '';
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};

const getRowYear = (r) => {
  const key = parseDateKey(r.tanggal);
  if (key) return key.slice(0, 4);
  if (/^\d{4}$/.test(r.sheetName || '')) return r.sheetName;
  return '';
};

const getAvailableYears = () => {
  const years = new Set();
  state.surat.forEach((r) => {
    const y = getRowYear(r);
    if (/^\d{4}$/.test(y)) years.add(y);
  });
  return [...years].sort((a, b) => b.localeCompare(a));
};

const getActiveYear = () => {
  const sel = document.getElementById('sheetSelect').value;
  if (/^\d{4}$/.test(sel)) return sel;
  const years = getAvailableYears();
  return years[0] || String(new Date().getFullYear());
};

function computeSuratKeluarNumbers(year) {
  const rows = state.surat.filter((r) => r.kategori === 'Surat Keluar' && getRowYear(r) === year);
  let maxSeq = 0;
  let lastNomor = '-';

  rows.forEach((r) => {
    const m = String(r.nomor || '').match(/^\s*(\d{1,4})\/DAB\//i);
    if (m) {
      const seq = Number(m[1]);
      if (seq >= maxSeq) {
        maxSeq = seq;
        lastNomor = r.nomor;
      }
    }
  });

  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  const romanMonth = ROMAN_MONTHS[new Date().getMonth()];
  return {
    lastNomor,
    nextNomor: `${nextSeq}/DAB/${romanMonth}/${year}`
  };
}

function setSyncBadge(text) {
  const q = getOutbox().length;
  document.getElementById('syncBadge').textContent = q ? `${text} (${q})` : text;
}

function populateYearSelect() {
  const sel = document.getElementById('sheetSelect');
  const prev = sel.value || 'ALL';
  const years = getAvailableYears();
  const opts = [
    '<option value="ALL">Semua Tahun</option>',
    ...years.map((y) => `<option value="${y}">${y}</option>`)
  ];
  sel.innerHTML = opts.join('');
  sel.value = [...sel.options].some((o) => o.value === prev) ? prev : 'ALL';
}

function getScopedRows() {
  const year = document.getElementById('sheetSelect').value;
  const kat = document.getElementById('kategoriSelect').value;
  return state.surat
    .filter((r) => year === 'ALL' || getRowYear(r) === year)
    .filter((r) => kat === 'Semua' || r.kategori === kat);
}

function getFilteredRows() {
  const minM = document.getElementById('minMonth').value;
  const maxM = document.getElementById('maxMonth').value;
  const kw = (document.getElementById('searchInput').value || '').toLowerCase().trim();
  const sort = document.getElementById('sortSelect').value;

  return getScopedRows()
    .filter((r) => {
      const ym = parseDateKey(r.tanggal).slice(0, 7);
      if (minM && ym && ym < minM) return false;
      if (maxM && ym && ym > maxM) return false;
      return true;
    })
    .filter((r) => !kw || `${r.nomor} ${r.pihak} ${r.perihal}`.toLowerCase().includes(kw))
    .sort((a, b) => (sort === 'asc'
      ? parseDateKey(a.tanggal).localeCompare(parseDateKey(b.tanggal))
      : parseDateKey(b.tanggal).localeCompare(parseDateKey(a.tanggal))));
}

function renderAnalytics(activeYear, scopedRows) {
  const masukBulan = Array(12).fill(0);
  const keluarBulan = Array(12).fill(0);

  state.surat.forEach((r) => {
    if (getRowYear(r) !== activeYear) return;
    const key = parseDateKey(r.tanggal);
    const m = key ? Number(key.slice(5, 7)) - 1 : -1;
    if (m >= 0 && m < 12) {
      if (r.kategori === 'Surat Masuk') masukBulan[m]++;
      if (r.kategori === 'Surat Keluar') keluarBulan[m]++;
    }
  });

  document.getElementById('chartYearLabel').textContent = activeYear;
  const ctx = document.getElementById('monthlyChart');
  if (monthlyChartInstance) monthlyChartInstance.destroy();
  if (window.Chart && ctx) {
    monthlyChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
        datasets: [
          { label: 'Masuk', data: masukBulan, backgroundColor: '#2563eb', borderRadius: 6 },
          { label: 'Keluar', data: keluarBulan, backgroundColor: '#0f172a', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
      }
    });
  }

  const withFile = scopedRows.filter((r) => r.link && r.link !== '-').length;
  const rate = scopedRows.length ? Math.round((withFile / scopedRows.length) * 100) : 0;
  document.getElementById('attachRate').textContent = `${rate}%`;
  document.getElementById('attachDetail').textContent = `${withFile} dari ${scopedRows.length} surat memiliki lampiran`;

  const freq = {};
  scopedRows.forEach((r) => {
    const k = (r.pihak || '').trim();
    if (k) freq[k] = (freq[k] || 0) + 1;
  });
  const top5 = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 5);
  document.getElementById('topPihakList').innerHTML = top5.length
    ? top5.map(([name, cnt]) => `<li><span>${escapeHtml(name)}</span><strong>${cnt}</strong></li>`).join('')
    : '<li class="item-sub">Belum ada data</li>';
}

function render() {
  const activeYear = getActiveYear();
  const nums = computeSuratKeluarNumbers(activeYear);

  document.getElementById('activeYearLabel').textContent = activeYear;
  document.getElementById('lastNomorKeluar').textContent = nums.lastNomor;
  document.getElementById('nextNomorKeluar').textContent = nums.nextNomor;

  document.getElementById('countMasukYear').textContent = state.surat.filter((r) => r.kategori === 'Surat Masuk' && getRowYear(r) === activeYear).length;
  document.getElementById('countKeluarYear').textContent = state.surat.filter((r) => r.kategori === 'Surat Keluar' && getRowYear(r) === activeYear).length;
  document.getElementById('countMasukAll').textContent = state.surat.filter((r) => r.kategori === 'Surat Masuk').length;
  document.getElementById('countKeluarAll').textContent = state.surat.filter((r) => r.kategori === 'Surat Keluar').length;

  const scoped = getScopedRows();
  renderAnalytics(activeYear, scoped);

  const recent = [...scoped].sort((a, b) => parseDateKey(b.tanggal).localeCompare(parseDateKey(a.tanggal))).slice(0, 6);
  document.getElementById('recentList').innerHTML = recent.map(cardHtml).join('') || '<p class="item-sub">Belum ada data.</p>';

  const filtered = getFilteredRows();
  document.getElementById('arsipList').innerHTML = filtered.map(cardHtml).join('') || '<p class="item-sub">Tidak ada surat sesuai filter.</p>';
}

function cardHtml(r) {
  const fileBtn = r.link && r.link !== '-' ? `<a class="btn-ghost" href="${r.link}" target="_blank" rel="noopener">Berkas</a>` : '';
  const encSheet = escapeHtml(r.sheetName || '');
  return `
    <article class="item-card">
      <div>
        <div class="item-title">${escapeHtml(r.perihal || '-')}</div>
        <div class="item-sub">${escapeHtml(r.kategori)} • ${escapeHtml(r.nomor)} • ${escapeHtml(r.pihak)} • ${escapeHtml(r.tanggal)}</div>
      </div>
      <div class="item-actions">
        ${fileBtn}
        <button class="btn-ghost" onclick="openEdit('${encSheet}', ${r.rowIndex})">Edit</button>
        <button class="btn-danger" onclick="removeSurat('${encSheet}', ${r.rowIndex})">Hapus</button>
      </div>
    </article>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

function applyStateToUi() {
  populateYearSelect();
  fillSettingsForm();
  render();
}

async function syncData() {
  setSyncBadge('Menyinkronkan...');
  const cached = getLocalCache();
  if (cached) {
    state.sheets = cached.sheets || [];
    state.surat = cached.surat || [];
    state.settings = cached.settings || {};
    applyStateToUi();
  }
  await flushOutbox();
  const res = await callApi('getBootstrap');
  if (res.ok) {
    state.sheets = res.sheets || [];
    state.surat = res.surat || [];
    state.settings = res.settings || {};
    setLocalCache(state);
    applyStateToUi();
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

window.openEdit = (sheetName, rowIndex) => {
  const r = state.surat.find((x) => x.sheetName === sheetName && x.rowIndex === rowIndex);
  if (!r) return;
  document.getElementById('modalTitle').textContent = 'Edit Surat';
  document.getElementById('editRowIndex').value = r.rowIndex;
  document.getElementById('editSheetName').value = r.sheetName;
  document.getElementById('fKategori').value = r.kategori;
  document.getElementById('fNomor').value = r.nomor;
  document.getElementById('fPihak').value = r.pihak;
  document.getElementById('fTanggal').value = parseDateKey(r.tanggal);
  document.getElementById('fPerihal').value = r.perihal;
  document.getElementById('uploadGroup').classList.add('hidden');
  document.getElementById('suratModal').showModal();
};

window.removeSurat = async (sheetName, rowIndex) => {
  if (!confirm('Hapus data surat ini?')) return;
  state.surat = state.surat.filter((x) => !(x.sheetName === sheetName && x.rowIndex === rowIndex));
  setLocalCache(state);
  render();
  if (navigator.onLine) await callApi('deleteSurat', { sheetName, rowIndex });
  else pushOutbox({ action: 'deleteSurat', sheetName, rowIndex });
};

document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');

  const activeSession = getAuthSession();
  if (activeSession) {
    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    syncData();
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUser').value.trim();
    const res = await callApi('login', {
      username,
      password: document.getElementById('loginPass').value
    });
    if (res.ok) {
      saveAuthSession(res.token, username);
      document.getElementById('loginView').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      syncData();
    } else {
      document.getElementById('loginMsg').textContent = res.message || 'Login gagal.';
    }
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  document.getElementById('btnUseNextNomor').addEventListener('click', () => {
    const nums = computeSuratKeluarNumbers(getActiveYear());
    document.getElementById('modalTitle').textContent = 'Input Surat Keluar';
    document.getElementById('suratForm').reset();
    document.getElementById('editRowIndex').value = '';
    document.getElementById('editSheetName').value = '';
    document.getElementById('fKategori').value = 'Surat Keluar';
    document.getElementById('fNomor').value = nums.nextNomor;
    document.getElementById('fTanggal').value = new Date().toISOString().slice(0, 10);
    document.getElementById('uploadGroup').classList.remove('hidden');
    document.getElementById('suratModal').showModal();
  });

  document.getElementById('fabAdd').addEventListener('click', () => {
    document.getElementById('modalTitle').textContent = 'Input Surat Baru';
    document.getElementById('suratForm').reset();
    document.getElementById('editRowIndex').value = '';
    document.getElementById('editSheetName').value = '';
    document.getElementById('fTanggal').value = new Date().toISOString().slice(0, 10);
    document.getElementById('uploadGroup').classList.remove('hidden');
    document.getElementById('suratModal').showModal();
  });

  document.getElementById('btnCloseModal').addEventListener('click', () => document.getElementById('suratModal').close());

  document.getElementById('suratForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rowIndex = document.getElementById('editRowIndex').value;
    const sheetName = document.getElementById('editSheetName').value;
    const rawIso = document.getElementById('fTanggal').value;
    const [y, m, d] = rawIso.split('-');
    const selectedYear = document.getElementById('sheetSelect').value;
    const targetSheet = sheetName || (state.sheets.includes(y) ? y : (selectedYear !== 'ALL' && state.sheets.includes(selectedYear) ? selectedYear : (state.sheets[0] || '')));

    const payload = {
      rowIndex,
      sheetName: targetSheet,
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

  document.getElementById('btnAddYear').addEventListener('click', async () => {
    const year = document.getElementById('newYearInput').value.trim();
    const r = await callApi('createYearSheet', { year });
    alert(r.message || 'Selesai.');
    if (r.ok) {
      document.getElementById('newYearInput').value = '';
      await syncData();
    }
  });

  ['sheetSelect', 'kategoriSelect', 'minMonth', 'maxMonth', 'searchInput', 'sortSelect'].forEach((id) => {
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
      year: document.getElementById('sheetSelect').value,
      minMonth: document.getElementById('minMonth').value,
      maxMonth: document.getElementById('maxMonth').value,
      keyword: document.getElementById('searchInput').value.trim(),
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
    clearAuthSession();
    location.reload();
  });

  document.getElementById('syncBadge').addEventListener('click', syncData);
  window.addEventListener('online', syncData);
});
