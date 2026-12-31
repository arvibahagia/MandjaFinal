import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  ScanFace,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type { FaceVerificationSettings } from '../types';
import {
  DEFAULT_ARCFACE_ONNX_URL,
  DEFAULT_FACE_SETTINGS,
  DEFAULT_MINIFASNET_ONNX_URL,
} from '../lib/faceVerification';
import { apiFetch } from '../lib/api';

type AttendanceMethodMode = 'both' | 'face_only' | 'manual_only';

interface AdminFaceSettingsPanelProps {
  isSuperAdmin?: boolean;
  externalSettings?: FaceVerificationSettings;
  onUpdated?: (settings: FaceVerificationSettings) => void;
}

function getAttendanceMode(s: FaceVerificationSettings): AttendanceMethodMode {
  const faceOn = s.allowFaceAttendance !== false;
  const manualOn = Boolean(s.allowManualFallback);
  if (faceOn && manualOn) return 'both';
  if (faceOn) return 'face_only';
  return 'manual_only';
}

export const AdminFaceSettingsPanel: React.FC<AdminFaceSettingsPanelProps> = ({
  isSuperAdmin = true,
  externalSettings,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<FaceVerificationSettings>(DEFAULT_FACE_SETTINGS);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiFetch<{ settings?: FaceVerificationSettings }>(
          '/api/attendance/face-settings'
        );
        if (active && data.settings) {
          setSettings({
            ...DEFAULT_FACE_SETTINGS,
            ...data.settings,
            allowFaceAttendance: data.settings.allowFaceAttendance !== false,
          });
        }
      } catch (err) {
        if (active) {
          setFeedback({
            type: 'err',
            text:
              err instanceof Error
                ? `Gagal memuat pengaturan biometrik dari server (${err.message}). Menampilkan nilai standar sementara.`
                : 'Gagal memuat pengaturan biometrik dari server. Menampilkan nilai standar sementara.',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (externalSettings && !saving) {
      setSettings({
        ...DEFAULT_FACE_SETTINGS,
        ...externalSettings,
        allowFaceAttendance: externalSettings.allowFaceAttendance !== false,
      });
    }
  }, [externalSettings, saving]);

  const activeMode = getAttendanceMode(settings);
  const faceEnabled = settings.allowFaceAttendance !== false;
  const manualEnabled = Boolean(settings.allowManualFallback);

  const applyMode = (mode: AttendanceMethodMode) => {
    if (!isSuperAdmin) return;
    setFeedback(null);
    setSettings((prev) => ({
      ...prev,
      allowFaceAttendance: mode === 'both' || mode === 'face_only',
      allowManualFallback: mode === 'both' || mode === 'manual_only',
    }));
  };

  const toggleFace = () => {
    if (!isSuperAdmin) return;
    setFeedback(null);
    setSettings((prev) => {
      const nextFace = !(prev.allowFaceAttendance !== false);
      // Jika keduanya jadi nonaktif, otomatis aktifkan Manual agar anggota tetap bisa absen
      const nextManual = !nextFace && !prev.allowManualFallback ? true : prev.allowManualFallback;
      return {
        ...prev,
        allowFaceAttendance: nextFace,
        allowManualFallback: nextManual,
      };
    });
  };

  const toggleManual = () => {
    if (!isSuperAdmin) return;
    setFeedback(null);
    setSettings((prev) => {
      const nextManual = !prev.allowManualFallback;
      // Jika keduanya jadi nonaktif, otomatis aktifkan Wajah agar anggota tetap bisa absen
      const nextFace = !nextManual && prev.allowFaceAttendance === false ? true : prev.allowFaceAttendance !== false;
      return {
        ...prev,
        allowFaceAttendance: nextFace,
        allowManualFallback: nextManual,
      };
    });
  };

  const handleSave = async () => {
    if (!isSuperAdmin) return;
    setSaving(true);
    setFeedback(null);
    try {
      const data = await apiFetch<{
        message?: string;
        settings?: FaceVerificationSettings;
      }>('/api/attendance/face-settings', {
        method: 'PUT',
        body: JSON.stringify({
          minSimilarity: settings.minSimilarity,
          minLiveness: settings.minLiveness,
          minAntispoof: settings.minAntispoof,
          allowFaceAttendance: faceEnabled,
          allowManualFallback: manualEnabled,
          requireActiveLiveness: settings.requireActiveLiveness !== false,
          challengeCount: settings.challengeCount === 2 ? 2 : 1,
          strictAntiSpoof: Boolean(settings.strictAntiSpoof),
          preferredEngine: settings.preferredEngine || 'auto',
          arcfaceOnnxUrl: settings.arcfaceOnnxUrl ?? '',
          minifasnetOnnxUrl: settings.minifasnetOnnxUrl ?? '',
          minAttendanceRadiusMeters: settings.minAttendanceRadiusMeters ?? 0,
          maxAttendanceRadiusMeters: settings.maxAttendanceRadiusMeters ?? 100,
        }),
      });
      if (data.settings) {
        const normalized: FaceVerificationSettings = {
          ...DEFAULT_FACE_SETTINGS,
          ...data.settings,
          allowFaceAttendance: data.settings.allowFaceAttendance !== false,
        };
        setSettings(normalized);
        onUpdated?.(normalized);
      }
      setFeedback({
        type: 'ok',
        text: data.message || 'Pengaturan metode absensi & verifikasi wajah berhasil disimpan.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: (err as Error).message || 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const simPct = Math.round(settings.minSimilarity * 100);
  const livePct = Math.round(settings.minLiveness * 100);
  const antiPct = Math.round(settings.minAntispoof * 100);

  const modeBadgeLabel =
    activeMode === 'both'
      ? 'Keduanya Aktif (Wajah & Manual)'
      : activeMode === 'face_only'
        ? 'Wajib Wajah Saja'
        : 'Wajib Manual Saja';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <ScanFace className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Kontrol Metode Absensi &amp; Verifikasi Wajah
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10.5px] font-extrabold ${
                  activeMode === 'face_only'
                    ? 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-200'
                    : activeMode === 'manual_only'
                      ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-200'
                      : 'bg-sky-100 text-sky-900 ring-1 ring-sky-200'
                }`}
              >
                {modeBadgeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {isSuperAdmin
                ? 'Atur apakah anggota wajib absen pakai Wajah saja, Manual saja, atau boleh menggunakan keduanya, serta sesuaikan threshold AI.'
                : 'Kebijakan metode absensi diatur oleh Super Admin Kecamatan Mandalajati (tampilan hanya baca).'}
            </p>
          </div>
        </div>
        {settings.updatedBy && (
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
            <SlidersHorizontal className="h-3 w-3 text-slate-400" />
            Diperbarui oleh {settings.updatedBy}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Memuat pengaturan metode absensi...
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* 1. Pemilihan Mode Kebijakan Metode Absensi (3 Opsi Jelas) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-800">
                Mode Metode Absensi Aktif (Datang &amp; Pulang)
              </p>
              {!isSuperAdmin && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500">
                  <Lock className="h-3 w-3" />
                  Khusus Super Admin
                </span>
              )}
            </div>

            <div className="grid gap-2.5 md:grid-cols-3">
              {/* Mode: Wajib Wajah Saja */}
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => applyMode('face_only')}
                className={`rounded-xl border p-3 text-left transition-all ${
                  activeMode === 'face_only'
                    ? 'border-emerald-600 bg-emerald-50/90 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <ScanFace className="h-4 w-4 text-emerald-700" />
                    Wajib Wajah Saja
                  </span>
                  {activeMode === 'face_only' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Absensi manual dinonaktifkan. Seluruh anggota wajib verifikasi wajah saat datang &amp; pulang.
                </p>
              </button>

              {/* Mode: Wajib Manual Saja */}
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => applyMode('manual_only')}
                className={`rounded-xl border p-3 text-left transition-all ${
                  activeMode === 'manual_only'
                    ? 'border-amber-600 bg-amber-50/90 ring-2 ring-amber-500/20'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Camera className="h-4 w-4 text-amber-700" />
                    Wajib Manual Saja
                  </span>
                  {activeMode === 'manual_only' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Verifikasi wajah dinonaktifkan. Anggota absen datang &amp; pulang pakai kamera manual langsung.
                </p>
              </button>

              {/* Mode: Keduanya Aktif */}
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => applyMode('both')}
                className={`rounded-xl border p-3 text-left transition-all ${
                  activeMode === 'both'
                    ? 'border-sky-600 bg-sky-50/90 ring-2 ring-sky-500/20'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70'
                } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Layers className="h-4 w-4 text-sky-700" />
                    Keduanya Aktif
                  </span>
                  {activeMode === 'both' && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-600" />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  Verifikasi wajah sebagai metode utama, dan absensi manual tetap aktif sebagai cadangan.
                </p>
              </button>
            </div>

            {/* 2 Sakelar Individual (Tersinkronisasi otomatis, minimal 1 tetap aktif) */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <ScanFace className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">Fitur Absensi Wajah</p>
                    <p className="text-[11px] text-slate-500">
                      {faceEnabled ? 'Aktif untuk absen datang & pulang' : 'Dinonaktifkan oleh Super Admin'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Aktifkan atau nonaktifkan fitur absensi wajah"
                  aria-checked={faceEnabled}
                  disabled={!isSuperAdmin}
                  onClick={toggleFace}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 sm:before:hidden ${
                    faceEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      faceEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">Fitur Absensi Manual</p>
                    <p className="text-[11px] text-slate-500">
                      {manualEnabled
                        ? 'Aktif (kamera langsung tanpa galeri)'
                        : 'Dinonaktifkan: wajib pakai wajah'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Aktifkan atau nonaktifkan fitur absensi manual"
                  aria-checked={manualEnabled}
                  disabled={!isSuperAdmin}
                  onClick={toggleManual}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 sm:before:hidden ${
                    manualEnabled ? 'bg-amber-600' : 'bg-slate-300'
                  } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      manualEnabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Keamanan Lanjutan AI: Active Liveness, Strict Anti-Spoof, & Engine ONNX */}
            <div className={`space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 ${!faceEnabled ? 'opacity-60' : ''}`}>
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Keamanan Lanjutan AI (Active Liveness &amp; Engine ONNX)
                </p>
                <p className="text-[11px] text-slate-500">
                  Tantangan gerak acak anti-video replay, konsensus 3-frame, dan dukungan ArcFace + MiniFASNet ONNX.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">Active Liveness Acak</p>
                    <p className="text-[10.5px] text-slate-500">
                      Kedip, tengok kiri/kanan, atau senyum acak
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Aktifkan Active Liveness Acak"
                    aria-checked={settings.requireActiveLiveness !== false}
                    disabled={!isSuperAdmin}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        requireActiveLiveness: prev.requireActiveLiveness === false,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      settings.requireActiveLiveness !== false ? 'bg-emerald-600' : 'bg-slate-300'
                    } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        settings.requireActiveLiveness !== false ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">Mode Ketat Anti-Spoof</p>
                    <p className="text-[10.5px] text-slate-500">
                      Ambang anti-foto/layar HP +8% lebih ketat
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Aktifkan Mode Ketat Anti-Spoof"
                    aria-checked={Boolean(settings.strictAntiSpoof)}
                    disabled={!isSuperAdmin}
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        strictAntiSpoof: !prev.strictAntiSpoof,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      settings.strictAntiSpoof ? 'bg-emerald-600' : 'bg-slate-300'
                    } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        settings.strictAntiSpoof ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  Jumlah Tantangan Liveness
                  <select
                    disabled={!isSuperAdmin || settings.requireActiveLiveness === false}
                    value={settings.challengeCount === 2 ? '2' : '1'}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        challengeCount: e.target.value === '2' ? 2 : 1,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"
                  >
                    <option value="1">1 Tantangan (Cepat &amp; Nyaman)</option>
                    <option value="2">2 Tantangan (Keamanan Maksimal)</option>
                  </select>
                </label>

                <label className="block text-[11px] font-bold text-slate-700">
                  Mesin AI Verifikasi
                  <select
                    disabled={!isSuperAdmin}
                    value={settings.preferredEngine || 'auto'}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        preferredEngine: e.target.value as 'auto' | 'human' | 'onnx',
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50"
                  >
                    <option value="auto">Otomatis (ONNX + Fallback Human)</option>
                    <option value="human">Human AI + Liveness Standar</option>
                    <option value="onnx">Prioritas ArcFace / MiniFASNet ONNX</option>
                  </select>
                </label>
              </div>

              {/* URL Model ONNX (Editable & Deletable oleh Super Admin) */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      URL Model ONNX (ArcFace &amp; MiniFASNet)
                    </p>
                    <p className="text-[10.5px] text-slate-500">
                      Edit atau hapus URL model tanpa ubah .env. Klik Simpan untuk menerapkan.
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setFeedback(null);
                        setSettings((prev) => ({
                          ...prev,
                          arcfaceOnnxUrl: DEFAULT_ARCFACE_ONNX_URL,
                          minifasnetOnnxUrl: DEFAULT_MINIFASNET_ONNX_URL,
                        }));
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset Default
                    </button>
                  )}
                </div>

                {/* ArcFace URL */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="face-arcface-onnx-url"
                      className="text-[11px] font-bold text-slate-700"
                    >
                      Model ArcFace (w600k_r50.onnx)
                    </label>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        (settings.arcfaceOnnxUrl || '').trim()
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {(settings.arcfaceOnnxUrl || '').trim() ? 'Aktif' : 'Dikosongkan (Fallback)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="face-arcface-onnx-url"
                      type="url"
                      disabled={!isSuperAdmin}
                      value={settings.arcfaceOnnxUrl ?? ''}
                      onChange={(e) => {
                        setFeedback(null);
                        setSettings((prev) => ({
                          ...prev,
                          arcfaceOnnxUrl: e.target.value,
                        }));
                      }}
                      placeholder="https://huggingface.co/.../w600k_r50.onnx"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800 disabled:opacity-50"
                    />
                    {isSuperAdmin && (
                      <button
                        type="button"
                        disabled={!(settings.arcfaceOnnxUrl || '').trim()}
                        aria-label="Hapus URL model ArcFace ONNX"
                        onClick={() => {
                          setFeedback(null);
                          setSettings((prev) => ({
                            ...prev,
                            arcfaceOnnxUrl: '',
                          }));
                        }}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>

                {/* MiniFASNet URL */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="face-minifasnet-onnx-url"
                      className="text-[11px] font-bold text-slate-700"
                    >
                      Model MiniFASNet (minifasnet_v2.onnx)
                    </label>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        (settings.minifasnetOnnxUrl || '').trim()
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {(settings.minifasnetOnnxUrl || '').trim() ? 'Aktif' : 'Dikosongkan (Fallback)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="face-minifasnet-onnx-url"
                      type="url"
                      disabled={!isSuperAdmin}
                      value={settings.minifasnetOnnxUrl ?? ''}
                      onChange={(e) => {
                        setFeedback(null);
                        setSettings((prev) => ({
                          ...prev,
                          minifasnetOnnxUrl: e.target.value,
                        }));
                      }}
                      placeholder="https://huggingface.co/.../minifasnet_v2.onnx"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-800 disabled:opacity-50"
                    />
                    {isSuperAdmin && (
                      <button
                        type="button"
                        disabled={!(settings.minifasnetOnnxUrl || '').trim()}
                        aria-label="Hapus URL model MiniFASNet ONNX"
                        onClick={() => {
                          setFeedback(null);
                          setSettings((prev) => ({
                            ...prev,
                            minifasnetOnnxUrl: '',
                          }));
                        }}
                        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 1b. Radius Lokasi Absensi (Geofence Minimal & Maksimal) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Radius Lokasi Absensi (Geofence)
                </p>
                <p className="text-[11px] text-slate-500">
                  Atur jarak minimal dan maksimal dari Kantor Kecamatan atau Kantor Kelurahan.
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    setSettings((prev) => ({
                      ...prev,
                      minAttendanceRadiusMeters: 0,
                      maxAttendanceRadiusMeters: 100,
                    }));
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset 0–100 m
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="attendance-min-radius"
                    className="text-xs font-bold text-slate-800"
                  >
                    Radius Minimal (meter)
                  </label>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800 tabular-nums">
                    {settings.minAttendanceRadiusMeters ?? 0} m
                  </span>
                </div>
                <input
                  id="attendance-min-radius"
                  type="number"
                  min={0}
                  max={5000}
                  step={5}
                  disabled={!isSuperAdmin}
                  value={settings.minAttendanceRadiusMeters ?? 0}
                  onChange={(e) => {
                    setFeedback(null);
                    const val = Math.max(0, Math.min(5000, Math.round(Number(e.target.value) || 0)));
                    setSettings((prev) => ({
                      ...prev,
                      minAttendanceRadiusMeters: val,
                    }));
                  }}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-slate-800 disabled:opacity-50"
                />
                <p className="mt-1 text-[10.5px] text-slate-500">
                  Isi 0 agar absensi tepat di dalam kantor tetap diterima (rentang 0–5000 m).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="attendance-max-radius"
                    className="text-xs font-bold text-slate-800"
                  >
                    Radius Maksimal (meter)
                  </label>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-900 tabular-nums">
                    {settings.maxAttendanceRadiusMeters ?? 100} m
                  </span>
                </div>
                <input
                  id="attendance-max-radius"
                  type="number"
                  min={10}
                  max={10000}
                  step={10}
                  disabled={!isSuperAdmin}
                  value={settings.maxAttendanceRadiusMeters ?? 100}
                  onChange={(e) => {
                    setFeedback(null);
                    const val = Math.max(10, Math.min(10000, Math.round(Number(e.target.value) || 10)));
                    setSettings((prev) => ({
                      ...prev,
                      maxAttendanceRadiusMeters: val,
                    }));
                  }}
                  className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-slate-800 disabled:opacity-50"
                />
                <p className="mt-1 text-[10.5px] text-slate-500">
                  Batas jarak terjauh dari kantor (default 100 m, rentang 10–10000 m).
                </p>
              </div>
            </div>
          </div>

          {/* 2. Threshold AI Verifikasi Wajah */}
          <div className={`space-y-2 ${!faceEnabled ? 'opacity-60' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-slate-800">
                Batas Keamanan AI Verifikasi Wajah (Threshold)
              </p>
              {!faceEnabled && (
                <span className="text-[10.5px] font-semibold text-amber-700">
                  Absensi wajah sedang nonaktif (nilai tetap tersimpan)
                </span>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {/* Minimum similarity */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="face-min-similarity"
                    className="text-xs font-bold text-slate-800"
                  >
                    Kemiripan Wajah
                  </label>
                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-xs font-bold text-emerald-900 tabular-nums">
                    {simPct}%
                  </span>
                </div>
                <input
                  id="face-min-similarity"
                  type="range"
                  min={50}
                  max={95}
                  step={1}
                  disabled={!isSuperAdmin}
                  value={simPct}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      minSimilarity: Number(e.target.value) / 100,
                    }))
                  }
                  className="mt-2.5 h-2 w-full cursor-pointer accent-emerald-600 disabled:cursor-not-allowed"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>50%</span>
                  <span>Default 70%</span>
                  <span>95%</span>
                </div>
              </div>

              {/* MIN_LIVENESS */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="face-min-liveness"
                    className="text-xs font-bold text-slate-800"
                  >
                    Skor Liveness
                  </label>
                  <span className="rounded-md bg-sky-100 px-2 py-0.5 font-mono text-xs font-bold text-sky-900 tabular-nums">
                    {livePct}%
                  </span>
                </div>
                <input
                  id="face-min-liveness"
                  type="range"
                  min={30}
                  max={90}
                  step={1}
                  disabled={!isSuperAdmin}
                  value={livePct}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      minLiveness: Number(e.target.value) / 100,
                    }))
                  }
                  className="mt-2.5 h-2 w-full cursor-pointer accent-sky-600 disabled:cursor-not-allowed"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>30%</span>
                  <span>Default 60%</span>
                  <span>90%</span>
                </div>
              </div>

              {/* MIN_ANTISPOOF */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="face-min-antispoof"
                    className="text-xs font-bold text-slate-800"
                  >
                    Skor Anti-Spoofing
                  </label>
                  <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-xs font-bold text-indigo-900 tabular-nums">
                    {antiPct}%
                  </span>
                </div>
                <input
                  id="face-min-antispoof"
                  type="range"
                  min={30}
                  max={90}
                  step={1}
                  disabled={!isSuperAdmin}
                  value={antiPct}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      minAntispoof: Number(e.target.value) / 100,
                    }))
                  }
                  className="mt-2.5 h-2 w-full cursor-pointer accent-indigo-600 disabled:cursor-not-allowed"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>30%</span>
                  <span>Default 60%</span>
                  <span>90%</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Bar Simpan Pengaturan (Khusus Super Admin) */}
          {isSuperAdmin && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 sm:flex-row sm:items-center">
              <p className="text-[11px] font-medium text-slate-600">
                Perubahan langsung berlaku di halaman absensi datang dan pulang Anggota.
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Simpan Kebijakan Absensi
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
