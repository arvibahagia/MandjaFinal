import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileEdit,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Newspaper,
  PhoneCall,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { getPublicCategoryMeta } from '../lib/publicInfoCategories';
import { getPageText, isSectionVisible, usePublicSiteConfig } from '../lib/siteConfig';
import { PublicPost, Report, ReportStats, TahapLaporan } from '../types';
import { CountUp, Reveal, SectionHeading, SpotlightCard } from '../components/ui/motion';
const HomePopupModal = lazy(() =>
  import('../components/HomePopupModal').then((m) => ({ default: m.HomePopupModal }))
);

const DistrictReportMap = lazy(() =>
  import('../components/DistrictReportMap').then((m) => ({ default: m.DistrictReportMap }))
);

interface TransparencyStep {
  num: string;
  title: TahapLaporan;
  desc: string;
  actor: string;
  output: string;
  icon: typeof FileEdit;
  ctaLabel: string;
  ctaTo: string;
}

const TRANSPARENCY_STEPS: TransparencyStep[] = [
  {
    num: '01',
    title: 'Tulis Laporan',
    desc: 'Warga mengirim kronologi kejadian lengkap dengan kelurahan, lokasi, foto bukti, opsi anonim, dan tingkat urgensi.',
    actor: 'Warga / Pelapor',
    output: 'Nomor resi dan QR Code langsung terbit untuk melacak laporan.',
    icon: FileEdit,
    ctaLabel: 'Buat Laporan Sekarang',
    ctaTo: '/buat-laporan',
  },
  {
    num: '02',
    title: 'Proses Verifikasi',
    desc: 'Piket Mako Kecamatan atau Admin Kelurahan memeriksa keabsahan laporan dan menentukan prioritas penanganan.',
    actor: 'Piket Mako & Admin Kelurahan',
    output: 'Status validasi tercatat dan personel piket/Non Shift ditugaskan.',
    icon: ShieldCheck,
    ctaLabel: 'Cek Status Laporan',
    ctaTo: '/cek-status',
  },
  {
    num: '03',
    title: 'Tindak Lanjut',
    desc: 'Anggota Satgas Linmas yang bertugas piket atau Non Shift bergerak ke titik lokasi serta mengunggah dokumentasi lapangan.',
    actor: 'Anggota Satgas Linmas',
    output: 'Foto penanganan lapangan dan catatan aksi petugas langsung tampil ke pelapor.',
    icon: Send,
    ctaLabel: 'Lacak Progres Lapangan',
    ctaTo: '/cek-status',
  },
  {
    num: '04',
    title: 'Beri Tanggapan',
    desc: 'Admin menyampaikan tanggapan resmi hasil penanganan lapangan serta koordinasi lanjutan kepada pelapor sebelum kasus dinyatakan tuntas.',
    actor: 'Admin & Super Admin',
    output: 'Ringkasan tanggapan resmi dan dokumentasi tindak lanjut tersedia pada tiket.',
    icon: MessageSquareText,
    ctaLabel: 'Pengaduan Langsung',
    ctaTo: '/layanan-pengaduan-langsung',
  },
  {
    num: '05',
    title: 'Selesai',
    desc: 'Penanganan dinyatakan selesai, pelapor dapat memberi ulasan & rating layanan hingga kasus ditutup resmi oleh Super Admin dan tersimpan permanen di arsip digital.',
    actor: 'Super Admin & Arsip Sistem',
    output: 'Forum ulasan pelapor aktif hingga penutupan kasus; arsip resi siap diunduh kapan saja.',
    icon: CheckCircle2,
    ctaLabel: 'Lihat Statistik Publik',
    ctaTo: '/statistik',
  },
];

const TAHAP_COLORS = ['#94a3b8', '#60a5fa', '#fbbf24', '#c4b5fd', '#10b981'];

const SERVICE_TICKER = [
  'Pohon tumbang di jalan',
  'Banjir atau saluran air mampet',
  'Gangguan keamanan lingkungan',
  'Patroli malam bersama warga',
  'Poskamling dan ronda wilayah',
  'Kebakaran kecil atau kabel putus',
  'Bantuan sosial untuk warga terdampak',
  'Ketertiban jalan dan parkir liar',
];

const KPI_STYLES = {
  slate: {
    icon: 'bg-slate-100 text-slate-700 group-hover:bg-slate-900 group-hover:text-white',
    glow: 'bg-slate-300/40',
    value: 'text-ink-950',
  },
  emerald: {
    icon: 'bg-emerald-100 text-emerald-800 group-hover:bg-emerald-800 group-hover:text-white',
    glow: 'bg-emerald-300/50',
    value: 'text-emerald-800',
  },
  amber: {
    icon: 'bg-amber-100 text-amber-700 group-hover:bg-amber-500 group-hover:text-white',
    glow: 'bg-amber-300/50',
    value: 'text-amber-700',
  },
  red: {
    icon: 'bg-red-100 text-red-600 group-hover:bg-red-600 group-hover:text-white',
    glow: 'bg-red-300/50',
    value: 'text-red-600',
  },
} as const;

