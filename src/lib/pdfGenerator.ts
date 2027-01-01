import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { OFFICIAL_LOGO_BANDUNG } from '../components/LinmasLogo';
import { formatDateIndo } from './api';
import {
  daysInMonth,
  formatMonthYearIndo,
  getTanggalMerahDesember2026,
  isWeekendDay,
  resolveShiftLegend,
} from './kecamatanSchedule';
import {
  ActivityReport,
  AttendanceRecord,
  getKodeWilayah,
  KtaCard,
  PublicUser,
  Report,
  ShiftCode,
  UnitShiftSchedule,
  UserRole,
} from '../types';

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || 'data:image/png;base64';
  const base64 = parts[1] || '';
  const mimeMatch = /data:([^;]+);base64/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    URL.revokeObjectURL(url);
  }, 30000);
}

async function toRasterDataUrl(
  src?: string,
  maxDim = 480,
  timeoutMs = 3000
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = Math.max(1, img.naturalWidth || img.width || 120);
        const h = Math.max(1, img.naturalHeight || img.height || 120);
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width: cw, height: ch });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawVectorShield(doc: jsPDF, x: number, y: number, size: number) {
  doc.setFillColor(7, 19, 16);
  doc.setDrawColor(94, 234, 180);
  doc.setLineWidth(0.7);
  doc.roundedRect(x, y, size, size, 2.5, 2.5, 'FD');
  doc.setFillColor(211, 245, 107);
  doc.circle(x + size / 2, y + size / 2, size * 0.22, 'F');
}

function addPageFooters(doc: jsPDF, leftLabel: string) {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(leftLabel, 14, pageH - 8);
    doc.text(`Halaman ${i} / ${totalPages}`, pageW - 14, pageH - 8, { align: 'right' });
  }
}

export async function downloadReceiptPdf(
  report: Report,
  mode: 'receipt' | 'full',
  statusUrl: string
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentW = pageW - margin * 2;

  const [logo, qrDataUrl, evidencePhoto] = await Promise.all([
    toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 240, 2500),
    QRCode.toDataURL(statusUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#040b09', light: '#FFFFFF' },
    }).catch(() => ''),
    mode === 'full' && report.fotoUrl
      ? toRasterDataUrl(report.fotoUrl, 720, 3500)
      : Promise.resolve(null),
  ]);

  // Soft sage frame backdrop around card
  doc.setFillColor(243, 246, 243);
  doc.rect(0, 0, pageW, pageH, 'F');

  const cardX = margin;
  const cardY = 12;
  const cardW = contentW;

  // White card base
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(213, 223, 217);
  doc.setLineWidth(0.4);
  doc.roundedRect(cardX, cardY, cardW, pageH - 24, 5, 5, 'FD');

  // Obsidian-mint header banner
  const bannerH = 58;
  doc.setFillColor(4, 11, 9);
  doc.roundedRect(cardX, cardY, cardW, bannerH, 5, 5, 'F');
  doc.rect(cardX, cardY + bannerH - 8, cardW, 8, 'F');
  // Subtle right emerald accent band
  doc.setFillColor(12, 42, 34);
  doc.rect(cardX + cardW - 62, cardY + 2, 62, bannerH - 4, 'F');
  // Mint-lime bottom accent strip
  doc.setFillColor(46, 217, 154);
  doc.rect(cardX, cardY + bannerH - 1.6, cardW * 0.65, 1.6, 'F');
  doc.setFillColor(211, 245, 107);
  doc.rect(cardX + cardW * 0.65, cardY + bannerH - 1.6, cardW * 0.35, 1.6, 'F');

  const innerX = cardX + 8;
  const innerRight = cardX + cardW - 8;

  // Kop Emblem + Title
  if (logo) {
    const lh = 12;
    const lw = (logo.width / Math.max(1, logo.height)) * lh;
    doc.addImage(logo.dataUrl, 'PNG', innerX, cardY + 6, lw, lh);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text('SATGAS LINMAS KECAMATAN MANDALAJATI', innerX + lw + 3.5, cardY + 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(157, 243, 205);
    doc.text('Kota Bandung · Portal Resmi LAPOR SiMandja', innerX + lw + 3.5, cardY + 15);
  } else {
    drawVectorShield(doc, innerX, cardY + 6, 11);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text('SATGAS LINMAS KECAMATAN MANDALAJATI', innerX + 14.5, cardY + 10.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(157, 243, 205);
    doc.text('Kota Bandung · Portal Resmi LAPOR SiMandja', innerX + 14.5, cardY + 15);
  }

  // QR Box on top-right of dark banner
  const qrBoxW = 36;
  const qrBoxH = 44;
  const qrBoxX = innerRight - qrBoxW;
  const qrBoxY = cardY + 6.5;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxW, qrBoxH, 3.5, 3.5, 'F');
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrBoxX + 3, qrBoxY + 2.5, 30, 30);
  }
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(7, 19, 16);
  doc.text('PINDAI CEK STATUS', qrBoxX + qrBoxW / 2, qrBoxY + 38.5, { align: 'center' });

  // Ticket Number & Status inside dark banner
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(94, 234, 180);
  doc.text(
    mode === 'full' ? 'ARSIP RESMI LAPORAN LENGKAP' : 'BUKTI TANDA TERIMA DIGITAL',
    innerX,
    cardY + 26.5
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(255, 255, 255);
  doc.text(report.ticketNumber, innerX, cardY + 35.5);

  // Status + Urgensi pills
  const statusStr = `Status: ${report.tahap}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const statusPillW = Math.min(82, doc.getTextWidth(statusStr) + 8);
  doc.setFillColor(16, 61, 47);
  doc.setDrawColor(94, 234, 180);
  doc.setLineWidth(0.3);
  doc.roundedRect(innerX, cardY + 40.5, statusPillW, 7.5, 3.5, 3.5, 'FD');
  doc.setTextColor(211, 245, 107);
  doc.text(statusStr, innerX + 4, cardY + 45.5);

  const urgStr = `Urgensi: ${report.urgensi}`;
  const urgPillX = innerX + statusPillW + 3;
  const urgPillW = Math.min(44, doc.getTextWidth(urgStr) + 7);
  if (report.urgensi === 'Darurat') {
    doc.setFillColor(153, 27, 27);
    doc.setDrawColor(248, 113, 113);
  } else {
    doc.setFillColor(24, 41, 36);
    doc.setDrawColor(148, 163, 184);
  }
  doc.roundedRect(urgPillX, cardY + 40.5, urgPillW, 7.5, 3.5, 3.5, 'FD');
  doc.setTextColor(255, 255, 255);
  doc.text(urgStr, urgPillX + 3.5, cardY + 45.5);

  // Body Metadata Tiles
  const displayName =
    mode === 'full'
      ? report.isAnonim
        ? `${report.namaPelapor} (Anonim di Publik)`
        : report.namaPelapor
      : report.isAnonim
        ? 'Anonim (Identitas Dilindungi)'
        : report.namaPelapor;

  const tiles: [string, string][] = [
    ['PELAPOR', displayName],
    ['TANGGAL MASUK', formatDateIndo(report.createdAt, true)],
    ['WILAYAH KELURAHAN', report.kelurahan],
    ['UNIT PENANGANAN', 'Satgas Linmas Kec. Mandalajati'],
  ];

  if (mode === 'full') {
    tiles.push(
      ['JUDUL LAPORAN', report.judul],
      [
        'KATEGORI & URGENSI',
        `${report.jenisLaporan}${report.jenisLainnya ? ` (${report.jenisLainnya})` : ''} · ${report.urgensi}`,
      ],
      ['LOKASI KEJADIAN', report.lokasi],
      [
        'WAKTU KEJADIAN',
        `${report.tanggalKejadian}${report.jamKejadian ? ` · ${report.jamKejadian} WIB` : ''}`,
      ]
    );
  }

  let y = cardY + bannerH + 8;
  const tileGap = 4;
  const tileW = (innerRight - innerX - tileGap) / 2;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm <= pageH - 22) return;
    doc.addPage();
    doc.setFillColor(243, 246, 243);
    doc.rect(0, 0, pageW, pageH, 'F');
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(213, 223, 217);
    doc.roundedRect(cardX, cardY, cardW, pageH - 24, 5, 5, 'FD');
    y = cardY + 10;
  };

  for (let i = 0; i < tiles.length; i += 2) {
    ensureSpace(18);
    const left = tiles[i];
    const right = tiles[i + 1];
    const leftValLines = doc.splitTextToSize(left[1] || '-', tileW - 8) as string[];
    const rightValLines = right ? (doc.splitTextToSize(right[1] || '-', tileW - 8) as string[]) : [];
    const maxLines = Math.max(1, leftValLines.length, rightValLines.length);
    const tileH = 9 + maxLines * 4.4;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(innerX, y, tileW, tileH, 2.5, 2.5, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(left[0], innerX + 4, y + 4.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(4, 11, 9);
    doc.text(leftValLines, innerX + 4, y + 9.5);

    if (right) {
      const col2X = innerX + tileW + tileGap;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(col2X, y, tileW, tileH, 2.5, 2.5, 'FD');
      doc.setFont('courier', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(right[0], col2X + 4, y + 4.8);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(4, 11, 9);
      doc.text(rightValLines, col2X + 4, y + 9.5);
    }

    y += tileH + 3.5;
  }

  // Simplified receipt notice (no full progress history in exported PDF)
  y += 4;
  ensureSpace(26);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(innerX, y, innerRight - innerX, 22, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(6, 78, 59);
  doc.text('Simpan resi digital ini sebagai tanda bukti pelaporan resmi.', innerX + 5, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(4, 120, 87);
  doc.text(
    `Progres penanganan lengkap dapat dipantau melalui fitur Cek Resi di website menggunakan nomor tiket ${report.ticketNumber} atau pindai QR Code di atas.`,
    innerX + 5,
    y + 14.5,
    { maxWidth: innerRight - innerX - 10 }
  );

  // Footer across pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.line(innerX, pageH - 20, innerRight, pageH - 20);
    doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(7, 19, 16);
    doc.text('Dokumen digital terverifikasi · LAPOR SiMandja', innerX, pageH - 14.5);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(statusUrl, innerRight, pageH - 14.5, { align: 'right' });
  }

  const filename = `${mode === 'full' ? 'Laporan-Lengkap' : 'Resi'}-${report.ticketNumber}.pdf`;
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}

export async function downloadRecapPdf(params: {
  type: 'kegiatan' | 'absensi';
  user: PublicUser;
  scopeLabel: string;
  periodLabel: string;
  docNumber: string;
  printedAtLabel: string;
  includePhotos: boolean;
  activities: ActivityReport[];
  attendanceRecords: AttendanceRecord[];
  filename: string;
  signer?: { title?: string; name?: string; nip?: string };
}): Promise<string> {
  const {
    type,
    user,
    scopeLabel,
    periodLabel,
    docNumber,
    printedAtLabel,
    includePhotos,
    activities,
    attendanceRecords,
    filename,
    signer,
  } = params;

  const isSuperAdmin = user.role === 'super_admin';
  const lockedKelurahan = !isSuperAdmin ? user.kelurahan || '-' : '';

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 297
  const pageH = doc.internal.pageSize.getHeight(); // 210
  const margin = 12;

  const logo = await toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 220, 2500);

  // Kop Surat Header
  if (logo) {
    const lh = 15;
    const lw = (logo.width / Math.max(1, logo.height)) * lh;
    doc.addImage(logo.dataUrl, 'PNG', margin, 10, lw, lh);
  } else {
    drawVectorShield(doc, margin, 10, 14);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('PEMERINTAH KOTA BANDUNG · KECAMATAN MANDALAJATI', pageW / 2, 13, { align: 'center' });

  doc.setFontSize(12);
  doc.setTextColor(4, 11, 9);
  doc.text(
    isSuperAdmin
      ? 'SATGAS LINMAS KECAMATAN & SATLINMAS KELURAHAN SE-KECAMATAN MANDALAJATI'
      : `SATLINMAS KELURAHAN ${lockedKelurahan.toUpperCase()} · KECAMATAN MANDALAJATI`,
    pageW / 2,
    18.5,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung 40194 · Portal Resmi: LAPOR SiMandja',
    pageW / 2,
    23.5,
    { align: 'center' }
  );

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(margin, 27, pageW - margin, 27);
  doc.setLineWidth(0.25);
  doc.line(margin, 28, pageW - margin, 28);

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(4, 11, 9);
  doc.text(
    type === 'kegiatan'
      ? 'REKAPITULASI LAPORAN KEGIATAN ANGGOTA'
      : 'REKAPITULASI ABSENSI PIKET & NON SHIFT ANGGOTA',
    pageW / 2,
    34,
    { align: 'center' }
  );
  doc.setFontSize(9);
  doc.setTextColor(6, 95, 70);
  doc.text(scopeLabel, pageW / 2, 39, { align: 'center' });

  // Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, 42, pageW - margin * 2, 13, 2, 2, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text(`Nomor Rekap: ${docNumber}`, margin + 4, 47);
  doc.text(`Periode Data: ${periodLabel}`, pageW / 2 + 4, 47);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Dicetak Oleh: ${user.namaLengkap} (${isSuperAdmin ? 'Super Admin Kecamatan' : `Admin Kel. ${lockedKelurahan}`})`,
    margin + 4,
    52
  );
  doc.text(`Waktu Cetak: ${printedAtLabel}`, pageW / 2 + 4, 52);

  // 4 Summary KPI Boxes
  const summaryItems: [string, string][] =
    type === 'kegiatan'
      ? [
          ['TOTAL KEGIATAN', String(activities.length)],
          [
            'SATGAS KECAMATAN',
            String(activities.filter((a) => a.unitTugas === 'Satgas Linmas Kecamatan').length),
          ],
          [
            'SATLINMAS KELURAHAN',
            String(activities.filter((a) => a.unitTugas !== 'Satgas Linmas Kecamatan').length),
          ],
          [
            'TERPANTAU / MENUNGGU',
            `${activities.filter((a) => a.statusPantauan === 'Terpantau').length} / ${activities.filter((a) => a.statusPantauan !== 'Terpantau').length}`,
          ],
        ]
      : [
          ['TOTAL ABSENSI', String(attendanceRecords.length)],
          [
            'TEPAT WAKTU',
            String(
              attendanceRecords.filter((a) => (a.ketepatan || 'Tepat Waktu') === 'Tepat Waktu')
                .length
            ),
          ],
          ['TELAT MASUK', String(attendanceRecords.filter((a) => a.ketepatan === 'Telat').length)],
          [
            'DINAS LUAR / BERTUGAS',
            `${attendanceRecords.filter((a) => a.isDinasLuar).length} DL / ${attendanceRecords.filter((a) => a.status === 'Bertugas').length} Aktif`,
          ],
        ];

  const boxW = (pageW - margin * 2 - 9) / 4;
  const kpiAccents: [number, number, number][] = [
    [15, 23, 42],
    [5, 150, 105],
    [217, 119, 6],
    [3, 105, 161],
  ];
  summaryItems.forEach(([lbl, val], idx) => {
    const bx = margin + idx * (boxW + 3);
    const [ar, ag, ab] = kpiAccents[idx] || [15, 23, 42];
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(bx, 58, boxW, 15, 2, 2, 'FD');
    doc.setFillColor(ar, ag, ab);
    doc.rect(bx, 60.5, 1.4, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, bx + 4, 63.2);
    doc.setFontSize(11);
    doc.setTextColor(4, 11, 9);
    doc.text(val, bx + 4, 69.8);
  });

  if (type === 'kegiatan') {
    const photoCache = new Map<string, string>();
    if (includePhotos) {
      await Promise.all(
        activities.slice(0, 60).map(async (act) => {
          if (!act.fotoUrl) return;
          const img = await toRasterDataUrl(act.fotoUrl, 180, 2000);
          if (img) photoCache.set(act.id, img.dataUrl);
        })
      );
    }

    const head = includePhotos
      ? [['No', 'Waktu (WIB)', 'Anggota & Satuan', 'Jenis Kegiatan', 'Judul, Lokasi & Uraian', 'Pantauan Admin', 'Foto']]
      : [['No', 'Waktu (WIB)', 'Anggota & Satuan', 'Jenis Kegiatan', 'Judul, Lokasi & Uraian', 'Pantauan Admin']];

    const body =
      activities.length === 0
        ? [[{ content: 'Tidak ada laporan kegiatan yang sesuai dengan filter.', colSpan: includePhotos ? 7 : 6 }]]
        : activities.map((act, idx) => {
            const unitLabel =
              act.unitTugas === 'Satgas Linmas Kecamatan'
                ? 'Satgas Linmas Kecamatan'
                : `Satlinmas Kel. ${act.unitTugas}`;
            const jenis =
              act.jenisKegiatan === 'Lainnya' && act.jenisLainnya
                ? `${act.jenisKegiatan} (${act.jenisLainnya})`
                : act.jenisKegiatan;
            const photoCount = Array.isArray(act.fotoUrls) && act.fotoUrls.length > 0 ? act.fotoUrls.length : act.fotoUrl ? 1 : 0;
            const detail = [
              act.judul,
              `Lokasi: ${act.lokasi}`,
              photoCount > 1 ? `Dokumentasi: ${photoCount} foto` : '',
              act.deskripsi ? act.deskripsi : '',
            ]
              .filter(Boolean)
              .join('\n');
            const pantauan = [
              act.statusPantauan,
              act.dipantauOleh ? `Oleh: ${act.dipantauOleh}` : '',
              act.catatanAdmin ? act.catatanAdmin : '',
            ]
              .filter(Boolean)
              .join('\n');

            const row = [
              String(idx + 1),
              formatDateIndo(act.createdAt, true),
              `${act.namaAnggota}\n${unitLabel}`,
              jenis,
              detail,
              pantauan,
            ];
            if (includePhotos) row.push(photoCache.has(act.id) ? '' : '—');
            return row;
          });

    autoTable(doc, {
      startY: 79,
      margin: { left: margin, right: margin, bottom: 18 },
      head,
      body,
      styles: {
        fontSize: 7.5,
        cellPadding: 2.4,
        valign: 'top',
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [4, 11, 9],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        cellPadding: 2.6,
        valign: 'middle',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: includePhotos
        ? {
            0: { cellWidth: 9, halign: 'center' },
            1: { cellWidth: 28 },
            2: { cellWidth: 42 },
            3: { cellWidth: 28 },
            5: { cellWidth: 38 },
            6: { cellWidth: 24, minCellHeight: 16, halign: 'center' },
          }
        : {
            0: { cellWidth: 9, halign: 'center' },
            1: { cellWidth: 30 },
            2: { cellWidth: 46 },
            3: { cellWidth: 32 },
            5: { cellWidth: 42 },
          },
      didDrawCell: (data) => {
        if (!includePhotos || data.section !== 'body' || data.column.index !== 6) return;
        const act = activities[data.row.index];
        if (!act) return;
        const dataUrl = photoCache.get(act.id);
        if (!dataUrl) return;
        const imgW = 19;
        const imgH = 13;
        const ix = data.cell.x + (data.cell.width - imgW) / 2;
        const iy = data.cell.y + 1.5;
        try {
          doc.addImage(dataUrl, 'PNG', ix, iy, imgW, imgH);
        } catch {
          // skip corrupt thumbnail
        }
      },
    });
  } else {
    const head = [
      ['No', 'Waktu Masuk & Selesai (WIB)', 'Anggota & Satuan', 'Shift Tugas', 'Ketepatan', 'Status', 'Lokasi / Dinas Luar & Catatan'],
    ];

    const body =
      attendanceRecords.length === 0
        ? [[{ content: 'Tidak ada catatan absensi anggota yang sesuai dengan filter.', colSpan: 7 }]]
        : attendanceRecords.map((rec, idx) => {
            const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
            const unitLabel =
              unit === 'Satgas Linmas Kecamatan'
                ? 'Satgas Linmas Kecamatan'
                : `Satlinmas Kel. ${unit}`;
            const ket = rec.ketepatan || 'Tepat Waktu';
            const ketText =
              ket === 'Telat' && rec.telatMenit ? `Telat (${rec.telatMenit} mnt)` : ket;
            const waktu = [
              `Masuk: ${formatDateIndo(rec.waktuMasuk, true)}`,
              rec.waktuKeluar ? `Selesai: ${formatDateIndo(rec.waktuKeluar, true)}` : '',
            ]
              .filter(Boolean)
              .join('\n');
            const locNote = [
              rec.isDinasLuar
                ? `DINAS LUAR: ${rec.dinasLuarLokasi || '-'}${rec.dinasLuarKeterangan ? ` (${rec.dinasLuarKeterangan})` : ''}`
                : rec.detectedKelurahan
                  ? `Wilayah: ${rec.detectedKelurahan}`
                  : '',
              rec.catatan ? rec.catatan : '',
            ]
              .filter(Boolean)
              .join('\n') || '—';

            return [
              String(idx + 1),
              waktu,
              `${rec.namaAnggota}\n${unitLabel}`,
              `${rec.shift} (${rec.jamShift})`,
              ketText,
              rec.status,
              locNote,
            ];
          });

    autoTable(doc, {
      startY: 79,
      margin: { left: margin, right: margin, bottom: 18 },
      head,
      body,
      styles: {
        fontSize: 7.3,
        cellPadding: 2.4,
        valign: 'top',
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [4, 11, 9],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        cellPadding: 2.6,
        valign: 'middle',
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 54 },
        2: { cellWidth: 48 },
        3: { cellWidth: 42 },
        4: { cellWidth: 26 },
        5: { cellWidth: 20, halign: 'center' },
      },
    });
  }

  // Signature block on final page
  const lastTableY =
    (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120;
  let sigY = lastTableY + 10;
  if (sigY + 26 > pageH - 10) {
    doc.addPage();
    sigY = 16;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Arsip Pelaporan Elektronik', margin, sigY);
  doc.text('Sistem LAPOR SiMandja Kec. Mandalajati', margin, sigY + 4);
  const rightTitle =
    signer?.title ||
    (isSuperAdmin
      ? 'Kasi. Trantib Kec. Mandalajati'
      : `Kasi. Pemerintahan Kel. ${lockedKelurahan}`);
  const rightName = signer?.name || (isSuperAdmin ? 'OLEH SOLIHIN, SHI' : user.namaLengkap);
  const rightNip =
    signer?.nip ?? (isSuperAdmin ? 'NIP. 19690519 199803 1 004' : `@${user.username}`);

  doc.text(`Mengetahui,\n${rightTitle}`, pageW - margin, sigY, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 11, 9);
  doc.text(user.namaLengkap, margin, sigY + 22);
  doc.text(rightName, pageW - margin, sigY + 22, {
    align: 'right',
  });

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    isSuperAdmin ? 'Super Admin Kecamatan Mandalajati' : `Admin Kel. ${lockedKelurahan}`,
    margin,
    sigY + 26.5
  );
  doc.text(rightNip, pageW - margin, sigY + 26.5, { align: 'right' });

  addPageFooters(doc, `LAPOR SiMandja · ${docNumber}`);
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}

