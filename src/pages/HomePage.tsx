import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { getPublicCategoryMeta } from '../lib/publicInfoCategories';
import { getPageText, isSectionVisible, usePublicSiteConfig } from '../lib/siteConfig';
import { PublicPost, ReportStats, TahapLaporan } from '../types';
import { CountUp, Reveal, SectionHeading, SpotlightCard } from '../components/ui/motion';
import { HomePopupModal } from '../components/HomePopupModal';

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
  const [allPosts, setAllPosts] = useState<PublicPost[]>([]);
  const [activeKelurahan, setActiveKelurahan] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activePostTag, setActivePostTag] = useState<string>('Semua');

  const fetchPublicStats = useCallback((bypassCache = false) => {
    apiFetch<ReportStats>('/api/reports/public-stats', bypassCache ? { cache: 'no-store' } : undefined)
      .then(setStats)
      .catch(() => null);
  }, []);

  const fetchPublicPosts = useCallback((bypassCache = false) => {
    apiFetch<{ posts?: PublicPost[] }>('/api/posts', bypassCache ? { cache: 'no-store' } : undefined)
      .then((res) => setAllPosts(Array.isArray(res?.posts) ? res.posts : []))
      .catch(() => null);
  }, []);

  useEffect(() => {
    fetchPublicStats(false);
    fetchPublicPosts(false);
  }, [fetchPublicStats, fetchPublicPosts]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'report:created' || evt.type === 'report:updated' || evt.type === 'stats:changed') {
        fetchPublicStats(true);
      }
      if (evt.type === 'posts:updated') {
        fetchPublicPosts(true);
      }
    });
  }, [subscribeWsEvent, fetchPublicStats, fetchPublicPosts]);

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
      badge: 'Semua waktu',
    },
    {
      label: 'Selesai Ditangani',
      value: stats?.selesai,
      hint: stats ? `${resolutionRate}% dari total aduan tuntas` : 'Rasio penyelesaian',
      icon: CheckCircle2,
      tone: 'emerald' as const,
      badge: stats ? `${resolutionRate}%` : '—',
      progress: resolutionRate,
    },
    {
      label: 'Sedang Diproses',
      value: stats?.diproses,
      hint: 'Verifikasi & tindak lanjut petugas',
      icon: Clock,
      tone: 'amber' as const,
      badge: 'Aktif',
    },
    {
      label: 'Prioritas Darurat',
      value: stats?.darurat,
      hint: 'Ditangani piket siaga Mako',
      icon: AlertTriangle,
      tone: 'red' as const,
      badge: 'Siaga',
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

        <div className="relative container-shell pt-10 pb-14 sm:pt-14 sm:pb-16 lg:pt-20 lg:pb-24 xl:pt-24 xl:pb-28">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12 xl:gap-16">
            {/* Left Copy — focused single column on mobile, editorial lead on desktop */}
            <div className="lg:col-span-7">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-6 lg:space-y-8"
              >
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
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300 active:bg-mint-200 lg:min-h-[52px] lg:px-7 lg:text-[15px]"
                    >
                      Buka Dashboard Petugas
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link
                      to="/buat-laporan"
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-mint-400 px-6 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300 active:bg-mint-200 lg:min-h-[52px] lg:px-7 lg:text-[15px]"
                    >
                      {getPageText(siteConfig, 'home.ctaPrimary', 'Buat Laporan')}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                  <Link
                    to="/cek-status"
                    className="group inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-5 py-3 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:border-mint-400/50 hover:bg-white/[0.1] lg:min-h-[52px] lg:px-6 lg:text-[15px]"
                  >
                    <Search className="h-4 w-4 text-mint-300" aria-hidden="true" />
                    {getPageText(siteConfig, 'home.ctaSecondary', 'Lacak Laporan')}
                  </Link>
                </div>
              </motion.div>
            </div>

            {/* Right Desktop Command Panel — hidden on mobile so phone hero stays compact & fast */}
            <motion.aside
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="hidden lg:col-span-5 lg:block"
              aria-label="Panel Ringkasan Cepat Layanan"
            >
              <div className="overflow-hidden rounded-3xl border border-white/15 bg-ink-950/75 shadow-[0_32px_80px_-32px_rgba(0,0,0,0.65)]">
                {/* Panel header */}
                <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                  <div>
                    <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-mint-300 uppercase">
                      Ringkasan Data Real-Time
                    </p>
                    <h2 className="font-display mt-0.5 text-base font-bold text-white">
                      Pusat Layanan Mandalajati
                    </h2>
                  </div>
                  <Link
                    to="/statistik"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-mint-300 transition-colors hover:bg-white/[0.12]"
                  >
                    Statistik
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {/* Live metrics from real API */}
                <div className="grid grid-cols-2 divide-x divide-y divide-white/10 border-b border-white/10">
                  <div className="p-5">
                    <p className="text-[11px] font-medium text-slate-400">Total Masuk</p>
                    <p className="font-display mt-1 text-2xl font-extrabold text-white tabular-nums xl:text-3xl">
                      {stats ? <CountUp value={stats.total} /> : '—'}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-medium text-slate-400">Selesai Ditangani</p>
                    <p className="font-display mt-1 text-2xl font-extrabold text-mint-300 tabular-nums xl:text-3xl">
                      {stats ? <CountUp value={stats.selesai} /> : '—'}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-medium text-slate-400">Sedang Diproses</p>
                    <p className="font-display mt-1 text-2xl font-extrabold text-amber-300 tabular-nums xl:text-3xl">
                      {stats ? <CountUp value={stats.diproses} /> : '—'}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-medium text-slate-400">Rasio Tuntas</p>
                    <p className="font-display mt-1 text-2xl font-extrabold text-emerald-300 tabular-nums xl:text-3xl">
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
                  className="space-y-2.5 border-b border-white/10 px-6 py-4"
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
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2 font-mono text-xs text-white uppercase placeholder:font-sans placeholder:text-slate-400 placeholder:normal-case focus:border-mint-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-mint-400 px-4 py-2 text-xs font-bold text-ink-950 transition-colors hover:bg-mint-300"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      Lacak
                    </button>
                  </div>
                </form>

                {/* Desktop quick destinations */}
                <div className="grid grid-cols-2 gap-2 p-4">
                  <Link
                    to="/peta-rawan-bencana"
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-mint-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <MapIcon className="h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
                    <span className="truncate">Peta Bencana</span>
                  </Link>
                  <Link
                    to="/darurat"
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-rose-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <PhoneCall className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                    <span className="truncate">Nomor Darurat</span>
                  </Link>
                  <Link
                    to="/layanan-pengaduan-langsung"
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                    <span className="truncate">Live Chat Piket</span>
                  </Link>
                  <Link
                    to="/panduan"
                    className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-mint-400/40 hover:bg-white/[0.09] hover:text-white"
                  >
                    <BookOpen className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <span className="truncate">Panduan Warga</span>
                  </Link>
                </div>
              </div>
            </motion.aside>
          </div>

          {/* Operational facts */}
          {isSectionVisible(siteConfig, 'home.factsStrip') && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.7 }}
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
          </motion.div>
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

      {/* Analytics — Civic Editorial Ledger (theme-aware across all 8 themes) */}
      {isSectionVisible(siteConfig, 'home.analytics') && (
      <section className="relative bg-white">
        <div className="container-shell py-16 sm:py-20">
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

          {/* Institutional data source metadata bar */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span className="font-mono font-semibold tracking-[0.08em] text-slate-600 uppercase">
              Sumber: Basis Data Laporan Warga · Kec. Mandalajati
            </span>
            <span className="font-mono tabular-nums">
              {stats ? `${totalReports} entri terverifikasi · Real-time` : 'Memuat ringkasan data...'}
            </span>
          </div>

          {/* Single unified KPI ledger strip: 2x2 on mobile, 4-column horizontal row on desktop */}
          <div className="mt-2 grid grid-cols-2 border-y-2 border-ink-950 bg-white lg:grid-cols-4">
            {kpis.map((kpi, index) => (
              <div
                key={kpi.label}
                className={`flex flex-col justify-between py-5 sm:py-6 ${
                  index % 2 === 1 ? 'border-l border-slate-200 pl-4 sm:pl-6' : 'pr-4 sm:pr-6'
                } ${index >= 2 ? 'border-t border-slate-200 lg:border-t-0' : ''} ${
                  index > 0 ? 'lg:border-l lg:border-slate-300 lg:pl-6' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-600">{kpi.label}</p>
                    <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                      0{index + 1}
                    </span>
                  </div>
                  <p className="font-display mt-2.5 text-3xl font-extrabold tracking-tight text-ink-950 tabular-nums sm:text-4xl lg:text-[2.75rem]">
                    {kpi.value === undefined ? '—' : <CountUp value={kpi.value} />}
                  </p>
                </div>
                <div className="mt-3">
                  <p className="text-xs leading-snug text-slate-500">
                    {kpi.hint}
                    {kpi.badge ? (
                      <span className="ml-1.5 font-mono font-bold text-emerald-800 tabular-nums">
                        ({kpi.badge})
                      </span>
                    ) : null}
                  </p>
                  {typeof kpi.progress === 'number' && (
                    <div className="mt-2.5 h-1.5 w-full max-w-[200px] overflow-hidden bg-slate-200">
                      <motion.div
                        initial={{ width: 0 }}
                        whileInView={{ width: `${kpi.progress}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full bg-emerald-700"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Two-column institutional analytical tables */}
          <div className="mt-12 grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Distribusi Tahapan Penanganan */}
            <Reveal delay={0.08} className="lg:col-span-7">
              <div className="border-t-2 border-ink-950 pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                      Indikator 01 · Alur Penanganan
                    </p>
                    <h3 className="font-display mt-1 text-base font-bold text-ink-950 lg:text-lg">
                      Distribusi Tahapan Penanganan
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Proporsi seluruh laporan pada 5 tahapan resmi. Pilih baris untuk melihat detail alur.
                    </p>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    {topCategory ? (
                      <span>
                        Dominan:{' '}
                        <strong className="font-semibold text-ink-950">{topCategory.jenis}</strong>
                        <span aria-hidden="true" className="mx-1.5 text-slate-300">
                          ·
                        </span>
                      </span>
                    ) : null}
                    <span className="font-mono font-bold text-ink-950">
                      {stats ? `${totalReports} total` : '—'}
                    </span>
                  </div>
                </div>

                {stats ? (
                  <>
                    {/* Clean flat stacked bar */}
                    <div className="mt-5 flex h-3 w-full overflow-hidden rounded-[2px] bg-slate-100">
                      {totalReports > 0 ? (
                        stats.byTahap.map((item, idx) => {
                          const pct = (item.count / totalReports) * 100;
                          if (pct <= 0) return null;
                          return (
                            <motion.div
                              key={item.tahap}
                              initial={{ width: 0 }}
                              whileInView={{ width: `${pct}%` }}
                              viewport={{ once: true }}
                              transition={{ duration: 0.65, delay: idx * 0.04 }}
                              title={`${item.tahap}: ${item.count} laporan (${Math.round(pct)}%)`}
                              style={{
                                backgroundColor: TAHAP_COLORS[idx % TAHAP_COLORS.length],
                              }}
                              className="h-full"
                            />
                          );
                        })
                      ) : (
                        <div className="h-full w-full bg-slate-200" />
                      )}
                    </div>

                    {totalReports === 0 && (
                      <p className="mt-2.5 text-xs text-slate-500">
                        Belum ada laporan tercatat. Grafik terisi otomatis saat laporan pertama masuk.
                      </p>
                    )}

                    {/* Publication-grade table column header */}
                    <div className="mt-5 flex items-center gap-3 border-b border-slate-300 px-2 pb-2 font-mono text-[10px] font-bold tracking-[0.1em] text-slate-500 uppercase">
                      <span className="w-2.5 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1">Tahapan Resmi</span>
                      <span className="hidden w-28 sm:block lg:w-36">Distribusi</span>
                      <span className="w-10 text-right">Jml</span>
                      <span className="w-11 text-right">Porsi</span>
                    </div>

                    <div className="divide-y divide-slate-200 border-b border-slate-300">
                      {stats.byTahap.map((item, idx) => {
                        const pct =
                          totalReports > 0 ? Math.round((item.count / totalReports) * 100) : 0;
                        const isSelectedStage = activeStepIdx === idx;
                        const color = TAHAP_COLORS[idx % TAHAP_COLORS.length];
                        return (
                          <button
                            key={item.tahap}
                            type="button"
                            onClick={() => handleSelectStageFromDistribution(idx)}
                            className={`flex w-full cursor-pointer items-center gap-3 px-2 py-3 text-left transition-colors ${
                              isSelectedStage
                                ? 'bg-emerald-50/80'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: color }}
                            />
                            <span
                              className={`min-w-0 flex-1 truncate text-xs sm:text-[13px] ${
                                isSelectedStage
                                  ? 'font-bold text-ink-950'
                                  : 'font-medium text-slate-800'
                              }`}
                            >
                              {item.tahap}
                            </span>
                            <div className="hidden h-1.5 w-28 overflow-hidden bg-slate-100 sm:block lg:w-36">
                              <div
                                className="h-full transition-all duration-300"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                            <span className="w-10 text-right font-mono text-xs font-bold text-ink-950 tabular-nums sm:text-sm">
                              {item.count}
                            </span>
                            <span className="w-11 text-right font-mono text-xs text-slate-500 tabular-nums">
                              {pct}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="mt-5 h-44 animate-pulse bg-slate-100" />
                )}
              </div>
            </Reveal>

            {/* Sebaran 4 Kelurahan */}
            <Reveal delay={0.12} className="lg:col-span-5">
              <div className="border-t-2 border-emerald-700 pt-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-emerald-700 uppercase">
                      Indikator 02 · Cakupan Wilayah
                    </p>
                    <h3 className="font-display mt-1 text-base font-bold text-ink-950 lg:text-lg">
                      Sebaran 4 Kelurahan
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selectedKelData
                        ? `Kel. ${selectedKelData.kelurahan}: ${selectedKelData.count} dari ${totalReports} laporan`
                        : `${totalReports} laporan tercatat di wilayah kecamatan`}
                    </p>
                  </div>
                  {selectedKelData && (
                    <button
                      type="button"
                      onClick={() => setActiveKelurahan(null)}
                      className="shrink-0 cursor-pointer text-xs font-semibold text-emerald-700 underline underline-offset-4 hover:text-ink-950"
                    >
                      Reset
                    </button>
                  )}
                </div>

                {stats ? (
                  <>
                    <div className="mt-5 flex items-center justify-between gap-3 border-b border-slate-300 px-2 pb-2 font-mono text-[10px] font-bold tracking-[0.1em] text-slate-500 uppercase">
                      <span>Wilayah Kelurahan</span>
                      <span>Jml · Porsi</span>
                    </div>
                    <div className="divide-y divide-slate-200 border-b border-slate-300">
                      {stats.byKelurahan.map((k) => {
                        const isSelected = activeKelurahan === k.kelurahan;
                        return (
                          <button
                            key={k.kelurahan}
                            type="button"
                            onMouseEnter={() => setActiveKelurahan(k.kelurahan)}
                            onMouseLeave={() => setActiveKelurahan(null)}
                            onClick={() =>
                              setActiveKelurahan((prev) =>
                                prev === k.kelurahan ? null : k.kelurahan
                              )
                            }
                            className={`w-full cursor-pointer px-2 py-3 text-left transition-colors ${
                              isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <span
                                className={`text-xs sm:text-[13px] ${
                                  isSelected
                                    ? 'font-bold text-emerald-900'
                                    : 'font-semibold text-slate-800'
                                }`}
                              >
                                Kel. {k.kelurahan}
                              </span>
                              <span className="shrink-0 font-mono text-xs text-slate-700 tabular-nums">
                                <strong className="font-bold text-ink-950">{k.count}</strong>
                                <span className="mx-1 text-slate-400">·</span>
                                {k.percentage}%
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden bg-slate-100">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  isSelected ? 'bg-emerald-700' : 'bg-emerald-700/80'
                                }`}
                                style={{ width: `${k.percentage}%` }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex items-center justify-between px-2 text-xs">
                      <span className="font-semibold text-slate-600">Total 4 Kelurahan</span>
                      <Link
                        to="/statistik#peta-rawan"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                      >
                        Buka Peta Heatmap
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="mt-5 h-48 animate-pulse bg-slate-100" />
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>
      )}

      {/* Process */}
      {isSectionVisible(siteConfig, 'home.workflow') && (
      <section
        id="alur-akuntabilitas"
        className="relative scroll-mt-20 border-y border-slate-200/70 theme-page-bg"
      >
        <div className="container-shell py-16 sm:py-20">
          <Reveal>
            <SectionHeading
              eyebrow="Alur Akuntabilitas Publik"
              title={
                <>
                  Lima tahap yang bisa Anda{' '}
                  <span className="text-gradient-ink">awasi sendiri.</span>
                </>
              }
              description="Setiap laporan bergerak melalui tahapan yang tercatat. Pilih satu tahap untuk melihat siapa yang bertindak dan bukti apa yang Anda terima."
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
                  <span className="px-1 font-mono text-xs font-semibold text-slate-500 tabular-nums">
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

          <div className="relative mt-10">
            <div
              aria-hidden="true"
              className="absolute top-[22px] right-8 left-8 hidden h-px bg-slate-300/70 lg:block"
            >
              <motion.div
                animate={{
                  width: `${(activeStepIdx / (TRANSPARENCY_STEPS.length - 1)) * 100}%`,
                }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="h-full bg-gradient-to-r from-emerald-600 to-mint-400"
              />
            </div>

            <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:gap-4">
              {TRANSPARENCY_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === activeStepIdx;
                const isPassed = idx < activeStepIdx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`group relative flex cursor-pointer flex-col justify-between gap-5 rounded-2xl border p-4 text-left transition-all duration-300 sm:p-5 lg:p-6 ${
                      isActive
                        ? 'border-ink-950 bg-ink-950 text-white lg:-translate-y-1'
                        : 'border-slate-200 bg-white/95 text-ink-950 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors lg:h-11 lg:w-11 ${
                          isActive
                            ? 'bg-mint-400 text-ink-950'
                            : isPassed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600 group-hover:bg-emerald-50 group-hover:text-emerald-800'
                        }`}
                      >
                        <Icon className="h-4 w-4 lg:h-5 lg:w-5" />
                      </span>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isActive ? 'text-mint-300' : 'text-slate-400'
                        }`}
                      >
                        {step.num}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold sm:text-[15px] lg:text-base">{step.title}</h3>
                      <p
                        className={`mt-1 line-clamp-2 text-[11px] leading-relaxed lg:text-xs ${
                          isActive ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {step.desc}
                      </p>
                    </div>
                    {isActive && (
                      <motion.span
                        layoutId="step-marker"
                        className="absolute inset-x-4 -bottom-px h-[2px] rounded-full bg-gradient-to-r from-mint-400 to-lime-glow"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeStep.num}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative mt-5 overflow-hidden rounded-3xl bg-ink-950 p-6 text-white sm:p-8 lg:mt-6 lg:p-10"
            >

              <div className="relative grid items-center gap-7 lg:grid-cols-12 lg:gap-10">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.14em] text-mint-300 uppercase">
                    <span className="rounded-full border border-mint-400/25 bg-mint-400/10 px-2.5 py-1">
                      Tahap {activeStep.num}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">
                      {stats ? activeStepCount : '—'} laporan pada fase ini
                    </span>
                  </div>
                  <h3 className="font-display flex items-center gap-3 text-xl font-extrabold sm:text-2xl">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-mint-400/15 text-mint-300">
                      <ActiveStepIcon className="h-5 w-5" />
                    </span>
                    {activeStep.title}
                  </h3>
                  <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
                    {activeStep.desc}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <Link
                      to={
                        activeStep.ctaTo === '/buat-laporan' && user && user.role !== 'pelapor'
                          ? getDashboardRouteForRole(user.role)
                          : activeStep.ctaTo
                      }
                      className="group inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-mint-400 px-5 py-2.5 text-xs font-bold whitespace-nowrap text-ink-950 transition-all hover:bg-mint-300"
                    >
                      {activeStep.ctaTo === '/buat-laporan' && user && user.role !== 'pelapor'
                        ? 'Buka Dashboard Petugas'
                        : activeStep.ctaLabel}
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    <div className="flex items-center gap-1.5 sm:hidden">
                      <button
                        type="button"
                        onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                        disabled={activeStepIdx === 0}
                        aria-label="Tahap sebelumnya"
                        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white disabled:opacity-35"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveStepIdx((i) => Math.min(TRANSPARENCY_STEPS.length - 1, i + 1))
                        }
                        disabled={activeStepIdx === TRANSPARENCY_STEPS.length - 1}
                        aria-label="Tahap berikutnya"
                        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white disabled:opacity-35"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
                  <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                      <UserCheck className="h-3.5 w-3.5 text-mint-400" />
                      Pelaksana tahap
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-white">{activeStep.actor}</p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                    <p className="font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                      Yang Anda terima
                    </p>
                    <p className="mt-1.5 text-xs leading-snug font-medium text-slate-300">
                      {activeStep.output}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>
      )}

      {/* News */}
      {isSectionVisible(siteConfig, 'home.news') && (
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
                          isActive ? 'text-mint-300' : 'text-slate-400'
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
                        className="group flex h-full flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white p-5 transition-all hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5 sm:p-6 lg:p-7"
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
        <div className="container-shell py-8 md:py-14 lg:py-16">
          <div className="grid gap-3 md:grid-cols-3 md:gap-4 lg:gap-5">
            <Reveal>
              <Link
                to="/buat-laporan"
                className="group flex h-full items-center gap-3.5 rounded-2xl bg-ink-950 p-4 text-white transition-all hover:bg-ink-900 md:flex-col md:items-stretch md:justify-between md:gap-6 md:rounded-3xl md:p-6 lg:p-7"
              >
                <div className="flex shrink-0 items-center justify-between md:w-full md:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint-400 text-ink-950 md:h-12 md:w-12 md:rounded-2xl">
                    <FileEdit className="h-4.5 w-4.5 md:h-5 md:w-5" aria-hidden="true" />
                  </span>
                  <ArrowRight className="hidden h-5 w-5 shrink-0 text-mint-300 transition-transform group-hover:translate-x-1 md:block" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="hidden text-[11px] font-semibold tracking-wide text-mint-300 uppercase md:block">
                    Formulir warga
                  </span>
                  <span className="font-display block text-sm font-bold text-white md:mt-1 md:text-lg lg:text-xl">
                    Buat laporan pengaduan
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-300 md:mt-1.5 md:text-xs md:leading-relaxed">
                    Kirim aduan disertai foto dan titik lokasi.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-mint-300 transition-transform group-hover:translate-x-1 md:hidden" aria-hidden="true" />
              </Link>
            </Reveal>

            <Reveal delay={0.07}>
              <Link
                to="/cek-status"
                className="group flex h-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5 md:flex-col md:items-stretch md:justify-between md:gap-6 md:rounded-3xl md:p-6 lg:p-7"
              >
                <div className="flex shrink-0 items-center justify-between md:w-full md:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-100 md:h-12 md:w-12 md:rounded-2xl">
                    <Search className="h-4.5 w-4.5 md:h-5 md:w-5" aria-hidden="true" />
                  </span>
                  <ArrowRight className="hidden h-5 w-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-emerald-700 md:block" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="hidden text-[11px] font-semibold tracking-wide text-emerald-700 uppercase md:block">
                    Pelacakan publik
                  </span>
                  <span className="font-display block text-sm font-bold text-ink-950 md:mt-1 md:text-lg lg:text-xl">
                    Cek status laporan Anda
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 md:mt-1.5 md:text-xs md:leading-relaxed">
                    Lacak nomor tiket atau pindai QR resi.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-emerald-700 md:hidden" aria-hidden="true" />
              </Link>
            </Reveal>

            <Reveal delay={0.14}>
              <Link
                to="/layanan-pengaduan-langsung"
                className="group flex h-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:border-amber-300 hover:shadow-lg hover:shadow-amber-950/5 md:flex-col md:items-stretch md:justify-between md:gap-6 md:rounded-3xl md:p-6 lg:p-7"
              >
                <div className="flex shrink-0 items-center justify-between md:w-full md:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 transition-colors group-hover:bg-amber-100 md:h-12 md:w-12 md:rounded-2xl">
                    <MessageSquareText className="h-4.5 w-4.5 md:h-5 md:w-5" aria-hidden="true" />
                  </span>
                  <ArrowRight className="hidden h-5 w-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-amber-600 md:block" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="hidden text-[11px] font-semibold tracking-wide text-amber-700 uppercase md:block">
                    Respon cepat
                  </span>
                  <span className="font-display block text-sm font-bold text-ink-950 md:mt-1 md:text-lg lg:text-xl">
                    Pengaduan langsung
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-500 md:mt-1.5 md:text-xs md:leading-relaxed">
                    Obrolan langsung dengan admin piket Mako.
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-amber-600 md:hidden" aria-hidden="true" />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
      <HomePopupModal />
    </div>
  );
}
