import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileEdit,
  MapPin,
  MessageSquareText,
  Newspaper,
  Radio,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { getPublicCategoryMeta } from '../lib/publicInfoCategories';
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
    output: 'Nomor resi & QR Code otomatis terbit untuk pelacakan real-time.',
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

const KELURAHAN_COLORS = ['#5eeab4', '#60a5fa', '#fbbf24', '#c4b5fd'];
const TAHAP_COLORS = ['#94a3b8', '#60a5fa', '#fbbf24', '#c4b5fd', '#10b981'];

const SERVICE_TICKER = [
  'Trantibum',
  'Kebencanaan',
  'Keamanan Lingkungan',
  'Bantuan Sosial',
  'Patroli Malam',
  'Poskamling',
  'Pohon Tumbang',
  'Banjir & Genangan',
  'Kebakaran',
  'Ketertiban Jalan',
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
  const { user, presence, subscribeWsEvent } = useAuth();
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [allPosts, setAllPosts] = useState<PublicPost[]>([]);
  const [activeKelurahan, setActiveKelurahan] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [activePostTag, setActivePostTag] = useState<string>('Semua');

  const fetchPublicStats = useCallback(() => {
    apiFetch<ReportStats>('/api/reports/public-stats')
      .then(setStats)
      .catch(() => null);
  }, []);

  useEffect(() => {
    fetchPublicStats();
    apiFetch<{ posts: PublicPost[] }>('/api/posts')
      .then((res) => setAllPosts(res.posts))
      .catch(() => null);
  }, [fetchPublicStats]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'report:created' || evt.type === 'report:updated' || evt.type === 'stats:changed') {
        fetchPublicStats();
      }
    });
  }, [subscribeWsEvent, fetchPublicStats]);

  const totalReports = stats?.total || 0;
  const resolutionRate =
    stats && totalReports > 0 ? Math.round((stats.selesai / totalReports) * 100) : 0;

  const selectedKelData = useMemo(() => {
    if (!stats) return null;
    if (activeKelurahan) {
      return stats.byKelurahan.find((k) => k.kelurahan === activeKelurahan) || null;
    }
    return null;
  }, [stats, activeKelurahan]);

  const topCategory = useMemo(() => {
    if (!stats || stats.byJenis.length === 0) return null;
    return [...stats.byJenis].sort((a, b) => b.count - a.count)[0];
  }, [stats]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const p of allPosts) {
      for (const t of p.tags) {
        if (t.trim()) tagSet.add(t.trim());
      }
    }
    return ['Semua', ...Array.from(tagSet).slice(0, 6)];
  }, [allPosts]);

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { Semua: allPosts.length };
    for (const p of allPosts) {
      for (const t of p.tags) {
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
        : allPosts.filter((p) => p.tags.includes(activePostTag));
    return filtered.slice(0, 3);
  }, [allPosts, activePostTag]);

  const activeStep = TRANSPARENCY_STEPS[activeStepIdx];
  const ActiveStepIcon = activeStep.icon;
  const activeStepCount =
    stats?.byTahap.find((t) => t.tahap === activeStep.title)?.count ?? 0;

  const handleSelectStageFromDistribution = (idx: number) => {
    setActiveStepIdx(idx);
    const el = document.getElementById('alur-akuntabilitas');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Donut geometry
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let donutOffsetAccum = 0;

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress = ringCircumference - (resolutionRate / 100) * ringCircumference;

  const kpis = [
    {
      label: 'Total Laporan Masuk',
      value: stats?.total,
      hint: 'Terintegrasi lintas 4 kelurahan',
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
      hint: 'Respons cepat piket siaga Mako',
      icon: AlertTriangle,
      tone: 'red' as const,
      badge: 'Siaga',
    },
  ];

  return (
    <div className="bg-[#f3f6f3]">
      {/* ================= HERO ================= */}
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-[-10%] h-[560px] w-[560px] animate-aurora rounded-full bg-emerald-500/25 blur-[130px]" />
          <div className="absolute top-[10%] right-[-8%] h-[520px] w-[520px] animate-aurora-slow rounded-full bg-mint-400/20 blur-[140px]" />
          <div className="absolute bottom-[-30%] left-[35%] h-[460px] w-[460px] animate-aurora rounded-full bg-lime-glow/10 blur-[130px]" />
          <div className="bg-grid-mint mask-fade-b absolute inset-0 opacity-40" />
          <div className="absolute top-1/4 right-0 h-[420px] w-px bg-gradient-to-b from-transparent via-mint-400/30 to-transparent" />
        </div>

        <div className="relative container-shell pt-7 pb-9 sm:pt-9 sm:pb-10 lg:pt-10 lg:pb-12">
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Copy */}
            <div className="lg:col-span-7">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4 sm:space-y-5"
              >
                <div className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.05] py-1.5 pr-4 pl-1.5 backdrop-blur-md">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-mint-400/15 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-mint-300 uppercase">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-75" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-mint-400" />
                    </span>
                    Live
                  </span>
                  <span className="text-[11px] font-semibold tracking-[0.12em] text-slate-300 uppercase">
                    Satgas Linmas Kecamatan Mandalajati
                  </span>
                </div>

                <h1 className="font-display text-[1.75rem] leading-[1.1] font-extrabold tracking-[-0.035em] text-balance sm:text-4xl lg:text-[3.1rem]">
                  Kejadian di sekitar Anda{' '}
                  <span className="relative inline-block">
                    <span className="text-gradient-mint">layak ditindaklanjuti.</span>
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 1, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute -bottom-1 left-0 h-[3px] w-full origin-left rounded-full bg-gradient-to-r from-mint-400 via-mint-300 to-transparent"
                    />
                  </span>
                </h1>

                <p className="max-w-xl text-[13.5px] leading-relaxed text-slate-300 sm:text-[15px]">
                  Kanal resmi pengaduan gangguan ketenteraman umum, deteksi dini kebencanaan,
                  keamanan lingkungan, dan bantuan sosial untuk warga Jatihandap, Pasir Impun,
                  Sindangjaya, dan Karangpamulang.
                </p>

                <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  {user && user.role !== 'pelapor' ? (
                    <Link
                      to={getDashboardRouteForRole(user.role)}
                      className="btn-shine group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-mint-400 px-5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap text-ink-950 shadow-[0_16px_38px_-18px_rgba(94,234,180,0.75)] transition-all hover:-translate-y-0.5 hover:bg-mint-300"
                    >
                      Buka Dashboard Petugas
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  ) : (
                    <Link
                      to="/buat-laporan"
                      className="btn-shine group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-mint-400 px-5 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap text-ink-950 shadow-[0_16px_38px_-18px_rgba(94,234,180,0.75)] transition-all hover:-translate-y-0.5 hover:bg-mint-300"
                    >
                      Buat Laporan Sekarang
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  )}
                  <Link
                    to="/cek-status"
                    className="group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap text-slate-100 backdrop-blur-md transition-all hover:border-mint-400/40 hover:bg-white/[0.08]"
                  >
                    <Search className="h-4 w-4 text-mint-400 transition-transform group-hover:scale-110" />
                    Lacak Laporan
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-[11px] font-medium text-slate-400 sm:gap-x-6">
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 text-mint-400" />
                    Identitas pelapor dilindungi
                  </span>
                  <span className="flex items-center gap-2">
                    <Zap className="h-3.5 w-3.5 text-mint-400" />
                    Resi & QR otomatis
                  </span>
                  <span className="flex items-center gap-2">
                    <Clock className="h-3.5 w-3.5 text-mint-400" />
                    Piket siaga 24 jam
                  </span>
                </div>
              </motion.div>
            </div>

            {/* Live console */}
            <div className="lg:col-span-5">
              <motion.div
                initial={{ opacity: 0, y: 30, rotateX: 8 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
                style={{ perspective: 1200 }}
                className="relative mx-auto w-full max-w-md lg:max-w-none"
              >
                <div
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-[34px] bg-gradient-to-br from-mint-400/25 via-transparent to-lime-glow/15 blur-2xl"
                />
                <SpotlightCard className="glass-dark relative overflow-hidden rounded-[26px] p-5 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)]">
                  <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-300/70 to-transparent" />

                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-mint-400/15 text-mint-300">
                        <Radio className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-mint-300 uppercase">
                          Command Center
                        </p>
                        <p className="text-[10px] text-slate-400">Status operasional piket</p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider ${
                        presence.adminOnline
                          ? 'border-mint-400/25 bg-mint-400/10 text-mint-300'
                          : 'border-amber-400/25 bg-amber-400/10 text-amber-300'
                      }`}
                    >
                      <span className="relative flex h-1.5 w-1.5">
                        {presence.adminOnline && (
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-80" />
                        )}
                        <span
                          className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                            presence.adminOnline ? 'bg-mint-400' : 'bg-amber-400'
                          }`}
                        />
                      </span>
                      {presence.adminOnline ? 'ONLINE' : 'SIAP SIAGA'}
                    </span>
                  </div>

                  <div className="relative mt-5 flex items-center gap-5">
                    <div className="relative h-24 w-24 shrink-0">
                      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                        <defs>
                          <linearGradient id="heroRing" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#5eeab4" />
                            <stop offset="100%" stopColor="#d3f56b" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth="7"
                        />
                        <motion.circle
                          cx="50"
                          cy="50"
                          r={ringRadius}
                          fill="none"
                          stroke="url(#heroRing)"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          initial={{ strokeDashoffset: ringCircumference }}
                          animate={{ strokeDashoffset: ringProgress }}
                          transition={{ duration: 1.6, delay: 0.6, ease: [0.16, 1, 0.3, 1] }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="font-display text-xl font-extrabold text-white tabular-nums">
                          {stats ? `${resolutionRate}%` : '—'}
                        </span>
                        <span className="text-[10px] font-medium tracking-wide text-slate-400">
                          TUNTAS
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-slate-400">Total aduan masuk</p>
                      <p className="font-display mt-0.5 text-3xl leading-none font-extrabold tracking-tight text-white tabular-nums">
                        {stats ? <CountUp value={stats.total} /> : '—'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-slate-300">
                          {stats?.diproses ?? 0} diproses
                        </span>
                        <span className="rounded-md border border-mint-400/20 bg-mint-400/10 px-2 py-1 text-[10px] font-medium text-mint-300">
                          {stats?.selesai ?? 0} selesai
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-5 space-y-2.5 border-t border-white/[0.08] pt-4">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Distribusi tahapan
                      </p>
                      {topCategory && (
                        <span className="max-w-[45%] truncate text-[10px] text-slate-400">
                          Dominan · <span className="text-mint-300">{topCategory.jenis}</span>
                        </span>
                      )}
                    </div>
                    {stats ? (
                      stats.byTahap.map((item, idx) => {
                        const pct = totalReports > 0 ? (item.count / totalReports) * 100 : 0;
                        return (
                          <div key={item.tahap} className="flex items-center gap-2.5">
                            <span className="w-16 shrink-0 truncate text-[10px] text-slate-400 sm:w-20">
                              {item.tahap}
                            </span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.max(pct, 2)}%` }}
                                transition={{ duration: 1, delay: 0.7 + idx * 0.08 }}
                                className="h-full rounded-full"
                                style={{
                                  backgroundColor: TAHAP_COLORS[idx % TAHAP_COLORS.length],
                                }}
                              />
                            </div>
                            <span className="w-5 shrink-0 text-right font-mono text-[10px] text-slate-300 tabular-nums">
                              {item.count}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <div className="space-y-2">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="h-3 animate-pulse rounded bg-white/5" />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="relative mt-4 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
                    <span className="flex items-center gap-2 text-[10px] font-medium text-slate-300">
                      <Activity className="h-3.5 w-3.5 text-mint-400" />
                      Respon piket Mako
                    </span>
                    <span className="font-mono text-[10px] font-bold tracking-wider text-mint-300">
                      24 / 7
                    </span>
                  </div>

                  <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scan bg-gradient-to-b from-transparent via-mint-300/5 to-transparent" />
                </SpotlightCard>

                <motion.div
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute -top-5 -right-3 hidden items-center gap-2 rounded-2xl border border-white/15 bg-ink-900/90 px-3 py-2 shadow-xl backdrop-blur-md sm:flex"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-mint-400/15 text-mint-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold text-white">Terverifikasi</p>
                    <p className="text-[10px] text-slate-400">oleh petugas piket</p>
                  </div>
                </motion.div>
              </motion.div>
            </div>
          </div>

          {/* Operational facts */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6, duration: 0.8 }}
            className="relative mt-14 grid grid-cols-2 gap-y-6 border-t border-white/10 pt-7 md:grid-cols-4"
          >
            {[
              { icon: Clock, title: 'Piket Siaga', value: '24 Jam' },
              { icon: MapPin, title: 'Wilayah Layanan', value: '4 Kelurahan' },
              { icon: ShieldCheck, title: 'Privasi Pelapor', value: 'Terlindungi' },
              { icon: Zap, title: 'Resi Digital', value: 'QR Code' },
            ].map(({ icon: Icon, title, value }, index) => (
              <div
                key={title}
                className={`flex items-center gap-3 px-1 ${
                  index !== 0 ? 'md:border-l md:border-white/10 md:pl-6' : ''
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-mint-400">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[10px] tracking-wide text-slate-400 uppercase">{title}</p>
                  <p className="text-sm font-bold text-white">{value}</p>
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ================= SERVICE TICKER ================= */}
      <div className="relative overflow-hidden border-y border-white/[0.06] bg-ink-900 py-3.5 text-slate-300">
        <div className="marquee">
          <div className="marquee-track items-center">
            {[0, 1].map((halfIdx) => (
              <div key={halfIdx} className="flex shrink-0 items-center gap-8 pr-8">
                {[...SERVICE_TICKER, ...SERVICE_TICKER].map((item, idx) => (
                  <span
                    key={`${halfIdx}-${item}-${idx}`}
                    className="flex shrink-0 items-center gap-8 text-[11px] font-semibold tracking-[0.16em] whitespace-nowrap uppercase"
                  >
                    {item}
                    <Sparkles className="h-3 w-3 text-mint-400/75" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ================= ANALYTICS ================= */}
      <section className="relative bg-white">
        <div className="container-shell py-9 sm:py-11 lg:py-12">
          <Reveal>
            <SectionHeading
              eyebrow="Analitik Kinerja Wilayah"
              title={
                <>
                  Transparansi dalam <span className="text-gradient-ink">angka nyata.</span>
                </>
              }
              description="Pantau total aduan masuk, rasio penyelesaian, tahapan penanganan aktif, dan sebaran wilayah secara terbuka."
              action={
                <Link
                  to="/statistik"
                  className="group inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-ink-950 shadow-sm transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  Dasbor Analitik Lengkap
                  <ArrowUpRight className="h-4 w-4 text-emerald-600 transition-transform group-hover:rotate-45" />
                </Link>
              }
            />
          </Reveal>

          <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-12">
            <div className="flex flex-col gap-5 lg:col-span-7">
              <div className="grid grid-cols-2 gap-4">
                {kpis.map((kpi, index) => {
                  const Icon = kpi.icon;
                  const style = KPI_STYLES[kpi.tone];
                  return (
                    <Reveal key={kpi.label} delay={index * 0.07} className="h-full">
                      <SpotlightCard className="card-lift group relative h-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5">
                        <div
                          className={`pointer-events-none absolute -top-8 -right-8 h-24 w-24 rounded-full blur-2xl transition-opacity duration-500 group-hover:opacity-100 ${style.glow} opacity-60`}
                        />
                        <div className="relative flex items-start justify-between gap-2">
                          <p className="text-[11px] leading-snug font-semibold text-slate-500">
                            {kpi.label}
                          </p>
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${style.icon}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                        </div>
                        <div className="relative mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          <p
                            className={`font-display text-2xl font-extrabold tracking-tight tabular-nums sm:text-[2.15rem] ${style.value}`}
                          >
                            {kpi.value === undefined ? '—' : <CountUp value={kpi.value} />}
                          </p>
                          {kpi.badge && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wide text-slate-600">
                              {kpi.badge}
                            </span>
                          )}
                        </div>
                        <p className="relative mt-1.5 text-[11px] leading-snug text-slate-500">
                          {kpi.hint}
                        </p>
                        {typeof kpi.progress === 'number' && (
                          <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-emerald-100">
                            <motion.div
                              initial={{ width: 0 }}
                              whileInView={{ width: `${kpi.progress}%` }}
                              viewport={{ once: true }}
                              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-mint-400"
                            />
                          </div>
                        )}
                      </SpotlightCard>
                    </Reveal>
                  );
                })}
              </div>

              <Reveal delay={0.15}>
                <div className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-sm font-bold text-ink-950">
                        Distribusi Tahapan Penanganan
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Proporsi seluruh laporan di 5 tahapan akuntabilitas · Ketuk tahap untuk detail
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500">
                      {topCategory && (
                        <>
                          <span>
                            Dominan:{' '}
                            <strong className="font-semibold text-ink-950">
                              {topCategory.jenis}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                        </>
                      )}
                      <span className="font-mono font-bold text-ink-950 tabular-nums">
                        {stats ? `${totalReports} Total` : '—'}
                      </span>
                    </div>
                  </div>

                  {stats ? (
                    <>
                      <div className="mt-5 flex h-3.5 w-full gap-1 overflow-hidden rounded-full bg-slate-100 p-0.5">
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
                                transition={{ duration: 0.9, delay: idx * 0.06 }}
                                title={`${item.tahap}: ${item.count} laporan`}
                                style={{
                                  backgroundColor: TAHAP_COLORS[idx % TAHAP_COLORS.length],
                                }}
                                className="h-full rounded-full"
                              />
                            );
                          })
                        ) : (
                          stats.byTahap.map((item, idx) => (
                            <div
                              key={item.tahap}
                              style={{
                                backgroundColor: TAHAP_COLORS[idx % TAHAP_COLORS.length],
                              }}
                              className="h-full flex-1 rounded-full opacity-25"
                            />
                          ))
                        )}
                      </div>

                      {totalReports === 0 && (
                        <p className="mt-2.5 text-[11px] text-slate-500">
                          Belum ada laporan masuk saat ini. Seluruh 5 tahapan siap memantau progres secara real-time.
                        </p>
                      )}

                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                        {stats.byTahap.map((item, idx) => {
                          const pct =
                            totalReports > 0 ? Math.round((item.count / totalReports) * 100) : 0;
                          const isSelectedStage = activeStepIdx === idx;
                          return (
                            <button
                              key={item.tahap}
                              type="button"
                              onClick={() => handleSelectStageFromDistribution(idx)}
                              className={`group flex min-h-[60px] cursor-pointer flex-col justify-between rounded-2xl border p-2.5 text-left transition-all ${
                                isSelectedStage
                                  ? 'border-emerald-300 bg-emerald-50/70 shadow-xs'
                                  : 'border-slate-200/75 bg-white hover:border-emerald-200 hover:bg-slate-50/80'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-[3px]"
                                  style={{
                                    backgroundColor: TAHAP_COLORS[idx % TAHAP_COLORS.length],
                                  }}
                                />
                                <span className="truncate">{item.tahap}</span>
                              </div>
                              <div className="mt-1.5 flex items-baseline justify-between gap-1 pl-3.5">
                                <span className="font-mono text-sm font-bold text-ink-950 tabular-nums">
                                  {item.count}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                  {pct}%
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="mt-5 h-20 animate-pulse rounded-2xl bg-slate-100" />
                  )}
                </div>
              </Reveal>
            </div>

            {/* Donut card */}
            <Reveal delay={0.2} className="lg:col-span-5">
              <div className="relative h-full overflow-hidden rounded-3xl bg-ink-950 p-6 text-white shadow-[0_40px_90px_-50px_rgba(4,11,9,0.9)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-emerald-500/20 blur-[90px]"
                />
                <div className="bg-grid-mint pointer-events-none absolute inset-0 opacity-20" />

                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className="eyebrow text-mint-300">Distribusi Wilayah</p>
                    <h3 className="font-display mt-1.5 text-lg font-bold">Sebaran 4 Kelurahan</h3>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Arahkan kursor atau ketuk untuk detail tiap kelurahan
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-mint-300">
                    <MapPin className="h-4 w-4" />
                  </span>
                </div>

                {stats ? (
                  <div className="relative mt-6 flex flex-col items-center gap-6 sm:flex-row lg:flex-col xl:flex-row">
                    <div className="relative h-40 w-40 shrink-0">
                      <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
                        <circle
                          cx="70"
                          cy="70"
                          r={donutRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.07)"
                          strokeWidth="14"
                        />
                        {stats.byKelurahan.map((k, idx) => {
                          const segLen =
                            totalReports > 0 ? (k.count / totalReports) * donutCircumference : 0;
                          const currentOffset = donutOffsetAccum;
                          donutOffsetAccum += segLen;
                          const isHovered = activeKelurahan === k.kelurahan;
                          return (
                            <circle
                              key={k.kelurahan}
                              cx="70"
                              cy="70"
                              r={donutRadius}
                              fill="none"
                              stroke={KELURAHAN_COLORS[idx % KELURAHAN_COLORS.length]}
                              strokeWidth={isHovered ? '18' : '14'}
                              strokeDasharray={`${segLen} ${donutCircumference - segLen}`}
                              strokeDashoffset={-currentOffset}
                              onMouseEnter={() => setActiveKelurahan(k.kelurahan)}
                              onMouseLeave={() => setActiveKelurahan(null)}
                              onClick={() =>
                                setActiveKelurahan((prev) =>
                                  prev === k.kelurahan ? null : k.kelurahan
                                )
                              }
                              className="cursor-pointer transition-all duration-200"
                              strokeLinecap="butt"
                            />
                          );
                        })}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
                        <span className="font-display text-2xl font-extrabold text-white tabular-nums">
                          {selectedKelData ? `${selectedKelData.percentage}%` : totalReports}
                        </span>
                        <span className="max-w-[92px] truncate text-[10px] text-slate-400">
                          {selectedKelData ? selectedKelData.kelurahan : 'Total Aduan'}
                        </span>
                      </div>
                    </div>

                    <div className="w-full flex-1 space-y-2">
                      {stats.byKelurahan.map((k, idx) => {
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
                            className={`w-full cursor-pointer rounded-xl border p-2.5 text-left transition-all ${
                              isSelected
                                ? 'border-mint-400/50 bg-white/[0.08]'
                                : 'border-white/[0.07] bg-white/[0.03] hover:border-white/15'
                            }`}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-200">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-[3px]"
                                  style={{
                                    backgroundColor:
                                      KELURAHAN_COLORS[idx % KELURAHAN_COLORS.length],
                                  }}
                                />
                                <span className="truncate">Kel. {k.kelurahan}</span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                                {k.count} · {k.percentage}%
                              </span>
                            </div>
                            <div className="h-1 overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full transition-all duration-500"
                                style={{
                                  width: `${k.percentage}%`,
                                  backgroundColor:
                                    KELURAHAN_COLORS[idx % KELURAHAN_COLORS.length],
                                }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="mt-6 h-48 animate-pulse rounded-2xl bg-white/[0.04]" />
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================= PROCESS ================= */}
      <section
        id="alur-akuntabilitas"
        className="relative scroll-mt-20 border-y border-slate-200/70 bg-[#f3f6f3]"
      >
        <div className="container-shell py-9 sm:py-11 lg:py-12">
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

            <div className="relative grid grid-cols-2 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {TRANSPARENCY_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === activeStepIdx;
                const isPassed = idx < activeStepIdx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`group relative flex cursor-pointer flex-col justify-between gap-5 rounded-2xl border p-4 text-left transition-all duration-300 sm:p-5 ${
                      isActive
                        ? 'border-ink-950 bg-ink-950 text-white shadow-[0_24px_50px_-26px_rgba(4,11,9,0.8)] lg:-translate-y-1'
                        : 'border-slate-200 bg-white/80 text-ink-950 backdrop-blur-sm hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                          isActive
                            ? 'bg-mint-400 text-ink-950'
                            : isPassed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600 group-hover:bg-emerald-50 group-hover:text-emerald-800'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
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
                      <h3 className="font-display text-sm font-bold sm:text-[15px]">{step.title}</h3>
                      <p
                        className={`mt-1 line-clamp-2 text-[11px] leading-relaxed ${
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
              className="relative mt-5 overflow-hidden rounded-3xl bg-ink-950 p-6 text-white sm:p-8"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-32 right-0 h-80 w-80 rounded-full bg-emerald-500/20 blur-[100px]"
              />
              <div className="bg-grid-mint pointer-events-none absolute inset-0 opacity-20" />

              <div className="relative grid items-center gap-7 lg:grid-cols-12">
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
                      className="group inline-flex min-h-[44px] items-center gap-2 rounded-full bg-mint-400 px-5 py-2.5 text-xs font-bold whitespace-nowrap text-ink-950 transition-all hover:bg-mint-300"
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
                      Bukti transparansi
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

      {/* ================= NEWS ================= */}
      <section className="bg-white">
        <div className="container-shell py-9 sm:py-11 lg:py-12">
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
                  className="group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs font-semibold whitespace-nowrap text-emerald-900 transition-all hover:border-emerald-300 hover:bg-emerald-100/80"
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
                      className={`group inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                        isActive
                          ? 'bg-ink-950 text-white shadow-[0_12px_24px_-14px_rgba(4,11,9,0.85)]'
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
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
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
                className="mt-3 cursor-pointer rounded-full bg-ink-950 px-4 py-2 text-xs font-bold text-white"
              >
                Tampilkan semua
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {visiblePosts[0] && (
                <Reveal className="lg:col-span-7">
                  <Link
                    to={`/informasi-publik/${visiblePosts[0].slug}`}
                    className="group relative flex h-full min-h-[280px] flex-col justify-end overflow-hidden rounded-3xl border border-ink-900 bg-ink-950 p-5 text-white sm:min-h-[320px] sm:p-6"
                  >
                    {visiblePosts[0].gambarUrl ? (
                      <img
                        src={visiblePosts[0].gambarUrl}
                        alt={visiblePosts[0].judul}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-emerald-900 via-ink-900 to-ink-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/65 to-ink-950/5" />

                    <div className="relative z-10 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-ink-950/60 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-mint-300 uppercase backdrop-blur-md">
                          <Newspaper className="h-3 w-3" />
                          Sorotan Utama
                        </span>
                        {visiblePosts[0].tags[0] && (
                          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                            {visiblePosts[0].tags[0]}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display max-w-xl text-xl leading-snug font-extrabold text-balance transition-colors group-hover:text-mint-300 sm:text-2xl">
                        {visiblePosts[0].judul}
                      </h3>
                      <p className="max-w-xl text-sm leading-relaxed text-slate-300 line-clamp-2">
                        {visiblePosts[0].deskripsi}
                      </p>
                      <div className="flex items-center justify-between border-t border-white/15 pt-4 text-[11px]">
                        <span className="flex items-center gap-2 text-slate-300">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-mint-300">
                            <UserCheck className="h-3 w-3" />
                          </span>
                          {visiblePosts[0].authorName}
                          <span className="text-slate-500">·</span>
                          {formatDateIndo(visiblePosts[0].createdAt)}
                        </span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mint-400 text-ink-950 transition-transform duration-300 group-hover:rotate-45">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              )}

              {visiblePosts.length > 1 && (
                <div className="flex flex-col gap-5 lg:col-span-5">
                  {visiblePosts.slice(1).map((post, i) => (
                    <Reveal key={post.id} delay={0.1 + i * 0.08} className="flex-1">
                      <Link
                        to={`/informasi-publik/${post.slug}`}
                        className="group flex h-full flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white p-5 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5 sm:p-6"
                      >
                        <div className="flex items-start gap-4">
                          {post.gambarUrl ? (
                            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                              <img
                                src={post.gambarUrl}
                                alt={post.judul}
                                loading="lazy"
                                decoding="async"
                                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            </div>
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white font-mono text-xs font-bold text-emerald-800">
                              0{i + 2}
                            </div>
                          )}
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                              <span>{formatDateIndo(post.createdAt)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-800">
                                {post.tags[0] || 'Pengumuman'}
                              </span>
                            </div>
                            <h3 className="font-display text-base leading-snug font-bold text-ink-950 transition-colors group-hover:text-emerald-900 sm:text-lg">
                              {post.judul}
                            </h3>
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                              {post.deskripsi}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-slate-200/70 pt-3 text-[11px]">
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

      {/* ================= QUICK ACCESS ================= */}
      <section className="border-t border-slate-200/70 bg-[#eef3ee]">
        <div className="container-shell py-8 sm:py-10">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Reveal>
              <Link
                to="/buat-laporan"
                className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white transition-colors group-hover:bg-emerald-700">
                  <FileEdit className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Mulai di sini
                  </span>
                  <span className="font-display block text-sm font-bold text-ink-950">
                    Buat laporan pengaduan
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-emerald-700" />
              </Link>
            </Reveal>
            <Reveal delay={0.07}>
              <Link
                to="/cek-status"
                className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink-950 text-white transition-colors group-hover:bg-ink-800">
                  <Search className="h-5 w-5 text-mint-300" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Lacak progres
                  </span>
                  <span className="font-display block text-sm font-bold text-ink-950">
                    Cek status laporan Anda
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-emerald-700" />
              </Link>
            </Reveal>
            <Reveal delay={0.14} className="sm:col-span-2 lg:col-span-1">
              <Link
                to="/layanan-pengaduan-langsung"
                className="group flex h-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-950/5"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-ink-950 transition-colors group-hover:bg-amber-300">
                  <MessageSquareText className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Butuh respons cepat
                  </span>
                  <span className="font-display block text-sm font-bold text-ink-950">
                    Pengaduan langsung
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-all group-hover:translate-x-1 group-hover:text-emerald-700" />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
      <HomePopupModal />
    </div>
  );
}
