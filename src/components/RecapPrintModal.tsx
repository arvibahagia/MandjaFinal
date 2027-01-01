import { useMemo, useState } from 'react';
import { Calendar, Download, Filter, Lock, Printer, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatDateIndo } from '../lib/api';
import { downloadRecapPdf } from '../lib/pdfGenerator';
import { usePublicSiteConfig } from '../lib/siteConfig';
import {
  ActivityReport,
  AttendanceRecord,
  JENIS_KEGIATAN_LIST,
  KELURAHAN_LIST,
  Kelurahan,
  PublicUser,
} from '../types';
import { OFFICIAL_LOGO_BANDUNG } from './LinmasLogo';
import { ModalPortal } from './ModalPortal';

interface RecapPrintModalProps {
  type: 'kegiatan' | 'absensi';
  user: PublicUser;
  activities: ActivityReport[];
  attendanceRecords: AttendanceRecord[];
  initialUnitFilter?: string;
  initialJenisFilter?: string;
  initialStatusFilter?: string;
  initialShiftFilter?: string;
  initialKetepatanFilter?: string;
  initialAnggotaFilter?: string;
  onClose: () => void;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeMediaSrc(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^\/assets\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return trimmed;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return '';
}

function getWibDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function formatUnitLabel(unit?: string): string {
  if (!unit || unit === 'Satgas Linmas Kecamatan') return 'Satgas Linmas Kecamatan';
  return `Satlinmas Kel. ${unit}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 4000);
}

export function RecapPrintModal({
  type,
  user,
  activities,
  attendanceRecords,
  initialUnitFilter = 'Semua',
  initialJenisFilter = 'Semua',
  initialStatusFilter = 'Semua',
  initialShiftFilter = 'Semua',
  initialKetepatanFilter = 'Semua',
  initialAnggotaFilter = 'Semua',
  onClose,
}: RecapPrintModalProps) {
  const { tteSettings, showAuthToast } = useAuth();
  const { siteConfig } = usePublicSiteConfig();
  const jenisKegiatanOptions =
    Array.isArray(siteConfig.jenisKegiatanList) && siteConfig.jenisKegiatanList.length > 0
      ? siteConfig.jenisKegiatanList
      : JENIS_KEGIATAN_LIST;
  const isSuperAdmin = user.role === 'super_admin';
  const lockedKelurahan = !isSuperAdmin ? user.kelurahan || '' : '';
  const kelKey = KELURAHAN_LIST.find((k) => k === lockedKelurahan) as Kelurahan | undefined;
  const activeSigner = isSuperAdmin
    ? {
        title: tteSettings.kecamatan.title || 'Kasi. Trantib Kec. Mandalajati',
        name: tteSettings.kecamatan.name || 'OLEH SOLIHIN, SHI',
        nip: tteSettings.kecamatan.nip ?? 'NIP. 19690519 199803 1 004',
      }
    : {
        title:
          (kelKey && tteSettings.kelurahan[kelKey]?.title) ||
          `Kasi. Pemerintahan Kel. ${lockedKelurahan}`,
        name: (kelKey && tteSettings.kelurahan[kelKey]?.name) || user.namaLengkap,
        nip: (kelKey && tteSettings.kelurahan[kelKey]?.nip) || `@${user.username}`,
      };

  const normalizeInitialUnit = () => {
    if (!isSuperAdmin) return lockedKelurahan || '';
    if (initialUnitFilter === 'Satlinmas Kelurahan') return 'Kelurahan';
    return initialUnitFilter || 'Semua';
  };

  const [unitScope, setUnitScope] = useState<string>(normalizeInitialUnit);
  const [anggotaFilter, setAnggotaFilter] = useState<string>(initialAnggotaFilter);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [jenisFilter, setJenisFilter] = useState<string>(initialJenisFilter);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter);
  const [shiftFilter, setShiftFilter] = useState<string>(initialShiftFilter);
  const [ketepatanFilter, setKetepatanFilter] = useState<string>(initialKetepatanFilter);
  const [includePhotos, setIncludePhotos] = useState<boolean>(true);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadStatus, setDownloadStatus] = useState<string>('');

  const effectiveUnitScope = isSuperAdmin ? unitScope : lockedKelurahan;

  const matchesUnitScope = (rawUnit?: string): boolean => {
    const unit = rawUnit || 'Satgas Linmas Kecamatan';
    if (!isSuperAdmin) {
      return Boolean(lockedKelurahan) && unit === lockedKelurahan;
    }
    if (effectiveUnitScope === 'Semua') return true;
    if (effectiveUnitScope === 'Kelurahan') {
      return unit !== 'Satgas Linmas Kecamatan';
    }
    return unit === effectiveUnitScope;
  };

  const matchesDateRange = (iso: string): boolean => {
    if (!dateFrom && !dateTo) return true;
    const key = getWibDateKey(iso);
    if (!key) return false;
    if (dateFrom && key < dateFrom) return false;
    if (dateTo && key > dateTo) return false;
    return true;
  };

  const availableAnggotaNames = useMemo(() => {
    const names = new Set<string>();
    const list = type === 'kegiatan' ? activities : attendanceRecords;
    for (const item of list) {
      const unit =
        'unitTugas' in item && item.unitTugas
          ? item.unitTugas
          : 'kelurahan' in item && item.kelurahan
            ? item.kelurahan
            : 'Satgas Linmas Kecamatan';
      if (matchesUnitScope(unit) && item.namaAnggota) {
        names.add(item.namaAnggota);
      }
    }
    if (anggotaFilter !== 'Semua') {
      names.add(anggotaFilter);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [type, activities, attendanceRecords, effectiveUnitScope, isSuperAdmin, lockedKelurahan, anggotaFilter]);

  const scopedActivities = useMemo(() => {
    return activities.filter((act) => {
      if (!matchesUnitScope(act.unitTugas)) return false;
      if (anggotaFilter !== 'Semua' && act.namaAnggota !== anggotaFilter) return false;
      if (!matchesDateRange(act.createdAt)) return false;
      if (jenisFilter !== 'Semua' && act.jenisKegiatan !== jenisFilter) return false;
      if (statusFilter !== 'Semua' && act.statusPantauan !== statusFilter) return false;
      return true;
    });
  }, [activities, effectiveUnitScope, anggotaFilter, dateFrom, dateTo, jenisFilter, statusFilter, isSuperAdmin, lockedKelurahan]);

  const scopedAttendance = useMemo(() => {
    return attendanceRecords.filter((rec) => {
      const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
      if (!matchesUnitScope(unit)) return false;
      if (anggotaFilter !== 'Semua' && rec.namaAnggota !== anggotaFilter) return false;
      if (!matchesDateRange(rec.waktuMasuk)) return false;
      if (shiftFilter !== 'Semua' && rec.shift !== shiftFilter) return false;
      const ket = rec.ketepatan || 'Tepat Waktu';
      if (ketepatanFilter !== 'Semua' && ket !== ketepatanFilter) return false;
      return true;
    });
  }, [
    attendanceRecords,
    effectiveUnitScope,
    anggotaFilter,
    dateFrom,
    dateTo,
    shiftFilter,
    ketepatanFilter,
    isSuperAdmin,
    lockedKelurahan,
  ]);

  const scopeLabel = useMemo(() => {
    const memberSuffix = anggotaFilter !== 'Semua' ? ` · Personel: ${anggotaFilter}` : '';
    if (!isSuperAdmin) {
      return `Anggota Satlinmas Kelurahan ${lockedKelurahan || '-'}${memberSuffix}`;
    }
    if (effectiveUnitScope === 'Semua') {
      return `Seluruh Anggota Satgas Linmas Kecamatan & Satlinmas 4 Kelurahan${memberSuffix}`;
    }
    if (effectiveUnitScope === 'Satgas Linmas Kecamatan') {
      return `Anggota Satgas Linmas Kecamatan Mandalajati${memberSuffix}`;
    }
    if (effectiveUnitScope === 'Kelurahan') {
      return `Seluruh Anggota Satlinmas Kelurahan (4 Wilayah)${memberSuffix}`;
    }
    return `Anggota Satlinmas Kelurahan ${effectiveUnitScope}${memberSuffix}`;
  }, [isSuperAdmin, lockedKelurahan, effectiveUnitScope, anggotaFilter]);

  const periodLabel = useMemo(() => {
    if (dateFrom && dateTo) return `${dateFrom} s/d ${dateTo}`;
    if (dateFrom) return `Mulai ${dateFrom}`;
    if (dateTo) return `Sampai ${dateTo}`;
    return 'Semua Periode Tercatat';
  }, [dateFrom, dateTo]);

  const printedAtLabel = useMemo(() => formatDateIndo(new Date().toISOString(), true), []);

  const docNumber = useMemo(() => {
    const stamp = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .format(new Date())
      .replace(/-/g, '');
    const prefix = type === 'kegiatan' ? 'REKAP-KEG' : 'REKAP-ABS';
    const wil = isSuperAdmin ? 'KEC-MDL' : `KEL-${(lockedKelurahan || 'WIL').toUpperCase().replace(/\s+/g, '')}`;
    return `${prefix}/${wil}/${stamp}`;
  }, [type, isSuperAdmin, lockedKelurahan]);

  const activityStats = useMemo(() => {
    const kec = scopedActivities.filter((a) => a.unitTugas === 'Satgas Linmas Kecamatan').length;
    const kel = scopedActivities.length - kec;
    const terpantau = scopedActivities.filter((a) => a.statusPantauan === 'Terpantau').length;
    const menunggu = scopedActivities.length - terpantau;
    return { total: scopedActivities.length, kec, kel, terpantau, menunggu };
  }, [scopedActivities]);

  const attendanceStats = useMemo(() => {
    const tepat = scopedAttendance.filter((a) => (a.ketepatan || 'Tepat Waktu') === 'Tepat Waktu').length;
    const telat = scopedAttendance.filter((a) => a.ketepatan === 'Telat').length;
    const bertugas = scopedAttendance.filter((a) => a.status === 'Bertugas').length;
    const selesai = scopedAttendance.filter((a) => a.status === 'Selesai').length;
    return { total: scopedAttendance.length, tepat, telat, bertugas, selesai };
  }, [scopedAttendance]);

  const handlePrint = () => {
    setDownloadStatus('');
    try {
      const inIframe = window.self !== window.top;
      if (inIframe) {
        setDownloadStatus(
          'Mode pratinjau membatasi cetak langsung. Silakan klik tombol "Unduh PDF" atau "Unduh HTML" untuk menyimpan/mencetak.'
        );
        return;
      }
      document.body.classList.add('printing-modal');
      const cleanup = () => {
        document.body.classList.remove('printing-modal');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
      window.setTimeout(cleanup, 3500);
    } catch {
      document.body.classList.remove('printing-modal');
      setDownloadStatus('Browser membatasi cetak langsung. Silakan klik "Unduh PDF".');
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setDownloadStatus('');
    try {
      const safePrefix = type === 'kegiatan' ? 'Rekap-Kegiatan' : 'Rekap-Absensi';
      const safeUnit = isSuperAdmin
        ? effectiveUnitScope.replace(/\s+/g, '-')
        : `Kel-${(lockedKelurahan || 'Wilayah').replace(/\s+/g, '-')}`;
      const filename = `${safePrefix}-Linmas-${safeUnit}.pdf`;
      await downloadRecapPdf({
        type,
        user,
        scopeLabel,
        periodLabel,
        docNumber,
        printedAtLabel,
        includePhotos,
        activities: scopedActivities,
        attendanceRecords: scopedAttendance,
        filename,
        signer: activeSigner,
      });
      const okMsg = `File PDF ${filename} berhasil diunduh (${
        type === 'kegiatan' ? activityStats.total : attendanceStats.total
      } data).`;
      setDownloadStatus(okMsg);
      showAuthToast({ type: 'success', title: 'Berhasil', message: okMsg });
    } catch (err) {
      const errMsg = (err as Error).message || 'Gagal mengunduh file PDF rekapitulasi.';
      setDownloadStatus(errMsg);
      showAuthToast({ type: 'error', title: 'Gagal', message: errMsg });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadHtml = () => {
    const titleText =
      type === 'kegiatan'
        ? 'REKAPITULASI LAPORAN KEGIATAN ANGGOTA'
        : 'REKAPITULASI ABSENSI PIKET & NON SHIFT ANGGOTA';

    const logoSrc = sanitizeMediaSrc(OFFICIAL_LOGO_BANDUNG);
    const resolvedLogoSrc =
      logoSrc && logoSrc.startsWith('/') ? `${window.location.origin}${logoSrc}` : logoSrc;
    const logoImgHtml = resolvedLogoSrc
      ? `<img src="${escapeHtml(resolvedLogoSrc)}" alt="Logo Pemerintah Kota Bandung" style="height:56px;width:auto;object-fit:contain;flex-shrink:0;" />`
      : '';

    const summaryCardsHtml =
      type === 'kegiatan'
        ? `
          <div class="stat"><div class="stat-label">Total Laporan</div><div class="stat-val">${activityStats.total}</div></div>
          <div class="stat"><div class="stat-label">Satgas Kec.</div><div class="stat-val">${activityStats.kec}</div></div>
          <div class="stat"><div class="stat-label">Satlinmas Kel.</div><div class="stat-val">${activityStats.kel}</div></div>
          <div class="stat"><div class="stat-label">Terpantau / Menunggu</div><div class="stat-val">${activityStats.terpantau} / ${activityStats.menunggu}</div></div>
        `
        : `
          <div class="stat"><div class="stat-label">Total Kehadiran</div><div class="stat-val">${attendanceStats.total}</div></div>
          <div class="stat"><div class="stat-label">Tepat Waktu</div><div class="stat-val" style="color:#065f46">${attendanceStats.tepat}</div></div>
          <div class="stat"><div class="stat-label">Telat</div><div class="stat-val" style="color:#991b1b">${attendanceStats.telat}</div></div>
          <div class="stat"><div class="stat-label">Bertugas / Selesai</div><div class="stat-val">${attendanceStats.bertugas} / ${attendanceStats.selesai}</div></div>
        `;

    const tableRowsHtml =
      type === 'kegiatan'
        ? scopedActivities
            .map((act, idx) => {
              const safePhoto = includePhotos ? sanitizeMediaSrc(act.fotoUrl) : '';
              const jenisLabel =
                act.jenisKegiatan === 'Lainnya' && act.jenisLainnya
                  ? `${act.jenisKegiatan} (${act.jenisLainnya})`
                  : act.jenisKegiatan;
              return `
                <tr>
                  <td class="center mono">${idx + 1}</td>
                  <td class="mono">${escapeHtml(formatDateIndo(act.createdAt, true))}</td>
                  <td>
                    <div class="bold">${escapeHtml(act.namaAnggota)}</div>
                    <div class="sub">${escapeHtml(formatUnitLabel(act.unitTugas))}</div>
                  </td>
                  <td>${escapeHtml(jenisLabel)}</td>
                  <td>
                    <div class="bold">${escapeHtml(act.judul)}</div>
                    <div class="sub">Lokasi: ${escapeHtml(act.lokasi)}</div>
                    ${act.deskripsi ? `<div class="desc">${escapeHtml(act.deskripsi)}</div>` : ''}
                  </td>
                  <td>
                    <div class="bold">${escapeHtml(act.statusPantauan)}</div>
                    ${act.dipantauOleh ? `<div class="sub">Oleh: ${escapeHtml(act.dipantauOleh)}</div>` : ''}
                    ${act.catatanAdmin ? `<div class="desc">${escapeHtml(act.catatanAdmin)}</div>` : ''}
                  </td>
                  ${
                    includePhotos
                      ? `<td class="center">${
                          safePhoto
                            ? `<img src="${escapeHtml(safePhoto)}" alt="Foto kegiatan" style="width:68px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;"
width={640} height={400} />`
                            : '<span class="sub">—</span>'
                        }</td>`
                      : ''
                  }
                </tr>
              `;
            })
            .join('')
        : scopedAttendance
            .map((rec, idx) => {
              const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
              const ket = rec.ketepatan || 'Tepat Waktu';
              const ketText =
                ket === 'Telat' && rec.telatMenit ? `Telat (${rec.telatMenit} menit)` : ket;
              return `
                <tr>
                  <td class="center mono">${idx + 1}</td>
                  <td class="mono">
                    <div>Masuk: ${escapeHtml(formatDateIndo(rec.waktuMasuk, true))}</div>
                    ${
                      rec.waktuKeluar
                        ? `<div class="sub">Selesai: ${escapeHtml(formatDateIndo(rec.waktuKeluar, true))}</div>`
                        : ''
                    }
                  </td>
                  <td>
                    <div class="bold">${escapeHtml(rec.namaAnggota)}</div>
                    <div class="sub">${escapeHtml(formatUnitLabel(unit))}</div>
                  </td>
                  <td class="mono">${escapeHtml(rec.shift)} (${escapeHtml(rec.jamShift)})</td>
                  <td class="bold" style="color:${ket === 'Telat' ? '#991b1b' : '#065f46'}">${escapeHtml(ketText)}</td>
                  <td>${escapeHtml(rec.status)}</td>
                  <td>${rec.catatan ? escapeHtml(rec.catatan) : '<span class="sub">—</span>'}</td>
                </tr>
              `;
            })
            .join('');

    const tableHeadHtml =
      type === 'kegiatan'
        ? `
          <tr>
            <th style="width:36px;">No</th>
            <th style="width:125px;">Tanggal &amp; Jam</th>
            <th style="width:155px;">Anggota &amp; Satuan</th>
            <th style="width:120px;">Jenis Kegiatan</th>
            <th>Judul, Lokasi &amp; Uraian Kegiatan</th>
            <th style="width:140px;">Status Pantauan</th>
            ${includePhotos ? '<th style="width:82px;">Foto</th>' : ''}
          </tr>
        `
        : `
          <tr>
            <th style="width:36px;">No</th>
            <th style="width:155px;">Waktu Masuk &amp; Selesai</th>
            <th style="width:165px;">Anggota &amp; Satuan</th>
            <th style="width:125px;">Shift Tugas</th>
            <th style="width:115px;">Ketepatan</th>
            <th style="width:82px;">Status</th>
            <th>Catatan Kesiapsiagaan</th>
          </tr>
        `;

    const signatureRightHtml = `
        <div class="sig-title">Mengetahui,<br/>${escapeHtml(activeSigner.title)}</div>
        <div class="sig-space"></div>
        <div class="sig-name">${escapeHtml(activeSigner.name)}</div>
        <div class="sig-nip">${escapeHtml(activeSigner.nip)}</div>
      `;

    const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(titleText)} - LAPOR SiMandja</title>
  <style>
    @page { size: A4 landscape; margin: 6mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #fff; font-size: 9.5px; }
    .header { display: flex; align-items: center; gap: 10px; border-bottom: 2px double #0f172a; padding-bottom: 6px; margin-bottom: 7px; }
    .kop { flex: 1; text-align: center; }
    .kop-top { font-size: 9.5px; font-weight: 700; letter-spacing: 0.08em; color: #334155; }
    .kop-main { font-size: 13px; font-weight: 800; color: #0f172a; margin: 1px 0; }
    .kop-addr { font-size: 8.5px; color: #475569; }
    .doc-title { text-align: center; margin: 6px 0 7px; }
    .doc-title h1 { margin: 0; font-size: 12px; font-weight: 800; letter-spacing: 0.04em; }
    .doc-title p { margin: 2px 0 0; font-size: 9.5px; color: #065f46; font-weight: 700; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 5px; padding: 5px 8px; margin-bottom: 6px; font-size: 8.5px; }
    .meta strong { color: #0f172a; }
    .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 7px; }
    .stat { border: 1px solid #cbd5e1; border-radius: 5px; padding: 4px 7px; background: #fff; }
    .stat-label { font-size: 7.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .stat-val { font-size: 12px; font-weight: 800; margin-top: 1px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; font-size: 8.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 3px 5px; vertical-align: top; text-align: left; }
    th { background: #0f172a; color: #fff; font-size: 8.5px; font-weight: 700; }
    tr { page-break-inside: avoid; }
    .center { text-align: center; }
    .mono { font-family: "Courier New", monospace; font-size: 8px; }
    .bold { font-weight: 700; }
    .sub { color: #475569; font-size: 8px; margin-top: 1px; }
    .desc { color: #334155; font-size: 8px; margin-top: 1.5px; line-height: 1.25; }
    .sigs { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 10px; page-break-inside: avoid; }
    .sig-box { width: 230px; font-size: 9px; }
    .sig-box.right { text-align: right; }
    .sig-title { font-weight: 600; line-height: 1.3; }
    .sig-space { height: 28px; }
    .sig-name { font-weight: 800; text-decoration: underline; }
    .sig-nip { font-family: "Courier New", monospace; font-size: 8px; color: #475569; }
    @media print { .no-print-btn { display: none !important; } body { margin: 0 !important; } }
  </style>
</head>
<body>
  <div class="header">
    ${logoImgHtml}
    <div class="kop">
      <div class="kop-top">PEMERINTAH KOTA BANDUNG · KECAMATAN MANDALAJATI</div>
      <div class="kop-main">SATGAS LINMAS &amp; SATLINMAS KELURAHAN SE-KECAMATAN MANDALAJATI</div>
      <div class="kop-addr">Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung, Jawa Barat 40194 · Portal Resmi: LAPOR SiMandja</div>
    </div>
  </div>
  <div class="doc-title">
    <h1>${escapeHtml(titleText)}</h1>
    <p>${escapeHtml(scopeLabel)}</p>
  </div>
  <div class="meta">
    <div><strong>Nomor Dokumen:</strong> ${escapeHtml(docNumber)}</div>
    <div><strong>Periode Data:</strong> ${escapeHtml(periodLabel)}</div>
    <div><strong>Dicetak Oleh:</strong> ${escapeHtml(user.namaLengkap)} (${isSuperAdmin ? 'Super Admin Kecamatan' : `Admin Kel. ${escapeHtml(lockedKelurahan)}`})</div>
    <div><strong>Waktu Cetak:</strong> ${escapeHtml(printedAtLabel)}</div>
  </div>
  <div class="stats">${summaryCardsHtml}</div>
  <table>
    <thead>${tableHeadHtml}</thead>
    <tbody>${tableRowsHtml || `<tr><td colspan="7" class="center">Tidak ada data pada filter ini.</td></tr>`}</tbody>
  </table>
  <div class="sigs">
    <div class="sig-box">
      <div class="sig-title">Arsip Pelaporan Elektronik<br/>Sistem LAPOR SiMandja</div>
      <div class="sig-space"></div>
      <div class="sig-name">${escapeHtml(user.namaLengkap)}</div>
      <div class="sig-nip">${isSuperAdmin ? 'Super Admin Kecamatan Mandalajati' : `Admin Kelurahan ${escapeHtml(lockedKelurahan)}`}</div>
    </div>
    <div class="sig-box right">${signatureRightHtml}</div>
  </div>
</body>
</html>`;

    const safePrefix = type === 'kegiatan' ? 'Rekap-Kegiatan' : 'Rekap-Absensi';
    const safeUnit = isSuperAdmin
      ? effectiveUnitScope.replace(/\s+/g, '-')
      : `Kel-${(lockedKelurahan || 'Wilayah').replace(/\s+/g, '-')}`;
    triggerBlobDownload(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `${safePrefix}-Linmas-${safeUnit}.html`
    );
    setDownloadStatus(
      `Dokumen HTML siap cetak berhasil diunduh (${
        type === 'kegiatan' ? activityStats.total : attendanceStats.total
      } data).`
    );
  };

