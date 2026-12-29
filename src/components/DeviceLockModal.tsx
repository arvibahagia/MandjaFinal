import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { apiFetch, formatDateIndo } from '../lib/api';
import { ModalPortal } from './ModalPortal';
import type { PublicUser } from '../types';

export interface UserDeviceRecord {
  id: string;
  deviceIdHash: string;
  deviceIdShort: string;
  deviceLabel: string;
  isActive: boolean;
  lastLoginAt: string;
  createdAt: string;
}

export interface UserDeviceAttempt {
  deviceIdHash: string;
  deviceIdShort: string;
  deviceLabel: string;
  attemptedAt: string;
  ip?: string;
}

interface Props {
  user: PublicUser | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export function DeviceLockModal({ user, onClose, onUpdated }: Props) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [allowChange, setAllowChange] = useState(false);
  const [devices, setDevices] = useState<UserDeviceRecord[]>([]);
  const [attempts, setAttempts] = useState<UserDeviceAttempt[]>([]);
  const [manualId, setManualId] = useState('');
  const [manualLabel, setManualLabel] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadDevices = async (userId: string) => {
    setLoading(true);
    setErr('');
    try {
      const res = await apiFetch<{
        deviceLockEnabled: boolean;
        allowDeviceChange?: boolean;
        registeredDevices: UserDeviceRecord[];
        pendingDeviceAttempts: UserDeviceAttempt[];
      }>(`/api/admin/users/${encodeURIComponent(userId)}/devices`, { cache: 'no-store' });
      setEnabled(Boolean(res.deviceLockEnabled));
      setAllowChange(Boolean(res.allowDeviceChange));
      setDevices(Array.isArray(res.registeredDevices) ? res.registeredDevices : []);
      setAttempts(Array.isArray(res.pendingDeviceAttempts) ? res.pendingDeviceAttempts : []);
    } catch (e) {
      setErr((e as Error).message || 'Gagal memuat data perangkat.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      setMsg('');
      setErr('');
      setManualId('');
      setManualLabel('');
      void loadDevices(user.id);
    }
  }, [user?.id]);

  if (!user) return null;

