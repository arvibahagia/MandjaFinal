import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, RefreshCw, ShieldAlert, Smartphone, Unlock } from 'lucide-react';
import { apiFetch, formatDateIndo } from '../lib/api';
import { getClientDeviceLabel, getOrCreateClientDeviceId } from '../lib/deviceId';
import { useConfirm } from './ConfirmProvider';

interface DeviceRecord {
  id: string;
  deviceIdShort: string;
  deviceLabel: string;
  isActive: boolean;
  lastLoginAt: string;
  createdAt: string;
}

interface DeviceLockStatus {
  deviceLockEnabled: boolean;
  allowDeviceChange: boolean;
  registeredDevices: DeviceRecord[];
}

export function AnggotaDeviceLockCard() {
  const confirmAction = useConfirm();
  const [status, setStatus] = useState<DeviceLockStatus>({
    deviceLockEnabled: false,
    allowDeviceChange: false,
    registeredDevices: [],
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const detectDevice = () => {
    const detectedId = getOrCreateClientDeviceId();
    const detectedLabel = getClientDeviceLabel();
    setDeviceId(detectedId);
    setDeviceLabel(detectedLabel);
    setErr('');
    setMsg('ID perangkat berhasil dideteksi otomatis.');
  };

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DeviceLockStatus>('/api/anggota/device-lock', { cache: 'no-store' });
      const activeList = Array.isArray(res.registeredDevices)
        ? res.registeredDevices.filter((d) => d && d.isActive !== false)
        : [];
      setStatus({
        deviceLockEnabled: Boolean(res.deviceLockEnabled),
        allowDeviceChange: Boolean(res.allowDeviceChange),
        registeredDevices: activeList,
      });
    } catch {
      // keep default state silently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
    // Auto-fill detected ID on mount so anggota never has to type manually
    const id = getOrCreateClientDeviceId();
    const label = getClientDeviceLabel();
    if (id) setDeviceId(id);
    if (label) setDeviceLabel(label);
  }, []);

  const isLocked = status.deviceLockEnabled && status.registeredDevices.length > 0;
  const canEditOrBind = !isLocked || status.allowDeviceChange;
  const activeDevice = status.registeredDevices[0] || null;

  const handleLockDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = deviceId.trim() || getOrCreateClientDeviceId();
    const cleanLabel = deviceLabel.trim() || getClientDeviceLabel();
    if (!cleanId) {
      setErr('Gagal mendeteksi ID perangkat. Silakan klik tombol Deteksi ID Perangkat.');
      return;
    }

    const ok = await confirmAction({
      title: 'Kunci ID Perangkat?',
      message: `Setelah dikunci (${cleanLabel}), tombol ubah ID perangkat tidak akan muncul lagi kecuali diizinkan oleh Super Admin. Lanjutkan?`,
      confirmLabel: 'Ya, Kunci Sekarang',
      cancelLabel: 'Batal',
      variant: 'warning',
    });
    if (!ok) return;

    setSaving(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        deviceLockEnabled: boolean;
        allowDeviceChange: boolean;
        registeredDevices: DeviceRecord[];
      }>('/api/anggota/device-lock/bind', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: cleanId,
          deviceLabel: cleanLabel,
        }),
      });
      setStatus({
        deviceLockEnabled: Boolean(res.deviceLockEnabled),
        allowDeviceChange: Boolean(res.allowDeviceChange),
        registeredDevices: Array.isArray(res.registeredDevices) ? res.registeredDevices : [],
      });
      setMsg(res.message || 'ID perangkat berhasil dikunci.');
    } catch (e2) {
      setErr((e2 as Error).message || 'Gagal mengunci ID perangkat.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isLocked && !status.allowDeviceChange
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isLocked && !status.allowDeviceChange ? (
              <Lock className="h-4 w-4" />
            ) : (
              <Smartphone className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-xs font-extrabold uppercase tracking-wider text-slate-900">
              Kunci ID Perangkat (1 Akun = 1 HP)
            </h3>
            <p className="truncate text-[11px] text-slate-600">
              {isLocked && !status.allowDeviceChange
                ? 'Akun sudah terkunci pada perangkat ini.'
                : status.allowDeviceChange
                  ? 'Super Admin mengizinkan Anda mengubah & mengunci ulang ID perangkat.'
                  : 'Deteksi ID perangkat otomatis lalu klik Kunci untuk mengamankan akun.'}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 self-start rounded-full px-2.5 py-1 text-[10.5px] font-bold sm:self-center ${
            isLocked && !status.allowDeviceChange
              ? 'border border-emerald-300 bg-emerald-50 text-emerald-900'
              : status.allowDeviceChange
                ? 'border border-sky-300 bg-sky-50 text-sky-900'
                : 'border border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          {isLocked && !status.allowDeviceChange ? (
            <>
              <Lock className="h-3 w-3" /> Terkunci
            </>
          ) : status.allowDeviceChange ? (
            <>
              <Unlock className="h-3 w-3" /> Izin Ubah Aktif
            </>
          ) : (
            <>
              <Unlock className="h-3 w-3" /> Belum Terkunci
            </>
          )}
        </span>
      </div>

      {msg && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-900">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" />
          <span>{err}</span>
        </div>
      )}

      {/* LOCKED VIEW (no edit / change button shown unless Super Admin allows it) */}
      {!canEditOrBind && activeDevice && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold">{activeDevice.deviceLabel || 'Perangkat Terdaftar'}</p>
              <p className="font-mono text-[11px] text-emerald-800">
                ID: {activeDevice.deviceIdShort} · Dikunci: {formatDateIndo(activeDevice.createdAt, true)}
              </p>
            </div>
            <span className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-emerald-900 border border-emerald-200">
              Dilindungi
            </span>
          </div>
          <p className="mt-1.5 text-[10.5px] text-slate-600">
            Perubahan ID perangkat dinonaktifkan. Hubungi Super Admin bila Anda berganti HP.
          </p>
        </div>
      )}

      {/* UNLOCKED OR ADMIN-ALLOWED VIEW */}
      {canEditOrBind && (
        <form onSubmit={handleLockDevice} className="mt-3 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10.5px] font-bold text-slate-700">
                ID Perangkat (Otomatis)
              </label>
              <input
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="Klik Deteksi ID Perangkat"
                className="field py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10.5px] font-bold text-slate-700">
                Label Perangkat
              </label>
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Contoh: Android · Chrome"
                className="field py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={detectDevice}
              disabled={saving}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Deteksi ID Perangkat
            </button>
            <button
              type="submit"
              disabled={saving || !deviceId.trim()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {saving ? 'Mengunci...' : 'Kunci ID Perangkat'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
