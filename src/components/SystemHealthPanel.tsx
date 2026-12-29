import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Globe,
  HardDrive,
  Lock,
  MemoryStick,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Timer,
  XCircle,
} from 'lucide-react';
import { apiFetch, formatDateIndo } from '../lib/api';
import { StorageArchiveCard } from './StorageArchiveCard';

type HealthLevel = 'healthy' | 'warning' | 'critical';

interface SystemHealthResponse {
  overall_status: HealthLevel;
  checked_at: string;
  app: {
    name: string;
    status: string;
    environment: string;
    nodeVersion: string;
    platform: string;
    hostname: string;
    uptimeSeconds: number;
    pid: number;
    maintenanceMode: boolean;
  };
  database: {
    status: HealthLevel;
    driver: string;
    label: string;
    location: string;
    latencyMs: number;
    error: string | null;
    tables: Record<string, number> | null;
  };
  resources: {
    cpu: {
      status: HealthLevel;
      cores: number;
      loadAvg: [number, number, number];
      usagePercent: number | null;
      note: string;
    };
    memory: {
      status: HealthLevel;
      totalBytes: number;
      usedBytes: number;
      freeBytes: number;
      usagePercent: number | null;
      processRssBytes: number;
      processHeapUsedBytes: number;
      processHeapTotalBytes: number;
      note: string;
    };
    disk: {
      status: HealthLevel;
      path: string;
      totalBytes: number | null;
      usedBytes: number | null;
      freeBytes: number | null;
      usagePercent: number | null;
      note: string;
    };
  };
  services: {
    storage: {
      status: HealthLevel;
      writable: boolean;
      latencyMs: number;
      note: string;
    };
    cache: {
      status: HealthLevel;
      type: string;
      entries: number;
      maxEntries: number;
      note: string;
    };
    websocket: {
      status: HealthLevel;
      connectedClients: number;
      adminOnline: boolean;
      statusLabel: string;
    };
    web_push: {
      status: HealthLevel;
      configured: boolean;
      subscribers: number;
      note: string;
    };
    ssl: {
      status: HealthLevel | 'info';
      configured: boolean;
      protocol: string;
      hostname: string;
      valid: boolean | null;
      validTo: string | null;
      daysRemaining: number | null;
      issuer: string | null;
      note: string;
    };
    api_latency: {
      status: HealthLevel;
      latencyMs: number;
      note: string;
    };
  };
  diagnostics?: {
    arch: string;
    serverTimeWib: string;
    activeSessions: number;
    totalUsers: number;
    activeUsers: number;
    externalBytes: number;
    arrayBuffersBytes: number;
    archiveCount: number;
    latestBackupAt: string | null;
    integrations: Array<{
      key: string;
      label: string;
      configured: boolean;
      active: boolean;
    }>;
  };
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Tidak tersedia';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** exp;
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}

function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0 || days > 0) parts.push(`${hours} jam`);
  if (mins > 0 || hours > 0 || days > 0) parts.push(`${mins} mnt`);
  parts.push(`${secs} dtk`);
  return parts.join(' ');
}

function getGaugeClasses(percent: number | null): {
  bar: string;
  text: string;
  badge: string;
  label: string;
} {
  if (percent === null) {
    return {
      bar: 'bg-slate-300',
      text: 'text-slate-600',
      badge: 'border-slate-200 bg-slate-100 text-slate-600',
      label: 'Terbatas OS',
    };
  }
  if (percent > 85) {
    return {
      bar: 'bg-gradient-to-r from-red-500 to-rose-600',
      text: 'text-red-700',
      badge: 'border-red-200 bg-red-50 text-red-700',
      label: 'Kritis',
    };
  }
  if (percent >= 70) {
    return {
      bar: 'bg-gradient-to-r from-amber-400 to-orange-500',
      text: 'text-amber-700',
      badge: 'border-amber-200 bg-amber-50 text-amber-800',
      label: 'Peringatan',
    };
  }
  return {
    bar: 'bg-gradient-to-r from-emerald-500 to-mint-400',
    text: 'text-emerald-700',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    label: 'Sehat',
  };
}

function getServiceStatusBadge(status: HealthLevel | 'info') {
  if (status === 'healthy') {
    return {
      label: 'Sehat',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      Icon: CheckCircle2,
    };
  }
  if (status === 'warning') {
    return {
      label: 'Peringatan',
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
      Icon: AlertTriangle,
    };
  }
  if (status === 'critical') {
    return {
      label: 'Kritis',
      cls: 'border-red-200 bg-red-50 text-red-700',
      Icon: XCircle,
    };
  }
  return {
    label: 'Info',
    cls: 'border-sky-200 bg-sky-50 text-sky-800',
    Icon: Globe,
  };
}