  const rowCount = type === 'kegiatan' ? activityStats.total : attendanceStats.total;

  return (
    <ModalPortal>
      <div
        className="print-modal-backdrop fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={type === 'kegiatan' ? 'Cetak Rekap Laporan Kegiatan' : 'Cetak Rekap Absensi'}
      >
        <div className="print-modal-card bg-white border border-slate-200 rounded-2xl max-w-6xl w-full max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl my-auto">
        {/* Top Action Bar (Hidden when printing) */}
        <div className="no-print px-4 sm:px-6 py-4 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-400">
              {isSuperAdmin
                ? 'Cetak Rekap Kecamatan & 4 Kelurahan'
                : `Cetak Rekap Khusus Kel. ${lockedKelurahan}`}
            </p>
            <h2 className="font-display font-bold text-sm sm:text-base truncate">
              {type === 'kegiatan'
                ? 'Pratinjau Cetak Rekap Laporan Kegiatan Anggota'
                : 'Pratinjau Cetak Rekap Absensi Piket & Non Shift'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-ink-950 bg-mint-400 hover:bg-mint-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloadingPdf ? 'Membuat PDF...' : 'Unduh PDF (.PDF)'}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Cetak
            </button>
            <button
              type="button"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Unduh (.HTML)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-300 hover:text-white rounded-lg cursor-pointer"
              aria-label="Tutup jendela cetak rekap"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Controls Strip (Hidden when printing) */}
        <div className="no-print px-4 sm:px-6 py-3 bg-slate-100 border-b border-slate-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 mr-1">
              <Filter className="w-3.5 h-3.5 text-emerald-800" />
              Filter Rekap:
            </span>