const ROLE_LABELS: Record<UserRole, string> = {
  pelapor: 'Warga / Pelapor',
  anggota: 'Anggota Linmas',
  admin_kelurahan: 'Admin Kelurahan',
  cs: 'CUSTOMER SERVICE LAPOR SIMANDJA',
  super_admin: 'Super Admin',
};

export async function downloadUsersPdf(params: {
  users: PublicUser[];
  filterLabel: string;
  printedBy: string;
}): Promise<string> {
  const { users, filterLabel, printedBy } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;

  const logo = await toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 200, 2000);
  if (logo) {
    const lh = 13;
    const lw = (logo.width / Math.max(1, logo.height)) * lh;
    doc.addImage(logo.dataUrl, 'PNG', margin, 10, lw, lh);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(4, 11, 9);
  doc.text('DAFTAR AKUN PENGGUNA & PERSONEL · LAPOR SiMandja', pageW / 2, 15, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 95, 70);
  doc.text(
    `Kategori: ${filterLabel} · Total: ${users.length} Akun · Dicetak: ${formatDateIndo(new Date().toISOString(), true)} oleh ${printedBy}`,
    pageW / 2,
    20.5,
    { align: 'center' }
  );

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.7);
  doc.line(margin, 25, pageW - margin, 25);
  doc.setLineWidth(0.25);
  doc.line(margin, 26, pageW - margin, 26);

  autoTable(doc, {
    startY: 31,
    margin: { left: margin, right: margin, bottom: 16 },
    head: [['No', 'Nama Lengkap', 'Username', 'Email', 'Peran', 'Unit / Kelurahan', 'Status', 'Verifikasi Wajah']],
    body: users.map((u, idx) => [
      String(idx + 1),
      u.namaLengkap,
      `@${u.username}`,
      u.email,
      ROLE_LABELS[u.role] || u.role,
      u.unitTugas || (u.kelurahan ? `Kel. ${u.kelurahan}` : 'Kec. Mandalajati'),
      u.status || 'Aktif',
      u.role === 'anggota' ? (u.faceRegistered ? 'Terdaftar' : 'Belum Daftar') : '—',
    ]),
    styles: {
      fontSize: 7.8,
      cellPadding: 2.4,
      valign: 'middle',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [4, 11, 9],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      cellPadding: 2.6,
      valign: 'middle',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      2: { cellWidth: 32 },
      5: { cellWidth: 40 },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 28, halign: 'center' },
    },
  });

  addPageFooters(doc, 'Ekspor Data Akun Resmi · LAPOR SiMandja Kec. Mandalajati');
  const safeSlug = filterLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const dateWib = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const filename = `Data-Akun-SiMandja-${safeSlug}-${dateWib}.pdf`;
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function loadImageElement(src?: string, timeoutMs = 2800): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = Math.max(1, img.naturalWidth || img.width);
  const sh = Math.max(1, img.naturalHeight || img.height);
  const targetRatio = dw / dh;
  const sourceRatio = sw / sh;
  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;
  if (sourceRatio > targetRatio) {
    cropW = sh * targetRatio;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / targetRatio;
    sy = (sh - cropH) / 2;
  }
  ctx.drawImage(img, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = Math.max(1, img.naturalWidth || img.width);
  const sh = Math.max(1, img.naturalHeight || img.height);
  const scale = Math.min(dw / sw, dh / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const ox = dx + (dw - drawW) / 2;
  const oy = dy + (dh - drawH) / 2;
  ctx.drawImage(img, ox, oy, drawW, drawH);
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export async function renderKtaSideImages(
  kta: KtaCard
): Promise<{ frontDataUrl: string; backDataUrl: string }> {
  // Compact crisp CR80 proportion (85.6mm x 54mm -> 856x540px, lightweight & sharp)
  const W = 856;
  const H = 540;

  const isLinmasRw = kta.memberCategory === 'linmas_rw';
  const kodeWilayah = getKodeWilayah(kta.kelurahan, kta.unitTugas);
  const tahunAngkat = kta.tahunPengangkatan || (kta.tanggalTerbit || '').slice(0, 4) || String(new Date().getFullYear());

  const isKecKta = kta.unitTugas === 'Satgas Linmas Kecamatan' && !kta.kelurahan;
  const ktaKel = kta.kelurahan || (kta.unitTugas !== 'Satgas Linmas Kecamatan' ? kta.unitTugas : '');
  const ktaTteCode = kta.tte?.signatureCode || `TTE-KTA-${kta.nomorKta}`;
  const ktaSignerName = kta.tte?.signerName || (isKecKta ? 'OLEH SOLIHIN, SHI' : '');
  const ktaSignerTitle =
    kta.tte?.signerTitle ||
    (isKecKta
      ? 'Kasi. Trantib Kec. Mandalajati'
      : `Kasi. Pemerintahan Kel. ${ktaKel}`);
  const ktaSignerNip =
    kta.tte?.signerNip ?? (isKecKta ? 'NIP. 19690519 199803 1 004' : '');

  const verifyUrl = `${window.location.origin}/cek-status#kta=${encodeURIComponent(
    kta.nomorKta
  )}&tte=${encodeURIComponent(ktaTteCode)}`;
  const [qrDataUrl, tteQrDataUrl] = await Promise.all([
    QRCode.toDataURL(verifyUrl, {
      width: 200,
      margin: 1,
      color: { dark: '#040b09', light: '#FFFFFF' },
    }).catch(() => ''),
    QRCode.toDataURL(
      `TTE-ELEKTRONIK-KTA|NO:${kta.nomorKta}|KODE:${ktaTteCode}|NAMA:${kta.namaLengkap}|PEJABAT:${ktaSignerName}|NIP:${ktaSignerNip}`,
      {
        width: 160,
        margin: 1,
        color: { dark: '#064e3b', light: '#FFFFFF' },
      }
    ).catch(() => ''),
  ]);

  const [linmasLogoImg, bandungLogoImg, photoImg, qrImg, tteQrImg] = await Promise.all([
    loadImageElement('/assets/logo-linmas.png', 2500).then(
      (img) => img || loadImageElement(OFFICIAL_LOGO_BANDUNG, 2500)
    ),
    loadImageElement(OFFICIAL_LOGO_BANDUNG, 2500),
    loadImageElement(kta.fotoUrl, 2500),
    loadImageElement(qrDataUrl, 2000),
    loadImageElement(tteQrDataUrl, 2000),
  ]);

  const unitDesc = isLinmasRw
    ? `Linmas RW ${kta.rw || '—'} · Kel. ${kta.kelurahan || kta.unitTugas}`
    : kta.unitTugas === 'Satgas Linmas Kecamatan'
      ? 'Satgas Linmas Kec. Mandalajati'
      : `Satlinmas Kel. ${kta.unitTugas}`;

  const wilayahDesc = isLinmasRw
    ? `RW ${kta.rw || '—'} Kel. ${kta.kelurahan || kta.unitTugas}`
    : kta.kelurahan
      ? `Kel. ${kta.kelurahan}`
      : 'Kec. Mandalajati';

  // Front card (clipped to ISO/IEC 7810 ID-1 CR80 rounded corners: 3.18mm = 32px)
  const CARD_RADIUS = 32;
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = W;
  frontCanvas.height = H;
  const fctx = frontCanvas.getContext('2d')!;

  fctx.clearRect(0, 0, W, H);
  fctx.save();
  fillRoundRect(fctx, 0, 0, W, H, CARD_RADIUS);
  fctx.clip();

  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, W, H);
  const bgWash = fctx.createLinearGradient(0, 145, W, H);
  bgWash.addColorStop(0, '#f8fbf9');
  bgWash.addColorStop(1, '#eef7f2');
  fctx.fillStyle = bgWash;
  fctx.fillRect(0, 145, W, H - 145);

  // Transparent Linmas emblem watermark on front body background (enlarged)
  if (linmasLogoImg) {
    fctx.save();
    fctx.globalAlpha = 0.06;
    drawImageContain(fctx, linmasLogoImg, W / 2 - 186, 154, 372, 372);
    fctx.restore();
  }

  // Header Banner
  const hdrGrad = fctx.createLinearGradient(0, 0, W, 146);
  hdrGrad.addColorStop(0, '#040b09');
  hdrGrad.addColorStop(0.55, '#07291f');
  hdrGrad.addColorStop(1, '#0b3e2e');
  fctx.fillStyle = hdrGrad;
  fctx.fillRect(0, 0, W, 140);

  // Accent Strip
  const stripGrad = fctx.createLinearGradient(0, 140, W, 140);
  stripGrad.addColorStop(0, '#5eeab4');
  stripGrad.addColorStop(0.55, '#10b981');
  stripGrad.addColorStop(1, '#d3f56b');
  fctx.fillStyle = stripGrad;
  fctx.fillRect(0, 140, W, 7);

  // Both header logos: no box frame, matched exact height & horizontal midline
  const logoH = isLinmasRw ? 84 : 90;
  const logoY = isLinmasRw ? 18 : Math.round((140 - logoH) / 2);
  const logoPadX = 24;

  // Left Logo: Linmas (no container box)
  const linmasRatio = linmasLogoImg
    ? Math.max(1, linmasLogoImg.naturalWidth || linmasLogoImg.width) /
      Math.max(1, linmasLogoImg.naturalHeight || linmasLogoImg.height)
    : 1024 / 934;
  const linmasW = Math.round(logoH * linmasRatio);
  if (linmasLogoImg) {
    fctx.drawImage(linmasLogoImg, logoPadX, logoY, linmasW, logoH);
  }

  // Right Logo: Kota Bandung (no container box, same height & Y as Linmas)
  const bandungRatio = bandungLogoImg
    ? Math.max(1, bandungLogoImg.naturalWidth || bandungLogoImg.width) /
      Math.max(1, bandungLogoImg.naturalHeight || bandungLogoImg.height)
    : 1024 / 883;
  const bandungW = Math.round(logoH * bandungRatio);
  const bandungX = W - logoPadX - bandungW;
  if (bandungLogoImg) {
    fctx.drawImage(bandungLogoImg, bandungX, logoY, bandungW, logoH);
  }

  // Header Typography (aligned next to left logo)
  const textX = logoPadX + linmasW + 18;
  fctx.fillStyle = '#9df3cd';
  fctx.font = 'bold 16px "Plus Jakarta Sans", Arial, sans-serif';
  fctx.fillText('PEMERINTAH KOTA BANDUNG · KEC. MANDALAJATI', textX, 46);

  fctx.fillStyle = '#ffffff';
  fctx.font = '800 28px "Plus Jakarta Sans", Arial, sans-serif';
  fctx.fillText('KARTU TANDA ANGGOTA', textX, 82);

  fctx.fillStyle = '#d3f56b';
  fctx.font = 'bold 19px "JetBrains Mono", "Courier New", monospace';
  fctx.fillText(kta.nomorKta, textX, 114);

  // Badge Kategori Linmas RW neatly below Kota Bandung logo
  if (isLinmasRw) {
    const pillW = Math.max(96, bandungW);
    const pillX = Math.round(bandungX + bandungW / 2 - pillW / 2);
    fctx.save();
    fillRoundRect(fctx, pillX, logoY + logoH + 6, pillW, 22, 11);
    fctx.fillStyle = 'rgba(211,245,107,0.22)';
    fctx.fill();
    fctx.strokeStyle = '#d3f56b';
    fctx.lineWidth = 1.3;
    fctx.stroke();
    fctx.fillStyle = '#ecfccb';
    fctx.font = '800 11.5px "Plus Jakarta Sans", Arial, sans-serif';
    fctx.textAlign = 'center';
    fctx.fillText('LINMAS RW', pillX + pillW / 2, logoY + logoH + 21);
    fctx.restore();
  }

  // Photo Box (Left) - Foto Profil
  const px = 30;
  const py = 170;
  const pw = 180;
  const ph = 238;
  fctx.save();
  fillRoundRect(fctx, px, py, pw, ph, 16);
  fctx.fillStyle = '#e2e8f0';
  fctx.fill();
  fctx.clip();
  if (photoImg) {
    drawImageCover(fctx, photoImg, px, py, pw, ph);
  } else {
    fctx.fillStyle = '#0a3a2b';
    fctx.fillRect(px, py, pw, ph);
    fctx.fillStyle = '#9df3cd';
    fctx.font = '800 54px "Plus Jakarta Sans", Arial, sans-serif';
    fctx.textAlign = 'center';
    fctx.fillText((kta.namaLengkap || 'A').slice(0, 2).toUpperCase(), px + pw / 2, py + ph / 2 + 18);
  }
  fctx.restore();

  fctx.save();
  fillRoundRect(fctx, px, py, pw, ph, 16);
  fctx.strokeStyle = '#94a3b8';
  fctx.lineWidth = 2;
  fctx.stroke();
  fctx.restore();

  fctx.fillStyle = '#475569';
  fctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
  fctx.fillText(`Terbit: ${kta.tanggalTerbit}`, px + 10, py + ph + 28);
  fctx.fillStyle = '#047857';
  fctx.font = '700 13px "JetBrains Mono", monospace';
  fctx.fillText(`Thn. Angkat: ${tahunAngkat}`, px + 10, py + ph + 50);

  // Member Identity (Right)
  const ix = 236;
  const maxTextW = W - ix - 28;
  fctx.fillStyle = '#040b09';
  fctx.font = '800 28px "Plus Jakarta Sans", Arial, sans-serif';
  const nameLines = wrapCanvasLines(fctx, kta.namaLengkap, maxTextW, 1);
  fctx.fillText(nameLines[0] || kta.namaLengkap, ix, 200);

  fctx.fillStyle = '#047857';
  fctx.font = '700 18px "Plus Jakarta Sans", Arial, sans-serif';
  const jabDisplay = isLinmasRw ? `Linmas RW ${kta.rw || '—'} · Kel. ${kta.kelurahan || kta.unitTugas}` : kta.jabatan;
  const jabLines = wrapCanvasLines(fctx, jabDisplay, maxTextW, 1);
  fctx.fillText(jabLines[0] || jabDisplay, ix, 228);

  // Divider line
  fctx.strokeStyle = '#cbd5e1';
  fctx.lineWidth = 1.6;
  fctx.beginPath();
  fctx.moveTo(ix, 244);
  fctx.lineTo(W - 30, 244);
  fctx.stroke();

  const detailRows: [string, string][] = [
    ['No. KTA', kta.nomorKta],
    ['Status', isLinmasRw ? 'Linmas RW' : unitDesc],
    ['Wilayah', wilayahDesc],
    ['Thn. Angkat', tahunAngkat],
    ['NIK', kta.nik || '—'],
    ['Berlaku s/d', kta.berlakuHingga],
  ];

  let dy = 274;
  for (const [label, val] of detailRows) {
    fctx.fillStyle = '#64748b';
    fctx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
    fctx.fillText(label, ix, dy);
    fctx.fillStyle = '#0f172a';
    fctx.font = '700 15.5px "Plus Jakarta Sans", Arial, sans-serif';
    const maxValW = dy > 365 ? W - (ix + 108) - 148 : W - (ix + 108) - 30;
    const clipped = wrapCanvasLines(fctx, `: ${val}`, maxValW, 1)[0] || `: ${val}`;
    fctx.fillText(clipped, ix + 106, dy);
    dy += 31;
  }

  // QR Box bottom-right
  const qrSize = 104;
  const qx = W - qrSize - 32;
  const qy = H - qrSize - 42;
  fctx.save();
  fillRoundRect(fctx, qx - 8, qy - 8, qrSize + 16, qrSize + 28, 12);
  fctx.fillStyle = '#ffffff';
  fctx.fill();
  fctx.strokeStyle = '#cbd5e1';
  fctx.lineWidth = 1.6;
  fctx.stroke();
  if (qrImg) {
    fctx.drawImage(qrImg, qx, qy, qrSize, qrSize);
  }
  fctx.fillStyle = '#334155';
  fctx.font = 'bold 11px "JetBrains Mono", monospace';
  fctx.textAlign = 'center';
  fctx.fillText('VERIFIKASI', qx + qrSize / 2, qy + qrSize + 14);
  fctx.restore();

  // Bottom border strip front
  fctx.fillStyle = '#064e3b';
  fctx.fillRect(0, H - 8, W, 8);
  fctx.restore();

  // Subtle hairline outer border following rounded card perimeter
  fctx.save();
  fillRoundRect(fctx, 1, 1, W - 2, H - 2, CARD_RADIUS - 1);
  fctx.strokeStyle = 'rgba(148,163,184,0.55)';
  fctx.lineWidth = 2;
  fctx.stroke();
  fctx.restore();

  // Back card (clipped to ISO/IEC 7810 ID-1 CR80 rounded corners: 3.18mm = 32px)
  const backCanvas = document.createElement('canvas');
  backCanvas.width = W;
  backCanvas.height = H;
  const bctx = backCanvas.getContext('2d')!;

  bctx.clearRect(0, 0, W, H);
  bctx.save();
  fillRoundRect(bctx, 0, 0, W, H, CARD_RADIUS);
  bctx.clip();

  bctx.fillStyle = '#ffffff';
  bctx.fillRect(0, 0, W, H);

  // Transparent Linmas emblem watermark on back card background (enlarged)
  if (linmasLogoImg) {
    bctx.save();
    bctx.globalAlpha = 0.05;
    drawImageContain(bctx, linmasLogoImg, W / 2 - 195, 109, 390, 390);
    bctx.restore();
  }

  // Top Header Strip
  const backHdr = bctx.createLinearGradient(0, 0, W, 72);
  backHdr.addColorStop(0, '#040b09');
  backHdr.addColorStop(1, '#064e3b');
  bctx.fillStyle = backHdr;
  bctx.fillRect(0, 0, W, 72);
  bctx.fillStyle = '#5eeab4';
  bctx.fillRect(0, 72, W, 4);

  bctx.fillStyle = '#ffffff';
  bctx.font = '800 18.5px "Plus Jakarta Sans", Arial, sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('KETENTUAN PEMEGANG KTA · PERMENDAGRI NO. 26 / 2020', W / 2, 44);
  bctx.textAlign = 'left';

  bctx.fillStyle = '#047857';
  bctx.font = '700 13px "JetBrains Mono", monospace';
  bctx.fillText('DASAR: PERMENDAGRI NO. 26 TAHUN 2020 & PERMENDAGRI NO. 11 TAHUN 2023', 38, 102);

  const rules = [
    isLinmasRw
      ? `1. Kartu ini adalah identitas resmi anggota Linmas RW ${kta.rw || '—'} Kelurahan ${kta.kelurahan || kta.unitTugas}, Kecamatan Mandalajati, Kota Bandung sesuai ketentuan Permendagri No. 26 Tahun 2020.`
      : '1. Kartu ini adalah identitas resmi personel Satgas Linmas / Satlinmas Kecamatan Mandalajati, Kota Bandung sesuai ketentuan Permendagri No. 26 Tahun 2020 dan Permendagri No. 11 Tahun 2023.',
    '2. Wajib dibawa dan ditunjukkan saat melaksanakan tugas pengamanan lingkungan, ketenteraman & ketertiban umum, penanggulangan bencana, serta tugas piket posko.',
    '3. Dilarang menyalahgunakan, menggandakan tanpa izin, atau memindahtangankan kartu ini. Kartu berlaku selama status keanggotaan aktif dan sesuai masa berlaku yang tertera.',
    '4. Apabila menemukan kartu ini, mohon dikembalikan ke Kantor Kecamatan Mandalajati, Jl. Pasir Impun No. 33, Kota Bandung · Posko Siaga: 0811 131 025.',
  ];

  bctx.fillStyle = '#1e293b';
  bctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
  let ry = 132;
  for (const r of rules) {
    const lines = wrapCanvasLines(bctx, r, W - 76, 3);
    for (const line of lines) {
      bctx.fillText(line, 38, ry);
      ry += 22.5;
    }
    ry += 9;
  }

  // Footer divider
  bctx.strokeStyle = '#cbd5e1';
  bctx.lineWidth = 1.6;
  bctx.beginPath();
  bctx.moveTo(38, 378);
  bctx.lineTo(W - 38, 378);
  bctx.stroke();

  // Bottom Left: Compact QR + Card Validity Info
  if (qrImg) {
    bctx.drawImage(qrImg, 38, 398, 86, 86);
  }
  bctx.fillStyle = '#047857';
  bctx.font = '800 14.5px "JetBrains Mono", monospace';
  bctx.fillText(`NO. KTA: ${kta.nomorKta}`, 138, 418);
  bctx.fillStyle = '#334155';
  bctx.font = '600 13px "Plus Jakarta Sans", Arial, sans-serif';
  bctx.fillText(`Unit: ${unitDesc}`, 138, 442);
  bctx.fillStyle = '#64748b';
  bctx.font = '500 13px "Plus Jakarta Sans", Arial, sans-serif';
  bctx.fillText(`Thn. Angkat: ${tahunAngkat} · Berlaku: ${kta.berlakuHingga}`, 138, 464);
  bctx.fillStyle = '#065f46';
  bctx.font = 'bold 12px "JetBrains Mono", monospace';
  bctx.fillText(`TTE: ${ktaTteCode}`, 138, 486);

  // Bottom Right: Proportional & Compact TTE Elektronik Box (Point #1)
  const tteX = 472;
  const tteY = 392;
  const tteW = W - tteX - 38; // 346px
  const tteH = 116;
  bctx.save();
  fillRoundRect(bctx, tteX, tteY, tteW, tteH, 12);
  bctx.fillStyle = '#f0fdf4';
  bctx.fill();
  bctx.strokeStyle = '#86efac';
  bctx.lineWidth = 1.5;
  bctx.stroke();
  bctx.restore();

  if (tteQrImg) {
    bctx.drawImage(tteQrImg, tteX + 12, tteY + 21, 74, 74);
  }

  bctx.textAlign = 'right';
  const tteRightX = tteX + tteW - 12;
  bctx.fillStyle = '#065f46';
  bctx.font = '800 10.5px "JetBrains Mono", monospace';
  bctx.fillText('DITANDATANGANI SECARA ELEKTRONIK', tteRightX, tteY + 22);
  bctx.fillStyle = '#475569';
  bctx.font = '600 12px "Plus Jakarta Sans", Arial, sans-serif';
  bctx.fillText(ktaSignerTitle, tteRightX, tteY + 42);
  bctx.fillStyle = '#040b09';
  bctx.font = '800 16.5px "Plus Jakarta Sans", Arial, sans-serif';
  bctx.fillText(ktaSignerName, tteRightX, tteY + 70);
  bctx.fillStyle = '#334155';
  bctx.font = '600 11.5px "JetBrains Mono", monospace';
  bctx.fillText(ktaSignerNip, tteRightX, tteY + 89);
  bctx.fillStyle = '#047857';
  bctx.font = 'bold 10.5px "JetBrains Mono", monospace';
  bctx.fillText(ktaTteCode, tteRightX, tteY + 106);
  bctx.textAlign = 'left';

  bctx.fillStyle = '#040b09';
  bctx.fillRect(0, H - 8, W, 8);
  bctx.restore();

  // Subtle hairline outer border following rounded card perimeter
  bctx.save();
  fillRoundRect(bctx, 1, 1, W - 2, H - 2, CARD_RADIUS - 1);
  bctx.strokeStyle = 'rgba(148,163,184,0.55)';
  bctx.lineWidth = 2;
  bctx.stroke();
  bctx.restore();

  return {
    frontDataUrl: frontCanvas.toDataURL('image/png'),
    backDataUrl: backCanvas.toDataURL('image/png'),
  };
}

export async function downloadKtaSideImage(
  kta: KtaCard,
  side: 'front' | 'back'
): Promise<string> {
  const { frontDataUrl, backDataUrl } = await renderKtaSideImages(kta);
  const targetUrl = side === 'front' ? frontDataUrl : backDataUrl;
  const blob = dataUrlToBlob(targetUrl);
  const safeNo = kta.nomorKta.replace(/[^a-zA-Z0-9._-]/g, '-');
  const sideLabel = side === 'front' ? 'Depan' : 'Belakang';
  const filename = `KTA-${sideLabel}-${safeNo}.png`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export async function downloadKtaPdf(
  kta: KtaCard,
  side: 'front' | 'back' | 'both' = 'both'
): Promise<string> {
  const { frontDataUrl, backDataUrl } = await renderKtaSideImages(kta);
  // Standard ISO/IEC 7810 ID-1 (CR80) card size: 85.6mm x 54mm
  const cardW = 85.6;
  const cardH = 54;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [cardW, cardH], compress: true });

  if (side === 'front') {
    doc.addImage(frontDataUrl, 'PNG', 0, 0, cardW, cardH, undefined, 'FAST');
  } else if (side === 'back') {
    doc.addImage(backDataUrl, 'PNG', 0, 0, cardW, cardH, undefined, 'FAST');
  } else {
    doc.addImage(frontDataUrl, 'PNG', 0, 0, cardW, cardH, undefined, 'FAST');
    doc.addPage([cardW, cardH], 'landscape');
    doc.addImage(backDataUrl, 'PNG', 0, 0, cardW, cardH, undefined, 'FAST');
  }

  const safeNo = kta.nomorKta.replace(/[^a-zA-Z0-9._-]/g, '-');
  const suffix = side === 'front' ? 'Depan' : side === 'back' ? 'Belakang' : 'Kartu';
  const filename = `KTA-${suffix}-${safeNo}.pdf`;
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}