export function SystemHealthPanel() {
  const [data, setData] = useState<SystemHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [exportNotice, setExportNotice] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchHealth = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError('');
    try {
      const res = await apiFetch<SystemHealthResponse>('/api/admin/system-health', {
        cache: 'no-store',
      });
      if (!mountedRef.current) return;
      setData(res);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(
        (err as Error)?.message || 'Gagal memeriksa kesehatan server. Pastikan koneksi stabil.'
      );
    } finally {
      if (!mountedRef.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth(false);
  }, [fetchHealth]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      void fetchHealth(true);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoRefresh, fetchHealth]);

  const handleExportJson = () => {
    if (!data) return;
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      const filename = `system-health-${dateStamp}.json`;
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportNotice(`Laporan berhasil diunduh: ${filename}`);
      window.setTimeout(() => {
        if (mountedRef.current) setExportNotice('');
      }, 4000);
    } catch {
      setError('Gagal mengekspor laporan JSON di browser ini.');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="h-32 animate-pulse rounded-3xl bg-ink-950/90" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-3xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-3xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50/80 p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
        <h3 className="mt-3 font-display text-base font-extrabold text-red-900">
          Gagal Memuat Status Kesehatan Server
        </h3>
        <p className="mt-1 text-xs text-red-700">{error}</p>
        <button
          type="button"
          onClick={() => void fetchHealth(true)}
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-ink-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Coba Lagi
        </button>
      </div>
    );
  }

  if (!data) return null;

  const overallBanner =
    data.overall_status === 'healthy'
      ? {
          wrap: 'theme-hero-panel border text-white',
          pill: 'bg-emerald-500/20 text-mint-300 border-emerald-400/40',
          label: 'SISTEM SEHAT',
          desc: 'Seluruh layanan utama dan server berjalan normal.',
          Icon: CheckCircle2,
        }
      : data.overall_status === 'warning'
        ? {
            wrap: 'border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 text-ink-950',
            pill: 'bg-amber-500/20 text-amber-900 border-amber-400/60',
            label: 'PERINGATAN',
            desc: 'Sebagian resource mendekati batas atau layanan opsional belum dikonfigurasi.',
            Icon: AlertTriangle,
          }
        : {
            wrap: 'border-red-300 bg-gradient-to-br from-red-50 via-white to-rose-50 text-ink-950',
            pill: 'bg-red-500/20 text-red-800 border-red-400/60',
            label: 'KRITIS',
            desc: 'Terdeteksi gangguan serius pada database, storage, SSL, atau beban server.',
            Icon: XCircle,
          };

  const BannerIcon = overallBanner.Icon;
  const cpuGauge = getGaugeClasses(data.resources.cpu.usagePercent);
  const ramGauge = getGaugeClasses(data.resources.memory.usagePercent);
  const diskGauge = getGaugeClasses(data.resources.disk.usagePercent);

  const serviceRows = [
    {
      key: 'database',
      name: 'Database',
      subtitle: `${data.database.label} (${data.database.location})`,
      status: data.database.status,
      latency: `${data.database.latencyMs} ms`,
      detail: data.database.error
        ? data.database.error
        : data.database.tables
          ? `${data.database.tables.reports ?? 0} laporan · ${data.database.tables.users ?? 0} akun`
          : 'Koneksi aktif',
      Icon: Database,
    },
    {
      key: 'storage',
      name: 'Storage (Baca/Tulis)',
      subtitle: `Folder ${data.resources.disk.path}`,
      status: data.services.storage.status,
      latency: `${data.services.storage.latencyMs} ms`,
      detail: data.services.storage.note,
      Icon: HardDrive,
    },
    {
      key: 'cache',
      name: 'Cache Publik',
      subtitle: data.services.cache.type,
      status: data.services.cache.status,
      latency: '-',
      detail: data.services.cache.note,
      Icon: Activity,
    },
    {
      key: 'websocket',
      name: 'Koneksi Langsung (WebSocket)',
      subtitle: 'Live Chat & Notifikasi Lonceng',
      status: data.services.websocket.status,
      latency: 'Aktif',
      detail: `${data.services.websocket.connectedClients} koneksi aktif · Admin ${
        data.services.websocket.adminOnline ? 'Online' : 'Standby'
      }`,
      Icon: Radio,
    },
    {
      key: 'web_push',
      name: 'Web Push (VAPID)',
      subtitle: 'Notifikasi HP / Browser',
      status: data.services.web_push.status,
      latency: '-',
      detail: data.services.web_push.note,
      Icon: Bell,
    },
    {
      key: 'ssl',
      name: 'SSL / HTTPS Domain',
      subtitle: data.services.ssl.hostname || '-',
      status: data.services.ssl.status,
      latency:
        data.services.ssl.daysRemaining !== null
          ? `${data.services.ssl.daysRemaining} hr`
          : '-',
      detail: data.services.ssl.note,
      Icon: Lock,
    },
    {
      key: 'api_latency',
      name: 'API Latency Diagnostik',
      subtitle: 'Waktu respons endpoint health',
      status: data.services.api_latency.status,
      latency: `${data.services.api_latency.latencyMs} ms`,
      detail: data.services.api_latency.note,
      Icon: Timer,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Banner Status Utama */}
      <div className={`rounded-3xl border p-5 shadow-sm sm:p-6 ${overallBanner.wrap}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-extrabold tracking-wider uppercase ${overallBanner.pill}`}
              >
                <BannerIcon className="h-3.5 w-3.5" />
                {overallBanner.label}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  data.overall_status === 'healthy'
                    ? 'bg-white/10 text-slate-200'
                    : 'bg-slate-900/5 text-slate-700'
                }`}
              >
                {data.app.environment}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                  data.overall_status === 'healthy'
                    ? 'bg-white/10 text-mint-300'
                    : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                Node {data.app.nodeVersion}
              </span>
            </div>
            <h2 className="font-display text-xl font-extrabold sm:text-2xl">
              Cek Kesehatan Website &amp; Server
            </h2>
            <p
              className={`text-xs sm:text-sm ${
                data.overall_status === 'healthy' ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {overallBanner.desc}
            </p>
            <div
              className={`flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] ${
                data.overall_status === 'healthy' ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              <span>Diperiksa: {formatDateIndo(data.checked_at, true)}</span>
              <span>·</span>
              <span>Uptime: {formatUptime(data.app.uptimeSeconds)}</span>
              <span>·</span>
              <span>Status: {data.app.status}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              aria-pressed={autoRefresh}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                autoRefresh
                  ? data.overall_status === 'healthy'
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-mint-300'
                    : 'border-emerald-400 bg-emerald-100 text-emerald-900'
                  : data.overall_status === 'healthy'
                    ? 'border-white/20 bg-white/5 text-slate-200 hover:bg-white/10'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  autoRefresh ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'
                }`}
              />
              Auto-Refresh 30d: {autoRefresh ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchHealth(true)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
                data.overall_status === 'healthy'
                  ? 'bg-mint-400 text-ink-950 hover:bg-mint-300'
                  : 'bg-ink-950 text-white hover:bg-emerald-800'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Memeriksa...' : 'Cek Ulang'}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                data.overall_status === 'healthy'
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-slate-300 bg-white text-ink-950 hover:bg-slate-50'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}
      {exportNotice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          {exportNotice}
        </div>
      )}

      {/* Kartu Resource Server */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* CPU */}
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Cpu className="h-5 w-5" />
              </span>
              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  CPU / Load Average
                </p>
                <p className={`font-display text-2xl font-extrabold tabular-nums ${cpuGauge.text}`}>
                  {data.resources.cpu.usagePercent !== null
                    ? `${data.resources.cpu.usagePercent}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${cpuGauge.badge}`}>
              {cpuGauge.label}
            </span>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${cpuGauge.bar}`}
              style={{ width: `${Math.min(100, Math.max(0, data.resources.cpu.usagePercent ?? 0))}%` }}
            />
          </div>
          <p className="mt-3 text-[11px] text-slate-600">
            {data.resources.cpu.cores} core · Load: {data.resources.cpu.loadAvg.join(' / ')}
          </p>
          {data.resources.cpu.note && (
            <p className="mt-1 text-[10.5px] text-slate-500">{data.resources.cpu.note}</p>
          )}
        </div>

        {/* RAM */}
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 border border-sky-200">
                <MemoryStick className="h-5 w-5" />
              </span>
              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Memori (RAM)
                </p>
                <p className={`font-display text-2xl font-extrabold tabular-nums ${ramGauge.text}`}>
                  {data.resources.memory.usagePercent !== null
                    ? `${data.resources.memory.usagePercent}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ramGauge.badge}`}>
              {ramGauge.label}
            </span>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${ramGauge.bar}`}
              style={{
                width: `${Math.min(100, Math.max(0, data.resources.memory.usagePercent ?? 0))}%`,
              }}
            />
          </div>
          <p className="mt-3 text-[11px] text-slate-600">
            Terpakai {formatBytes(data.resources.memory.usedBytes)} /{' '}
            {formatBytes(data.resources.memory.totalBytes)}
          </p>
          <p className="mt-1 font-mono text-[10.5px] text-slate-500">
            Proses Node RSS: {formatBytes(data.resources.memory.processRssBytes)} · Heap:{' '}
            {formatBytes(data.resources.memory.processHeapUsedBytes)}
          </p>
        </div>

        {/* Disk */}
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-50 text-violet-700 border border-violet-200">
                <HardDrive className="h-5 w-5" />
              </span>
              <div>
                <p className="font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Disk / Storage
                </p>
                <p className={`font-display text-2xl font-extrabold tabular-nums ${diskGauge.text}`}>
                  {data.resources.disk.usagePercent !== null
                    ? `${data.resources.disk.usagePercent}%`
                    : 'N/A'}
                </p>
              </div>
            </div>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${diskGauge.badge}`}>
              {diskGauge.label}
            </span>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${diskGauge.bar}`}
              style={{
                width: `${Math.min(100, Math.max(0, data.resources.disk.usagePercent ?? 0))}%`,
              }}
            />
          </div>
          <p className="mt-3 text-[11px] text-slate-600">
            {data.resources.disk.totalBytes !== null
              ? `Terpakai ${formatBytes(data.resources.disk.usedBytes)} · Sisa ${formatBytes(data.resources.disk.freeBytes)}`
              : data.resources.disk.note || 'Kapasitas disk tidak tersedia.'}
          </p>
          <p className="mt-1 break-all font-mono text-[10.5px] text-slate-500">
            Path: {data.resources.disk.path}
          </p>
        </div>
      </div>

      {/* Tabel / Grid Status Layanan */}
      <div className="min-w-0 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-mint-300">
              <Server className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-extrabold text-ink-950">
                Status Layanan &amp; Integrasi Pendukung
              </h3>
              <p className="break-words text-[11px] text-slate-500">
                Host: {data.app.hostname} · {data.app.platform} · PID {data.app.pid}
              </p>
            </div>
          </div>
        </div>

        <div className="w-full max-w-full overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="bg-slate-50 font-mono text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Layanan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Respons / Metrik</th>
                <th className="px-5 py-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {serviceRows.map((row) => {
                const badge = getServiceStatusBadge(row.status);
                const RowIcon = row.Icon;
                const BadgeIcon = badge.Icon;
                return (
                  <tr key={row.key} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                          <RowIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 max-w-[260px] sm:max-w-[340px]">
                          <p className="font-bold text-ink-950">{row.name}</p>
                          <p className="truncate text-[10.5px] text-slate-500" title={row.subtitle}>{row.subtitle}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}
                      >
                        <BadgeIcon className="h-3 w-3" />
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] font-bold text-ink-950 whitespace-nowrap tabular-nums">
                      {row.latency}
                    </td>
                    <td className="px-5 py-3.5 text-[11px] text-slate-600">{row.detail}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Diagnostik Lanjutan & Status Integrasi */}
      {data.diagnostics && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
            <h3 className="font-display text-sm font-extrabold text-ink-950">
              Diagnostik Runtime &amp; Sesi
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Detail operasional proses Node.js dan sesi aktif saat ini.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Sesi Aktif</p>
                <p className="mt-1 font-mono text-lg font-extrabold text-ink-950 tabular-nums">
                  {data.diagnostics.activeSessions}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Akun Aktif / Total</p>
                <p className="mt-1 font-mono text-lg font-extrabold text-ink-950 tabular-nums">
                  {data.diagnostics.activeUsers} / {data.diagnostics.totalUsers}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">External / ArrayBuffers</p>
                <p className="mt-1 font-mono text-xs font-bold text-ink-950 tabular-nums">
                  {formatBytes(data.diagnostics.externalBytes)} / {formatBytes(data.diagnostics.arrayBuffersBytes)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Arsip Backup Server</p>
                <p className="mt-1 font-mono text-xs font-bold text-ink-950 tabular-nums">
                  {data.diagnostics.archiveCount} file
                  {data.diagnostics.latestBackupAt
                    ? ` · ${formatDateIndo(data.diagnostics.latestBackupAt, true)}`
                    : ''}
                </p>
              </div>
            </div>
            <p className="mt-3 font-mono text-[10.5px] text-slate-500">
              Arsitektur: {data.diagnostics.arch} · Waktu Server (WIB): {data.diagnostics.serverTimeWib}
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-6">
            <h3 className="font-display text-sm font-extrabold text-ink-950">
              Status Integrasi Eksternal
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Kesiapan layanan pihak ketiga tanpa menampilkan kunci rahasia.
            </p>
            <div className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {data.diagnostics.integrations.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-ink-950">{item.label}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      item.active
                        ? 'bg-emerald-100 text-emerald-800'
                        : item.configured
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.active ? 'Aktif' : item.configured ? 'Siap (Nonaktif)' : 'Belum Diatur'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Backup Terkompresi & Arsip Foto Lama (6–12 Bulan) */}
      <StorageArchiveCard />
    </div>
  );
}