  const handleToggleLock = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const next = !enabled;
      await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}/device-lock`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: next }),
      });
      setEnabled(next);
      setMsg(
        next
          ? 'Lock ID Perangkat diaktifkan. Anggota hanya dapat masuk dari perangkat terdaftar.'
          : 'Lock ID Perangkat dinonaktifkan sementara.'
      );
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal mengubah status kunci perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAllowChange = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const next = !allowChange;
      const res = await apiFetch<{ message?: string }>(
        `/api/admin/users/${encodeURIComponent(user.id)}/device-allow-change`,
        {
          method: 'POST',
          body: JSON.stringify({ allow: next }),
        }
      );
      setAllowChange(next);
      setMsg(
        res.message ||
          (next
            ? 'Anggota sekarang diizinkan mengubah & mengunci ulang ID perangkat dari dashboard.'
            : 'Izin ubah ID perangkat telah dicabut.')
      );
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal mengubah izin ubah ID perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetAll = async () => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}/devices/reset`, {
        method: 'POST',
      });
      setDevices([]);
      setMsg('Seluruh ID perangkat berhasil direset. Login berikutnya dari anggota akan otomatis terkunci sebagai perangkat utama.');
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal mereset ID perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualId.trim()) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}/devices`, {
        method: 'POST',
        body: JSON.stringify({
          deviceId: manualId.trim(),
          deviceLabel: manualLabel.trim() || 'HP Terdaftar (Admin)',
        }),
      });
      setManualId('');
      setManualLabel('');
      setMsg('ID perangkat baru berhasil ditambahkan ke daftar izin.');
      await loadDevices(user.id);
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal menambahkan perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleAllowAttempt = async (attempt: UserDeviceAttempt) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}/devices`, {
        method: 'POST',
        body: JSON.stringify({
          deviceIdHash: attempt.deviceIdHash,
          deviceIdShort: attempt.deviceIdShort,
          deviceLabel: attempt.deviceLabel || 'HP Anggota',
        }),
      });
      setMsg(`Perangkat ${attempt.deviceLabel} (${attempt.deviceIdShort}) berhasil diizinkan.`);
      await loadDevices(user.id);
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal mengizinkan perangkat.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDevice = async (dev: UserDeviceRecord) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiFetch(
        `/api/admin/users/${encodeURIComponent(user.id)}/devices/${encodeURIComponent(dev.id)}`,
        { method: 'DELETE' }
      );
      setMsg(`Perangkat ${dev.deviceLabel} (${dev.deviceIdShort}) telah dicabut.`);
      await loadDevices(user.id);
      onUpdated?.();
    } catch (e) {
      setErr((e as Error).message || 'Gagal menghapus perangkat.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[180] flex items-center justify-center bg-ink-950/75 p-3 sm:p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Kelola Lock ID Perangkat"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 shrink-0 text-emerald-700" />
                <h2 className="truncate text-sm font-extrabold text-slate-900">
                  Lock ID Perangkat (1 Akun = 1 HP)
                </h2>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-600">
                {user.namaLengkap} (@{user.username}) · {user.unitTugas || user.kelurahan || 'Anggota'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            {msg && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{msg}</span>
              </div>
            )}
            {err && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <span>{err}</span>
              </div>
            )}

            {/* Toggle & Reset Bar */}
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  {enabled ? (
                    <Lock className="h-3.5 w-3.5 text-emerald-700" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  Status: {enabled ? 'Kunci Perangkat Aktif' : 'Tidak Terkunci'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Hanya berlaku untuk akun Anggota Satgas &amp; Satlinmas.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={handleToggleLock}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                    enabled
                      ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  {enabled ? 'Nonaktifkan Lock' : 'Aktifkan Lock ID'}
                </button>
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={handleToggleAllowChange}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                    allowChange
                      ? 'border-sky-400 bg-sky-100 text-sky-900 hover:bg-sky-200'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  <KeyRound className="h-3 w-3" />
                  {allowChange ? 'Cabut Izin Ubah ID' : 'Izinkan Ubah ID'}
                </button>
                <button
                  type="button"
                  disabled={busy || loading || devices.length === 0}
                  onClick={handleResetAll}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" />
                  Unlock / Reset ID
                </button>
              </div>
            </div>

            {/* Registered Devices Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Perangkat Terdaftar ({devices.length})
              </h3>
              {loading ? (
                <p className="text-xs text-slate-500">Memuat data perangkat...</p>
              ) : devices.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3 text-center text-xs text-slate-500">
                  Belum ada perangkat yang terdaftar. Saat anggota login berikutnya (jika lock aktif), perangkat pertama akan otomatis terkunci.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-900">
                          {dev.deviceLabel || 'Perangkat HP'}
                        </p>
                        <p className="font-mono text-[10.5px] text-slate-500">
                          ID: {dev.deviceIdShort} · Terakhir: {formatDateIndo(dev.lastLoginAt, true)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveDevice(dev)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Rejected Attempts */}
            {attempts.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Percobaan Login Tertolak ({attempts.length})
                </h3>
                <div className="divide-y divide-amber-200 rounded-xl border border-amber-200 bg-amber-50/70">
                  {attempts.map((att) => (
                    <div
                      key={att.deviceIdHash}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-amber-950">
                          {att.deviceLabel || 'Perangkat Tidak Dikenal'}
                        </p>
                        <p className="font-mono text-[10.5px] text-amber-800">
                          ID: {att.deviceIdShort} · {formatDateIndo(att.attemptedAt, true)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAllowAttempt(att)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        <KeyRound className="h-3 w-3" />
                        Izinkan HP Ini
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Manual Add Device */}
            <form onSubmit={handleAddManual} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <h3 className="text-xs font-bold text-slate-800">Tambah ID HP Manual (Whitelist)</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  placeholder="Token / ID Perangkat"
                  className="field py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={manualLabel}
                  onChange={(e) => setManualLabel(e.target.value)}
                  placeholder="Label HP (mis. Android · Chrome)"
                  className="field py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !manualId.trim()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah ID HP
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
