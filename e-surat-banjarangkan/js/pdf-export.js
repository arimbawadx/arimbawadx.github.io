const BULAN_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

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

function exportSuratPdf({ rows, kategori, minMonth, maxMonth, settings }) {
  if (!window.pdfMake) return alert('Library pdfMake belum termuat.');

  const jenis = kategori === 'Surat Masuk' ? 'Surat Masuk' : 'Surat Keluar';
  let judul = `Laporan ${jenis}`;
  if (minMonth && maxMonth) judul += ` Periode ${formatBulanLabel(minMonth)} sampai ${formatBulanLabel(maxMonth)}`;
  else if (minMonth) judul += ` Mulai ${formatBulanLabel(minMonth)}`;
  else if (maxMonth) judul += ` Sampai ${formatBulanLabel(maxMonth)}`;

  const body = [
    [
      { text: 'Tanggal', style: 'th' },
      { text: 'Nomor Surat', style: 'th' },
      { text: 'Pengirim/Penerima', style: 'th' },
      { text: 'Perihal', style: 'th' }
    ],
    ...rows.map(r => [r.tanggal, r.nomor, r.pihak, r.perihal])
  ];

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

  const content = [];
  if (settings.kopBase64) {
    content.push({ image: settings.kopBase64, width: 515, alignment: 'center', margin: [0, 0, 0, 10] });
  }
  content.push({ text: judul, alignment: 'center', bold: true, fontSize: 12, margin: [0, 0, 0, 12] });
  content.push({
    table: { headerRows: 1, widths: ['15%', '25%', '25%', '35%'], body },
    layout: 'lightHorizontalLines'
  });
  content.push({ text: tanggalCetakLabel(), alignment: 'center', margin: [0, 26, 0, 12] });
  content.push({ columns: [leftCol, rightCol], unbreakable: true });

  pdfMake.createPdf({
    pageSize: 'A4',
    pageMargins: [32, 28, 32, 32],
    content,
    styles: {
      th: { bold: true, fillColor: '#1d5fd6', color: '#ffffff', fontSize: 9 }
    },
    defaultStyle: { fontSize: 9 }
  }).download(`${judul.replace(/\s+/g, '_')}.pdf`);
}