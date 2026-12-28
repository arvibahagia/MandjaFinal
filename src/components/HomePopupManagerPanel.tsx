import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, formatDateIndo } from '../lib/api';
import type { HomePopupAnnouncement, HomePopupFrequency, HomePopupTheme } from '../types';
import { HomePopupModal } from './HomePopupModal';
import { ModalPortal } from './ModalPortal';
import { useConfirm } from './ConfirmProvider';

const THEME_OPTIONS: Array<{
  value: HomePopupTheme;
  label: string;
  swatch: string;
}> = [
  { value: 'emerald', label: 'Hijau Resmi', swatch: 'bg-emerald-700' },
  { value: 'amber', label: 'Kuning Info', swatch: 'bg-amber-500' },
  { value: 'rose', label: 'Merah Penting', swatch: 'bg-red-700' },
  { value: 'slate', label: 'Gelap Modern', swatch: 'bg-ink-950' },
];

const FREQUENCY_OPTIONS: Array<{ value: HomePopupFrequency; label: string; desc: string }> = [
  {
    value: 'once_session',
    label: 'Sekali per kunjungan',
    desc: 'Muncul saat pertama kali buka beranda di sesi browser.',
  },
  {
    value: 'once_day',
    label: 'Sekali per hari',
    desc: 'Muncul maksimal satu kali setiap hari.',
  },
  {
    value: 'always',
    label: 'Setiap buka beranda',
    desc: 'Selalu tampil setiap kali pengunjung membuka beranda.',
  },
];

const QUICK_LINKS = [
  { label: 'Lapor Kejadian', url: '/lapor' },
  { label: 'Cek Status', url: '/cek-status' },
  { label: 'Peta Bencana', url: '/peta-rawan-bencana' },
  { label: 'Informasi Publik', url: '/informasi-publik' },
];