const SHIFT_COLOR_MAP: Record<ShiftCode, { bg: string; fg: string; rgb: [number, number, number]; textRgb: [number, number, number] }> = {
  P: { bg: '#84cc16', fg: '#0f172a', rgb: [132, 204, 22], textRgb: [15, 23, 42] },
  M: { bg: '#ef4444', fg: '#ffffff', rgb: [239, 68, 68], textRgb: [255, 255, 255] },
  L: { bg: '#fde047', fg: '#0f172a', rgb: [253, 224, 71], textRgb: [15, 23, 42] },
  N: { bg: '#38bdf8', fg: '#0f172a', rgb: [56, 189, 248], textRgb: [15, 23, 42] },
};

function buildScheduleTteInfo(schedule: UnitShiftSchedule) {
  const isKec = schedule.unitTugas === 'Satgas Linmas Kecamatan';
  const signerTitle =
    schedule.tte?.signerTitle ||
    schedule.signatoryTitle ||
    (isKec
      ? 'Kasi. Trantib Kec. Mandalajati'
      : `Kasi. Pemerintahan Kel. ${schedule.unitTugas}`);
  const signerName =
    schedule.tte?.signerName ||
    schedule.signatoryName ||
    (isKec ? 'OLEH SOLIHIN, SHI' : `Kasi. Pemerintahan Kel. ${schedule.unitTugas}`);
  const signerNip =
    schedule.tte?.signerNip ??
    schedule.signatoryNip ??
    (isKec ? 'NIP. 19690519 199803 1 004' : '');
  const signatureCode =
    schedule.tte?.signatureCode ||
    `TTE-SMJ-${schedule.year}${String(schedule.month).padStart(2, '0')}`;
  const signedAt = schedule.tte?.signedAt || schedule.updatedAt || new Date().toISOString();
  const payload = [
    'TTE-ELEKTRONIK-SIMANDJA',
    `KODE:${signatureCode}`,
    `UNIT:${schedule.unitTugas}`,
    `PERIODE:${formatMonthYearIndo(schedule.year, schedule.month)}`,
    `PEJABAT:${signerName}`,
    `JABATAN:${signerTitle}`,
    `NIP:${signerNip || '-'}`,
    `WAKTU:${signedAt}`,
  ].join('|');

  return { signerTitle, signerName, signerNip, signatureCode, signedAt, payload };
}

