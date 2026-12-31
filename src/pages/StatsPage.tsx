import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  Filter,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiFetch } from '../lib/api';
import { getPageText, usePublicSiteConfig } from '../lib/siteConfig';
import { downloadCsvFile } from '../lib/sla';
import {
  JENIS_LAPORAN_LIST,
  KELURAHAN_LIST,
  Kelurahan,
  Report,
  ReportStats,
  TAHAPAN_TRANSPARANSI,
  URGENSI_LIST,
} from '../types';
import { DistrictReportMap } from '../components/DistrictReportMap';
import { PageHero } from '../components/ui/PageHero';
import { CountUp, Reveal } from '../components/ui/motion';
import { useAuth } from '../context/AuthContext';

const KELURAHAN_COLORS = ['#0f766e', '#0284c7', '#d97706', '#7c3aed'] as const;
const KELURAHAN_DOT_CLASSES = [
  'bg-teal-700',
  'bg-sky-600',
  'bg-amber-600',
  'bg-violet-600',
] as const;
const KELURAHAN_BAR_CLASSES = [
  'bg-teal-700',
  'bg-sky-600',
  'bg-amber-600',
  'bg-violet-600',
] as const;

const TAHAP_BAR_CLASSES = [
  'bg-slate-400',
  'bg-sky-600',
  'bg-amber-500',
  'bg-violet-600',
  'bg-emerald-700',
] as const;

const URGENSI_META: Record<string, { barClass: string; badgeClass: string; desc: string }> = {
  Darurat: {
    barClass: 'bg-red-600',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    desc: 'Butuh pengerahan unit segera',
  },
  Tinggi: {
    barClass: 'bg-orange-500',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    desc: 'Prioritas penanganan piket aktif',
  },
  Sedang: {
    barClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    desc: 'Penjadwalan tindak lanjut harian',
  },
  Rendah: {
    barClass: 'bg-sky-600',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    desc: 'Pemantauan & patroli rutin',
  },
};

