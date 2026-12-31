import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';

export interface HazardZoneItem {
  id: string;
  name: string;
  kelurahan: 'Jatihandap' | 'Pasir Impun' | 'Sindangjaya' | 'Karangpamulang';
  hazardType: 'Tanah Longsor' | 'Banjir / Genangan' | 'Angin Kencang' | 'Kebakaran';
  riskLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  lat: number;
  lng: number;
  radiusMeters: number;
  elevationNote: string;
  mitigation: string;
}

const KELURAHAN_OPTIONS: HazardZoneItem['kelurahan'][] = [
  'Jatihandap',
  'Pasir Impun',
  'Sindangjaya',
  'Karangpamulang',
];

const HAZARD_TYPE_OPTIONS: HazardZoneItem['hazardType'][] = [
  'Tanah Longsor',
  'Banjir / Genangan',
  'Angin Kencang',
  'Kebakaran',
];

const RISK_LEVEL_OPTIONS: HazardZoneItem['riskLevel'][] = ['Tinggi', 'Sedang', 'Rendah'];

const EMPTY_FORM: Omit<HazardZoneItem, 'id'> = {
  name: '',
  kelurahan: 'Jatihandap',
  hazardType: 'Tanah Longsor',
  riskLevel: 'Sedang',
  lat: -6.895217,
  lng: 107.677077,
  radiusMeters: 300,
  elevationNote: '',
  mitigation: '',
};

const RISK_BADGE_CLASS: Record<HazardZoneItem['riskLevel'], string> = {
  Tinggi: 'bg-red-100 text-red-900 border-red-200',
  Sedang: 'bg-amber-100 text-amber-900 border-amber-200',
  Rendah: 'bg-emerald-100 text-emerald-900 border-emerald-200',
};