function inferRowAssignmentType(member: UnitShiftSchedule['members'][number]): 'SHIFT' | 'NON SHIFT' {
  if (member.assignmentType === 'non_shift') return 'NON SHIFT';
  if (member.assignmentType === 'shift') return 'SHIFT';
  const hasN = member.days.some((d) => d === 'N');
  const hasPM = member.days.some((d) => d === 'P' || d === 'M');
  if (hasN && !hasPM) return 'NON SHIFT';
  return 'SHIFT';
}

export async function renderScheduleImageDataUrl(schedule: UnitShiftSchedule): Promise<string> {
  const totalDays = daysInMonth(schedule.year, schedule.month);
  const resolvedLegend = resolveShiftLegend(schedule.shiftLegend);
  const tteInfo = buildScheduleTteInfo(schedule);
  const [logoImg, tteQrDataUrl] = await Promise.all([
    loadImageElement(OFFICIAL_LOGO_BANDUNG, 2500),
    QRCode.toDataURL(tteInfo.payload, {
      width: 240,
      margin: 1,
      color: { dark: '#064e3b', light: '#FFFFFF' },
    }).catch(() => ''),
  ]);
  const qrImg = await loadImageElement(tteQrDataUrl, 2000);

  // Exact A4 Landscape aspect ratio (297 x 210 mm -> 1980 x 1400 px, 1.4143:1)
  const W = 1980;
  const H = 1400;
  const padX = 44;
  const headerH = 140;
  const accentBarH = 7;
  const tableTopGap = 20;
  const footerAreaH = 206; // divider + legend/note + TTE card + slim footer strip
  const ty = headerH + tableTopGap;
  const availableTableH = H - ty - footerAreaH - 16;

  const membersCount = Math.max(1, schedule.members.length);
  const tableHeaderTopH = 30;
  const tableHeaderDayH = 34;
  const tableHeaderH = tableHeaderTopH + tableHeaderDayH;
  const maxBodyH = availableTableH - tableHeaderH;
  // Fill A4 landscape vertically cleanly while keeping sane upper/lower bounds
  const rowH = Math.max(18, Math.min(96, maxBodyH / membersCount));
  const tableH = tableHeaderH + membersCount * rowH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Header Banner
  const hdrGrad = ctx.createLinearGradient(0, 0, W, headerH);
  hdrGrad.addColorStop(0, '#040b09');
  hdrGrad.addColorStop(0.55, '#072c21');
  hdrGrad.addColorStop(1, '#0b4433');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(0, 0, W, headerH - accentBarH);
  ctx.fillStyle = '#2ed99a';
  ctx.fillRect(0, headerH - accentBarH, W, accentBarH);

  if (logoImg) {
    ctx.save();
    fillRoundRect(ctx, padX, 22, 88, 88, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(157,243,205,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const lRatio =
      (logoImg.naturalWidth || logoImg.width || 1) /
      Math.max(1, logoImg.naturalHeight || logoImg.height || 1);
    const maxBox = 64;
    const drawW = lRatio >= 1 ? maxBox : Math.round(maxBox * lRatio);
    const drawH = lRatio >= 1 ? Math.round(maxBox / lRatio) : maxBox;
    const drawX = Math.round(padX + 44 - drawW / 2);
    const drawY = Math.round(66 - drawH / 2);
    ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  const unitBadgeText =
    schedule.unitTugas === 'Satgas Linmas Kecamatan'
      ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
      : `SATLINMAS KELURAHAN ${schedule.unitTugas.toUpperCase()}`;

  const textLeftX = padX + 108;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9df3cd';
  ctx.font = '700 16px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(
    `PEMERINTAH KOTA BANDUNG  ·  KECAMATAN MANDALAJATI  ·  ${unitBadgeText}`,
    textLeftX,
    46
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px "Plus Jakarta Sans", Arial, sans-serif';
  const titleLine =
    wrapCanvasLines(ctx, schedule.title || `JADWAL PIKET ${unitBadgeText}`, W - textLeftX - 310, 1)[0] ||
    schedule.title;
  ctx.fillText(titleLine, textLeftX, 83);

  ctx.fillStyle = '#d3f56b';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText(
    `PERIODE: ${formatMonthYearIndo(schedule.year, schedule.month)}  ·  PERSONEL: ${schedule.members.length} ANGGOTA`,
    textLeftX,
    112
  );

  // Right header period pill
  const pillW = 248;
  const pillH = 74;
  const pillX = W - padX - pillW;
  const pillY = 30;
  ctx.save();
  fillRoundRect(ctx, pillX, pillY, pillW, pillH, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(157,243,205,0.38)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9df3cd';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('DOKUMEN RESMI', pillX + pillW / 2, pillY + 23);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(formatMonthYearIndo(schedule.year, schedule.month), pillX + pillW / 2, pillY + 48);
  ctx.fillStyle = '#d3f56b';
  ctx.font = '700 11.5px "JetBrains Mono", monospace';
  ctx.fillText('FORMAT A4 LANDSCAPE', pillX + pillW / 2, pillY + 65);
  ctx.restore();

  // Table Geometry (full usable width)
  const tx = padX;
  const tableW = W - padX * 2;
  const noW = 54;
  const nameW = 310;
  const typeW = 108;
  const daysAreaW = tableW - noW - nameW - typeW;
  const dayColW = daysAreaW / totalDays;

  // Header background
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(tx, ty, tableW, tableHeaderH);

  // Left fixed header labels
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 15px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NO', tx + noW / 2, ty + tableHeaderH / 2 + 5);
  ctx.textAlign = 'left';
  ctx.fillText('NAMA ANGGOTA', tx + noW + 12, ty + tableHeaderH / 2 + 5);
  ctx.textAlign = 'center';
  ctx.fillText('TIPE', tx + noW + nameW + typeW / 2, ty + tableHeaderH / 2 + 5);

  // Day group header
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 14px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(
    `TANGGAL (${formatMonthYearIndo(schedule.year, schedule.month)})`,
    tx + noW + nameW + typeW + daysAreaW / 2,
    ty + 20
  );

  // Day sub-header cells
  for (let d = 1; d <= totalDays; d++) {
    const cx = tx + noW + nameW + typeW + (d - 1) * dayColW;
    const tglMerah =
      schedule.year === 2026 && schedule.month === 12 ? getTanggalMerahDesember2026(d) : null;
    const wknd = isWeekendDay(schedule.year, schedule.month, d);
    ctx.fillStyle = tglMerah ? '#fee2e2' : wknd ? '#fef3c7' : '#f8fafc';
    ctx.fillRect(cx, ty + tableHeaderTopH, dayColW, tableHeaderDayH);

    ctx.fillStyle = tglMerah ? '#991b1b' : wknd ? '#92400e' : '#0f172a';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(d), cx + dayColW / 2, ty + tableHeaderTopH + tableHeaderDayH / 2 + 5);
  }

  // Body rows with dynamic typography scaled to rowH
  const bodyFontSize = Math.max(10, Math.min(18, rowH * 0.34));
  const codeFontSize = Math.max(10, Math.min(19, rowH * 0.36));
  const typeFontSize = Math.max(9, Math.min(14, rowH * 0.25));

  schedule.members.forEach((member, idx) => {
    const ry = ty + tableHeaderH + idx * rowH;
    const textY = ry + rowH / 2 + bodyFontSize * 0.35;
    const isGrayRow = Boolean(member.pppkPw);
    const typeLabel = inferRowAssignmentType(member);

    ctx.fillStyle = isGrayRow ? '#cbd5e1' : idx % 2 === 1 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(tx, ry, noW + nameW, rowH);
    ctx.fillStyle = typeLabel === 'NON SHIFT' ? '#e0f2fe' : '#ecfdf5';
    ctx.fillRect(tx + noW + nameW, ry, typeW, rowH);

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 ${bodyFontSize.toFixed(1)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), tx + noW / 2, textY);

    ctx.textAlign = 'left';
    ctx.font = `800 ${bodyFontSize.toFixed(1)}px "Plus Jakarta Sans", Arial, sans-serif`;
    const clippedName = wrapCanvasLines(ctx, member.nama, nameW - 22, 1)[0] || member.nama;
    ctx.fillText(clippedName, tx + noW + 12, textY);

    ctx.textAlign = 'center';
    ctx.font = `800 ${typeFontSize.toFixed(1)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = typeLabel === 'NON SHIFT' ? '#0369a1' : '#047857';
    ctx.fillText(typeLabel, tx + noW + nameW + typeW / 2, ry + rowH / 2 + typeFontSize * 0.35);

    for (let dIdx = 0; dIdx < totalDays; dIdx++) {
      const code = (member.days[dIdx] || 'L') as ShiftCode;
      const palette = resolvedLegend[code] || resolvedLegend.L;
      const cx = tx + noW + nameW + typeW + dIdx * dayColW;
      ctx.fillStyle = palette.color;
      ctx.fillRect(cx + 0.5, ry + 0.5, dayColW - 1, rowH - 1);

      ctx.fillStyle = palette.textColor;
      ctx.font = `800 ${codeFontSize.toFixed(1)}px "JetBrains Mono", monospace`;
      ctx.fillText(code, cx + dayColW / 2, ry + rowH / 2 + codeFontSize * 0.35);
    }

    // Horizontal row border
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, ry);
    ctx.lineTo(tx + tableW, ry);
    ctx.stroke();
  });

  // Table inner grid & crisp outer frame
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx + noW + nameW + typeW, ty + tableHeaderTopH);
  ctx.lineTo(tx + tableW, ty + tableHeaderTopH);
  ctx.stroke();

  for (let d = 1; d <= totalDays; d++) {
    const cx = tx + noW + nameW + typeW + (d - 1) * dayColW;
    ctx.beginPath();
    ctx.moveTo(cx, ty + tableHeaderTopH);
    ctx.lineTo(cx, ty + tableH);
    ctx.stroke();
  }

  [tx + noW, tx + noW + nameW, tx + noW + nameW + typeW].forEach((vx) => {
    ctx.beginPath();
    ctx.moveTo(vx, ty);
    ctx.lineTo(vx, ty + tableH);
    ctx.stroke();
  });

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx, ty, tableW, tableH);

  // Footer section anchored strictly at the bottom of the A4 page
  const dividerY = H - footerAreaH + 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, dividerY);
  ctx.lineTo(W - padX, dividerY);
  ctx.stroke();

  const fy = dividerY + 14;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 16px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('KETERANGAN & ATURAN JAM PIKET', padX, fy + 16);

  const legendItems: Array<{ code: ShiftCode | 'PPPK' | 'SHF/N'; text: string; bg: string; fg: string }> = [
    {
      code: 'P',
      text: `${resolvedLegend.P.label.toUpperCase()} (P)`,
      bg: resolvedLegend.P.color,
      fg: resolvedLegend.P.textColor,
    },
    {
      code: 'M',
      text: `${resolvedLegend.M.label.toUpperCase()} (M)`,
      bg: resolvedLegend.M.color,
      fg: resolvedLegend.M.textColor,
    },
    {
      code: 'L',
      text: `${resolvedLegend.L.label.toUpperCase()} (L)`,
      bg: resolvedLegend.L.color,
      fg: resolvedLegend.L.textColor,
    },
    {
      code: 'N',
      text: `${resolvedLegend.N.label.toUpperCase()} (N)`,
      bg: resolvedLegend.N.color,
      fg: resolvedLegend.N.textColor,
    },
    { code: 'PPPK', text: 'BARIS DIARSIR ABU = PPPK PW', bg: '#cbd5e1', fg: '#0f172a' },
    { code: 'SHF/N', text: 'SHIFT = REGU BERGANTIAN · NON SHIFT = REGULER', bg: '#e0f2fe', fg: '#0369a1' },
  ];

  const legendColW = 610;
  legendItems.forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const lx = padX + col * legendColW;
    const ly = fy + 28 + row * 31;
    ctx.fillStyle = item.bg;
    fillRoundRect(ctx, lx, ly, 56, 22, 5);
    ctx.fill();
    ctx.fillStyle = item.fg;
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(item.code, lx + 28, ly + 15);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(item.text, lx + 66, ly + 15.5, legendColW - 82);
  });

  if (schedule.note) {
    ctx.fillStyle = '#475569';
    ctx.font = 'italic 13px "Plus Jakarta Sans", Arial, sans-serif';
    const noteLines = wrapCanvasLines(ctx, `Catatan: ${schedule.note}`, 1200, 2);
    noteLines.forEach((ln, idx) => ctx.fillText(ln, padX, fy + 132 + idx * 17));
  }

  const isManualSig = schedule.signatureMode === 'manual';
  const sigCenterX = W - padX - 245;

  if (isManualSig) {
    // Formal wet-ink manual signature layout (matching printed government schedule)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px "Times New Roman", Georgia, serif';
    ctx.fillText(tteInfo.signerTitle, sigCenterX, fy + 24, 460);

    // Generous blank space for manual wet-ink signature (fy + 24 .. fy + 102)

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 18px "Times New Roman", Georgia, serif';
    ctx.fillText(tteInfo.signerName.toUpperCase(), sigCenterX, fy + 114, 460);

    if (tteInfo.signerNip) {
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 16px "Times New Roman", Georgia, serif';
      ctx.fillText(tteInfo.signerNip, sigCenterX, fy + 137, 460);
    }
  } else {
    // Right TTE Elektronik card
    const cardW = 590;
    const cardH = 140;
    const cardX = W - padX - cardW;
    const cardY = fy + 2;
    ctx.save();
    fillRoundRect(ctx, cardX, cardY, cardW, cardH, 12);
    ctx.fillStyle = '#f0fdf4';
    ctx.fill();
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    if (qrImg) {
      ctx.drawImage(qrImg, cardX + 18, cardY + 20, 100, 100);
    }

    ctx.textAlign = 'right';
    const cardRightX = W - padX - 22;
    ctx.fillStyle = '#065f46';
    ctx.font = '800 12px "JetBrains Mono", monospace';
    ctx.fillText('DITANDATANGANI SECARA ELEKTRONIK (TTE)', cardRightX, cardY + 27);

    ctx.fillStyle = '#334155';
    ctx.font = '700 14px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(tteInfo.signerTitle, cardRightX, cardY + 50, cardW - 148);

    ctx.fillStyle = '#040b09';
    ctx.font = '800 21px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.fillText(tteInfo.signerName, cardRightX, cardY + 86, cardW - 148);

    if (tteInfo.signerNip) {
      ctx.fillStyle = '#475569';
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(tteInfo.signerNip, cardRightX, cardY + 108, cardW - 148);
    }

    ctx.fillStyle = '#047857';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(
      `KODE: ${tteInfo.signatureCode} · ${formatDateIndo(tteInfo.signedAt)}`,
      cardRightX,
      cardY + 128,
      cardW - 148
    );
  }

  // Slim official bottom bar
  const barY = H - 30;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, barY - 8);
  ctx.lineTo(W - padX, barY - 8);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(
    isManualSig
      ? 'LAPOR SiMandja · Jadwal Piket Resmi (TTD Manual)'
      : `LAPOR SiMandja · Jadwal Piket Resmi (${tteInfo.signatureCode})`,
    padX,
    barY + 8
  );
  ctx.textAlign = 'right';
  ctx.fillText('A4 Landscape · Halaman 1 / 1', W - padX, barY + 8);

  return canvas.toDataURL('image/png');
}

export async function downloadScheduleImage(schedule: UnitShiftSchedule): Promise<string> {
  const dataUrl = await renderScheduleImageDataUrl(schedule);
  const blob = dataUrlToBlob(dataUrl);
  const safeUnit = schedule.unitTugas.replace(/[^a-zA-Z0-9]+/g, '-');
  const filename = `Jadwal-Piket-${safeUnit}-${schedule.year}-${String(schedule.month).padStart(
    2,
    '0'
  )}-A4-Landscape.png`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export async function printScheduleA4(schedule: UnitShiftSchedule): Promise<void> {
  const doc = await buildSchedulePdfDoc(schedule);
  doc.autoPrint({ variant: 'non-conform' });
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const safeUnit = schedule.unitTugas.replace(/[^a-zA-Z0-9]+/g, '-');
  const filename = `Jadwal-Piket-${safeUnit}-${schedule.year}-${String(schedule.month).padStart(
    2,
    '0'
  )}-A4-Landscape.pdf`;

  const printWin = window.open(blobUrl, '_blank');
  if (!printWin) {
    // Fallback when browser blocks popup (common on mobile): download true A4 Landscape PDF directly
    triggerBlobDownload(blob, filename);
  }
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(blobUrl);
    } catch {
      // ignore
    }
  }, 60000);
}

async function buildSchedulePdfDoc(schedule: UnitShiftSchedule): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const pageW = doc.internal.pageSize.getWidth(); // 297mm
  const pageH = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 7;
  const usableW = pageW - marginX * 2; // 283mm
  const totalDays = daysInMonth(schedule.year, schedule.month);
  const resolvedLegend = resolveShiftLegend(schedule.shiftLegend);
  const tteInfo = buildScheduleTteInfo(schedule);

  const [logo, qrDataUrl] = await Promise.all([
    toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 200, 2500),
    QRCode.toDataURL(tteInfo.payload, {
      width: 220,
      margin: 1,
      color: { dark: '#064e3b', light: '#FFFFFF' },
    }).catch(() => ''),
  ]);

  // Top Header Banner (0 .. 22mm + 1.2mm emerald accent strip)
  const bannerH = 21.5;
  doc.setFillColor(4, 11, 9);
  doc.rect(0, 0, pageW, bannerH, 'F');
  doc.setFillColor(46, 217, 154);
  doc.rect(0, bannerH, pageW, 1.2, 'F');

  if (logo) {
    const lRatio = logo.width / Math.max(1, logo.height);
    const maxS = 15;
    const lw = lRatio >= 1 ? maxS : maxS * lRatio;
    const lh = lRatio >= 1 ? maxS / lRatio : maxS;
    doc.addImage(
      logo.dataUrl,
      'PNG',
      marginX + 1.5 + (maxS - lw) / 2,
      3.2 + (maxS - lh) / 2,
      lw,
      lh,
      undefined,
      'FAST'
    );
  } else {
    drawVectorShield(doc, marginX + 1.5, 3.2, 15);
  }

  const unitBadgeText =
    schedule.unitTugas === 'Satgas Linmas Kecamatan'
      ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
      : `SATLINMAS KELURAHAN ${schedule.unitTugas.toUpperCase()}`;

  doc.setTextColor(157, 243, 205);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text(
    `PEMERINTAH KOTA BANDUNG  ·  KECAMATAN MANDALAJATI  ·  ${unitBadgeText}`,
    marginX + 20,
    7.8
  );

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text(schedule.title || `JADWAL PIKET ${unitBadgeText}`, marginX + 20, 14, {
    maxWidth: 215,
  });

  doc.setTextColor(211, 245, 107);
  doc.setFontSize(7.4);
  doc.text(
    `PERIODE: ${formatMonthYearIndo(schedule.year, schedule.month)}  ·  PERSONEL: ${schedule.members.length} ANGGOTA`,
    marginX + 20,
    18.8
  );

  // Right header badge
  const badgeW = 41;
  const badgeX = pageW - marginX - badgeW;
  doc.setFillColor(12, 48, 36);
  doc.setDrawColor(157, 243, 205);
  doc.setLineWidth(0.25);
  doc.roundedRect(badgeX, 4, badgeW, 13.5, 1.8, 1.8, 'FD');
  doc.setTextColor(157, 243, 205);
  doc.setFontSize(5.4);
  doc.text('DOKUMEN RESMI', badgeX + badgeW / 2, 7.6, { align: 'center' });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8.2);
  doc.text(formatMonthYearIndo(schedule.year, schedule.month), badgeX + badgeW / 2, 12.1, {
    align: 'center',
  });
  doc.setTextColor(211, 245, 107);
  doc.setFontSize(5.2);
  doc.text('A4 LANDSCAPE', badgeX + badgeW / 2, 15.6, { align: 'center' });

  // Strict single-page vertical budget
  const tableStartY = 25.5;
  const footerDividerY = 171;
  const tableMaxBottomY = footerDividerY - 2.5; // 168.5mm -> 143mm total for table
  const availableTableMm = tableMaxBottomY - tableStartY;

  const memberCount = Math.max(1, schedule.members.length);
  const headRowTopH = 5.2;
  const headRowDayH = 5.8;
  const totalHeadMm = headRowTopH + headRowDayH;

  // Dynamic row height fills the full A4 landscape page without ever spilling onto page 2
  const safetyBufferMm = 5;
  const availableBodyMm = Math.max(20, availableTableMm - totalHeadMm - safetyBufferMm);
  const rawRowMm = availableBodyMm / memberCount;
  const rowH = Math.max(2.6, Math.min(12.6, rawRowMm));
  const dynamicFontSize = Math.max(4.4, Math.min(8.4, rowH * 0.98));
  const dynamicNameFontSize = Math.max(4.3, Math.min(7.8, rowH * 0.9));
  const dynamicPadY = Math.max(0.15, Math.min(0.8, (rowH - dynamicFontSize * 0.3528) / 3.0));

  // Build 2-row AutoTable Head (merged NO / NAMA ANGGOTA / TIPE + TANGGAL group) & Body
  const headRow1 = [
    {
      content: 'NO',
      rowSpan: 2,
      styles: { valign: 'middle' as const, halign: 'center' as const, minCellHeight: totalHeadMm },
    },
    {
      content: 'NAMA ANGGOTA',
      rowSpan: 2,
      styles: { valign: 'middle' as const, halign: 'left' as const, minCellHeight: totalHeadMm },
    },
    {
      content: 'TIPE',
      rowSpan: 2,
      styles: { valign: 'middle' as const, halign: 'center' as const, minCellHeight: totalHeadMm },
    },
    {
      content: `TANGGAL (${formatMonthYearIndo(schedule.year, schedule.month)})`,
      colSpan: totalDays,
      styles: { halign: 'center' as const, valign: 'middle' as const, minCellHeight: headRowTopH },
    },
  ];
  const headRow2 = Array.from({ length: totalDays }, (_, i) => ({
    content: String(i + 1),
    styles: { halign: 'center' as const, valign: 'middle' as const, minCellHeight: headRowDayH },
  }));

  const bodyRows = schedule.members.map((m, idx) => [
    String(idx + 1),
    m.nama,
    inferRowAssignmentType(m) === 'NON SHIFT' ? 'NON' : 'SHIFT',
    ...Array.from({ length: totalDays }, (_, dIdx) => m.days[dIdx] || 'L'),
  ]);

  const noW = 8;
  const nameW = 47;
  const typeW = 13;
  const dayW = (usableW - noW - nameW - typeW) / totalDays;

  const colStyles: Record<number, { cellWidth: number; halign?: 'center' | 'left' }> = {
    0: { cellWidth: noW, halign: 'center' },
    1: { cellWidth: nameW, halign: 'left' },
    2: { cellWidth: typeW, halign: 'center' },
  };
  for (let i = 0; i < totalDays; i++) {
    colStyles[3 + i] = { cellWidth: dayW, halign: 'center' };
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: pageH - tableMaxBottomY },
    head: [headRow1, headRow2],
    body: bodyRows,
    theme: 'grid',
    rowPageBreak: 'avoid',
    styles: {
      fontSize: dynamicFontSize,
      cellPadding: { top: dynamicPadY, bottom: dynamicPadY, left: 0.6, right: 0.6 },
      lineColor: [100, 116, 139],
      lineWidth: 0.16,
      valign: 'middle',
      textColor: [15, 23, 42],
      overflow: 'ellipsize',
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: Math.max(5.4, Math.min(6.8, dynamicFontSize)),
      cellPadding: { top: 0.7, bottom: 0.7, left: 0.5, right: 0.5 },
      halign: 'center',
      lineColor: [71, 85, 105],
      lineWidth: 0.2,
    },
    bodyStyles: {
      minCellHeight: rowH,
    },
    columnStyles: colStyles,
    didParseCell: (data) => {
      if (data.section === 'head' && data.row.index === 1) {
        const dayNum = data.column.index + 1;
        const tglMerah =
          schedule.year === 2026 && schedule.month === 12
            ? getTanggalMerahDesember2026(dayNum)
            : null;
        if (tglMerah) {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = [153, 27, 27];
        } else if (isWeekendDay(schedule.year, schedule.month, dayNum)) {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.textColor = [146, 64, 14];
        } else {
          data.cell.styles.fillColor = [248, 250, 252];
        }
      }
      if (data.section === 'body') {
        const member = schedule.members[data.row.index];
        const isAlt = data.row.index % 2 === 1;
        if (data.column.index === 0) {
          data.cell.styles.fillColor = member?.pppkPw
            ? [203, 213, 225]
            : isAlt
              ? [248, 250, 252]
              : [255, 255, 255];
          data.cell.styles.fontStyle = 'bold';
        } else if (data.column.index === 1) {
          data.cell.styles.fillColor = member?.pppkPw
            ? [203, 213, 225]
            : isAlt
              ? [248, 250, 252]
              : [255, 255, 255];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = dynamicNameFontSize;
          data.cell.styles.cellPadding = {
            top: dynamicPadY,
            bottom: dynamicPadY,
            left: 1.4,
            right: 0.8,
          };
        } else if (data.column.index === 2) {
          const isNon = inferRowAssignmentType(member) === 'NON SHIFT';
          data.cell.styles.fillColor = isNon ? [224, 242, 254] : [236, 253, 245];
          data.cell.styles.textColor = isNon ? [3, 105, 161] : [4, 120, 87];
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fontSize = Math.max(4.0, Math.min(6.0, dynamicFontSize * 0.82));
        } else if (data.column.index >= 3) {
          const code = (String(data.cell.raw || 'L') as ShiftCode) || 'L';
          const palette = resolvedLegend[code] || resolvedLegend.L;
          data.cell.styles.fillColor = palette.rgb;
          data.cell.styles.textColor = palette.textRgb;
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Always enforce single page footer section strictly below table (no overlap!)
  doc.setPage(1);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, footerDividerY, pageW - marginX, footerDividerY);

  const footerContentY = footerDividerY + 4;

  // Left Legend & Note
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('KETERANGAN KODE SHIFT & CATATAN', marginX, footerContentY);

  const pdfLegendItems: Array<{ code: string; text: string; bg: [number, number, number]; fg: [number, number, number] }> = [
    { code: 'P', text: resolvedLegend.P.label, bg: resolvedLegend.P.rgb, fg: resolvedLegend.P.textRgb },
    { code: 'M', text: resolvedLegend.M.label, bg: resolvedLegend.M.rgb, fg: resolvedLegend.M.textRgb },
    { code: 'L', text: resolvedLegend.L.label, bg: resolvedLegend.L.rgb, fg: resolvedLegend.L.textRgb },
    { code: 'N', text: resolvedLegend.N.label, bg: resolvedLegend.N.rgb, fg: resolvedLegend.N.textRgb },
    { code: 'PPPK', text: 'Baris abu-abu = PPPK PW', bg: [203, 213, 225], fg: [15, 23, 42] },
    { code: 'SHF/N', text: 'SHIFT = Regu  ·  NON = Non Shift', bg: [224, 242, 254], fg: [3, 105, 161] },
  ];

  pdfLegendItems.forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const lx = marginX + col * 92;
    const ly = footerContentY + 2.6 + row * 5.6;
    doc.setFillColor(...item.bg);
    doc.roundedRect(lx, ly, 10.5, 4.1, 0.8, 0.8, 'F');
    doc.setTextColor(...item.fg);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.2);
    doc.text(item.code, lx + 5.25, ly + 2.9, { align: 'center' });
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text(item.text, lx + 12.2, ly + 2.9, { maxWidth: 77 });
  });

  if (schedule.note) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.0);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(`Catatan: ${schedule.note}`, 182) as string[];
    doc.text(noteLines.slice(0, 2), marginX, footerContentY + 21.5);
  }

  const isManualSig = schedule.signatureMode === 'manual';

  if (isManualSig) {
    // Formal wet-ink manual signature layout (matching printed government schedule)
    const sigCenterX = pageW - marginX - 44;
    const sigTopY = footerDividerY + 5.2;

    doc.setFont('times', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(tteInfo.signerTitle, sigCenterX, sigTopY, { align: 'center', maxWidth: 82 });

    // Generous blank space for manual wet-ink signature

    doc.setFont('times', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    doc.text(tteInfo.signerName.toUpperCase(), sigCenterX, sigTopY + 17.5, {
      align: 'center',
      maxWidth: 82,
    });

    if (tteInfo.signerNip) {
      doc.setFont('times', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      doc.text(tteInfo.signerNip, sigCenterX, sigTopY + 21.4, {
        align: 'center',
        maxWidth: 82,
      });
    }
  } else {
    // Right TTE Elektronik signatory card
    const tteBoxW = 90;
    const tteBoxH = 24.5;
    const tteBoxX = pageW - marginX - tteBoxW;
    const tteBoxY = footerDividerY + 2.2;
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(134, 239, 172);
    doc.setLineWidth(0.35);
    doc.roundedRect(tteBoxX, tteBoxY, tteBoxW, tteBoxH, 2, 2, 'FD');

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', tteBoxX + 2.8, tteBoxY + 3.2, 18, 18, undefined, 'FAST');
    }
    const tteRightX = pageW - marginX - 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(6, 95, 70);
    doc.text('DITANDATANGANI SECARA ELEKTRONIK (TTE)', tteRightX, tteBoxY + 5.2, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(51, 65, 85);
    doc.text(tteInfo.signerTitle, tteRightX, tteBoxY + 9.4, { align: 'right', maxWidth: 64 });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(4, 11, 9);
    doc.text(tteInfo.signerName, tteRightX, tteBoxY + 14.8, { align: 'right', maxWidth: 64 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(71, 85, 105);
    if (tteInfo.signerNip) {
      doc.text(tteInfo.signerNip, tteRightX, tteBoxY + 18.4, { align: 'right', maxWidth: 64 });
    }
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `${tteInfo.signatureCode} · ${formatDateIndo(tteInfo.signedAt)}`,
      tteRightX,
      tteBoxY + 21.8,
      { align: 'right', maxWidth: 64 }
    );
  }

  // Slim official bottom bar (strictly below signature block -> ZERO overlap)
  const totalPages = doc.getNumberOfPages();
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(marginX, pageH - 8.2, pageW - marginX, pageH - 8.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(100, 116, 139);
  doc.text(
    isManualSig
      ? 'LAPOR SiMandja · Jadwal Piket Resmi (TTD Manual)'
      : `LAPOR SiMandja · Jadwal Piket Resmi (${tteInfo.signatureCode})`,
    marginX,
    pageH - 4.8
  );
  doc.text(`A4 Landscape · Halaman 1 / ${totalPages}`, pageW - marginX, pageH - 4.8, {
    align: 'right',
  });

  return doc;
}

export async function downloadSchedulePdf(schedule: UnitShiftSchedule): Promise<string> {
  const doc = await buildSchedulePdfDoc(schedule);
  const safeUnit = schedule.unitTugas.replace(/[^a-zA-Z0-9]+/g, '-');
  const filename = `Jadwal-Piket-${safeUnit}-${schedule.year}-${String(schedule.month).padStart(
    2,
    '0'
  )}-A4-Landscape.pdf`;
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}

// Panduan penggunaan website LAPOR SiMandja
export async function downloadUserGuidePdf(): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 14;
  const contentW = pageW - margin * 2;

  const logo = await toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 180, 2500);

  // Header Banner
  doc.setFillColor(4, 11, 9);
  doc.rect(0, 0, pageW, 34, 'F');
  doc.setFillColor(46, 217, 154);
  doc.rect(0, 34, pageW, 1.8, 'F');

  if (logo) {
    const lRatio = logo.width / Math.max(1, logo.height);
    const maxS = 21;
    const lw = lRatio >= 1 ? maxS : maxS * lRatio;
    const lh = lRatio >= 1 ? maxS / lRatio : maxS;
    doc.addImage(
      logo.dataUrl,
      'PNG',
      margin + (maxS - lw) / 2,
      6 + (maxS - lh) / 2,
      lw,
      lh,
      undefined,
      'FAST'
    );
  } else {
    drawVectorShield(doc, margin, 6, 21);
  }

  doc.setTextColor(157, 243, 205);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PEMERINTAH KOTA BANDUNG · KECAMATAN MANDALAJATI', margin + 26, 12);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text('PANDUAN PENGGUNAAN WEBSITE LAPOR SiMandja', margin + 26, 20.5);

  doc.setTextColor(211, 245, 107);
  doc.setFontSize(8);
  doc.text(
    'Alur Pelaporan Warga · Panduan Anggota (Satgas, Satlinmas & Linmas RW) · Admin Kelurahan · Super Admin',
    margin + 26,
    27.5
  );

  let y = 43;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionHeader = (num: string, title: string, subtitle: string) => {
    ensureSpace(22);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(margin, y, contentW, 13, 2.2, 2.2, 'FD');

    doc.setFillColor(4, 120, 87);
    doc.roundedRect(margin + 2.5, y + 2.5, 8, 8, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(num, margin + 6.5, y + 7.9, { align: 'center' });

    doc.setTextColor(4, 11, 9);
    doc.setFontSize(10.5);
    doc.text(title, margin + 13.5, y + 6.2);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(subtitle, margin + 13.5, y + 10.6);

    y += 16.5;
  };

  const drawSteps = (steps: Array<{ heading: string; body: string }>) => {
    for (const step of steps) {
      const wrapped = doc.splitTextToSize(step.body, contentW - 8);
      const blockH = 5 + wrapped.length * 4 + 2.5;
      ensureSpace(blockH);

      doc.setFillColor(16, 185, 129);
      doc.circle(margin + 2.5, y + 2.2, 1.2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(15, 23, 42);
      doc.text(step.heading, margin + 6, y + 3.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      doc.text(wrapped, margin + 6, y + 7.6);

      y += blockH;
    }
    y += 3;
  };

  // Intro Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentW, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Tentang Portal LAPOR SiMandja (Sistem Informasi Mandalajati Siaga)', margin + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const introText = doc.splitTextToSize(
    'Portal resmi pengaduan masyarakat, koordinasi tanggap darurat, dan operasional personel perlindungan masyarakat Kecamatan Mandalajati, Kota Bandung (Jatihandap, Karangpamulang, Pasir Impun, dan Sindangjaya).',
    contentW - 8
  );
  doc.text(introText, margin + 4, y + 10.5);
  y += 23;

  // Bab 1: Alur pelaporan warga
  drawSectionHeader(
    '1',
    'ALUR PELAPORAN WARGA (MASYARAKAT)',
    'Panduan lengkap warga dalam menyampaikan laporan hingga pemantauan tindak lanjut'
  );
  drawSteps([
    {
      heading: 'Langkah 1: Daftar Akun atau Masuk (Login)',
      body: 'Klik tombol "Masuk / Daftar" pada bilah navigasi. Buat akun warga menggunakan nama lengkap, username, email aktif, dan kata sandi, lalu masuk ke portal.',
    },
    {
      heading: 'Langkah 2: Buka Menu "Buat Laporan"',
      body: 'Pilih kategori kejadian (Banjir, Longsor, Keributan, Pohon Tumbang, Kebakaran, Gangguan Trantibum, dll.), tentukan tingkat urgensi (Darurat, Tinggi, Sedang, Rendah), dan pilih kelurahan kejadian.',
    },
    {
      heading: 'Langkah 3: Tentukan Lokasi & Lampirkan Bukti Foto',
      body: 'Gunakan tombol GPS otomatis atau isi alamat lengkap lokasi kejadian. Lampirkan foto dari galeri atau gunakan Kamera Langsung (izin kamera hanya diminta saat tombol kamera langsung ditekan). Aktifkan opsi "Anonim" bila ingin merahasiakan identitas di halaman publik.',
    },
    {
      heading: 'Langkah 4: Simpan Nomor Tiket & Lacak Progres',
      body: 'Setelah terkirim, sistem menerbitkan Nomor Tiket (contoh: SMJ-2026-001) dan Bukti PDF/QR Code. Gunakan halaman "Cek Status" atau Dashboard Pelapor untuk memantau 5 tahap: Tulis Laporan -> Proses Verifikasi -> Tindak Lanjut -> Beri Tanggapan -> Selesai.',
    },
    {
      heading: 'Langkah 5: Live Chat & Ulasan Penanganan',
      body: 'Gunakan tombol "Live Chat" untuk komunikasi cepat dengan piket Mako. Setelah laporan selesai ditangani, berikan rating & ulasan untuk evaluasi pelayanan.',
    },
  ]);

  // Bab 2: Panduan anggota
  drawSectionHeader(
    '2',
    'PANDUAN ANGGOTA (SATGAS LINMAS, SATLINMAS KELURAHAN & LINMAS RW)',
    'Operasional lapangan, absensi lokasi, laporan kegiatan multi-foto, dan KTA digital'
  );
  drawSteps([
    {
      heading: 'Perbedaan Ruang Lingkup Satgas, Satlinmas Kelurahan, dan Linmas RW',
      body: 'Satgas Linmas Kecamatan bertugas pada lingkup Kecamatan Mandalajati; Satlinmas Kelurahan bertugas pada wilayah kelurahannya; sedangkan Linmas RW (disebut "Linmas") bertugas khusus pada wilayah RW sesuai profilnya dan TIDAK menerima laporan warga secara langsung kecuali ada disposisi resmi dari Admin Kelurahan.',
    },
    {
      heading: 'Absensi Piket GPS & Foto Bukti di Lokasi',
      body: 'Buka tab "Absensi & Jadwal Piket". Absensi hanya aktif pada hari jadwal piket atau dengan mengaktifkan "Mode Dinas Luar". Shift Pagi (masuk 07.00 WIB) dapat dibuka mulai pukul 06.00 WIB dan absen pulang tersedia sesuai jam selesai shift. Pastikan GPS berada di wilayah Kecamatan Mandalajati / 4 Kelurahan lalu lampirkan Foto Bukti di Lokasi.',
    },
    {
      heading: 'Laporan Kegiatan Lapangan (Multi-Foto & Pengiriman Sekaligus)',
      body: 'Pada tab "Laporan Kegiatan", anggota dapat mengunggah hingga 8 foto sekaligus dalam satu laporan. Gunakan tombol "Tambah ke Antrean" untuk menyusun beberapa laporan kegiatan berbeda lalu kirim semuanya sekaligus dalam satu klik.',
    },
    {
      heading: 'Profil, Kode Wilayah Kemendagri & Kartu Tanda Anggota (KTA)',
      body: 'Atur Foto Profil dan wilayah Kelurahan (serta nomor RW khusus Linmas RW) di halaman Pengaturan Profil. Foto KTA otomatis mengikuti Foto Profil, Kode Wilayah otomatis menyesuaikan Kelurahan, dan masa berlaku KTA 1 tahun diperbarui otomatis setiap tahun. Anggota dapat mengedit Nomor KTA dan Tahun Pengangkatan serta mengunduh KTA dalam format Gambar PNG (Depan/Belakang) atau PDF.',
    },
  ]);

  // Bab 3: Panduan admin kelurahan
  drawSectionHeader(
    '3',
    'PANDUAN ADMIN KELURAHAN',
    'Pengelolaan pengaduan wilayah, disposisi Satlinmas & Linmas RW, jadwal piket, dan informasi kelurahan'
  );
  drawSteps([
    {
      heading: 'Pusat Pengaduan & Arsip Wilayah Kelurahan',
      body: 'Dashboard Admin Kelurahan menampilkan hanya pengaduan wilayah kelurahannya yang belum selesai dengan prioritas Darurat/Tinggi dan terbaru di paling atas. Laporan berstatus "Selesai" otomatis dipisahkan ke tab Arsip Laporan.',
    },
    {
      heading: 'Disposisi Laporan ke Satlinmas & Linmas RW',
      body: 'Pilih satu atau beberapa personel Satlinmas Kelurahan maupun Linmas RW pada panel disposisi untuk menugaskan penanganan lapangan. Hanya setelah didisposisikan, laporan tersebut muncul pada dashboard Linmas RW yang dituju.',
    },
    {
      heading: 'Kelola Akun Satlinmas Kelurahan & Linmas RW',
      body: 'Pada tab "Manajemen Akun", Admin Kelurahan dapat menambah, mengedit, atau menonaktifkan akun anggota Satlinmas Kelurahan dan akun Linmas RW (dengan mengisi nomor wilayah RW masing-masing).',
    },
    {
      heading: 'Jadwal Piket Manual + TTE Elektronik & Informasi Khusus',
      body: 'Susun jadwal piket manual per bulan (menentukan anggota Shift, Non Shift, serta pola siklus harian), lengkapi penandatangan TTE Elektronik otomatis, lalu unduh dalam format Gambar PNG atau PDF. Gunakan menu "Informasi Khusus" untuk mengirim pengumuman kegiatan/rapat khusus anggota kelurahan.',
    },
  ]);

  // Bab 4: Panduan super admin kecamatan
  drawSectionHeader(
    '4',
    'PANDUAN SUPER ADMIN KECAMATAN',
    'Kendali penuh 4 kelurahan, manajemen akun & KTA, jadwal piket, pengumuman resmi, dan database'
  );
  drawSteps([
    {
      heading: 'Monitoring Pengaduan 4 Kelurahan & Prioritas Darurat',
      body: 'Memantau seluruh laporan aktif dari 4 kelurahan (Jatihandap, Karangpamulang, Pasir Impun, Sindangjaya), memisahkan laporan selesai ke Arsip, melakukan verifikasi, eskalasi, penunjukan personel, dan penutupan kasus.',
    },
    {
      heading: 'Manajemen Akun Lengkap & Pengelolaan KTA Digital',
      body: 'Mengelola seluruh akun (Warga, Satgas Linmas, Satlinmas Kelurahan, Linmas RW, Admin Kelurahan, dan Super Admin). Pada panel KTA, Super Admin dapat membuat, mengedit Nomor KTA & Tahun Pengangkatan, menghapus KTA secara permanen, serta mengunduh langsung Gambar KTA Depan/Belakang dan PDF.',
    },
    {
      heading: 'Jadwal Piket Kecamatan, Informasi Khusus & Pengumuman Resmi',
      body: 'Menyusun jadwal piket manual Shift/Non Shift dengan TTE Elektronik, mengirim Informasi Khusus dengan target Satgas Linmas, Satlinmas Kelurahan, atau Semua Anggota, mempublikasikan Pengumuman Resmi, serta mengirim Siaran Darurat.',
    },
    {
      heading: 'Pemantauan Operasional & Cadangan Database',
      body: 'Memantau rekap absensi, laporan kegiatan multi-foto, laporan patroli, pengajuan izin, Live Chat warga, Mode Maintenance, dan ekspor cadangan database SQL.',
    },
  ]);

  // Reference Table: Role Access Matrix
  ensureSpace(44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(4, 11, 9);
  doc.text('RINGKASAN HAK AKSES PERAN PENGGUNA', margin, y + 3);
  y += 6;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Peran / Status', 'Wilayah Akses', 'Fitur Utama']],
    body: [
      ['Warga (Pelapor)', 'Publik & Laporan Sendiri', 'Buat Laporan, Lacak Tiket, Live Chat, Ulasan'],
      ['Linmas RW', 'Khusus RW & Kelurahan Sendiri', 'Tindak Lanjut Laporan Disposisi Kelurahan, Absensi, Kegiatan Multi-Foto, KTA Linmas RW'],
      ['Satlinmas Kelurahan', 'Kelurahan Sendiri', 'Tindak Lanjut Disposisi, Absensi Piket, Kegiatan Multi-Foto, Patroli, Izin, KTA'],
      ['Satgas Linmas Kec.', 'Kecamatan Mandalajati', 'Tindak Lanjut Disposisi, Absensi Piket, Kegiatan Multi-Foto, Patroli, Izin, KTA'],
      ['Admin Kelurahan', 'Kelurahan Sendiri', 'Pengaduan & Disposisi, Kelola Akun Satlinmas & Linmas RW, Jadwal Piket + TTE, Info Khusus'],
      ['Super Admin Kec.', 'Seluruh 4 Kelurahan', 'Kendali Penuh Pengaduan, Semua Akun & KTA, Jadwal Piket + TTE, Info Khusus, Pengumuman & DB'],
    ],
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [4, 11, 9], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  addPageFooters(doc, 'Panduan Resmi Website LAPOR SiMandja · Kecamatan Mandalajati, Kota Bandung');
  const filename = 'Panduan-Penggunaan-LAPOR-SiMandja.pdf';
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}

export interface ExecutiveMonthlySummary {
  year: number;
  month: number;
  monthLabel: string;
  scopeLabel: string;
  generatedAt: string;
  generatedBy: string;
  kpi: {
    total: number;
    selesai: number;
    diproses: number;
    darurat: number;
    completionRate: number;
    avgResponseLabel: string;
    totalAttendance: number;
    totalActivities: number;
  };
  byKelurahan: Array<{
    kelurahan: string;
    total: number;
    selesai: number;
    diproses: number;
    completionRate: number;
  }>;
  byJenis: Array<{
    jenis: string;
    count: number;
  }>;
  topMembers: Array<{
    userId: string;
    namaLengkap: string;
    unitTugas: string;
    laporanDitangani: number;
    absensiHadir: number;
    giatDilaporkan: number;
    skorAktivitas: number;
  }>;
  dailyTrend: Array<{
    day: number;
    count: number;
  }>;
}

export async function downloadExecutiveMonthlyPdf(
  summary: ExecutiveMonthlySummary
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;
  let y = 10;

  // Kop / Header Resmi (compact 1-page layout)
  doc.setFillColor(4, 11, 9);
  doc.roundedRect(margin, y, contentWidth, 21, 2.5, 2.5, 'F');
  doc.setFillColor(94, 234, 180);
  doc.rect(margin, y + 19.7, contentWidth, 1.3, 'F');

  const logo = await toRasterDataUrl(OFFICIAL_LOGO_BANDUNG, 200, 2500);
  const textX = logo ? margin + 19 : margin + 5;
  if (logo) {
    const lRatio = logo.width / Math.max(1, logo.height);
    const maxS = 12;
    const lw = lRatio >= 1 ? maxS : maxS * lRatio;
    const lh = lRatio >= 1 ? maxS / lRatio : maxS;
    doc.addImage(logo.dataUrl, 'PNG', margin + 4 + (maxS - lw) / 2, y + 3.5 + (maxS - lh) / 2, lw, lh);
  }

  doc.setTextColor(94, 234, 180);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('PEMERINTAH KOTA BANDUNG · KECAMATAN MANDALAJATI', textX, y + 6.5);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11.5);
  doc.text('LAPORAN BULANAN PIMPINAN - LAPOR SiMandja', textX, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Periode: ${summary.monthLabel} ${summary.year} · Cakupan: ${summary.scopeLabel}`,
    textX,
    y + 16.8
  );
  y += 25;

  // Ringkasan KPI 4 Kotak
  const boxGap = 2.5;
  const boxW = (contentWidth - boxGap * 3) / 4;
  const kpiBoxes = [
    { label: 'TOTAL LAPORAN', value: String(summary.kpi.total), sub: `${summary.kpi.darurat} darurat` },
    { label: 'SELESAI', value: String(summary.kpi.selesai), sub: `${summary.kpi.completionRate}% tuntas` },
    { label: 'RATA-RATA RESPON', value: summary.kpi.avgResponseLabel, sub: 'Waktu verifikasi/proses' },
    { label: 'GIAT & PRESENSI', value: String(summary.kpi.totalAttendance), sub: `${summary.kpi.totalActivities} giat tercatat` },
  ];
  const execKpiAccents: [number, number, number][] = [
    [15, 23, 42],
    [5, 150, 105],
    [217, 119, 6],
    [3, 105, 161],
  ];
  kpiBoxes.forEach((box, idx) => {
    const bx = margin + idx * (boxW + boxGap);
    const [ar, ag, ab] = execKpiAccents[idx] || [15, 23, 42];
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(bx, y, boxW, 14.5, 1.8, 1.8, 'FD');
    doc.setFillColor(ar, ag, ab);
    doc.rect(bx, y + 2.2, 1.3, 10.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text(box.label, bx + 3.4, y + 4);
    doc.setFontSize(10.5);
    doc.setTextColor(4, 11, 9);
    doc.text(box.value, bx + 3.4, y + 9.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(16, 185, 129);
    doc.text(box.sub, bx + 3.4, y + 12.6);
  });
  y += 18.5;

  // Grafik Batang Tren Harian (Vector jsPDF)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(4, 11, 9);
  doc.text('TREN HARIAN LAPORAN MASUK', margin, y);
  y += 2.2;

  const chartH = 22;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, chartH, 1.8, 1.8, 'FD');

  const days = summary.dailyTrend;
  const maxVal = Math.max(1, ...days.map((d) => d.count));
  const chartPadX = 5;
  const plotW = contentWidth - chartPadX * 2;
  const plotBaseY = y + chartH - 5;
  const barStep = plotW / Math.max(1, days.length);
  const barW = Math.max(1.5, barStep * 0.62);

  doc.setDrawColor(241, 245, 249);
  doc.line(margin + chartPadX, plotBaseY, margin + contentWidth - chartPadX, plotBaseY);

  days.forEach((d, idx) => {
    const bx = margin + chartPadX + idx * barStep + (barStep - barW) / 2;
    const h = d.count > 0 ? Math.max(1, (d.count / maxVal) * (chartH - 9)) : 0.4;
    if (d.count > 0) {
      doc.setFillColor(16, 185, 129);
    } else {
      doc.setFillColor(226, 232, 240);
    }
    doc.rect(bx, plotBaseY - h, barW, h, 'F');
    if (d.day === 1 || d.day % 5 === 0 || d.day === days.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.2);
      doc.setTextColor(100, 116, 139);
      doc.text(String(d.day), bx + barW / 2, plotBaseY + 3, { align: 'center' });
    }
  });
  y += chartH + 5;

  // Tabel Rekap per Kelurahan
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(4, 11, 9);
  doc.text('REKAPITULASI PER KELURAHAN', margin, y);
  y += 1.8;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Kelurahan', 'Total Masuk', 'Selesai', 'Diproses', '% Tuntas']],
    body: summary.byKelurahan.map((k) => [
      k.kelurahan,
      String(k.total),
      String(k.selesai),
      String(k.diproses),
      `${k.completionRate}%`,
    ]),
    theme: 'grid',
    styles: { fontSize: 7.1, cellPadding: 1.9, valign: 'middle', textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: [4, 11, 9], textColor: [255, 255, 255], fontStyle: 'bold', cellPadding: 2.1, valign: 'middle' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'center' },
    },
  });

  const afterKelY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? y + 25;
  y = afterKelY + 5;

  // Dua tabel berdampingan (Kategori Terbanyak & Anggota Paling Aktif) agar pas 1 halaman A4
  const colGap = 4;
  const leftW = (contentWidth - colGap) * 0.43;
  const rightW = contentWidth - colGap - leftW;
  const rightX = margin + leftW + colGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(4, 11, 9);
  doc.text('KATEGORI PENGADUAN TERBANYAK', margin, y);
  doc.text('DAFTAR ANGGOTA PALING AKTIF', rightX, y);
  const sideStartY = y + 1.8;

  const topCategories = summary.byJenis.filter((j) => j.count > 0).slice(0, 6);
  autoTable(doc, {
    startY: sideStartY,
    margin: { left: margin, right: pageWidth - margin - leftW },
    tableWidth: leftW,
    head: [['No', 'Kategori Laporan', 'Jml']],
    body:
      topCategories.length > 0
        ? topCategories.map((j, idx) => [String(idx + 1), j.jenis, String(j.count)])
        : [['-', 'Belum ada laporan periode ini', '0']],
    theme: 'grid',
    styles: { fontSize: 6.7, cellPadding: 1.7, valign: 'middle', textColor: [15, 23, 42], lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: [16, 100, 74], textColor: [255, 255, 255], fontStyle: 'bold', cellPadding: 1.9, valign: 'middle' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      2: { cellWidth: 10, halign: 'center' },
    },
  });
  const afterCatY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? sideStartY + 20;

  const topMembersLimited = summary.topMembers.slice(0, 6);
  autoTable(doc, {
    startY: sideStartY,
    margin: { left: rightX, right: margin },
    tableWidth: rightW,
    head: [['No', 'Nama Anggota', 'Wilayah', 'Lap', 'Abs', 'Giat']],
    body:
      topMembersLimited.length > 0
        ? topMembersLimited.map((m, idx) => [
            String(idx + 1),
            m.namaLengkap,
            m.unitTugas,
            String(m.laporanDitangani),
            String(m.absensiHadir),
            String(m.giatDilaporkan),
          ])
        : [['-', 'Belum ada data keaktifan', '-', '0', '0', '0']],
    theme: 'grid',
    styles: { fontSize: 6.3, cellPadding: 1.25, textColor: [15, 23, 42] },
    headStyles: { fillColor: [4, 11, 9], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      3: { cellWidth: 8, halign: 'center' },
      4: { cellWidth: 8, halign: 'center' },
      5: { cellWidth: 8, halign: 'center' },
    },
  });
  const afterMemY = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? sideStartY + 20;

  const sigY = Math.min(pageHeight - 16, Math.max(afterCatY, afterMemY) + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Dicetak oleh: ${summary.generatedBy} · ${formatDateIndo(summary.generatedAt, true)}`,
    margin,
    sigY
  );

  addPageFooters(doc, `Laporan Bulanan Pimpinan (${summary.monthLabel} ${summary.year}) · LAPOR SiMandja`);
  const safeMonth = String(summary.month).padStart(2, '0');
  const filename = `Laporan-Bulanan-Pimpinan-${summary.year}-${safeMonth}.pdf`;
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}


