import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Search, Trash2, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { apiFetch, formatDateIndo } from '../lib/api';
import type { ActivityReport, PatrolReport, Report } from '../types';

export type BulkDeleteTarget = 'reports' | 'activities' | 'findings';
type BulkDeleteMode = 'selected' | 'period' | 'all';

interface AdminBulkDeleteModalProps {
  open: boolean;
  initialTarget: BulkDeleteTarget;
  reports: Report[];
  activities: ActivityReport[];
  findings: PatrolReport[];
  onClose: () => void;
  onDeleted: (target: BulkDeleteTarget, deletedIds: string[], message: string) => void;
}

const TARGET_LABELS: Record<BulkDeleteTarget, string> = {
  reports: 'Laporan Warga',
  activities: 'Laporan Kegiatan',
  findings: 'Laporan Temuan Kejadian',
};

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function extractYearMonth(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr) return null;
  const m = /^(\d{4})-(\d{2})/.exec(String(dateStr).trim());
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]) };
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function AdminBulkDeleteModal({
  open,
  initialTarget,
  reports,
  activities,
  findings,
  onClose,
  onDeleted,
}: AdminBulkDeleteModalProps) {
  const [target, setTarget] = useState<BulkDeleteTarget>(initialTarget);
  const [mode, setMode] = useState<BulkDeleteMode>('selected');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [year, setYear] = useState<string>('');
  const [month, setMonth] = useState<string>('');
  const [confirmAll, setConfirmAll] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTarget(initialTarget);
    setMode('selected');
    setSearch('');
    setSelectedIds(new Set());
    setYear('');
    setMonth('');
    setConfirmAll(false);
    setError('');
  }, [open, initialTarget]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  const completedReports = useMemo(
    () => reports.filter((r) => r.tahap === 'Selesai'),
    [reports]
  );

  const items = useMemo(() => {
    if (target === 'reports') {
      return completedReports.map((r) => ({
        id: r.id,
        title: r.judul,
        meta: `${r.ticketNumber} / Kel. ${r.kelurahan}`,
        dateStr: r.tanggalKejadian || r.createdAt,
      }));
    }
    if (target === 'activities') {
      return activities.map((a) => ({
        id: a.id,
        title: a.judul,
        meta: `${a.namaAnggota} / ${a.unitTugas}`,
        dateStr: a.tanggal || a.createdAt,
      }));
    }
    return findings.map((f) => ({
      id: f.id,
      title: f.judul,
      meta: `${f.reportedByName} / Kel. ${f.kelurahan}`,
      dateStr: f.createdAt,
    }));
  }, [target, completedReports, activities, findings]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const item of items) {
      const ym = extractYearMonth(item.dateStr);
      if (ym) years.add(ym.year);
    }
    years.add(new Date().getFullYear());
    return Array.from(years).sort((a, b) => b - a);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) => it.title.toLowerCase().includes(q) || it.meta.toLowerCase().includes(q)
    );
  }, [items, search]);

  const periodMatchCount = useMemo(() => {
    if (!year && !month) return 0;
    const yNum = year ? Number(year) : null;
    const mNum = month ? Number(month) : null;
    return items.filter((it) => {
      const ym = extractYearMonth(it.dateStr);
      if (!ym) return false;
      if (yNum !== null && ym.year !== yNum) return false;
      if (mNum !== null && ym.month !== mNum) return false;
      return true;
    }).length;
  }, [items, year, month]);

  const targetCount =
    mode === 'all' ? items.length : mode === 'period' ? periodMatchCount : selectedIds.size;

  const canSubmit =
    !submitting &&
    targetCount > 0 &&
    (mode !== 'all' || confirmAll) &&
    (mode !== 'period' || Boolean(year || month));

  if (!open) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const allVisibleSelected =
      filteredItems.length > 0 && filteredItems.every((it) => selectedIds.has(it.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const it of filteredItems) next.delete(it.id);
      } else {
        for (const it of filteredItems) next.add(it.id);
      }
      return next;
    });
  };

  const switchTarget = (nextTarget: BulkDeleteTarget) => {
    setTarget(nextTarget);
    setSelectedIds(new Set());
    setConfirmAll(false);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const payload: Record<string, unknown> = { target, mode };
      if (mode === 'selected') payload.ids = Array.from(selectedIds);
      if (mode === 'period') {
        if (year) payload.year = Number(year);
        if (month) payload.month = Number(month);
      }
      const res = await apiFetch<{ ok: boolean; deletedCount: number; deletedIds: string[] }>(
        '/api/admin/reports/bulk-delete',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onDeleted(
        target,
        res.deletedIds || [],
        `Berhasil menghapus ${res.deletedCount} ${TARGET_LABELS[target].toLowerCase()}.`
      );
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Gagal menghapus laporan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Hapus Massal Laporan"
        onClick={() => {
          if (!submitting) onClose();
        }}
      >
        <form
          onSubmit={handleSubmit}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-5 py-4">
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold tracking-wide text-red-700 uppercase">
                Kelola &amp; Bersihkan Data
              </p>
              <h3 className="font-display text-lg font-extrabold text-ink-950">
                Hapus Laporan ({TARGET_LABELS[target]})
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Tutup dialog hapus massal"
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-ink-950"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-bold text-slate-700">Jenis Laporan</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(['reports', 'activities', 'findings'] as BulkDeleteTarget[]).map((t) => {
                  const count =
                    t === 'reports'
                      ? completedReports.length
                      : t === 'activities'
                        ? activities.length
                        : findings.length;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => switchTarget(t)}
                      className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left font-bold transition-colors ${
                        target === t
                          ? 'border-red-500 bg-red-50 text-red-800'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{TARGET_LABELS[t]}</span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
              {target === 'reports' && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                  Hanya laporan warga berstatus <strong>Selesai</strong> yang dapat dihapus. Laporan
                  baru maupun yang sedang diproses tetap aman dan tidak ditampilkan di daftar ini.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="font-bold text-slate-700">Metode Penghapusan</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { id: 'selected', label: 'Pilih Tertentu' },
                  { id: 'period', label: 'Bulan / Tahun' },
                  { id: 'all', label: 'Hapus Semua' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setMode(opt.id as BulkDeleteMode);
                      setConfirmAll(false);
                      setError('');
                    }}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 font-bold transition-colors ${
                      mode === opt.id
                        ? 'border-ink-950 bg-ink-950 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'selected' && (
              <div className="space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari judul, nomor tiket, atau nama..."
                      aria-label="Cari laporan untuk dihapus"
                      className="field rounded-xl border-slate-200 bg-slate-50 py-2.5 pr-3 pl-10 text-base sm:text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    className="min-h-[40px] shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {filteredItems.length > 0 && filteredItems.every((it) => selectedIds.has(it.id))
                      ? 'Batal Pilih Semua'
                      : `Pilih Semua (${filteredItems.length})`}
                  </button>
                </div>

                <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {filteredItems.length === 0 ? (
                    <p className="p-4 text-center text-slate-500">
                      {target === 'reports'
                        ? 'Tidak ada laporan warga berstatus Selesai yang dapat dihapus.'
                        : 'Tidak ada laporan yang cocok untuk dipilih.'}
                    </p>
                  ) : (
                    filteredItems.map((it) => {
                      const checked = selectedIds.has(it.id);
                      return (
                        <label
                          key={it.id}
                          className={`flex cursor-pointer items-center gap-3 px-3.5 py-2.5 transition-colors ${
                            checked ? 'bg-red-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId(it.id)}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-red-700"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-bold text-ink-950">{it.title}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {it.meta} · {formatDateIndo(it.dateStr, false)}
                            </p>
                          </div>
                          {checked && (
                            <Check className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {mode === 'period' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="font-bold text-slate-700">Tahun</span>
                    <select
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="field rounded-xl border-slate-300 bg-white py-2.5 text-base sm:text-xs"
                    >
                      <option value="">Semua Tahun</option>
                      {availableYears.map((y) => (
                        <option key={y} value={String(y)}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="font-bold text-slate-700">Bulan</span>
                    <select
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                      className="field rounded-xl border-slate-300 bg-white py-2.5 text-base sm:text-xs"
                    >
                      <option value="">Semua Bulan</option>
                      {MONTH_NAMES.map((name, idx) => (
                        <option key={name} value={String(idx + 1)}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="text-[11.5px] font-semibold text-slate-700">
                  {year || month
                    ? `Ditemukan ${periodMatchCount} ${TARGET_LABELS[target].toLowerCase()} pada periode yang dipilih.`
                    : 'Pilih minimal tahun atau bulan untuk melihat jumlah laporan yang akan dihapus.'}
                </p>
              </div>
            )}

            {mode === 'all' && (
              <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <p className="leading-relaxed">
                    Seluruh <strong>{items.length}</strong> {TARGET_LABELS[target].toLowerCase()} dalam
                    cakupan wilayah akun Anda akan dihapus permanen dan tidak dapat dipulihkan.
                  </p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 font-bold">
                  <input
                    type="checkbox"
                    checked={confirmAll}
                    onChange={(e) => setConfirmAll(e.target.checked)}
                    className="h-4 w-4 cursor-pointer accent-red-700"
                  />
                  Saya yakin ingin menghapus semua {TARGET_LABELS[target].toLowerCase()} ini.
                </label>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 p-3 font-semibold text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-50/70 px-5 py-3.5">
            <span className="text-xs font-semibold text-slate-600">
              Akan dihapus: <strong className="text-red-700 tabular-nums">{targetCount}</strong> item
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[44px] cursor-pointer rounded-xl bg-slate-200 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Menghapus...' : `Hapus (${targetCount})`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
