import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, formatDateIndo } from '../lib/api';
import { useConfirm } from './ConfirmProvider';

interface ArchiveFileItem {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

interface ArchivePreviewResponse {
  months: number;
  cutoffIso: string;
  counts: {
    attendanceRecords: number;
    attendancePhotos: number;
    eventRecords: number;
    eventPhotos: number;
    reportRecords: number;
    reportPhotos: number;
    totalPhotos: number;
    estimatedBytes: number;
  };
  disk: {
    totalBytes: number | null;
    usedBytes: number | null;
    freeBytes: number | null;
    usagePercent: number | null;
    warningThreshold70: boolean;
  };
  archives: ArchiveFileItem[];
}

function formatBytesShort(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function StorageArchiveCard() {
  const confirm = useConfirm();
  const [months, setMonths] = useState<6 | 9 | 12>(6);
  const [preview, setPreview] = useState<ArchivePreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyBackup, setBusyBackup] = useState(false);
  const [busyArchive, setBusyArchive] = useState(false);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [busyRestore, setBusyRestore] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const handleCloseRestore = () => {
    if (busyRestore) return;
    setRestoreOpen(false);
    setRestoreFile(null);
    setRestoreConfirmText('');
    setRestoreError('');
  };

  const handleConfirmRestore = async () => {
    if (!restoreFile || busyRestore) return;
    if (restoreConfirmText.trim().toUpperCase() !== 'PULIHKAN') {
      setRestoreError('Ketik kata PULIHKAN terlebih dahulu.');
      return;
    }
    const ok = await confirm({
      title: 'Yakin Pulihkan Backup?',
      message: `Data operasional saat ini akan diganti dengan isi file "${restoreFile.name}". Server akan membuat cadangan otomatis (.json.gz) terlebih dahulu sebelum pemulihan. Lanjutkan?`,
      confirmLabel: 'Yakin, Pulihkan',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;

    setBusyRestore(true);
    setRestoreError('');
    try {
      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file backup.'));
        reader.readAsDataURL(restoreFile);
      });
      const isGzip = restoreFile.name.toLowerCase().endsWith('.gz');
      const res = await apiFetch<{
        ok: boolean;
        preRestoreFile: string;
        message: string;
      }>('/api/admin/backup/restore', {
        method: 'POST',
        body: JSON.stringify({
          filename: restoreFile.name,
          isGzip,
          contentBase64,
          confirmWord: 'PULIHKAN',
        }),
      });
      setNotice({
        kind: 'ok',
        text:
          res.message ||
          `Backup berhasil dipulihkan. Cadangan otomatis sebelumnya: ${res.preRestoreFile}.`,
      });
      setRestoreOpen(false);
      setRestoreFile(null);
      setRestoreConfirmText('');
      await loadPreview(months);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Gagal memulihkan backup.');
    } finally {
      setBusyRestore(false);
    }
  };

  const loadPreview = useCallback(async (targetMonths: number) => {
    setLoading(true);
    try {
      const res = await apiFetch<ArchivePreviewResponse>(
        `/api/admin/storage/archive-preview?months=${targetMonths}`
      );
      setPreview(res);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat ringkasan penyimpanan.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPreview(months);
  }, [months, loadPreview]);

  const handleCreateCompressedBackup = async () => {
    const ok = await confirm({
      title: 'Buat Backup Terkompresi (.json.gz)',
      message:
        'Sistem akan membuat cadangan database terkompresi gzip (.json.gz) tanpa menyertakan kredensial sensitif dan menyimpannya di folder arsip server. Lanjutkan?',
      confirmLabel: 'Ya, Buat Backup',
      variant: 'primary',
    });
    if (!ok) return;

    setBusyBackup(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        filename: string;
        originalBytes: number;
        compressedBytes: number;
      }>('/api/admin/backup/create-gz', { method: 'POST' });
      setNotice({
        kind: 'ok',
        text: `Backup terkompresi "${res.filename}" berhasil dibuat (${formatBytesShort(res.compressedBytes)} dari ${formatBytesShort(res.originalBytes)}).`,
      });
      await loadPreview(months);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat backup terkompresi.',
      });
    } finally {
      setBusyBackup(false);
    }
  };

  const handleArchiveOldPhotos = async () => {
    if (!preview || preview.counts.totalPhotos === 0) return;
    const ok = await confirm({
      title: `Arsipkan & Bersihkan Foto > ${months} Bulan`,
      message: `${preview.counts.totalPhotos} foto lama (~${formatBytesShort(preview.counts.estimatedBytes)}) akan dikemas aman ke file terkompresi (.json.gz) terlebih dahulu, lalu string foto base64 dihapus dari database aktif (teks laporan/absensi/jam/GPS tetap utuh). Hanya laporan berstatus Selesai/Ditutup yang disentuh. Lanjutkan?`,
      confirmLabel: 'Ya, Arsipkan & Bersihkan',
      variant: 'danger',
    });
    if (!ok) return;

    setBusyArchive(true);
    setNotice(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        filename: string;
        archivedPhotos: number;
        originalBytes: number;
        compressedBytes: number;
      }>('/api/admin/storage/archive-photos', {
        method: 'POST',
        body: JSON.stringify({ months }),
      });
      setNotice({
        kind: 'ok',
        text: `Berhasil mengarsipkan ${res.archivedPhotos} foto ke "${res.filename}" (${formatBytesShort(res.compressedBytes)} terkompresi). Segera unduh file arsip ke penyimpanan luar server.`,
      });
      await loadPreview(months);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengarsipkan foto lama.',
      });
    } finally {
      setBusyArchive(false);
    }
  };

  const handleDeleteArchive = async (filename: string) => {
    const ok = await confirm({
      title: 'Hapus File Arsip Lokal',
      message: `Pastikan Anda sudah mengunduh "${filename}" ke penyimpanan cadangan lain. Hapus file ini dari server?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!ok) return;

    setDeletingFile(filename);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/storage/archives/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });
      setNotice({ kind: 'ok', text: `File arsip "${filename}" berhasil dihapus dari server.` });
      await loadPreview(months);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus file arsip.',
      });
    } finally {
      setDeletingFile(null);
    }
  };

  const diskPct = preview?.disk?.usagePercent ?? null;
  const isDiskHigh = Boolean(preview?.disk?.warningThreshold70);

  return (
    <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
            <Archive className="h-4 w-4" />
          </span>
          <div>
            <h3 className="font-display text-sm font-extrabold text-ink-950">
              Backup Terkompresi &amp; Arsip Foto Lama (6–12 Bulan)
            </h3>
            <p className="text-[11px] text-slate-500">
              Simpan cadangan gzip (.json.gz) dan arsipkan foto lama saat kapasitas disk mulai
              &ge; 70%.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadPreview(months)}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {notice && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {notice.kind === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {isDiskHigh && diskPct !== null && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-bold">
              Peringatan Kapasitas Disk: {diskPct.toFixed(1)}% Terpakai (&ge; 70%)
            </p>
            <p className="mt-0.5 text-[11px] text-amber-800">
              Disarankan membuat backup terkompresi lalu mengarsipkan foto lama (6–12 bulan) ke luar
              server agar ruang penyimpanan tetap lega.
            </p>
          </div>
        </div>
      )}

      {/* Backup Terkompresi Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busyBackup}
          onClick={() => void handleCreateCompressedBackup()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
        >
          {busyBackup ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
          <span>Buat Backup Terkompresi (.gz)</span>
        </button>

        <a
          href="/api/admin/backup/download?format=gz"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Unduh Backup Langsung (.json.gz)</span>
        </a>

        <button
          type="button"
          onClick={() => {
            setRestoreError('');
            setRestoreConfirmText('');
            setRestoreFile(null);
            setRestoreOpen(true);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Pulihkan Backup (.json / .gz)</span>
        </button>
      </div>

      {/* Photo Archive Controls */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-slate-900">Arsipkan Foto Lama</p>
            <p className="text-[11px] text-slate-500">
              Foto sebelum tanggal {preview?.cutoffIso || '—'} (laporan aktif tidak disentuh).
            </p>
          </div>
          <select
            value={months}
            onChange={(e) => setMonths(Number(e.target.value) as 6 | 9 | 12)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
          >
            <option value={6}>Lebih dari 6 bulan</option>
            <option value={9}>Lebih dari 9 bulan</option>
            <option value={12}>Lebih dari 12 bulan</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center">
            <p className="text-[10px] text-slate-500">Foto Absensi</p>
            <p className="font-mono text-sm font-extrabold text-ink-950 tabular-nums">
              {preview?.counts.attendancePhotos ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center">
            <p className="text-[10px] text-slate-500">Foto Acara</p>
            <p className="font-mono text-sm font-extrabold text-ink-950 tabular-nums">
              {preview?.counts.eventPhotos ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-center">
            <p className="text-[10px] text-slate-500">Foto Laporan Selesai</p>
            <p className="font-mono text-sm font-extrabold text-ink-950 tabular-nums">
              {preview?.counts.reportPhotos ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-center">
            <p className="text-[10px] text-emerald-800">Estimasi Hemat</p>
            <p className="font-mono text-sm font-extrabold text-emerald-900 tabular-nums">
              {formatBytesShort(preview?.counts.estimatedBytes ?? 0)}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading || busyArchive || !preview || preview.counts.totalPhotos === 0}
          onClick={() => void handleArchiveOldPhotos()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busyArchive ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Archive className="h-3.5 w-3.5" />
          )}
          <span>
            Arsipkan &amp; Bersihkan ({preview?.counts.totalPhotos ?? 0} Foto)
          </span>
        </button>
      </div>

      {/* Saved Archive Files List */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-slate-800">
          File Arsip &amp; Backup Terkompresi Tersimpan ({preview?.archives.length ?? 0})
        </p>
        {preview && preview.archives.length > 0 ? (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {preview.archives.map((item) => (
              <div
                key={item.filename}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-[11px] font-bold text-slate-900">
                    {item.filename}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {formatBytesShort(item.sizeBytes)} · {formatDateIndo(item.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={`/api/admin/storage/archives/${encodeURIComponent(item.filename)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Download className="h-3 w-3" />
                    Unduh
                  </a>
                  <button
                    type="button"
                    disabled={deletingFile === item.filename}
                    onClick={() => void handleDeleteArchive(item.filename)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-center text-[11px] text-slate-500">
            Belum ada file arsip terkompresi yang tersimpan di server.
          </p>
        )}
      </div>

      {restoreOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pulihkan Backup Database"
        >
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] font-bold tracking-wider text-amber-700 uppercase">
                  Pemulihan Data Aman
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Pulihkan Backup (.json / .json.gz)
                </h3>
              </div>
              <button
                type="button"
                disabled={busyRestore}
                onClick={handleCloseRestore}
                aria-label="Tutup modal pemulihan"
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] leading-relaxed text-emerald-950">
              <p className="font-bold">Proteksi Otomatis Aktif:</p>
              <ul className="list-disc space-y-0.5 pl-4">
                <li>
                  Server otomatis membuat cadangan <strong>pre-restore (.json.gz)</strong> sebelum
                  data diganti.
                </li>
                <li>
                  Password akun, <strong>API Key Vault</strong>, SMTP, dan sesi login tidak akan
                  dihapus.
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Pilih File Backup (maks. 18 MB)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50/50">
                <Upload className="h-4 w-4 text-emerald-700" />
                <span className="truncate">
                  {restoreFile
                    ? `${restoreFile.name} (${formatBytesShort(restoreFile.size)})`
                    : 'Klik untuk pilih file .json atau .json.gz'}
                </span>
                <input
                  type="file"
                  accept=".json,.gz,application/json,application/gzip"
                  disabled={busyRestore}
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = '';
                    setRestoreError('');
                    if (!f) {
                      setRestoreFile(null);
                      return;
                    }
                    if (!/\.(json|gz)$/i.test(f.name)) {
                      setRestoreError('Format file harus .json atau .json.gz.');
                      setRestoreFile(null);
                      return;
                    }
                    if (f.size > 18 * 1024 * 1024) {
                      setRestoreError('Ukuran file maksimal 18 MB untuk upload via dashboard.');
                      setRestoreFile(null);
                      return;
                    }
                    setRestoreFile(f);
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="restore-confirm-input"
                className="block text-xs font-bold text-slate-800"
              >
                Ketik <span className="font-mono text-amber-800">PULIHKAN</span> untuk konfirmasi:
              </label>
              <input
                id="restore-confirm-input"
                type="text"
                value={restoreConfirmText}
                disabled={busyRestore}
                onChange={(e) => setRestoreConfirmText(e.target.value)}
                placeholder="PULIHKAN"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>

            {restoreError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busyRestore}
                onClick={handleCloseRestore}
                className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  busyRestore ||
                  !restoreFile ||
                  restoreConfirmText.trim().toUpperCase() !== 'PULIHKAN'
                }
                onClick={() => void handleConfirmRestore()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busyRestore ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                <span>{busyRestore ? 'Memulihkan...' : 'Pulihkan Sekarang'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