export function StatsPage() {
  const { siteConfig } = usePublicSiteConfig();
  const { subscribeWsEvent } = useAuth();
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [mapReports, setMapReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [hoveredKelurahan, setHoveredKelurahan] = useState<string | null>(null);
  const [selectedKelurahan, setSelectedKelurahan] = useState<'Semua' | Kelurahan>('Semua');
  const [periodPreset, setPeriodPreset] = useState<'Semua' | '7d' | '30d' | 'custom'>('Semua');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Aktif' | 'Selesai' | 'Darurat'>('Semua');
  const [showEmptyCategories, setShowEmptyCategories] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());

  const statsQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedKelurahan !== 'Semua') params.set('kelurahan', selectedKelurahan);
    if (periodPreset === '7d' || periodPreset === '30d') params.set('period', periodPreset);
    if (statusFilter !== 'Semua') params.set('status', statusFilter);
    if (periodPreset === 'custom' || dateFrom || dateTo) {
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
    }
    return params.toString();
  }, [selectedKelurahan, periodPreset, statusFilter, dateFrom, dateTo]);

  const requestIdRef = useRef(0);

  const fetchStatsAndMap = useCallback(
    (isManual = false) => {
      const reqId = ++requestIdRef.current;
      if (isManual) setRefreshing(true);
      setLoadError('');
      const statsUrl = statsQueryString
        ? `/api/reports/public-stats?${statsQueryString}`
        : '/api/reports/public-stats';
      Promise.all([
        apiFetch<ReportStats>(statsUrl),
        apiFetch<{ reports: Report[] }>('/api/reports/public-map').catch(() => ({ reports: [] })),
      ])
        .then(([statsRes, mapRes]) => {
          if (reqId !== requestIdRef.current) return;
          setStats(statsRes);
          setMapReports(mapRes.reports || []);
          setLastUpdated(new Date());
        })
        .catch((err) => {
          if (reqId !== requestIdRef.current) return;
          setLoadError(
            (err as Error)?.message || 'Gagal memuat statistik publik. Periksa koneksi internet Anda.'
          );
        })
        .finally(() => {
          if (reqId !== requestIdRef.current) return;
          setLoading(false);
          setRefreshing(false);
        });
    },
    [statsQueryString]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchStatsAndMap();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [fetchStatsAndMap]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (
        evt.type === 'report:created' ||
        evt.type === 'report:updated' ||
        evt.type === 'report:deleted' ||
        evt.type === 'stats:changed'
      ) {
        fetchStatsAndMap();
      }
    });
  }, [subscribeWsEvent, fetchStatsAndMap]);

  const hasCustomFilters =
    selectedKelurahan !== 'Semua' ||
    periodPreset !== 'Semua' ||
    statusFilter !== 'Semua' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const scopedView = useMemo(() => {
    if (!stats) return null;

    const cutoffStr =
      periodPreset === '7d'
        ? new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10)
        : periodPreset === '30d'
          ? new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
          : null;

    const filteredMapReports = !hasCustomFilters
      ? mapReports
      : mapReports.filter((r) => {
          if (selectedKelurahan !== 'Semua' && r.kelurahan !== selectedKelurahan) return false;
          if (statusFilter === 'Selesai' && r.tahap !== 'Selesai' && !r.kasusDitutup) return false;
          if (statusFilter === 'Aktif' && (r.tahap === 'Selesai' || Boolean(r.kasusDitutup))) return false;
          if (statusFilter === 'Darurat' && r.urgensi !== 'Darurat') return false;

          const refDateStr = (r.tanggalKejadian || r.createdAt || '').slice(0, 10);
          if (cutoffStr && refDateStr < cutoffStr) return false;
          if (periodPreset === 'custom' || dateFrom || dateTo) {
            if (dateFrom && refDateStr < dateFrom) return false;
            if (dateTo && refDateStr > dateTo) return false;
          }
          return true;
        });

    return {
      total: stats.total,
      selesai: stats.selesai,
      diproses: stats.diproses,
      darurat: stats.darurat,
      byJenis: [...stats.byJenis].sort((a, b) => b.count - a.count),
      byTahap: stats.byTahap,
      byUrgensi: stats.byUrgensi,
      filteredMapReports,
    };
  }, [stats, mapReports, selectedKelurahan, periodPreset, dateFrom, dateTo, statusFilter, hasCustomFilters]);

  const handleExportPublicCsv = () => {
    if (!scopedView) return;
    const rows = scopedView.filteredMapReports.map((r) => [
      r.ticketNumber,
      r.tanggalKejadian || (r.createdAt || '').slice(0, 10),
      r.kelurahan,
      r.jenisLaporan,
      r.judul,
      r.lokasi,
      r.urgensi,
      r.tahap,
      typeof r.latitude === 'number' ? r.latitude.toFixed(6) : '',
      typeof r.longitude === 'number' ? r.longitude.toFixed(6) : '',
    ]);
    const todayWib = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    downloadCsvFile(
      `simandja_statistik_${todayWib}.csv`,
      [
        'No. Tiket',
        'Tanggal',
        'Kelurahan',
        'Kategori',
        'Judul',
        'Lokasi',
        'Urgensi',
        'Tahap',
        'Latitude',
        'Longitude',
      ],
      rows
    );
  };

  if (loadError && !stats) {
    return (
      <div className="theme-page-bg py-16">
        <div className="container-shell max-w-lg">
          <div className="rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm">
            <p className="text-base font-extrabold text-red-900">
              Gagal Memuat Statistik Publik
            </p>
            <p className="mt-2 text-xs text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => fetchStatsAndMap(true)}
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-ink-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !stats || !scopedView) {
    return (
      <div className="theme-page-bg">
        <div className="h-56 animate-pulse bg-ink-950/95" />
        <div className="container-shell space-y-5 py-10">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-5" />
            <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-7" />
          </div>
        </div>
      </div>
    );
  }

  const districtTotal = stats.total || 0;
  const viewTotal = scopedView.total || 0;
  const resolutionRate = viewTotal > 0 ? Math.round((scopedView.selesai / viewTotal) * 100) : 0;
  const inProgressRate = viewTotal > 0 ? Math.round((scopedView.diproses / viewTotal) * 100) : 0;
  const emergencyRate = viewTotal > 0 ? Math.round((scopedView.darurat / viewTotal) * 100) : 0;
  const updatedTimeText = lastUpdated
    .toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace(':', '.');
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeOffset = ringCircumference * (1 - resolutionRate / 100);
  const activeKelKey = hoveredKelurahan || (selectedKelurahan !== 'Semua' ? selectedKelurahan : null);
  const activeKel = stats.byKelurahan.find((k) => k.kelurahan === activeKelKey) || null;

  // Donut geometry
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offsetAccum = 0;

  const visibleJenis = showEmptyCategories
    ? scopedView.byJenis
    : scopedView.byJenis.filter((j) => j.count > 0);
  const displayJenis = visibleJenis.length > 0 ? visibleJenis : scopedView.byJenis.slice(0, 5);

  const kpis = [
    {
      label: selectedKelurahan === 'Semua' ? 'Total Laporan Masuk' : `Laporan Kel. ${selectedKelurahan}`,
      value: scopedView.total,
      hint:
        selectedKelurahan === 'Semua'
          ? 'Akumulasi 4 kelurahan Mandalajati'
          : `${districtTotal > 0 ? Math.round((scopedView.total / districtTotal) * 100) : 0}% dari total kecamatan`,
      icon: ClipboardList,
      color: 'text-ink-950',
      chip: 'bg-slate-100 text-slate-700 border-slate-200',
    },
    {
      label: 'Selesai Ditangani',
      value: scopedView.selesai,
      hint: `${resolutionRate}% rasio ketuntasan kasus`,
      icon: CheckCircle2,
      color: 'text-emerald-800',
      chip: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      progress: resolutionRate,
    },
    {
      label: 'Dalam Proses Penanganan',
      value: scopedView.diproses,
      hint: 'Verifikasi, tindak lanjut & tanggapan',
      icon: Clock,
      color: 'text-amber-700',
      chip: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      label: 'Prioritas Darurat',
      value: scopedView.darurat,
      hint: `${viewTotal > 0 ? Math.round((scopedView.darurat / viewTotal) * 100) : 0}% berstatus darurat`,
      icon: AlertTriangle,
      color: 'text-red-600',
      chip: 'bg-red-50 text-red-600 border-red-200',
    },
  ];

  return (
    <div className="theme-page-bg">
      <PageHero
        eyebrow={getPageText(siteConfig, 'stats.eyebrow', 'Data Laporan Wilayah')}
        title={
          <>
            {getPageText(siteConfig, 'stats.title', 'Statistik penanganan laporan')}{' '}
            <span className="text-mint-300">
              {getPageText(siteConfig, 'stats.accent', 'masyarakat.')}
            </span>
          </>
        }
        description={getPageText(
          siteConfig,
          'stats.desc',
          'Ringkasan performa respons, rasio penyelesaian kasus, klasifikasi gangguan trantibum, dan peta daerah rawan di 4 kelurahan Kecamatan Mandalajati.'
        )}
        icon={BarChart3}
        meta={
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium text-mint-300">
              <span className="h-2 w-2 rounded-full bg-mint-400" />
              Data Terkini
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-mono tabular-nums">
              Penyelesaian Kecamatan: <strong className="text-white">{districtTotal > 0 ? Math.round((stats.selesai / districtTotal) * 100) : 0}%</strong>
            </span>
          </div>
        }
        actions={
          <Link
            to="/buat-laporan"
            className="group inline-flex items-center gap-2 rounded-xl bg-mint-400 px-5 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-transform"
          >
            Buat Laporan Kejadian
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:rotate-45" />
          </Link>
        }
      />

      {/* Analytical Control Bar */}
      <div className="border-b border-slate-300/80 bg-white">
        <div className="container-shell space-y-2.5 py-3.5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="mr-0.5 inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                <Filter className="h-3.5 w-3.5 text-emerald-700" />
                Wilayah:
              </span>
              {(['Semua', ...KELURAHAN_LIST] as const).map((kel) => {
                const active = selectedKelurahan === kel;
                return (
                  <button
                    key={kel}
                    type="button"
                    onClick={() => setSelectedKelurahan(kel)}
                    className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                      active
                        ? 'bg-ink-950 text-white'
                        : 'border border-slate-300/80 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {kel === 'Semua' ? 'Semua Wilayah' : `Kel. ${kel}`}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <a
                href="#peta-rawan"
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700/30 bg-emerald-50/70 px-3 py-1.5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100/70"
              >
                Peta Rawan
                <ArrowDownRight className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={handleExportPublicCsv}
                disabled={scopedView.filteredMapReports.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-700/50 hover:text-ink-950 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                Unduh CSV ({scopedView.filteredMapReports.length})
              </button>
              <button
                type="button"
                onClick={() => fetchStatsAndMap(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-emerald-700' : ''}`} />
                Perbarui
              </button>
            </div>
          </div>

          {/* Row 2: Filter Periode Tanggal & Status Laporan */}
          <div className="flex flex-col gap-2 border-t border-slate-200 pt-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-700" />
                Periode:
              </span>
              {(
                [
                  { key: 'Semua', label: 'Semua Waktu' },
                  { key: '7d', label: '7 Hari' },
                  { key: '30d', label: '30 Hari' },
                  { key: 'custom', label: 'Rentang Tanggal' },
                ] as const
              ).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setPeriodPreset(p.key);
                    if (p.key !== 'custom') {
                      setDateFrom('');
                      setDateTo('');
                    }
                  }}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    periodPreset === p.key
                      ? 'bg-emerald-700 text-white'
                      : 'border border-slate-300/80 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}

              {periodPreset === 'custom' && (
                <div className="grid w-full grid-cols-2 gap-1.5 pt-1 sm:flex sm:w-auto sm:items-center sm:pt-0">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    aria-label="Tanggal Mulai Statistik"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    aria-label="Tanggal Akhir Statistik"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                Status:
              </span>
              {(['Semua', 'Aktif', 'Selesai', 'Darurat'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? st === 'Darurat'
                        ? 'bg-red-600 text-white'
                        : 'bg-ink-950 text-white'
                      : 'border border-slate-300/80 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
              {hasCustomFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKelurahan('Semua');
                    setPeriodPreset('Semua');
                    setDateFrom('');
                    setDateTo('');
                    setStatusFilter('Semua');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300/80 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="container-shell space-y-10 py-8 sm:space-y-12 sm:py-12">
        {/* Ringkasan Kinerja — open civic header + single solid theme ring */}
        <Reveal>
          <section className="border-t-2 border-ink-950 pt-5">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-8">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                  <span className="font-mono font-bold tracking-[0.14em] text-emerald-700 uppercase">
                    Rekap Kinerja Wilayah
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    Diperbarui {updatedTimeText}
                  </span>
                  <button
                    type="button"
                    onClick={() => fetchStatsAndMap(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-ink-950 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-emerald-700 hover:decoration-emerald-700"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-emerald-700' : ''}`}
                    />
                    Segarkan data
                  </button>
                </div>

                <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink-950 sm:text-[30px]">
                  {resolutionRate >= 70
                    ? 'Mayoritas laporan sudah tuntas ditangani.'
                    : 'Penanganan laporan terus berjalan di lapangan.'}
                </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
                  Dari <strong className="font-bold text-ink-950 tabular-nums">{viewTotal}</strong>{' '}
                  laporan warga
                  {selectedKelurahan !== 'Semua' ? ` di Kel. ${selectedKelurahan}` : ''}, sebanyak{' '}
                  <strong className="font-bold text-emerald-700 tabular-nums">
                    {scopedView.selesai}
                  </strong>{' '}
                  telah selesai,{' '}
                  <strong className="font-bold text-amber-700 tabular-nums">
                    {scopedView.diproses}
                  </strong>{' '}
                  masih dalam penanganan petugas piket, dan{' '}
                  <strong className="font-bold text-red-700 tabular-nums">
                    {emergencyRate}%
                  </strong>{' '}
                  tercatat sebagai prioritas darurat.
                </p>
              </div>

              <div className="flex items-center justify-start gap-5 lg:col-span-4 lg:justify-end">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center sm:h-32 sm:w-32">
                  <svg
                    viewBox="0 0 144 144"
                    className="h-full w-full -rotate-90"
                    aria-label={`Tingkat ketuntasan ${resolutionRate}%`}
                  >
                    <circle
                      cx="72"
                      cy="72"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="10"
                      className="text-slate-200"
                    />
                    <circle
                      cx="72"
                      cy="72"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="10"
                      strokeLinecap="butt"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringStrokeOffset}
                      className="text-emerald-700 transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-display text-2xl font-extrabold tracking-tight text-ink-950 tabular-nums">
                      {resolutionRate}%
                    </span>
                    <span className="font-mono text-[9px] font-bold tracking-[0.18em] text-slate-500 uppercase">
                      Tuntas
                    </span>
                  </div>
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-mono font-bold text-ink-950 tabular-nums">
                    {scopedView.selesai} / {viewTotal} laporan
                  </p>
                  <p className="text-slate-500 tabular-nums">
                    {inProgressRate}% sedang diproses
                  </p>
                  <p className="text-slate-500 tabular-nums">
                    {emergencyRate}% prioritas darurat
                  </p>
                </div>
              </div>
            </div>

            {/* Unified KPI Ledger Strip */}
            <div className="mt-7 grid grid-cols-2 divide-x divide-slate-200 border-y-2 border-ink-950 bg-white lg:grid-cols-4">
              {kpis.map((kpi, idx) => (
                <div
                  key={kpi.label}
                  className={`px-4 py-4 sm:px-6 sm:py-5 ${
                    idx >= 2 ? 'border-t border-slate-200 lg:border-t-0' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-600">{kpi.label}</p>
                    <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                      0{idx + 1}
                    </span>
                  </div>
                  <p
                    className={`font-display mt-2 text-3xl font-extrabold tracking-tight tabular-nums sm:text-[2.2rem] ${
                      idx === 1
                        ? 'text-emerald-700'
                        : idx === 3
                          ? 'text-red-700'
                          : 'text-ink-950'
                    }`}
                  >
                    <CountUp value={kpi.value} />
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">{kpi.hint}</p>
                  {typeof kpi.progress === 'number' && (
                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-[2px] bg-slate-200/80">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${kpi.progress}%` }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-[2px] bg-emerald-700"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        {/* Donut + Category Ranking */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <Reveal className="lg:col-span-5">
            <section className="border-t-2 border-emerald-700 pt-5">
              <div>
                <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                  Sebaran Wilayah
                </p>
                <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                  Proporsi Empat Kelurahan
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Pilih salah satu kelurahan untuk menyaring angka dan peta di halaman ini.
                </p>
              </div>

              <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row lg:flex-col xl:flex-row">
                <div className="relative h-44 w-44 shrink-0">
                  <svg
                    viewBox="0 0 180 180"
                    className="h-full w-full"
                    aria-label="Grafik sebaran kelurahan"
                  >
                    <circle
                      cx="90"
                      cy="90"
                      r={radius}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="20"
                    />
                    {stats.byKelurahan.map((item, idx) => {
                      const segLength =
                        districtTotal > 0 ? (item.count / districtTotal) * circumference : 0;
                      const dashOffset = -offsetAccum;
                      offsetAccum += segLength;
                      const isActive = !activeKelKey || activeKelKey === item.kelurahan;
                      return (
                        <circle
                          key={item.kelurahan}
                          cx="90"
                          cy="90"
                          r={radius}
                          fill="none"
                          stroke={KELURAHAN_COLORS[idx % KELURAHAN_COLORS.length]}
                          strokeWidth={activeKelKey === item.kelurahan ? 24 : 20}
                          strokeDasharray={`${segLength} ${circumference}`}
                          strokeDashoffset={dashOffset}
                          transform="rotate(-90 90 90)"
                          opacity={isActive ? 1 : 0.25}
                          strokeLinecap="butt"
                          className="cursor-pointer transition-all duration-200"
                          onMouseEnter={() => setHoveredKelurahan(item.kelurahan)}
                          onMouseLeave={() => setHoveredKelurahan(null)}
                          onClick={() =>
                            setSelectedKelurahan((prev) =>
                              prev === item.kelurahan ? 'Semua' : item.kelurahan
                            )
                          }
                        />
                      );
                    })}
                    <text
                      x="90"
                      y="84"
                      textAnchor="middle"
                      fontSize="26"
                      fontWeight="800"
                      className="fill-slate-900 font-display"
                    >
                      {activeKel ? activeKel.count : stats.total}
                    </text>
                    <text
                      x="90"
                      y="101"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="600"
                      letterSpacing="1"
                      className="fill-slate-500"
                    >
                      {activeKel ? activeKel.kelurahan.toUpperCase() : 'TOTAL ADUAN'}
                    </text>
                    {activeKel && (
                      <text
                        x="90"
                        y="117"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        className="fill-emerald-700 font-mono"
                      >
                        {activeKel.percentage}%
                      </text>
                    )}
                  </svg>
                </div>

                <div className="w-full flex-1 divide-y divide-slate-200 border-y border-slate-200">
                  {stats.byKelurahan.map((item, idx) => {
                    const isFocused =
                      hoveredKelurahan === item.kelurahan || selectedKelurahan === item.kelurahan;
                    return (
                      <button
                        key={item.kelurahan}
                        type="button"
                        onMouseEnter={() => setHoveredKelurahan(item.kelurahan)}
                        onMouseLeave={() => setHoveredKelurahan(null)}
                        onClick={() =>
                          setSelectedKelurahan((prev) =>
                            prev === item.kelurahan ? 'Semua' : item.kelurahan
                          )
                        }
                        className={`w-full cursor-pointer px-2 py-3 text-left transition-colors ${
                          isFocused ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-semibold text-ink-950">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${
                                KELURAHAN_DOT_CLASSES[idx % KELURAHAN_DOT_CLASSES.length]
                              }`}
                            />
                            <span className="truncate">Kel. {item.kelurahan}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs font-bold text-ink-950 tabular-nums">
                            {item.count}{' '}
                            <span className="font-normal text-slate-500">({item.percentage}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-[2px] bg-slate-200/80">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{
                              width: `${Math.max(item.percentage, item.count > 0 ? 4 : 0)}%`,
                            }}
                            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                            className={`h-full rounded-[2px] ${
                              KELURAHAN_BAR_CLASSES[idx % KELURAHAN_BAR_CLASSES.length]
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </Reveal>

          <Reveal delay={0.05} className="lg:col-span-7">
            <section className="border-t-2 border-ink-950 pt-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                    Klasifikasi Gangguan
                  </p>
                  <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                    Peringkat Kategori Laporan
                    {selectedKelurahan !== 'Semua' ? ` · Kel. ${selectedKelurahan}` : ''}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Urutan jenis gangguan ketenteraman dan ketertiban umum terbanyak.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEmptyCategories((v) => !v)}
                  className="cursor-pointer border-b border-slate-300 pb-0.5 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-700 hover:text-emerald-700"
                >
                  {showEmptyCategories ? 'Sembunyikan yang kosong' : 'Tampilkan semua kategori'}
                </button>
              </div>

              <div className="mt-5 divide-y divide-slate-200 border-y border-slate-200">
                {displayJenis.map((item, idx) => (
                  <div key={item.jenis} className="py-3 transition-colors hover:bg-slate-50/70">
                    <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 shrink-0 font-mono text-xs font-bold text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate font-semibold text-ink-950">{item.jenis}</span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold text-ink-950 tabular-nums">
                        {item.count}{' '}
                        <span className="font-normal text-slate-500">({item.percentage}%)</span>
                      </span>
                    </div>
                    <div className="mt-2 ml-9 h-1.5 overflow-hidden rounded-[2px] bg-slate-200/80">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.max(item.percentage, item.count > 0 ? 3 : 0)}%`,
                        }}
                        transition={{ duration: 0.7, delay: idx * 0.03 }}
                        className="h-full rounded-[2px] bg-emerald-700"
                      />
                    </div>
                  </div>
                ))}
                {displayJenis.length === 0 && (
                  <p className="py-10 text-center text-sm text-slate-500">
                    Belum ada data kategori laporan pada filter wilayah ini.
                  </p>
                )}
              </div>
            </section>
          </Reveal>
        </div>

        {/* Tahapan Funnel + Urgensi Matrix */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12">
          <Reveal>
            <section className="border-t-2 border-ink-950 pt-5">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                    Alur Akuntabilitas
                  </p>
                  <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                    Distribusi Tahapan Penanganan
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Jumlah laporan di setiap tahap dari masuk hingga selesai.
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-slate-500 tabular-nums">
                  {viewTotal} total
                </span>
              </div>

              <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-[2px] bg-slate-200/70">
                {scopedView.byTahap.map((item, idx) => {
                  const pct = viewTotal > 0 ? (item.count / viewTotal) * 100 : 0;
                  if (pct <= 0) return null;
                  return (
                    <motion.div
                      key={item.tahap}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, delay: idx * 0.04 }}
                      title={`${item.tahap}: ${item.count}`}
                      className={`h-full ${TAHAP_BAR_CLASSES[idx % TAHAP_BAR_CLASSES.length]}`}
                    />
                  );
                })}
              </div>

              <div className="mt-4 divide-y divide-slate-200 border-b border-slate-200">
                {scopedView.byTahap.map((item, idx) => {
                  const pct = viewTotal > 0 ? Math.round((item.count / viewTotal) * 100) : 0;
                  return (
                    <div
                      key={item.tahap}
                      className="flex items-center justify-between py-2.5 text-xs sm:text-sm"
                    >
                      <span className="flex items-center gap-2.5 font-medium text-slate-700">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${
                            TAHAP_BAR_CLASSES[idx % TAHAP_BAR_CLASSES.length]
                          }`}
                        />
                        {item.tahap}
                      </span>
                      <span className="font-mono text-xs font-bold text-ink-950 tabular-nums">
                        {item.count}{' '}
                        <span className="font-normal text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </Reveal>

          <Reveal delay={0.05}>
            <section className="border-t-2 border-emerald-700 pt-5">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                    Prioritas Respons
                  </p>
                  <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                    Komposisi Tingkat Urgensi
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Klasifikasi tingkat kedaruratan penanganan di lapangan.
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold text-slate-500 tabular-nums">
                  4 tingkat
                </span>
              </div>

              <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-[2px] bg-slate-200/70">
                {scopedView.byUrgensi.map((item) => {
                  const pct = viewTotal > 0 ? (item.count / viewTotal) * 100 : 0;
                  if (pct <= 0) return null;
                  const meta = URGENSI_META[item.urgensi];
                  return (
                    <motion.div
                      key={item.urgensi}
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, delay: 0.08 }}
                      title={`${item.urgensi}: ${item.count}`}
                      className={`h-full ${meta?.barClass || 'bg-slate-600'}`}
                    />
                  );
                })}
              </div>

              <div className="mt-4 divide-y divide-slate-200 border-b border-slate-200">
                {scopedView.byUrgensi.map((item) => {
                  const pct = viewTotal > 0 ? Math.round((item.count / viewTotal) * 100) : 0;
                  const meta = URGENSI_META[item.urgensi];
                  return (
                    <div
                      key={item.urgensi}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-[2px] ${
                            meta?.barClass || 'bg-slate-600'
                          }`}
                        />
                        <span className="font-semibold text-ink-950">{item.urgensi}</span>
                        <span className="hidden truncate text-xs text-slate-500 sm:inline">
                          · {meta?.desc}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-xs font-bold text-ink-950 tabular-nums">
                        {item.count}{' '}
                        <span className="font-normal text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </Reveal>
        </div>

        {/* Indeks Kepuasan / Rating Warga */}
        <Reveal delay={0.06}>
          <section className="border-t-2 border-amber-600 pt-5">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-amber-700 uppercase">
                  Penilaian Warga
                </p>
                <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                  Indeks Kepuasan Warga
                  {selectedKelurahan !== 'Semua' ? ` · Kel. ${selectedKelurahan}` : ''}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Rekapitulasi rating bintang dari pelapor setelah laporan selesai ditangani.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-ink-950 tabular-nums">
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                {stats.satisfaction && stats.satisfaction.totalReviews > 0
                  ? `${stats.satisfaction.avgRating.toFixed(1)} / 5.0`
                  : 'Belum ada rating'}
              </span>
            </div>

            {stats.satisfaction && stats.satisfaction.totalReviews > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-12 sm:items-center">
                <div className="flex flex-col items-start justify-center border-b border-slate-200 pb-5 sm:col-span-4 sm:items-center sm:border-r sm:border-b-0 sm:pb-0 sm:text-center">
                  <p className="font-display text-5xl font-extrabold tracking-tight text-ink-950 tabular-nums">
                    {stats.satisfaction.avgRating.toFixed(1)}
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-4 w-4 ${
                          i < Math.round(stats.satisfaction!.avgRating)
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-xs font-medium text-slate-600 tabular-nums">
                    Dari {stats.satisfaction.totalReviews} ulasan warga
                  </p>
                </div>

                <div className="space-y-2.5 sm:col-span-8">
                  {stats.satisfaction.distribution.map((row) => (
                    <div key={row.star} className="flex items-center gap-3 text-xs">
                      <span className="inline-flex w-10 shrink-0 items-center justify-end gap-1 font-mono font-bold text-ink-950">
                        {row.star}
                        <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-[2px] bg-slate-200/80">
                        <div
                          className="h-full rounded-[2px] bg-amber-500 transition-all duration-500"
                          style={{ width: `${row.percentage}%` }}
                        />
                      </div>
                      <span className="w-20 shrink-0 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {row.count} ({row.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="border-b border-slate-200 py-10 text-center">
                <Star className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  Belum ada ulasan kepuasan pada filter ini.
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Rating warga akan otomatis terakumulasi setelah pelapor menilai laporan yang sudah
                  selesai.
                </p>
              </div>
            )}
          </section>
        </Reveal>

        {/* Peta Daerah Rawan & Sebaran Kejadian */}
        <Reveal delay={0.08}>
          <section id="peta-rawan" className="border-t-2 border-ink-950 pt-5">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                  Pemetaan Geografis Wilayah
                </p>
                <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-ink-950">
                  Peta Daerah Rawan &amp; Sebaran Laporan
                  {selectedKelurahan !== 'Semua' ? ` · Kel. ${selectedKelurahan}` : ''}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Visualisasi titik laporan non-spam (identitas pelapor disamarkan) dan zona rawan
                  se-Kecamatan Mandalajati.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-ink-950 tabular-nums">
                {scopedView.filteredMapReports.length} titik aktif
              </span>
            </div>
            <DistrictReportMap reports={scopedView.filteredMapReports} />
          </section>
        </Reveal>

        <p className="border-t border-slate-200 pt-5 text-center text-xs text-slate-500">
          Seluruh angka statistik dan titik peta bersumber langsung dari basis data laporan warga
          serta pembaruan petugas lapangan.
        </p>
      </div>
    </div>
  );
}
