import React, { useState } from 'react';
import { CalendarDays, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  downloadExecutiveMonthlyPdf,
  type ExecutiveMonthlySummary,
  triggerBlobDownload,
} from '../lib/pdfGenerator';

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  if (/[",\n\r;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function ExecutiveMonthlyReportCard() {
  const now = new Date();
  const [month, setMonth] = useState<number>(now.getMonth() + 1);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [loadingCsv, setLoadingCsv] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const yearOptions = Array.from({ length: 5 }, (_, idx) => now.getFullYear() - 2 + idx);

  const fetchSummary = async (): Promise<ExecutiveMonthlySummary> => {
    return apiFetch<ExecutiveMonthlySummary>(
      `/api/admin/reports/executive-monthly?year=${encodeURIComponent(year)}&month=${encodeURIComponent(month)}`,
      { cache: 'no-store' }
    );
  };

  const handleDownloadPdf = async () => {
    setLoadingPdf(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const summary = await fetchSummary();
      const filename = await downloadExecutiveMonthlyPdf(summary);
      setStatusMsg(`PDF berhasil diunduh: ${filename}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat laporan PDF bulanan pimpinan.'
      );
    } finally {
      setLoadingPdf(false);
    }
  };

  const handleDownloadCsv = async () => {
    setLoadingCsv(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const summary = await fetchSummary();
      const lines: string[] = [
        `LAPORAN BULANAN PIMPINAN - LAPOR SiMandja`,
        `Periode,${escapeCsvCell(`${summary.monthLabel} ${summary.year}`)}`,
        `Cakupan,${escapeCsvCell(summary.scopeLabel)}`,
        `Dicetak Oleh,${escapeCsvCell(summary.generatedBy)}`,
        '',
        'RINGKASAN KPI',
        'Indikator,Nilai',
        `Total Laporan,${summary.kpi.total}`,
        `Laporan Selesai,${summary.kpi.selesai}`,
        `Laporan Diproses,${summary.kpi.diproses}`,
        `Laporan Darurat,${summary.kpi.darurat}`,
        `Persentase Tuntas,${summary.kpi.completionRate}%`,
        `Rata-rata Waktu Respon,${escapeCsvCell(summary.kpi.avgResponseLabel)}`,
        `Total Presensi Hadir,${summary.kpi.totalAttendance}`,
        `Total Laporan Giat,${summary.kpi.totalActivities}`,
        '',
        'REKAP PER KELURAHAN',
        'Kelurahan,Total Masuk,Selesai,Diproses,Persentase Tuntas',
        ...summary.byKelurahan.map((k) =>
          [k.kelurahan, k.total, k.selesai, k.diproses, `${k.completionRate}%`]
            .map(escapeCsvCell)
            .join(',')
        ),
        '',
        'KATEGORI PENGADUAN',
        'Kategori,Jumlah',
        ...summary.byJenis.map((j) => [j.jenis, j.count].map(escapeCsvCell).join(',')),
        '',
        'ANGGOTA PALING AKTIF',
        'Nama Lengkap,Satuan/Wilayah,Laporan Ditangani,Absensi Hadir,Giat Dilaporkan,Skor Aktivitas',
        ...summary.topMembers.map((m) =>
          [
            m.namaLengkap,
            m.unitTugas,
            m.laporanDitangani,
            m.absensiHadir,
            m.giatDilaporkan,
            m.skorAktivitas,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
        '',
        'TREN HARIAN LAPORAN MASUK',
        'Tanggal,Jumlah',
        ...summary.dailyTrend.map((d) => `${d.day},${d.count}`),
      ];

      // BOM UTF-8 agar karakter Indonesia terbaca rapi saat dibuka langsung di Microsoft Excel
      const csvContent = `\uFEFF${lines.join('\r\n')}`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const safeMonth = String(summary.month).padStart(2, '0');
      const filename = `Laporan-Bulanan-Pimpinan-${summary.year}-${safeMonth}.csv`;
      triggerBlobDownload(blob, filename);
      setStatusMsg(`File Excel/CSV berhasil diunduh: ${filename}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuat file Excel/CSV laporan bulanan.'
      );
    } finally {
      setLoadingCsv(false);
    }
  };

  return (
    <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-900 uppercase">
            <CalendarDays className="h-3 w-3" />
            Laporan Eksekutif Bulanan
          </div>
          <h3 className="font-display text-sm font-extrabold text-ink-950 sm:text-base">
            Laporan Bulanan Otomatis untuk Pimpinan
          </h3>
          <p className="text-xs text-slate-600">
            Sekali klik untuk mengunduh rekap KPI, grafik tren bulanan, per kelurahan, waktu respon
            rata-rata, dan daftar anggota paling aktif.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih bulan laporan"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
          >
            {MONTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Pilih tahun laporan"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-700 focus:outline-none"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={loadingPdf || loadingCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink-950 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-900 disabled:cursor-wait disabled:opacity-60"
          >
            {loadingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5 text-mint-300" />
            )}
            Unduh PDF Resmi
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={loadingPdf || loadingCsv}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-60"
          >
            {loadingCsv ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            )}
            Unduh Excel/CSV
          </button>
        </div>
      </div>

      {statusMsg && (
        <p className="mt-2.5 text-xs font-semibold text-emerald-800" role="status">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="mt-2.5 text-xs font-semibold text-rose-700" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
