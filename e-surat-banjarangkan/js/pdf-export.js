const BULAN_ID = [
  'Januari','Februari','Maret','April','Mei','Juni',
  'Juli','Agustus','September','Oktober','November','Desember'
];

function formatBulanLabel(yyyyMm) {
  if (!yyyyMm || !yyyyMm.includes('-')) return '';
  const [y, m] = yyyyMm.split('-');
  return `${BULAN_ID[Number(m) - 1] || m} ${y}`;
}

function tanggalCetakLabel() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  return `Desa Adat Banjarangkan, ${dd} ${BULAN_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function buildFilterTitle({ kategori, year, minMonth, maxMonth, keyword }) {
  const parts = ['Laporan Arsip Surat'];
  if (kategori && kategori !== 'Semua') parts.push(`- ${kategori}`);
  if (year && year !== 'ALL') parts.push(`Tahun ${year}`);

  if (minMonth && maxMonth) {
    parts.push(`Periode ${formatBulanLabel(minMonth)} s/d ${formatBulanLabel(maxMonth)}`);
  } else if (minMonth) {
    parts.push(`Mulai ${formatBulanLabel(minMonth)}`);
  } else if (maxMonth) {
    parts.push(`Sampai ${formatBulanLabel(maxMonth)}`);
  }

  if (keyword) parts.push(`(Filter: "${keyword}")`);
  return parts.join(' ');
}

function buildSuratTable(title, rows, headerColor) {
  const body = [
    [
      { text: 'Tanggal', style: 'th' },
      { text: 'Nomor Surat', style: 'th' },
      { text: 'Pengirim / Penerima', style: 'th' },
      { text: 'Perihal', style: 'th' }
    ],
    ...(rows.length
      ? rows.map(r => [r.tanggal || '-', r.nomor || '-', r.pihak || '-', r.perihal || '-'])
      : [[{ text: 'Tidak ada data surat pada filter ini.', colSpan: 4, alignment: 'center', italics: true, color: '#64748b' }, {}, {}, {}]])
  ];

  return [
    {
      text: `${title} (${rows.length})`,
      bold: true,
      fontSize: 10.5,
      color: headerColor,
      margin: [0, 10, 0, 6]
    },
    {
      table: { headerRows: 1, widths: ['15%', '25%', '25%', '35%'], body },
      layout: {
        hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
        vLineWidth: () => 0,
        hLineColor: (i) => (i <= 1 ? headerColor : '#cbd5e1'),
        paddingTop: () => 5,
        paddingBottom: () => 5
      }
    }
  ];
}

function exportSuratPdf({ rows, kategori, year, minMonth, maxMonth, keyword, settings }) {
  if (!window.pdfMake) return alert('Library pdfMake belum termuat.');

  const judulUtama = buildFilterTitle({ kategori, year, minMonth, maxMonth, keyword });
  const content = [];

  if (settings.kopBase64) {
    content.push({ image: settings.kopBase64, width: 515, alignment: 'center', margin: [0, 0, 0, 10] });
  }
  content.push({ text: judulUtama, alignment: 'center', bold: true, fontSize: 12, margin: [0, 0, 0, 10] });

  if (kategori === 'Surat Masuk') {
    content.push(...buildSuratTable('Daftar Surat Masuk', rows, '#1d5fd6'));
  } else if (kategori === 'Surat Keluar') {
    content.push(...buildSuratTable('Daftar Surat Keluar', rows, '#0f766e'));
  } else {
    const masukRows = rows.filter(r => r.kategori === 'Surat Masuk');
    const keluarRows = rows.filter(r => r.kategori === 'Surat Keluar');
    content.push(...buildSuratTable('Daftar Surat Masuk', masukRows, '#1d5fd6'));
    content.push(...buildSuratTable('Daftar Surat Keluar', keluarRows, '#0f766e'));
  }

  const ttdAktif = (settings.gunakanTtd || 'Aktif') === 'Aktif';
  const leftCol = [
    { text: `Mengetahui,\n${settings.jabatanBandesa || 'Bandesa Adat'}`, alignment: 'center' },
    (ttdAktif && settings.ttdBandesaBase64)
      ? { image: settings.ttdBandesaBase64, width: 76, alignment: 'center', margin: [0, 6, 0, 6] }
      : { text: '\n\n\n\n', alignment: 'center' },
    { text: `(${settings.namaBandesa || ''})`, alignment: 'center' }
  ];

  const rightCol = [
    { text: `\n${settings.jabatanPenyarikan || 'Penyarikan'}`, alignment: 'center' },
    (ttdAktif && settings.ttdPenyarikanBase64)
      ? { image: settings.ttdPenyarikanBase64, width: 76, alignment: 'center', margin: [0, 6, 0, 6] }
      : { text: '\n\n\n\n', alignment: 'center' },
    { text: `(${settings.namaPenyarikan || ''})`, alignment: 'center' }
  ];

  content.push({ text: tanggalCetakLabel(), alignment: 'center', margin: [0, 24, 0, 10] });
  content.push({ columns: [leftCol, rightCol], unbreakable: true });

  const fileName = `${judulUtama.replace(/[^a-zA-Z0-9_-]+/g, '_')}.pdf`;
  pdfMake.createPdf({
    pageSize: 'A4',
    pageMargins: [32, 28, 32, 32],
    content,
    styles: {
      th: { bold: true, fillColor: '#0f172a', color: '#ffffff', fontSize: 9 }
    },
    defaultStyle: { fontSize: 9 }
  }).download(fileName);
}