            {isSuperAdmin ? (
              <select
                value={unitScope}
                onChange={(e) => setUnitScope(e.target.value)}
                aria-label="Pilih Lingkup Satuan Rekap"
                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-900"
              >
                <option value="Semua">Seluruh Anggota (Kecamatan &amp; 4 Kelurahan)</option>
                <option value="Satgas Linmas Kecamatan">Satgas Linmas Kecamatan Saja</option>
                <option value="Kelurahan">Semua Satlinmas Kelurahan (4 Wilayah)</option>
                {KELURAHAN_LIST.map((k) => (
                  <option key={k} value={k}>
                    Satlinmas Kel. {k}
                  </option>
                ))}
              </select>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                <Lock className="w-3.5 h-3.5 text-emerald-700" />
                Terkunci: Satlinmas Kel. {lockedKelurahan || 'Belum Ditetapkan'}
              </span>
            )}

            <select
              value={anggotaFilter}
              onChange={(e) => setAnggotaFilter(e.target.value)}
              aria-label="Filter Nama Anggota"
              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-900"
            >
              <option value="Semua">Semua Nama Anggota</option>
              {availableAnggotaNames.map((nama) => (
                <option key={nama} value={nama}>
                  {nama}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500 font-medium">Dari:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="font-mono text-xs text-slate-800 focus:outline-none"
              />
              <span className="text-slate-400">s/d</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="font-mono text-xs text-slate-800 focus:outline-none"
              />
            </div>

            {type === 'kegiatan' ? (
              <>
                <select
                  value={jenisFilter}
                  onChange={(e) => setJenisFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                >
                  <option value="Semua">Semua Jenis Kegiatan</option>
                  {jenisKegiatanOptions.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                >
                  <option value="Semua">Semua Status Pantauan</option>
                  <option value="Menunggu Pantauan">Menunggu Pantauan</option>
                  <option value="Terpantau">Terpantau</option>
                </select>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePhotos}
                    onChange={(e) => setIncludePhotos(e.target.checked)}
                    className="w-3.5 h-3.5 accent-emerald-700"
                  />
                  Sertakan Foto Kegiatan
                </label>
              </>
            ) : (
              <>
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                >
                  <option value="Semua">Semua Shift</option>
                  <option value="Pagi">Shift Pagi</option>
                  <option value="Malam">Shift Malam</option>
                  <option value="Non Shift">Non Shift</option>
                </select>
                <select
                  value={ketepatanFilter}
                  onChange={(e) => setKetepatanFilter(e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                >
                  <option value="Semua">Semua Ketepatan</option>
                  <option value="Tepat Waktu">Tepat Waktu</option>
                  <option value="Telat">Telat</option>
                </select>
              </>
            )}

            {(dateFrom || dateTo || anggotaFilter !== 'Semua' || (isSuperAdmin && unitScope !== 'Semua') || jenisFilter !== 'Semua' || statusFilter !== 'Semua' || shiftFilter !== 'Semua' || ketepatanFilter !== 'Semua') && (
              <button
                type="button"
                onClick={() => {
                  if (isSuperAdmin) setUnitScope('Semua');
                  setAnggotaFilter('Semua');
                  setDateFrom('');
                  setDateTo('');
                  setJenisFilter('Semua');
                  setStatusFilter('Semua');
                  setShiftFilter('Semua');
                  setKetepatanFilter('Semua');
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>

          {downloadStatus && (
            <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
              {downloadStatus}
            </div>
          )}
        </div>

        {/* Printable Document Body */}
        <div className="print-container p-5 sm:p-8 overflow-y-auto flex-1 space-y-5 bg-white">
          {/* Kop Surat Resmi */}
          <div className="flex flex-col sm:flex-row items-center gap-4 pb-4 border-b-2 border-slate-900 text-center sm:text-left">
            <img
              src={OFFICIAL_LOGO_BANDUNG}
              alt="Logo Pemerintah Kota Bandung"
              width={64}
              height={55}
              className="h-14 w-auto shrink-0 object-contain sm:h-16"
            />
            <div className="flex-1 text-center">
              <p className="text-[11px] font-bold tracking-widest uppercase text-slate-600">
                PEMERINTAH KOTA BANDUNG · KECAMATAN MANDALAJATI
              </p>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
                {isSuperAdmin
                  ? 'SATGAS LINMAS KECAMATAN & SATLINMAS KELURAHAN'
                  : `SATLINMAS KELURAHAN ${(lockedKelurahan || '').toUpperCase()}`}
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung, Jawa Barat 40194
              </p>
            </div>
          </div>

          {/* Document Heading */}
          <div className="text-center space-y-1">
            <h4 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wider text-slate-950">
              {type === 'kegiatan'
                ? 'REKAPITULASI LAPORAN KEGIATAN ANGGOTA'
                : 'REKAPITULASI ABSENSI PIKET & NON SHIFT ANGGOTA'}
            </h4>
            <p className="text-xs font-bold text-emerald-800">{scopeLabel}</p>
          </div>

          {/* Metadata Box */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
            <p>
              <span className="text-slate-500">Nomor Rekap:</span>{' '}
              <strong className="font-mono text-slate-900">{docNumber}</strong>
            </p>
            <p>
              <span className="text-slate-500">Periode Data:</span>{' '}
              <strong className="text-slate-900">{periodLabel}</strong>
            </p>
            <p>
              <span className="text-slate-500">Dicetak Oleh:</span>{' '}
              <strong className="text-slate-900">{user.namaLengkap}</strong> (
              {isSuperAdmin ? 'Super Admin Kecamatan' : `Admin Kel. ${lockedKelurahan || 'Belum Ditetapkan'}`})
            </p>
            <p>
              <span className="text-slate-500">Waktu Cetak:</span>{' '}
              <strong className="font-mono text-slate-900">{printedAtLabel}</strong>
            </p>
          </div>

          {/* Summary KPI Grid */}
          {type === 'kegiatan' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Kegiatan</p>
                <p className="font-display text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {activityStats.total}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Satgas Kec.</p>
                <p className="font-display text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {activityStats.kec}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Satlinmas Kel.</p>
                <p className="font-display text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {activityStats.kel}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Terpantau / Menunggu
                </p>
                <p className="font-display text-xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
                  {activityStats.terpantau}{' '}
                  <span className="text-sm font-bold text-amber-700">/ {activityStats.menunggu}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Absensi</p>
                <p className="font-display text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {attendanceStats.total}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Tepat Waktu</p>
                <p className="font-display text-xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
                  {attendanceStats.tepat}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">Telat Masuk</p>
                <p className="font-display text-xl font-extrabold text-red-700 tabular-nums mt-0.5">
                  {attendanceStats.telat}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white">
                <p className="text-[10px] font-bold uppercase text-slate-500">
                  Bertugas / Selesai
                </p>
                <p className="font-display text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {attendanceStats.bertugas} / {attendanceStats.selesai}
                </p>
              </div>
            </div>
          )}

          {/* Recap Table */}
          <div className="overflow-x-auto border border-slate-300 rounded-xl">
            {type === 'kegiatan' ? (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950 text-white">
                    <th className="px-2.5 py-2.5 border-r border-slate-800 text-center w-10">No</th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[125px]">
                      Waktu (WIB)
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[160px]">
                      Anggota &amp; Satuan
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[120px]">
                      Jenis
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[210px]">
                      Judul, Lokasi &amp; Uraian
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[135px]">
                      Pantauan Admin
                    </th>
                    {includePhotos && (
                      <th className="px-2.5 py-2.5 text-center w-24">Dokumentasi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rowCount === 0 ? (
                    <tr>
                      <td
                        colSpan={includePhotos ? 7 : 6}
                        className="px-4 py-10 text-center text-slate-500"
                      >
                        Tidak ada laporan kegiatan anggota yang sesuai dengan filter cetak.
                      </td>
                    </tr>
                  ) : (
                    scopedActivities.map((act, idx) => {
                      const safePhoto = includePhotos ? sanitizeMediaSrc(act.fotoUrl) : '';
                      return (
                        <tr key={act.id} className="break-inside-avoid">
                          <td className="px-2.5 py-2.5 border-r border-slate-200 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 font-mono text-[11px] tabular-nums">
                            {formatDateIndo(act.createdAt, true)}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200">
                            <p className="font-bold text-slate-900">{act.namaAnggota}</p>
                            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                              {formatUnitLabel(act.unitTugas)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 font-medium text-slate-800">
                            {act.jenisKegiatan}
                            {act.jenisKegiatan === 'Lainnya' && act.jenisLainnya
                              ? ` (${act.jenisLainnya})`
                              : ''}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 space-y-1">
                            <p className="font-bold text-slate-900">{act.judul}</p>
                            <p className="text-[11px] text-slate-600">Lokasi: {act.lokasi}</p>
                            {act.deskripsi && (
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                {act.deskripsi}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 space-y-0.5">
                            <p
                              className={`font-bold ${
                                act.statusPantauan === 'Terpantau'
                                  ? 'text-emerald-800'
                                  : 'text-amber-700'
                              }`}
                            >
                              {act.statusPantauan}
                            </p>
                            {act.dipantauOleh && (
                              <p className="text-[11px] text-slate-500">Oleh: {act.dipantauOleh}</p>
                            )}
                            {act.catatanAdmin && (
                              <p className="text-[11px] text-slate-700">{act.catatanAdmin}</p>
                            )}
                          </td>
                          {includePhotos && (
                            <td className="px-2.5 py-2.5 text-center">
                              {safePhoto ? (
                                <img
                                  src={safePhoto}
                                  alt={act.judul}
                                  referrerPolicy="no-referrer"
                                  className="w-16 h-12 object-cover rounded border border-slate-300 mx-auto"
width={640} height={400} />
                              ) : (
                                <span className="text-[11px] text-slate-400">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950 text-white">
                    <th className="px-2.5 py-2.5 border-r border-slate-800 text-center w-10">No</th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[150px]">
                      Waktu Masuk &amp; Selesai (WIB)
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[165px]">
                      Anggota &amp; Satuan
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[125px]">
                      Shift Tugas
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left min-w-[115px]">
                      Ketepatan
                    </th>
                    <th className="px-3 py-2.5 border-r border-slate-800 text-left w-24">
                      Status
                    </th>
                    <th className="px-3 py-2.5 text-left min-w-[170px]">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rowCount === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Tidak ada catatan absensi anggota yang sesuai dengan filter cetak.
                      </td>
                    </tr>
                  ) : (
                    scopedAttendance.map((rec, idx) => {
                      const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
                      const ket = rec.ketepatan || 'Tepat Waktu';
                      const isLate = ket === 'Telat';
                      return (
                        <tr key={rec.id} className="break-inside-avoid">
                          <td className="px-2.5 py-2.5 border-r border-slate-200 text-center font-mono">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 font-mono text-[11px] tabular-nums space-y-0.5">
                            <p className="text-slate-900">
                              Masuk: {formatDateIndo(rec.waktuMasuk, true)}
                            </p>
                            {rec.waktuKeluar && (
                              <p className="text-slate-500">
                                Selesai: {formatDateIndo(rec.waktuKeluar, true)}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200">
                            <p className="font-bold text-slate-900">{rec.namaAnggota}</p>
                            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                              {formatUnitLabel(unit)}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 font-mono text-[11px]">
                            {rec.shift} ({rec.jamShift})
                          </td>
                          <td
                            className={`px-3 py-2.5 border-r border-slate-200 font-bold ${
                              isLate ? 'text-red-700' : 'text-emerald-800'
                            }`}
                          >
                            {isLate && rec.telatMenit
                              ? `Telat (${rec.telatMenit} mnt)`
                              : ket}
                          </td>
                          <td className="px-3 py-2.5 border-r border-slate-200 font-semibold text-slate-800">
                            {rec.status}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 text-[11px]">
                            {rec.catatan || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          {/* Official Signature Footer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-xs break-inside-avoid">
            <div className="space-y-1">
              <p className="font-semibold text-slate-700">
                Arsip Pelaporan Elektronik · LAPOR SiMandja
              </p>
              <p className="font-display font-extrabold text-sm text-slate-950 pt-8 underline">
                {user.namaLengkap}
              </p>
              <p className="font-mono text-[11px] text-slate-600">
                {isSuperAdmin
                  ? 'Super Admin Kecamatan Mandalajati'
                  : `Admin Kelurahan ${lockedKelurahan}`}
              </p>
            </div>

            <div className="sm:text-right space-y-1 min-w-0">
              <p className="font-semibold text-slate-700 break-words">
                Mengetahui, {activeSigner.title}
              </p>
              <p className="font-display font-extrabold text-sm text-slate-950 pt-8 underline break-words">
                {activeSigner.name}
              </p>
              <p className="font-mono text-[11px] text-slate-600 break-all">{activeSigner.nip}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