export const AdminHazardZonesPanel: React.FC<{ isSuperAdmin?: boolean }> = ({
  isSuperAdmin = true,
}) => {
  const confirm = useConfirm();
  const [zones, setZones] = useState<HazardZoneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filterKel, setFilterKel] = useState<string>('Semua');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Omit<HazardZoneItem, 'id'>>(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadZones = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ zones?: HazardZoneItem[] }>('/api/admin/hazard-zones');
      setZones(Array.isArray(data.zones) ? data.zones : []);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar zona rawan bencana.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      void loadZones();
    } else {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  if (!isSuperAdmin) return null;

  const filteredZones =
    filterKel === 'Semua' ? zones : zones.filter((z) => z.kelurahan === filterKel);

  const openCreateForm = () => {
    setFeedback(null);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (zone: HazardZoneItem) => {
    setFeedback(null);
    setEditingId(zone.id);
    setForm({
      name: zone.name,
      kelurahan: zone.kelurahan,
      hazardType: zone.hazardType,
      riskLevel: zone.riskLevel,
      lat: zone.lat,
      lng: zone.lng,
      radiusMeters: zone.radiusMeters,
      elevationNote: zone.elevationNote,
      mitigation: zone.mitigation,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFeedback({ type: 'err', text: 'Nama zona wajib diisi.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      if (editingId) {
        const data = await apiFetch<{ zones?: HazardZoneItem[] }>(
          `/api/admin/hazard-zones/${encodeURIComponent(editingId)}`,
          {
            method: 'PUT',
            body: JSON.stringify(form),
          }
        );
        if (Array.isArray(data.zones)) setZones(data.zones);
        setFeedback({ type: 'ok', text: 'Zona rawan bencana berhasil diperbarui.' });
      } else {
        const data = await apiFetch<{ zones?: HazardZoneItem[] }>('/api/admin/hazard-zones', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        if (Array.isArray(data.zones)) setZones(data.zones);
        setFeedback({ type: 'ok', text: 'Zona rawan bencana baru berhasil ditambahkan.' });
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan zona rawan bencana.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (zone: HazardZoneItem) => {
    const ok = await confirm({
      title: 'Hapus Zona Rawan Bencana?',
      message: `Zona "${zone.name}" (${zone.kelurahan}) akan dihapus dari Peta Rawan Bencana.`,
      confirmLabel: 'Hapus Zona',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{ zones?: HazardZoneItem[] }>(
        `/api/admin/hazard-zones/${encodeURIComponent(zone.id)}`,
        { method: 'DELETE' }
      );
      if (Array.isArray(data.zones)) setZones(data.zones);
      setFeedback({ type: 'ok', text: `Zona "${zone.name}" berhasil dihapus.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus zona.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset ke 12 Zona Default?',
      message:
        'Semua perubahan manual zona rawan bencana akan diganti dengan 12 zona standar Kecamatan Mandalajati.',
      confirmLabel: 'Reset Default',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{ zones?: HazardZoneItem[]; message?: string }>(
        '/api/admin/hazard-zones/reset',
        { method: 'POST' }
      );
      if (Array.isArray(data.zones)) setZones(data.zones);
      setFeedback({
        type: 'ok',
        text: data.message || '12 zona rawan bencana default berhasil dipulihkan.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mereset zona.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
            <AlertTriangle className="h-4.5 w-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Zona Rawan Bencana (Peta Publik)
            </h3>
            <p className="text-xs text-slate-500">
              Tambah, edit, atau hapus titik zona rawan bencana yang tampil di halaman Peta Rawan Bencana.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset 12 Default
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={openCreateForm}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Zona
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-slate-900">
              {editingId ? 'Edit Zona Rawan Bencana' : 'Tambah Zona Rawan Bencana Baru'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Tutup formulir zona"
              className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-bold text-slate-700 sm:col-span-2">
              Nama Zona / Lokasi
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Contoh: Koridor Tebingan Jl. Jatihandap Utara"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Kelurahan
              <select
                value={form.kelurahan}
                onChange={(e) =>
                  setForm((p) => ({ ...p, kelurahan: e.target.value as HazardZoneItem['kelurahan'] }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {KELURAHAN_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Jenis Bahaya
              <select
                value={form.hazardType}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    hazardType: e.target.value as HazardZoneItem['hazardType'],
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {HAZARD_TYPE_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Tingkat Risiko
              <select
                value={form.riskLevel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, riskLevel: e.target.value as HazardZoneItem['riskLevel'] }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                {RISK_LEVEL_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Radius (meter)
              <input
                type="number"
                min={50}
                max={5000}
                step={10}
                value={form.radiusMeters}
                onChange={(e) =>
                  setForm((p) => ({ ...p, radiusMeters: Number(e.target.value) || 300 }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Latitude
              <input
                type="number"
                step="any"
                required
                value={form.lat}
                onChange={(e) => setForm((p) => ({ ...p, lat: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
            </label>

            <label className="block text-[11px] font-bold text-slate-700">
              Longitude
              <input
                type="number"
                step="any"
                required
                value={form.lng}
                onChange={(e) => setForm((p) => ({ ...p, lng: Number(e.target.value) }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900"
              />
            </label>

            <label className="block text-[11px] font-bold text-slate-700 sm:col-span-2">
              Catatan Elevasi / Kondisi Wilayah
              <input
                type="text"
                value={form.elevationNote}
                onChange={(e) => setForm((p) => ({ ...p, elevationNote: e.target.value }))}
                placeholder="Contoh: Kontur lereng curam penyangga KBU"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </label>

            <label className="block text-[11px] font-bold text-slate-700 sm:col-span-2">
              Langkah Mitigasi / Imbauan Warga
              <textarea
                rows={2}
                value={form.mitigation}
                onChange={(e) => setForm((p) => ({ ...p, mitigation: e.target.value }))}
                placeholder="Contoh: Pantau retakan tebing saat hujan deras >2 jam."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {editingId ? 'Simpan Perubahan' : 'Simpan Zona Baru'}
            </button>
          </div>
        </form>
      )}

      {/* Filter kelurahan */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {['Semua', ...KELURAHAN_OPTIONS].map((kel) => (
          <button
            key={kel}
            type="button"
            onClick={() => setFilterKel(kel)}
            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              filterKel === kel
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {kel} ({kel === 'Semua' ? zones.length : zones.filter((z) => z.kelurahan === kel).length})
          </button>
        ))}
      </div>

      {/* Daftar zona */}
      <div className="mt-3 space-y-2">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data zona rawan bencana...
          </div>
        ) : filteredZones.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            Belum ada zona rawan bencana pada filter ini. Klik <strong>Tambah Zona</strong> atau{' '}
            <strong>Reset 12 Default</strong>.
          </div>
        ) : (
          filteredZones.map((zone) => (
            <div
              key={zone.id}
              className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
                      RISK_BADGE_CLASS[zone.riskLevel]
                    }`}
                  >
                    {zone.riskLevel}
                  </span>
                  <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                    {zone.hazardType}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">{zone.kelurahan}</span>
                </div>
                <p className="text-xs font-bold text-slate-900">{zone.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 font-mono">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {zone.lat}, {zone.lng}
                  </span>
                  <span>· Radius {zone.radiusMeters} m</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => openEditForm(zone)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete(zone)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
};