export function HomePage() {
  const { user, subscribeWsEvent } = useAuth();
  const { siteConfig } = usePublicSiteConfig();
  const navigate = useNavigate();
  const [quickTicket, setQuickTicket] = useState('');
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [mapReports, setMapReports] = useState<Report[]>([]);
  const [shouldLoadMap, setShouldLoadMap] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);

  const showAnalytics = isSectionVisible(siteConfig, 'home.analytics');
  const showHeatmap = isSectionVisible(siteConfig, 'home.heatmap');
  const showNews = isSectionVisible(siteConfig, 'home.news');

  useEffect(() => {
    if (!showHeatmap || shouldLoadMap) return;
    const el = mapContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoadMap(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldLoadMap(true);
          io.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [showHeatmap, shouldLoadMap]);
  const [allPosts, setAllPosts] = useState<PublicPost[]>([]);
  const [activeKelurahan, setActiveKelurahan] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activePostTag, setActivePostTag] = useState<string>('Semua');

  const fetchPublicStats = useCallback((bypassCache = false) => {
    apiFetch<ReportStats>('/api/reports/public-stats', bypassCache ? { cache: 'no-store' } : undefined)
      .then(setStats)
      .catch(() => null);
  }, []);

  const fetchPublicMapReports = useCallback((bypassCache = false) => {
    apiFetch<{ reports?: Report[] }>(
      '/api/reports/public-map',
      bypassCache ? { cache: 'no-store' } : undefined
    )
      .then((res) => setMapReports(Array.isArray(res?.reports) ? res.reports : []))
      .catch(() => null);
  }, []);

  const fetchPublicPosts = useCallback((bypassCache = false) => {
    apiFetch<{ posts?: PublicPost[] }>('/api/posts', bypassCache ? { cache: 'no-store' } : undefined)
      .then((res) => setAllPosts(Array.isArray(res?.posts) ? res.posts : []))
      .catch(() => null);
  }, []);

  useEffect(() => {
    fetchPublicStats(false);
  }, [fetchPublicStats]);

  useEffect(() => {
    if (!showNews) return;
    fetchPublicPosts(false);
  }, [showNews, fetchPublicPosts]);

  useEffect(() => {
    if (!showHeatmap) return;
    fetchPublicMapReports(false);
  }, [showHeatmap, fetchPublicMapReports]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'report:created' || evt.type === 'report:updated' || evt.type === 'stats:changed') {
        fetchPublicStats(true);
        if (showHeatmap) fetchPublicMapReports(true);
      }
      if (evt.type === 'posts:updated' && showNews) {
        fetchPublicPosts(true);
      }
    });
  }, [subscribeWsEvent, showHeatmap, showNews, fetchPublicStats, fetchPublicMapReports, fetchPublicPosts]);

  const totalReports = stats?.total || 0;
  const resolutionRate =
    stats && totalReports > 0 ? Math.round((stats.selesai / totalReports) * 100) : 0;

  const selectedKelData = useMemo(() => {
    if (!stats || !Array.isArray(stats.byKelurahan)) return null;
    if (activeKelurahan) {
      return stats.byKelurahan.find((k) => k.kelurahan === activeKelurahan) || null;
    }
    return null;
  }, [stats, activeKelurahan]);

  const topCategory = useMemo(() => {
    if (!stats || !Array.isArray(stats.byJenis) || stats.byJenis.length === 0) return null;
    return [...stats.byJenis].sort((a, b) => b.count - a.count)[0];
  }, [stats]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const p of allPosts) {
      for (const t of p.tags || []) {
        if (t.trim()) tagSet.add(t.trim());
      }
    }
    return ['Semua', ...Array.from(tagSet).slice(0, 6)];
  }, [allPosts]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: allPosts.length };
    for (const p of allPosts) {
      for (const t of p.tags || []) {
        const clean = t.trim();
        if (clean) counts[clean] = (counts[clean] || 0) + 1;
      }
    }
    return counts;
  }, [allPosts]);

  const visiblePosts = useMemo(() => {
    const filtered =
      activePostTag === 'Semua'
        ? allPosts
        : allPosts.filter((p) => (p.tags || []).includes(activePostTag));
    return filtered.slice(0, 3);
  }, [allPosts, activePostTag]);

  const activeStep = TRANSPARENCY_STEPS[activeStepIdx];
  const ActiveStepIcon = activeStep.icon;
  const activeStepCount =
    (Array.isArray(stats?.byTahap) ? stats.byTahap : []).find((t) => t.tahap === activeStep.title)
      ?.count ?? 0;

  const handleSelectStageFromDistribution = (idx: number) => {
    setActiveStepIdx(idx);
    const el = document.getElementById('alur-akuntabilitas');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Donut geometry


  const kpis = [
    {
      label: 'Total Laporan Masuk',
      value: stats?.total,
      hint: 'Mencakup 4 kelurahan',
      icon: ClipboardList,
      tone: 'slate' as const,
      meta: 'Semua waktu',
    },
    {
      label: 'Selesai Ditangani',
      value: stats?.selesai,
      hint: stats ? `${resolutionRate}% aduan tuntas` : 'Rasio penyelesaian',
      icon: CheckCircle2,
      tone: 'emerald' as const,
      meta: stats ? `${resolutionRate}%` : '—',
      progress: resolutionRate,
    },
    {
      label: 'Sedang Diproses',
      value: stats?.diproses,
      hint: 'Verifikasi & tindak lanjut',
      icon: Clock,
      tone: 'amber' as const,
      meta: 'Aktif',
    },
    {
      label: 'Prioritas Darurat',
      value: stats?.darurat,
      hint: 'Piket siaga Mako',
      icon: AlertTriangle,
      tone: 'red' as const,
      meta: 'Siaga',
    },
  ];

  return (
    <div className="theme-page-bg">
      {/* Hero */}
      <section className="theme-hero-surface relative isolate overflow-hidden border-b border-emerald-800/30 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="theme-glow-primary absolute -top-40 left-[-10%] h-[520px] w-[520px] rounded-full opacity-45 blur-[130px]" />
          <div className="theme-motif-overlay mask-fade-b absolute inset-0" />
        </div>

        <div className="relative container-shell pt-10 pb-12 sm:pt-14 sm:pb-14 lg:pt-16 lg:pb-16 xl:pt-20 xl:pb-20">
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-10 xl:gap-14">
            {/* Left copy: single column on mobile, editorial lead on desktop */}
            <div className="lg:col-span-7">
              <div className="space-y-6 lg:space-y-7">
                <h1 className="font-display text-[2.15rem] leading-[1.08] font-extrabold tracking-[-0.035em] text-balance text-white sm:text-5xl lg:text-[3.75rem] lg:leading-[1.03] xl:text-[4.25rem]">
                  {getPageText(siteConfig, 'home.heroTitle', 'Laporkan kejadian di')}{' '}
                  <span className="text-mint-300">
                    {getPageText(siteConfig, 'home.heroAccent', 'Mandalajati.')}
                  </span>
                </h1>

                <p className="max-w-xl text-[15px] leading-relaxed text-slate-200/90 sm:text-base lg:max-w-2xl lg:text-lg lg:leading-relaxed">
                  {getPageText(
                    siteConfig,
                    'home.heroDesc',
                    'Sampaikan laporan trantibum, kebencanaan, keamanan lingkungan, atau bantuan sosial langsung ke Satgas Linmas. Melayani warga Jatihandap, Pasir Impun, Sindangjaya, dan Karangpamulang.'
                  )}
                </p>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4 lg:gap-5">
                  {user && user.role !== 'pelapor' ? (
                    <Link
                      to={getDashboardRouteForRole(user.role)}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300 active:bg-mint-200 lg:min-h-[50px] lg:px-7 lg:text-[15px]"
                    >
                      Buka Dashboard Petugas
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      to="/buat-laporan"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300 active:bg-mint-200 lg:min-h-[50px] lg:px-7 lg:text-[15px]"
                    >
                      {getPageText(siteConfig, 'home.ctaPrimary', 'Buat Laporan')}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                  <Link
                    to="/cek-status"
                    className="group inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:border-mint-400/50 hover:bg-white/[0.1] lg:min-h-[50px] lg:px-6 lg:text-[15px]"
                  >
                    <Search className="h-4 w-4 text-mint-300" aria-hidden="true" />
                    {getPageText(siteConfig, 'home.ctaSecondary', 'Lacak Laporan')}
                  </Link>
                </div>
              </div>
            </div>

            {/* Right desktop command panel: aligned with left copy */}
            <aside
              className="hidden lg:col-span-5 lg:block"
              aria-label="Panel Ringkasan Cepat Layanan"
            >
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-ink-950/80">
                {/* Panel header */}
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
                  <div>
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-mint-300 uppercase">
                      Ringkasan Data Real-Time
                    </p>
                    <h2 className="font-display mt-0.5 text-sm font-bold text-white">
                      Pusat Layanan Mandalajati
                    </h2>
                  </div>
                  <Link
                    to="/statistik"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-mint-300 transition-colors hover:bg-white/[0.12]"
                  >
                    Statistik
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {/* Live metrics from real API */}
                <div className="grid grid-cols-2 divide-x divide-y divide-white/10 border-b border-white/10">
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">Total Masuk</p>
                    <p className="font-display mt-0.5 text-2xl font-extrabold text-white tabular-nums">
                      {stats ? <CountUp value={stats.total} /> : '—'}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">Selesai Ditangani</p>
                    <p className="font-display mt-0.5 text-2xl font-extrabold text-mint-300 tabular-nums">
                      {stats ? <CountUp value={stats.selesai} /> : '—'}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">Sedang Diproses</p>
                    <p className="font-display mt-0.5 text-2xl font-extrabold text-amber-300 tabular-nums">
                      {stats ? <CountUp value={stats.diproses} /> : '—'}
                    </p>
                  </div>
                  <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-400">Rasio Tuntas</p>
                    <p className="font-display mt-0.5 text-2xl font-extrabold text-emerald-300 tabular-nums">
                      {stats ? `${resolutionRate}%` : '—'}
                    </p>
                  </div>
                </div>

                {/* Direct ticket lookup form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = quickTicket.trim().toUpperCase();
                    navigate(cleaned ? `/cek-status/${encodeURIComponent(cleaned)}` : '/cek-status');
                  }}
                  className="space-y-2 border-b border-white/10 px-5 py-3"
                >
                  <label
                    htmlFor="hero-quick-ticket"
                    className="block font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-300 uppercase"
                  >
                    Cek Nomor Tiket Cepat
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="hero-quick-ticket"
                      type="text"
                      value={quickTicket}
                      onChange={(e) => setQuickTicket(e.target.value)}
                      placeholder="Contoh: SMJ-2026-0001"
                      className="min-h-[38px] min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.08] px-3 py-1.5 font-mono text-xs text-white uppercase placeholder:font-sans placeholder:text-slate-400 placeholder:normal-case focus:border-mint-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-mint-400 px-3.5 py-1.5 text-xs font-bold text-ink-950 transition-colors hover:bg-mint-300"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      Lacak
                    </button>
                  </div>
                </form>

                {/* Desktop quick destinations */}
                <div className="grid grid-cols-2 gap-1.5 p-3">
                  <Link
                    to="/peta-rawan-bencana"
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:border-mint-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <MapIcon className="h-3.5 w-3.5 shrink-0 text-mint-300" aria-hidden="true" />
                    <span className="truncate">Peta Bencana</span>
                  </Link>
                  <Link
                    to="/darurat"
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:border-rose-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <PhoneCall className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
                    <span className="truncate">Nomor Darurat</span>
                  </Link>
                  <Link
                    to="/layanan-pengaduan-langsung"
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">Live Chat Piket</span>
                  </Link>
                  <Link
                    to="/panduan"
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] font-semibold text-slate-200 transition-colors hover:border-mint-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
                    <span className="truncate">Panduan Warga</span>
                  </Link>
                </div>
              </div>
            </aside>
          </div>

          {/* Operational facts */}
          {isSectionVisible(siteConfig, 'home.factsStrip') && (
          <div
            className="relative mt-12 grid grid-cols-2 gap-y-6 border-t border-white/25 pt-7 md:grid-cols-4 lg:mt-16 lg:pt-8"
          >
            {[
              { icon: Clock, title: 'Piket Siaga', value: '24 Jam' },
              { icon: MapPin, title: 'Wilayah Layanan', value: '4 Kelurahan' },
              { icon: ShieldCheck, title: 'Privasi Pelapor', value: 'Terlindungi' },
              { icon: QrCode, title: 'Resi Digital', value: 'QR Code' },
            ].map(({ icon: Icon, title, value }, index) => (
              <div
                key={title}
                className={`flex items-center gap-3 px-1 lg:gap-4 ${
                  index !== 0 ? 'md:border-l md:border-white/25 md:pl-6 lg:pl-8' : ''
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.07] text-mint-300 lg:h-11 lg:w-11">
                  <Icon className="h-4 w-4 lg:h-5 lg:w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-medium tracking-wide text-emerald-100/80 uppercase lg:text-[11px]">
                    {title}
                  </p>
                  <p className="text-sm font-bold text-white lg:text-base">{value}</p>
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      </section>

      {/* Service ticker */}
      {isSectionVisible(siteConfig, 'home.ticker') && (() => {
        const customLines = (siteConfig.pageTexts?.['home.tickerItems'] || '')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const tickerList = customLines.length > 0 ? customLines : SERVICE_TICKER;
        return (
          <div className="theme-strip-dark relative overflow-hidden border-y border-emerald-800/30 py-3.5 text-emerald-50/90">
            <div className="marquee">
              <div className="marquee-track items-center">
                {[0, 1].map((halfIdx) => (
                  <div key={halfIdx} className="flex shrink-0 items-center gap-8 pr-8">
                    {[...tickerList, ...tickerList].map((item, idx) => (
                      <span
                        key={`${halfIdx}-${item}-${idx}`}
                        className="flex shrink-0 items-center gap-8 text-xs font-medium tracking-normal whitespace-nowrap"
                      >
                        {item}
                        <ShieldCheck className="h-3 w-3 text-mint-400/75" />
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Analytics: civic editorial ledger across all 8 themes */}
      {(showAnalytics || showHeatmap) && (
      <section className="relative bg-white">
        <div className="container-shell py-16 sm:py-20">
          {showAnalytics && (
          <>
          <Reveal>
            <SectionHeading
              eyebrow="Analitik Kinerja Wilayah"
              title={
                <>
                  Rekap aduan yang bisa <span className="text-gradient-ink">Anda cek.</span>
                </>
              }
              description="Jumlah laporan masuk, yang sudah selesai, dan sebaran aduan di 4 kelurahan Kecamatan Mandalajati."
              action={
                <Link
                  to="/statistik"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:border-emerald-700 hover:text-emerald-800"
                >
                  Lihat Statistik Lengkap
                  <ArrowUpRight className="h-4 w-4 text-emerald-700" />
                </Link>
              }
            />
          </Reveal>

          {/* Unified institutional KPI card (opaque surface prevents background motif bleed) */}
          <div className="relative z-10 mt-7 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
            {/* Metadata header bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold tracking-[0.06em] text-slate-700 uppercase">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                <span className="truncate">Basis Data Laporan Warga · Kec. Mandalajati</span>
              </div>
              <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                {stats ? `${totalReports} entri · Real-time` : 'Memuat data...'}
              </span>
            </div>

            {/* KPI grid: 2x2 on mobile, 4-column horizontal row on desktop */}
            <div className="grid grid-cols-2 lg:grid-cols-4">
              {kpis.map((kpi, index) => {
                const Icon = kpi.icon;
                const accentBar =
                  kpi.tone === 'emerald'
                    ? 'bg-emerald-600'
                    : kpi.tone === 'amber'
                      ? 'bg-amber-500'
                      : kpi.tone === 'red'
                        ? 'bg-rose-600'
                        : 'bg-ink-900';
                const iconBox =
                  kpi.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : kpi.tone === 'amber'
                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                      : kpi.tone === 'red'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-slate-100 text-ink-900';
                const metaBadge =
                  kpi.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : kpi.tone === 'amber'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : kpi.tone === 'red'
                        ? 'border-rose-200 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-slate-100 text-slate-700';

                return (
                  <div
                    key={kpi.label}
                    className={`relative flex flex-col justify-between p-4 sm:p-5 lg:p-6 ${
                      index % 2 === 1 ? 'border-l border-slate-200' : ''
                    } ${index >= 2 ? 'border-t border-slate-200 lg:border-t-0' : ''} ${
                      index > 0 ? 'lg:border-l lg:border-slate-200' : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[3px] ${accentBar}`}
                    />

                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold leading-snug text-slate-600">
                          {kpi.label}
                        </p>
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${iconBox}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="font-display mt-3 text-3xl font-extrabold tracking-tight text-ink-950 tabular-nums sm:text-4xl lg:text-[2.6rem]">
                        {kpi.value === undefined ? '—' : <CountUp value={kpi.value} />}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11px] font-medium leading-snug text-slate-500">
                          {kpi.hint}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${metaBadge}`}
                        >
                          {kpi.meta}
                        </span>
                      </div>
                      {typeof kpi.progress === 'number' && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full w-full origin-left rounded-full bg-emerald-600 transition-transform duration-700 ease-out"
                            style={{ transform: `scaleX(${Math.max(0, Math.min(1, kpi.progress / 100))})` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          </>
          )}

          {/* Peta Heatmap Geospasial */}
          {showHeatmap && (
          <Reveal delay={0.08}>
            <div
              id="peta-rawan"
              className={`${showAnalytics ? 'mt-10 border-t-2 border-ink-950 pt-5' : ''} scroll-mt-24`}
            >
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                    Pemetaan Geospasial Wilayah
                  </p>
                  <h3 className="font-display mt-1 text-base font-bold text-ink-950 lg:text-lg">
                    Peta Heatmap &amp; Sebaran Kejadian
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Visualisasi kepadatan laporan warga (identitas disamarkan) dan kantor resmi
                    se-Kecamatan Mandalajati.
                  </p>
                </div>
                <Link
                  to="/statistik"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
                >
                  Lihat Analisis Lengkap
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div ref={mapContainerRef} className="min-h-[280px] sm:min-h-[340px]">
                {shouldLoadMap ? (
                  <Suspense
                    fallback={
                      <div className="flex h-[280px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-xs font-medium text-slate-500 sm:h-[340px]">
                        Memuat peta heatmap interaktif...
                      </div>
                    }
                  >
                    <DistrictReportMap reports={mapReports} compact />
                  </Suspense>
                ) : (
                  <div className="flex h-[280px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-xs font-medium text-slate-500 sm:h-[340px]">
                    Peta heatmap dimuat saat Anda menggulir ke area ini.
                  </div>
                )}
              </div>
            </div>
          </Reveal>
          )}
        </div>
      </section>
      )}

      {/* Process */}
      {isSectionVisible(siteConfig, 'home.workflow') && (
      <section
        id="alur-akuntabilitas"
        className="relative scroll-mt-20 border-y border-slate-200/70 theme-page-bg"
      >
        <div className="container-shell py-10 sm:py-12">
          <Reveal>
            <SectionHeading
              eyebrow="Alur Akuntabilitas Publik"
              title={
                <>
                  Lima tahap yang bisa Anda{' '}
                  <span className="text-gradient-ink">awasi sendiri.</span>
                </>
              }
              description="Setiap laporan tercatat secara digital dari pengajuan hingga tuntas. Pilih tahap untuk melihat pelaksana dan bukti resminya."
              action={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                    disabled={activeStepIdx === 0}
                    aria-label="Tahap sebelumnya"
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:border-emerald-300 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[54px] text-center font-mono text-xs font-bold text-slate-700 tabular-nums">
                    0{activeStepIdx + 1} / 0{TRANSPARENCY_STEPS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveStepIdx((i) => Math.min(TRANSPARENCY_STEPS.length - 1, i + 1))
                    }
                    disabled={activeStepIdx === TRANSPARENCY_STEPS.length - 1}
                    aria-label="Tahap berikutnya"
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:border-emerald-300 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              }
            />
          </Reveal>

          {/* Compact architectural stepper + formal institutional dossier */}
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
            {/* Precision progress hairline */}
            <div className="h-[3px] w-full bg-slate-100" aria-hidden="true">
              <div
                className="h-full w-full origin-left bg-gradient-to-r from-emerald-600 to-mint-400 transition-transform duration-500 ease-out"
                style={{
                  transform: `scaleX(${(activeStepIdx + 1) / TRANSPARENCY_STEPS.length})`,
                }}
              />
            </div>

            {/* Institutional metadata strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2 sm:px-5">
              <div className="flex min-w-0 items-center gap-2 font-mono text-[10px] font-bold tracking-[0.1em] text-slate-600 uppercase">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
                <span className="truncate">Standar Prosedur Layanan · Kec. Mandalajati</span>
              </div>
              <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 tabular-nums">
                Tahap 0{activeStepIdx + 1}/0{TRANSPARENCY_STEPS.length} ·{' '}
                {Math.round(((activeStepIdx + 1) / TRANSPARENCY_STEPS.length) * 100)}%
              </span>
            </div>

            {/* Stepper rail: horizontal snap scroll on mobile, connected 5-column grid on desktop */}
            <div
              role="tablist"
              aria-label="Tahap alur penanganan laporan"
              className="flex snap-x snap-mandatory overflow-x-auto border-b border-slate-200 md:grid md:grid-cols-5 md:overflow-visible"
            >
              {TRANSPARENCY_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === activeStepIdx;
                const isPassed = idx < activeStepIdx;
                const stepCount =
                  stats && Array.isArray(stats.byTahap)
                    ? stats.byTahap.find((t) => t.tahap === step.title)?.count ?? 0
                    : null;

                return (
                  <button
                    key={step.num}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveStepIdx(idx)}
                    className={`group relative flex min-h-[60px] shrink-0 snap-start cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors sm:px-4 md:min-w-0 ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      isActive
                        ? 'bg-ink-950 text-white'
                        : isPassed
                          ? 'bg-emerald-50/40 text-ink-950 hover:bg-emerald-50/70'
                          : 'bg-white text-ink-950 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isActive
                          ? 'border-mint-400/40 bg-mint-400 text-ink-950'
                          : isPassed
                            ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                            : 'border-slate-200 bg-slate-100 text-slate-600 group-hover:border-emerald-200 group-hover:bg-emerald-50 group-hover:text-emerald-800'
                      }`}
                    >
                      {isPassed ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`font-mono text-[10px] leading-none font-bold tabular-nums ${
                            isActive
                              ? 'text-mint-300'
                              : isPassed
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {step.num}
                        </span>
                        {stepCount !== null && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] leading-none font-bold tabular-nums ${
                              isActive
                                ? 'bg-white/10 text-mint-200'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {stepCount}
                          </span>
                        )}
                      </div>
                      <span className="mt-1 block truncate text-xs font-bold whitespace-nowrap">
                        {step.title}
                      </span>
                    </div>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] bg-mint-400"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active stage dossier panel with subtle architectural grid texture */}
            <div
              key={activeStep.num}
              role="tabpanel"
              className="relative overflow-hidden bg-ink-950 p-4 text-white sm:p-5 lg:px-6 lg:py-5"
            >
              {/* Subtle blueprint dot matrix */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.14]"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(148, 163, 184, 0.55) 1px, transparent 1px)',
                  backgroundSize: '18px 18px',
                }}
              />
              {/* Oversized architectural watermark numeral */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-5 -bottom-4 font-display text-[6.5rem] leading-none font-black tracking-tighter text-white/[0.04] select-none sm:text-[7.5rem]"
              >
                {activeStep.num}
              </span>

              <div className="relative grid items-center gap-4 lg:grid-cols-12 lg:gap-6">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.12em] uppercase">
                    <span className="rounded border border-mint-400/35 bg-mint-400/12 px-2 py-0.5 text-mint-300">
                      Fase {activeStep.num} / 0{TRANSPARENCY_STEPS.length}
                    </span>
                    <span className="text-slate-400 tabular-nums">
                      {stats ? `${activeStepCount} laporan tercatat` : 'Memuat status fase...'}
                    </span>
                  </div>

                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/12 text-mint-300">
                      <ActiveStepIcon className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-extrabold tracking-tight sm:text-lg">
                        {activeStep.title}
                      </h3>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                        {activeStep.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    <Link
                      to={
                        activeStep.ctaTo === '/buat-laporan' && user && user.role !== 'pelapor'
                          ? getDashboardRouteForRole(user.role)
                          : activeStep.ctaTo
                      }
                      className="group inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-mint-400 px-4 py-2 text-xs font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300"
                    >
                      {activeStep.ctaTo === '/buat-laporan' && user && user.role !== 'pelapor'
                        ? 'Buka Dashboard Petugas'
                        : activeStep.ctaLabel}
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>

                {/* Structured institutional specification card */}
                <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/12 bg-white/[0.04] lg:col-span-5">
                  <div className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-mint-300">
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                        Pelaksana Tahap
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-white sm:text-[13px]">
                        {activeStep.actor}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] text-mint-300">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                        Bukti &amp; Output Resmi
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-slate-300">
                        {activeStep.output}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-white/[0.02] px-4 py-2">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      {TRANSPARENCY_STEPS.map((s, i) => (
                        <span
                          key={s.num}
                          className={`h-1.5 rounded-full transition-all ${
                            i === activeStepIdx
                              ? 'w-5 bg-mint-400'
                              : i < activeStepIdx
                                ? 'w-1.5 bg-emerald-500/80'
                                : 'w-1.5 bg-white/20'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                        disabled={activeStepIdx === 0}
                        aria-label="Sebelumnya"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-slate-200 transition-colors hover:border-mint-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveStepIdx((i) => Math.min(TRANSPARENCY_STEPS.length - 1, i + 1))
                        }
                        disabled={activeStepIdx === TRANSPARENCY_STEPS.length - 1}
                        aria-label="Berikutnya"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 text-slate-200 transition-colors hover:border-mint-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* News */}
      {showNews && (
      <section className="bg-white">
        <div className="container-shell py-16 sm:py-20">
          <Reveal>
            <SectionHeading
              eyebrow="Berita & Pengumuman Resmi"
              title={
                <>
                  Kabar terbaru dari <span className="text-gradient-ink">lapangan.</span>
                </>
              }
              description="Dokumentasi kegiatan, imbauan keamanan, dan informasi layanan dari Satgas Linmas Kecamatan Mandalajati."
              action={
                <Link
                  to={
                    activePostTag === 'Semua'
                      ? '/informasi-publik'
                      : `/informasi-publik?tag=${encodeURIComponent(activePostTag)}`
                  }
                  className="group inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs font-semibold whitespace-nowrap text-emerald-900 transition-all hover:border-emerald-300 hover:bg-emerald-100/80"
                >
                  Semua Informasi
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              }
            />
          </Reveal>

          {availableTags.length > 1 && (
            <div className="mt-7 -mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              <div
                role="tablist"
                aria-label="Filter kategori berita"
                className="inline-flex min-w-full items-center gap-2 rounded-2xl border border-slate-200/85 bg-slate-50/90 p-1.5 sm:flex sm:flex-wrap"
              >
                {availableTags.map((tag) => {
                  const meta = getPublicCategoryMeta(tag);
                  const CatIcon = meta.icon;
                  const isActive = activePostTag === tag;
                  const count = tagCounts[tag] ?? 0;
                  return (
                    <button
                      key={tag}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActivePostTag(tag)}
                      className={`group inline-flex min-h-[44px] sm:min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                        isActive
                          ? 'bg-ink-950 text-white'
                          : 'bg-white/80 text-slate-600 ring-1 ring-slate-200/80 hover:bg-white hover:text-ink-950 hover:ring-emerald-300'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                          isActive ? 'bg-mint-400/20 text-mint-300' : `${meta.accentBg} ${meta.accentText}`
                        }`}
                      >
                        <CatIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>{tag}</span>
                      <span
                        className={`font-mono text-[10px] font-bold tabular-nums ${
                          isActive ? 'text-mint-300' : 'text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {allPosts.length === 0 ? (
            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-3xl bg-slate-100 lg:col-span-7" />
              <div className="space-y-4 lg:col-span-5">
                <div className="h-[7.5rem] animate-pulse rounded-3xl bg-slate-100" />
                <div className="h-[7.5rem] animate-pulse rounded-3xl bg-slate-100" />
              </div>
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="mt-10 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Belum ada informasi pada kategori ini.
              </p>
              <button
                type="button"
                onClick={() => setActivePostTag('Semua')}
                className="mt-3 cursor-pointer rounded-xl bg-ink-950 px-4 py-2 text-xs font-bold text-white"
              >
                Tampilkan semua
              </button>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
              {visiblePosts[0] && (
                <Reveal className="lg:col-span-7">
                  <Link
                    to={`/informasi-publik/${visiblePosts[0].slug}`}
                    className="group relative flex h-full min-h-[400px] flex-col justify-end overflow-hidden rounded-3xl border border-ink-900 bg-ink-950 p-6 text-white sm:min-h-[440px] sm:p-8 lg:min-h-[500px] lg:p-10"
                  >
                    {visiblePosts[0].gambarUrl ? (
                      <img
                        src={visiblePosts[0].gambarUrl}
                        alt={visiblePosts[0].judul}
                        width={800}
                        height={500}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-emerald-900 via-ink-900 to-ink-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/65 to-ink-950/5" />

                    <div className="relative z-10 space-y-3 lg:space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-ink-950/85 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-mint-300 uppercase">
                          <Newspaper className="h-3 w-3" />
                          Sorotan Utama
                        </span>
                        {visiblePosts[0].tags[0] && (
                          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-200">
                            {visiblePosts[0].tags[0]}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display max-w-2xl text-xl leading-snug font-extrabold text-balance transition-colors group-hover:text-mint-300 sm:text-2xl lg:text-3xl lg:leading-tight">
                        {visiblePosts[0].judul}
                      </h3>
                      <p className="max-w-xl text-sm leading-relaxed text-slate-300 line-clamp-2 lg:text-base lg:line-clamp-3">
                        {visiblePosts[0].deskripsi}
                      </p>
                      <div className="flex items-center justify-between border-t border-white/15 pt-4 text-[11px] lg:text-xs">
                        <span className="flex items-center gap-2 text-slate-300">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-mint-300">
                            <UserCheck className="h-3 w-3" />
                          </span>
                          {visiblePosts[0].authorName}
                          <span className="text-slate-500">·</span>
                          {formatDateIndo(visiblePosts[0].createdAt)}
                        </span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mint-400 text-ink-950 transition-transform duration-300 group-hover:rotate-45 lg:h-11 lg:w-11">
                          <ArrowUpRight className="h-4 w-4 lg:h-5 lg:w-5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              )}

              {visiblePosts.length > 1 && (
                <div className="flex flex-col gap-5 lg:col-span-5 lg:gap-6">
                  {visiblePosts.slice(1).map((post, i) => (
                    <Reveal key={post.id} delay={0.1 + i * 0.08} className="flex-1">
                      <Link
                        to={`/informasi-publik/${post.slug}`}
                        className="group flex h-full flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-700/50 sm:p-6"
                      >
                        <div className="flex items-start gap-4 lg:gap-5">
                          {post.gambarUrl ? (
                            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 lg:h-28 lg:w-36">
                              <img
                                src={post.gambarUrl}
                                alt={post.judul}
                                width={320}
                                height={240}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            </div>
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white font-mono text-xs font-bold text-emerald-800 lg:h-20 lg:w-20 lg:text-sm">
                              0{i + 2}
                            </div>
                          )}
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 lg:text-[11px]">
                              <span>{formatDateIndo(post.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-800">
                                {post.tags[0] || 'Pengumuman'}
                              </span>
                            </div>
                            <h3 className="font-display text-base leading-snug font-bold text-ink-950 transition-colors group-hover:text-emerald-900 sm:text-lg">
                              {post.judul}
                            </h3>
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 lg:text-[13px]">
                              {post.deskripsi}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200/70 pt-3 text-[11px] lg:text-xs">
                          <span className="truncate text-slate-500">{post.authorName}</span>
                          <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-800">
                            Baca
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </Link>
                    </Reveal>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
      )}

      {/* Quick access */}
      <section className="border-t border-slate-200/70 bg-[#eef3ee]">
        <div className="container-shell py-8 md:py-9">
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            <Reveal>
              <Link
                to="/buat-laporan"
                className="group flex h-full items-center gap-3.5 rounded-xl bg-ink-950 px-4 py-3.5 text-white transition-colors hover:bg-ink-900"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-mint-400 text-ink-950">
                  <FileEdit className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wide text-mint-300 uppercase">
                    Formulir warga
                  </span>
                  <span className="font-display block truncate text-sm font-bold text-white lg:text-[15px]">
                    Buat laporan pengaduan
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-300">
                    Kirim aduan disertai foto dan titik lokasi.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-mint-300 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </Reveal>

            <Reveal delay={0.07}>
              <Link
                to="/cek-status"
                className="group flex h-full items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-emerald-700/50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-100">
                  <Search className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
                    Pelacakan publik
                  </span>
                  <span className="font-display block truncate text-sm font-bold text-ink-950 lg:text-[15px]">
                    Cek status laporan Anda
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    Lacak nomor tiket atau pindai QR resi.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-700" aria-hidden="true" />
              </Link>
            </Reveal>

            <Reveal delay={0.14}>
              <Link
                to="/layanan-pengaduan-langsung"
                className="group flex h-full items-center gap-3.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-amber-600/50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 transition-colors group-hover:bg-amber-100">
                  <MessageSquareText className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wide text-amber-700 uppercase">
                    Respon cepat
                  </span>
                  <span className="font-display block truncate text-sm font-bold text-ink-950 lg:text-[15px]">
                    Pengaduan langsung
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    Obrolan langsung dengan admin piket Mako.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-600" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
      <Suspense fallback={null}>
        <HomePopupModal />
      </Suspense>
    </div>
  );
}