async function compressPopupImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => {
        const maxWidth = 1080;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getTodayWib(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

interface HomePopupManagerPanelProps {
  onCountChange?: (count: number) => void;
}

export function HomePopupManagerPanel({ onCountChange }: HomePopupManagerPanelProps) {
  const [popups, setPopups] = useState<HomePopupAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const confirmAction = useConfirm();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewList, setPreviewList] = useState<HomePopupAnnouncement[] | null>(null);

  const [badge, setBadge] = useState('Pengumuman');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [buttonLabel, setButtonLabel] = useState('');
  const [buttonUrl, setButtonUrl] = useState('');
  const [theme, setTheme] = useState<HomePopupTheme>('emerald');
  const [frequency, setFrequency] = useState<HomePopupFrequency>('once_session');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [active, setActive] = useState(true);

  const loadPopups = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ popups: HomePopupAnnouncement[] }>('/api/home-popups', {
        cache: 'no-store',
      });
      const list = Array.isArray(res.popups) ? res.popups : [];
      setPopups(list);
      onCountChange?.(list.length);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPopups();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setBadge('Pengumuman');
    setTitle('');
    setContent('');
    setImageUrl('');
    setButtonLabel('');
    setButtonUrl('');
    setTheme('emerald');
    setFrequency('once_session');
    setStartDate('');
    setEndDate('');
    setActive(true);
    setFormModalOpen(false);
  };

  const handleEdit = (item: HomePopupAnnouncement) => {
    setNotice('');
    setError('');
    setEditingId(item.id);
    setBadge(item.badge || 'Pengumuman');
    setTitle(item.title);
    setContent(item.content);
    setImageUrl(item.imageUrl || '');
    setButtonLabel(item.buttonLabel || '');
    setButtonUrl(item.buttonUrl || '');
    setTheme(item.theme || 'emerald');
    setFrequency(item.frequency || 'once_session');
    setStartDate(item.startDate || '');
    setEndDate(item.endDate || '');
    setActive(item.active);
    setFormModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('File yang dipilih harus berupa gambar (JPG, PNG, WebP).');
      return;
    }
    try {
      const compressed = await compressPopupImage(file);
      setImageUrl(compressed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    const trimmedBtnUrl = buttonUrl.trim();
    if (
      trimmedBtnUrl &&
      !((trimmedBtnUrl.startsWith('/') && !trimmedBtnUrl.startsWith('//')) || /^https?:\/\//i.test(trimmedBtnUrl))
    ) {
      setError('Tautan tombol harus berupa rute internal (/...) atau URL https:// yang valid.');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setError('Tanggal mulai tayang tidak boleh lebih lambat dari tanggal selesai tayang.');
      return;
    }
    const confirmed = await confirmAction({
      title: editingId ? 'Konfirmasi Edit Pop-up' : 'Konfirmasi Publikasi Pop-up',
      message: editingId
        ? 'Apakah Anda yakin perubahan pop-up beranda ini sudah benar?'
        : 'Apakah Anda yakin ingin mempublikasikan pop-up beranda ini?',
      confirmLabel: editingId ? 'Ya, Sudah Benar' : 'Ya, Publikasikan',
      variant: 'primary',
    });
    if (!confirmed) return;

    setSaving(true);
    try {
      const payload = {
        badge: badge.trim() || 'Pengumuman',
        title: title.trim(),
        content: content.trim(),
        imageUrl: imageUrl.trim(),
        buttonLabel: buttonLabel.trim(),
        buttonUrl: trimmedBtnUrl,
        theme,
        frequency,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        active,
      };
      if (editingId) {
        const res = await apiFetch<{ popup: HomePopupAnnouncement }>(
          `/api/home-popups/${encodeURIComponent(editingId)}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        setPopups((prev) => {
          const next = prev.map((p) => (p.id === editingId ? res.popup : p));
          onCountChange?.(next.length);
          return next;
        });
        setNotice('Pop-up beranda berhasil diperbarui.');
      } else {
        const res = await apiFetch<{ popup: HomePopupAnnouncement }>('/api/home-popups', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setPopups((prev) => {
          const next = [res.popup, ...prev.filter((p) => p.id !== res.popup.id)];
          onCountChange?.(next.length);
          return next;
        });
        setNotice('Pop-up beranda berhasil dibuat dan siap tampil di halaman utama.');
      }
      resetForm();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: HomePopupAnnouncement) => {
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ popup: HomePopupAnnouncement }>(
        `/api/home-popups/${encodeURIComponent(item.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify({ active: !item.active }),
        }
      );
      setPopups((prev) => prev.map((p) => (p.id === item.id ? res.popup : p)));
      setNotice(
        res.popup.active
          ? `Pop-up "${item.title}" diaktifkan.`
          : `Pop-up "${item.title}" dinonaktifkan.`
      );
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/home-popups/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setPopups((prev) => {
        const next = prev.filter((p) => p.id !== id);
        onCountChange?.(next.length);
        return next;
      });
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      setNotice('Pop-up beranda berhasil dihapus.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const buildDraftPreview = (): HomePopupAnnouncement => ({
    id: editingId || 'preview-draft',
    badge: badge.trim() || 'Pengumuman',
    title: title.trim() || 'Contoh Judul Pop-up Beranda',
    content:
      content.trim() ||
      'Tuliskan isi pengumuman, agenda, atau imbauan yang akan muncul saat pengunjung pertama kali membuka halaman beranda.',
    imageUrl: imageUrl.trim() || undefined,
    buttonLabel: buttonLabel.trim() || undefined,
    buttonUrl: buttonUrl.trim() || undefined,
    theme,
    active,
    frequency,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    createdById: 'preview',
    createdByName: 'Super Admin',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const todayWib = getTodayWib();
  const getStatusMeta = (item: HomePopupAnnouncement) => {
    if (!item.active) {
      return { label: 'Nonaktif', cls: 'bg-slate-200 text-slate-700' };
    }
    if (item.startDate && todayWib < item.startDate) {
      return { label: 'Terjadwal', cls: 'bg-sky-100 text-sky-900 border border-sky-200' };
    }
    if (item.endDate && todayWib > item.endDate) {
      return { label: 'Berakhir', cls: 'bg-amber-100 text-amber-900 border border-amber-200' };
    }
    return { label: 'Tayang Aktif', cls: 'bg-emerald-100 text-emerald-900 border border-emerald-200' };
  };

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Form Create / Edit Modal */}
        {formModalOpen && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/75 p-3 backdrop-blur-sm sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-label={editingId ? 'Edit Pop-up Beranda' : 'Buat Pop-up Beranda'}
              onClick={resetForm}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:max-w-xl sm:rounded-3xl"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 bg-ink-950 px-4 py-3 text-white sm:px-5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-mint-300">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display truncate text-xs font-extrabold sm:text-sm">
                        {editingId ? 'Edit Pop-up Beranda' : 'Buat Pop-up Beranda'}
                      </h2>
                      <p className="truncate text-[10px] text-slate-300">
                        Tampil otomatis saat pengunjung membuka beranda.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetForm}
                    aria-label="Tutup modal pop-up beranda"
                    className="flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form
                  onSubmit={handleSubmit}
                  className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5"
                >

          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Label / Badge</label>
              <input
                type="text"
                maxLength={40}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="Pengumuman"
                className="field"
              />
            </div>
            <div>
              <label className="field-label">Frekuensi Tampil</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as HomePopupFrequency)}
                className="field"
              >
                {FREQUENCY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Judul Pop-up *</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pelayanan Posko Siaga Libur Nasional"
              className="field"
            />
          </div>

          <div>
            <label className="field-label">Isi Pesan / Pengumuman *</label>
            <textarea
              rows={4}
              required
              minLength={5}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tuliskan informasi singkat dan jelas agar rapi saat tampil di mobile maupun desktop..."
              className="field"
            />
          </div>

          <div>
            <label className="field-label">Tema Warna</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTheme(opt.value)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-all ${
                    theme === opt.value
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span className={`h-3.5 w-3.5 shrink-0 rounded-full ${opt.swatch}`} />
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label">Poster / Gambar Banner (Opsional)</label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <ImagePlus className="h-4 w-4 text-emerald-700" />
                Unggah Gambar
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <X className="h-3.5 w-3.5" />
                  Hapus Gambar
                </button>
              )}
            </div>
            {imageUrl && (
              <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200">
                <img
                  src={imageUrl}
                  alt="Preview banner"
                  className="aspect-[16/9] w-full object-cover"
                />
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <Link2 className="h-3.5 w-3.5 text-emerald-700" />
              Tombol Aksi (Opsional)
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                maxLength={48}
                value={buttonLabel}
                onChange={(e) => setButtonLabel(e.target.value)}
                placeholder="Label: Lihat Detail"
                className="field bg-white"
              />
              <input
                type="text"
                value={buttonUrl}
                onChange={(e) => setButtonUrl(e.target.value)}
                placeholder="/lapor atau https://..."
                className="field bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_LINKS.map((ql) => (
                <button
                  key={ql.url}
                  type="button"
                  onClick={() => {
                    setButtonLabel(ql.label);
                    setButtonUrl(ql.url);
                  }}
                  className="cursor-pointer rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-emerald-300 hover:text-emerald-800"
                >
                  + {ql.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Mulai Tayang (Opsional)</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="field"
              />
            </div>
            <div>
              <label className="field-label">Selesai Tayang (Opsional)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="field"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-700"
            />
            <span>Aktifkan &amp; tampilkan di halaman Home</span>
          </label>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPreviewList([buildDraftPreview()])}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
            >
              <Eye className="h-4 w-4" />
              Pratinjau
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-[1.4] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-emerald-800 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-900/20 transition-colors hover:bg-emerald-900 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Publikasikan Pop-up'}
            </button>
          </div>
                </form>
              </div>
            </div>
          </ModalPortal>
        )}

        {/* List Pop-ups */}
        <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6 lg:col-span-12">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-ink-950">
                Daftar Pop-up Beranda ({popups.length})
              </h3>
              <p className="text-xs text-slate-500">
                Jika lebih dari satu pop-up aktif, pengunjung dapat menggeser antar pengumuman.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormModalOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat Pop-up
              </button>
            {popups.some((p) => p.active) && (
              <button
                type="button"
                onClick={() => setPreviewList(popups.filter((p) => p.active))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-emerald-300 hover:text-emerald-900"
              >
                <Eye className="h-3.5 w-3.5" />
                Uji Pop-up Aktif
              </button>
            )}
            </div>
          </div>

          {loading ? (
            <p className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500">
              Memuat daftar pop-up beranda...
            </p>
          ) : popups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 py-14 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Megaphone className="h-6 w-6" />
              </span>
              <p className="text-sm font-bold text-slate-800">Belum ada pop-up beranda</p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Tambahkan pengumuman di formulir sebelah kiri untuk ditampilkan saat warga pertama
                kali membuka halaman Home.
              </p>
            </div>
          ) : (
            <div className="max-h-[680px] space-y-3 overflow-y-auto pr-1">
              {popups.map((item) => {
                const status = getStatusMeta(item);
                const freqLabel =
                  FREQUENCY_OPTIONS.find((f) => f.value === item.frequency)?.label ||
                  'Sekali per kunjungan';
                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border p-3.5 transition-colors sm:p-4 ${
                      item.active
                        ? 'border-emerald-200 bg-emerald-50/35'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row">
                      {item.imageUrl && (
                        <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-20 sm:w-32">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${status.cls}`}
                          >
                            {status.label}
                          </span>
                          <span className="rounded-full bg-ink-950 px-2 py-0.5 text-[10px] font-bold text-mint-300">
                            {item.badge}
                          </span>
                          <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {freqLabel}
                          </span>
                        </div>

                        <h4 className="font-display text-sm font-extrabold leading-snug text-ink-950">
                          {item.title}
                        </h4>
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {item.content}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                          <span className="font-mono text-[10px] text-slate-400">
                            Diperbarui {formatDateIndo(item.updatedAt || item.createdAt, true)}
                            {item.startDate || item.endDate
                              ? ` · Jadwal ${item.startDate || '…'} s.d. ${item.endDate || '…'}`
                              : ''}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewList([item])}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3 w-3" />
                              Lihat
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(item)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {item.active ? (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  Nonaktifkan
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3 text-emerald-700" />
                                  Aktifkan
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEdit(item)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            {confirmDeleteId === item.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(item.id)}
                                  className="cursor-pointer rounded-lg bg-red-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600"
                                >
                                  Batal
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Hapus
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {previewList && previewList.length > 0 && (
        <HomePopupModal
          previewPopups={previewList}
          onClosePreview={() => setPreviewList(null)}
        />
      )}
    </>
  );
}
