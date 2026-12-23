import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  ArrowUpRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  FilePlus2,
  FileText,
  Headphones,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquare,
  Printer,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  DashboardMenuDropdown,
  DashboardSidebarMenu,
  type DashboardMenuGroup,
} from '../components/DashboardMenuDropdown';
import { ReceiptModal } from '../components/ReceiptModal';
import { ModalPortal } from '../components/ModalPortal';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { Report, TAHAPAN_TRANSPARANSI, Urgensi } from '../types';

const URGENCY_STYLES: Record<
  Urgensi,
  { badge: string; accent: string; dot: string }
> = {
  Darurat: {
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    accent: 'from-rose-500 via-rose-400 to-amber-400',
    dot: 'bg-rose-500',
  },
  Tinggi: {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    accent: 'from-orange-500 via-amber-400 to-yellow-300',
    dot: 'bg-orange-500',
  },
  Sedang: {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    accent: 'from-amber-400 via-emerald-400 to-mint-400',
    dot: 'bg-amber-500',
  },
  Rendah: {
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
    accent: 'from-sky-400 via-emerald-400 to-mint-300',
    dot: 'bg-sky-500',
  },
};

const RATING_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang',
  3: 'Cukup',
  4: 'Baik',
  5: 'Sangat Baik',
};

function getWibGreeting(): string {
  try {
    const hourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour >= 4 && hour < 11) return 'Selamat Pagi';
    if (hour >= 11 && hour < 15) return 'Selamat Siang';
    if (hour >= 15 && hour < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  } catch {
    return 'Selamat Datang';
  }
}

export function UserDashboardPage() {
  const { user, loading, logout, subscribeWsEvent, notifications, markNotificationsReadBy } =
    useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as {
    newTicket?: string;
    focusReportId?: string;
    navNonce?: number;
  } | null;
  const queryReportId = useMemo(
    () => new URLSearchParams(location.search).get('reportId') || undefined,
    [location.search]
  );
  const newTicket = navState?.newTicket;
  const focusReportId = navState?.focusReportId || queryReportId;
  const navNonce = navState?.navNonce;

  const [reports, setReports] = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [selectedReceipt, setSelectedReceipt] = useState<Report | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; caption: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Aktif' | 'Selesai'>('Aktif');

  // Per-report Review & Reply Thread State
  const [openReviewId, setOpenReviewId] = useState<string | null>(focusReportId || null);
  const [reviewRating, setReviewRating] = useState<Record<string, number>>({});
  const [reviewText, setReviewText] = useState<Record<string, string>>({});
  const [reviewSubmittingId, setReviewSubmittingId] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<Record<string, string>>({});

  // Delete unverified report state
  const [confirmDeleteReport, setConfirmDeleteReport] = useState<Report | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteNotice, setDeleteNotice] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const greeting = useMemo(() => getWibGreeting(), []);

  useEffect(() => {
    if (focusReportId) {
      const target = reports.find((r) => r.id === focusReportId);
      if (target && (target.tahap === 'Selesai' || Boolean(target.kasusDitutup))) {
        setStatusFilter('Selesai');
      } else {
        setStatusFilter('Aktif');
      }
      setSearchTerm('');
      setOpenReviewId(focusReportId);
      window.setTimeout(() => {
        document
          .getElementById(`report-card-${focusReportId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }, [focusReportId, navNonce, reports]);

  useEffect(() => {
    if (user) {
      apiFetch<{ reports: Report[] }>('/api/reports')
        .then((res) => setReports(res.reports))
        .catch(() => null)
        .finally(() => setLoadingReports(false));
    }
  }, [user]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'report:updated' || evt.type === 'report:review_added') {
        const updated = evt.payload as Partial<Report> & { publicSummaryOnly?: boolean };
        if (updated?.publicSummaryOnly) {
          apiFetch<{ reports: Report[] }>('/api/reports')
            .then((res) => setReports(res.reports))
            .catch(() => null);
          return;
        }
        if (updated?.id) {
          setReports((prev) =>
            prev.map((r) => (r.id === updated.id ? (updated as Report) : r))
          );
        }
      }
      if (evt.type === 'report:deleted') {
        const payload = evt.payload as { id?: string };
        if (payload?.id) {
          setReports((prev) => prev.filter((r) => r.id !== payload.id));
        }
      }
    });
  }, [subscribeWsEvent]);

  const personalStats = useMemo(() => {
    const total = reports.length;
    const selesai = reports.filter(
      (r) => r.tahap === 'Selesai' || Boolean(r.kasusDitutup)
    ).length;
    const aktif = total - selesai;
    const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
    return { total, aktif, selesai, completionRate };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const urgWeight: Record<string, number> = {
      Darurat: 0,
      Tinggi: 1,
      Sedang: 2,
      Rendah: 3,
    };
    return reports
      .filter((r) => {
        const isDone = r.tahap === 'Selesai' || Boolean(r.kasusDitutup);
        if (statusFilter === 'Aktif' && isDone) return false;
        if (statusFilter === 'Selesai' && !isDone) return false;
        if (!q) return true;
        return (
          r.ticketNumber.toLowerCase().includes(q) ||
          r.judul.toLowerCase().includes(q) ||
          r.lokasi.toLowerCase().includes(q)
        );
      })
      .slice()
      .sort((a, b) => {
        const ua = urgWeight[a.urgensi] ?? 9;
        const ub = urgWeight[b.urgensi] ?? 9;
        if (ua !== ub) return ua - ub;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [reports, searchTerm, statusFilter]);

  useEffect(() => {
    if (filteredReports.length === 0) return;
    const visibleIds = new Set(filteredReports.map((r) => r.id));
    void markNotificationsReadBy((n) => visibleIds.has(n.reportId));
  }, [filteredReports, notifications, markNotificationsReadBy]);

  if (loading) {
    return (
      <div className="page-canvas">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
          <div className="h-40 animate-pulse rounded-[28px] bg-gradient-to-r from-ink-950/90 via-[#072219]/90 to-ink-900/90" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white" />
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white" />
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white" />
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white" />
          </div>
          <div className="h-64 animate-pulse rounded-[28px] border border-slate-200/80 bg-white" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/masuk" state={{ from: '/dashboard' }} replace />;
  }

  if (user.role !== 'pelapor') {
    return <Navigate to={getDashboardRouteForRole(user.role)} replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteReport) return;
    setDeletingId(confirmDeleteReport.id);
    setDeleteError('');
    setDeleteNotice('');
    try {
      await apiFetch(`/api/reports/${encodeURIComponent(confirmDeleteReport.id)}`, {
        method: 'DELETE',
      });
      setReports((prev) => prev.filter((r) => r.id !== confirmDeleteReport.id));
      setDeleteNotice(`Laporan ${confirmDeleteReport.ticketNumber} berhasil dihapus.`);
      setConfirmDeleteReport(null);
    } catch (err) {
      setDeleteError((err as Error).message);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent, reportId: string) => {
    e.preventDefault();
    const text = (reviewText[reportId] || '').trim();
    if (text.length < 3) return;
    setReviewSubmittingId(reportId);
    setReviewNotice((prev) => ({ ...prev, [reportId]: '' }));
    try {
      const ratingVal = reviewRating[reportId] ?? 5;
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(reportId)}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({ rating: ratingVal, komentar: text }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setReviewText((prev) => ({ ...prev, [reportId]: '' }));
      setReviewNotice((prev) => ({
        ...prev,
        [reportId]: 'Ulasan Anda telah dikirim ke Super Admin.',
      }));
    } catch (err) {
      setReviewNotice((prev) => ({ ...prev, [reportId]: (err as Error).message }));
    } finally {
      setReviewSubmittingId(null);
    }
  };

  const pelaporMenuGroups: DashboardMenuGroup[] = [
    {
      title: 'Laporan Saya',
      items: [
        {
          id: 'aktif',
          label: 'Pengaduan Aktif',
          icon: FileText,
          badge: personalStats.aktif,
          onClick: () => setStatusFilter('Aktif'),
        },
        {
          id: 'arsip',
          label: 'Arsip Pengaduan Selesai',
          icon: Archive,
          badge: personalStats.selesai,
          badgeTone: 'emerald',
          onClick: () => setStatusFilter('Selesai'),
        },
      ],
    },
    {
      title: 'Layanan & Akun',
      items: [
        {
          id: 'buat_laporan',
          label: 'Buat Laporan Baru',
          icon: FilePlus2,
          variant: 'amber',
          to: '/buat-laporan',
        },
        {
          id: 'pengaturan',
          label: 'Pengaturan Profil',
          icon: Settings,
          to: '/pengaturan',
        },
      ],
    },
  ];

  const quickServices = [
    {
      to: '/buat-laporan',
      title: 'Buat Laporan',
      desc: 'Kirim aduan disertai foto & lokasi',
      icon: FilePlus2,
      tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80 group-hover:bg-emerald-600 group-hover:text-white',
    },
    {
      to: '/peta-rawan-bencana',
      title: 'Peta Bencana',
      desc: 'Pantau cuaca & titik rawan wilayah',
      icon: Compass,
      tone: 'bg-sky-50 text-sky-700 ring-sky-200/80 group-hover:bg-sky-600 group-hover:text-white',
    },
    {
      to: '/layanan-pengaduan-langsung',
      title: 'Live Chat Posko',
      desc: 'Tanya langsung petugas piket',
      icon: MessageCircle,
      tone: 'bg-teal-50 text-teal-700 ring-teal-200/80 group-hover:bg-teal-600 group-hover:text-white',
    },
    {
      to: '/pusat-bantuan',
      title: 'Bantuan Darurat',
      desc: 'Nomor penting & kontak cepat 24 jam',
      icon: Headphones,
      tone: 'bg-amber-50 text-amber-700 ring-amber-200/80 group-hover:bg-amber-600 group-hover:text-white',
    },
  ];

  return (
    <div className="page-canvas">
      <div className="relative mx-auto w-full space-y-5 px-3.5 py-4 sm:px-6 sm:py-5 lg:px-6 lg:py-6">
        {/* TOP BAR PELAPOR — Khusus Mobile/Tablet (Desktop Menyatu di Panel Kiri) */}
        <header className="relative z-30 rounded-2xl border border-white/10 bg-gradient-to-r from-[#040b09] via-[#072219] to-[#0b3126] p-3 text-white shadow-[0_24px_60px_-34px_rgba(4,11,9,0.9)] sm:p-3.5 lg:hidden">
          <div className="flex flex-col gap-2.5">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.namaLengkap}
                    className="h-10 w-10 shrink-0 rounded-xl border border-mint-400/35 object-cover shadow-md"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-mint-400/30 bg-gradient-to-br from-mint-400/20 to-emerald-500/10 text-mint-300">
                    <UserIcon className="h-4.5 w-4.5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                    Portal Pelapor{user.kelurahan ? ` · Kel. ${user.kelurahan}` : ''}
                  </p>
                  <h1 className="font-display truncate text-sm font-extrabold leading-tight text-white">
                    {user.namaLengkap}
                  </h1>
                </div>
              </div>

              <nav aria-label="Menu Dashboard Pelapor" className="shrink-0">
                <DashboardMenuDropdown
                  ariaLabel="Menu Dashboard Pelapor"
                  caption="Pilih Menu Pelapor"
                  activeId={statusFilter === 'Selesai' ? 'arsip' : 'aktif'}
                  theme="dark"
                  groups={pelaporMenuGroups}
                />
              </nav>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
              <Link
                to="/buat-laporan"
                className="btn-shine inline-flex items-center gap-1.5 rounded-xl bg-mint-400 px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Buat Laporan
              </Link>
              <Link
                to="/pengaturan"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-100 transition-colors hover:bg-white/10"
              >
                <Settings className="h-3.5 w-3.5" />
                Profil
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-900/70 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:bg-red-900/75"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        </header>

        {/* DESKTOP 2-KOLOM: SIDEBAR EKSKLUSIF DI KIRI, RUANG LAYANAN WARGA DI KANAN */}
        <div className="lg:flex lg:items-start lg:gap-5">
          <aside className="hidden shrink-0 self-start lg:sticky lg:top-20 lg:block lg:w-[276px]">
            <DashboardSidebarMenu
              ariaLabel="Menu Dashboard Pelapor"
              caption="Pilih Menu Pelapor"
              activeId={statusFilter === 'Selesai' ? 'arsip' : 'aktif'}
              theme="dark"
              groups={pelaporMenuGroups}
              headerSlot={
                <div className="space-y-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.namaLengkap}
                        className="h-11 w-11 shrink-0 rounded-2xl border border-mint-400/35 object-cover shadow-lg shadow-black/30"
                      />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-mint-400/30 bg-gradient-to-br from-mint-400/20 to-emerald-500/10 text-mint-300">
                        <UserIcon className="h-5 w-5" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          Warga{user.kelurahan ? ` · ${user.kelurahan}` : ' Mandalajati'}
                        </span>
                      </p>
                      <h2 className="font-display truncate text-sm font-extrabold leading-tight text-white">
                        {user.namaLengkap}
                      </h2>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to="/buat-laporan"
                      className="btn-shine inline-flex items-center justify-center gap-1.5 rounded-xl bg-mint-400 px-2.5 py-2 text-[11px] font-extrabold whitespace-nowrap text-ink-950 transition-all hover:bg-mint-300"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Buat Laporan
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-900/70 bg-red-950/60 px-2.5 py-2 text-[11px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:bg-red-900/75"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Keluar
                    </button>
                  </div>
                </div>
              }
            />
          </aside>

          <div className="min-w-0 flex-1 space-y-5">
            {/* HERO SAMBUTAN EKSKLUSIF WARGA (Obsidian Emerald Ambient Glass) */}
            <section className="relative overflow-hidden rounded-[28px] border border-emerald-500/20 bg-gradient-to-br from-[#040b09] via-[#062119] to-[#0a3025] p-5 text-white shadow-[0_30px_80px_-40px_rgba(4,11,9,0.85)] sm:p-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-mint-400/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-28 left-1/4 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
              />

              <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-mint-400/10 px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-mint-300 uppercase backdrop-blur-xs">
                      <Sparkles className="h-3 w-3" />
                      Portal Resmi Warga Mandalajati
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-semibold text-emerald-100">
                      <ShieldCheck className="h-3 w-3 text-mint-300" />
                      Akun Terverifikasi
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-[1.85rem]">
                      {greeting},{' '}
                      <span className="bg-gradient-to-r from-white via-mint-200 to-lime-glow bg-clip-text text-transparent">
                        {user.namaLengkap}
                      </span>
                    </h1>
                    <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                      Pantau setiap langkah penanganan laporan Anda secara transparan, unduh resi
                      QR resmi kapan saja, dan sampaikan ulasan langsung kepada Satgas Linmas
                      Kecamatan Mandalajati.
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                  <Link
                    to="/buat-laporan"
                    className="btn-shine inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-mint-400 to-emerald-300 px-5 py-3 text-xs font-extrabold text-ink-950 shadow-[0_14px_34px_-12px_rgba(94,234,180,0.65)] transition-all hover:-translate-y-0.5 hover:brightness-105"
                  >
                    <FilePlus2 className="h-4 w-4" />
                    Buat Laporan Baru
                  </Link>
                  <Link
                    to="/cek-status"
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-xs font-bold text-white backdrop-blur-xs transition-all hover:border-mint-400/40 hover:bg-white/[0.12]"
                  >
                    <Search className="h-3.5 w-3.5 text-mint-300" />
                    Lacak Tiket
                  </Link>
                </div>
              </div>
            </section>

            {/* 4 KARTU STATISTIK BENTO INTERAKTIF */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <div className="group relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_45px_-34px_rgba(4,35,27,0.3)] transition-all hover:-translate-y-0.5 hover:border-slate-300 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500">
                    Total Laporan
                  </p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 ring-1 ring-slate-200/70">
                    <FileText className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2.5 text-2xl font-extrabold tracking-tight text-ink-950 tabular-nums sm:text-3xl">
                  {personalStats.total}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Seluruh pengaduan Anda</p>
              </div>

              <button
                type="button"
                onClick={() => setStatusFilter('Aktif')}
                className={`group relative cursor-pointer overflow-hidden rounded-3xl border p-4 text-left shadow-[0_18px_45px_-34px_rgba(4,35,27,0.3)] transition-all hover:-translate-y-0.5 sm:p-5 ${
                  statusFilter === 'Aktif'
                    ? 'border-amber-400/70 bg-gradient-to-br from-amber-50/70 to-white ring-2 ring-amber-400/20'
                    : 'border-slate-200/80 bg-white hover:border-amber-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500">
                    Sedang Ditangani
                  </p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/70">
                    <Clock className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2.5 text-2xl font-extrabold tracking-tight text-amber-700 tabular-nums sm:text-3xl">
                  {personalStats.aktif}
                </p>
                <p className="mt-1 text-[11px] font-medium text-amber-800/80">
                  Klik untuk lihat proses
                </p>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('Selesai')}
                className={`group relative cursor-pointer overflow-hidden rounded-3xl border p-4 text-left shadow-[0_18px_45px_-34px_rgba(4,35,27,0.3)] transition-all hover:-translate-y-0.5 sm:p-5 ${
                  statusFilter === 'Selesai'
                    ? 'border-emerald-500/70 bg-gradient-to-br from-emerald-50/80 to-white ring-2 ring-emerald-500/20'
                    : 'border-slate-200/80 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500">
                    Selesai &amp; Arsip
                  </p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2.5 text-2xl font-extrabold tracking-tight text-emerald-800 tabular-nums sm:text-3xl">
                  {personalStats.selesai}
                </p>
                <p className="mt-1 text-[11px] font-medium text-emerald-800/80">
                  Klik untuk buka arsip
                </p>
              </button>

              <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 shadow-[0_18px_45px_-34px_rgba(4,35,27,0.3)] transition-all hover:-translate-y-0.5 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500">
                    Tingkat Tuntas
                  </p>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200/70">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                </div>
                <p className="font-display mt-2.5 text-2xl font-extrabold tracking-tight text-ink-950 tabular-nums sm:text-3xl">
                  {personalStats.completionRate}%
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-mint-400 to-lime-glow transition-all duration-700"
                    style={{ width: `${personalStats.completionRate}%` }}
                  />
                </div>
              </div>
            </div>

            {/* STRIP AKSES CEPAT LAYANAN WARGA */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {quickServices.map((svc) => {
                const Icon = svc.icon;
                return (
                  <Link
                    key={svc.to}
                    to={svc.to}
                    className="group flex items-start justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-white hover:shadow-md"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 transition-all duration-200 ${svc.tone}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-ink-950 group-hover:text-emerald-900">
                          {svc.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                          {svc.desc}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-700" />
                  </Link>
                );
              })}
            </div>

            {newTicket && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300/70 bg-gradient-to-r from-emerald-50 via-white to-mint-50/40 p-4 text-sm text-emerald-950 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
                    <CheckCircle2 className="h-5 w-5" />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs font-extrabold tracking-wide text-emerald-900 uppercase">
                      Laporan Berhasil Diterima
                    </p>
                    <p className="text-xs leading-relaxed text-slate-700">
                      Nomor tiket resmi Anda adalah{' '}
                      <strong className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-emerald-950">
                        {newTicket}
                      </strong>
                      . Pantau progres atau unduh resi QR langsung dari kartu laporan di bawah.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {deleteNotice && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  {deleteNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setDeleteNotice('')}
                  className="cursor-pointer rounded-lg px-2 py-1 text-emerald-800 hover:bg-emerald-100"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* DAFTAR RIWAYAT LAPORAN + VISUAL 5-STEP TIMELINE + RESI + ULASAN */}
            <section className="relative space-y-5 overflow-hidden rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-[0_30px_80px_-55px_rgba(4,35,27,0.35)] sm:p-6 lg:p-7">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div className="space-y-1">
                  <p className="eyebrow text-emerald-700">
                    <span aria-hidden="true" className="h-px w-5 bg-emerald-500/70" />
                    {statusFilter === 'Selesai' ? 'Arsip Resmi Laporan' : 'Pelacakan Aktif'}
                  </p>
                  <h2 className="font-display text-xl font-extrabold tracking-tight text-ink-950">
                    {statusFilter === 'Selesai'
                      ? 'Arsip Pengaduan Selesai & Ulasan'
                      : 'Laporan yang Sedang Ditangani'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {statusFilter === 'Selesai'
                      ? 'Laporan yang tuntas tersimpan rapi di sini. Unduh resi atau berikan penilaian untuk meningkatkan layanan.'
                      : 'Diurutkan otomatis berdasarkan tingkat urgensi dan laporan terbaru agar Anda mudah memantau.'}
                  </p>
                </div>

                <div className="flex w-full items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/90 p-1 sm:w-fit">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('Aktif')}
                    className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all sm:flex-none ${
                      statusFilter === 'Aktif'
                        ? 'bg-ink-950 text-white shadow-sm'
                        : 'text-slate-600 hover:text-ink-950'
                    }`}
                  >
                    <span>Pengaduan Aktif</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        statusFilter === 'Aktif'
                          ? 'bg-white/15 text-mint-300'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {personalStats.aktif}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('Selesai')}
                    className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all sm:flex-none ${
                      statusFilter === 'Selesai'
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-slate-600 hover:text-ink-950'
                    }`}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>Arsip Selesai</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        statusFilter === 'Selesai'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {personalStats.selesai}
                    </span>
                  </button>
                </div>
              </div>

              {reports.length > 0 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Cari nomor tiket, judul laporan, atau lokasi kejadian..."
                    className="field rounded-2xl border-slate-200 bg-slate-50/70 py-3 pl-11 pr-10 text-xs transition-colors focus:bg-white"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label="Hapus pencarian"
                      className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {loadingReports ? (
                <div className="space-y-3">
                  <div className="h-44 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-100/80" />
                  <div className="h-44 animate-pulse rounded-3xl border border-slate-200/60 bg-slate-100/60" />
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="flex flex-col items-center justify-center space-y-3.5 rounded-3xl border border-dashed border-slate-300/90 bg-gradient-to-b from-slate-50/70 to-white px-6 py-12 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70">
                    {statusFilter === 'Selesai' ? (
                      <Archive className="h-6 w-6" />
                    ) : (
                      <FilePlus2 className="h-6 w-6" />
                    )}
                  </span>
                  <div className="max-w-md space-y-1">
                    <h3 className="font-display text-base font-extrabold text-ink-950">
                      {reports.length === 0
                        ? 'Belum Ada Laporan Pengaduan'
                        : statusFilter === 'Aktif' && personalStats.selesai > 0 && !searchTerm.trim()
                          ? 'Semua Laporan Anda Telah Selesai'
                          : 'Tidak Ada Hasil yang Cocok'}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-500">
                      {reports.length === 0
                        ? 'Sampaikan laporan kejadian, gangguan ketertiban, atau kondisi darurat di sekitar Anda. Petugas Satgas Linmas siap membantu 24 jam.'
                        : statusFilter === 'Aktif' && personalStats.selesai > 0 && !searchTerm.trim()
                          ? 'Seluruh laporan pengaduan Anda sudah tuntas ditangani dan tersimpan rapi di Arsip Selesai.'
                          : 'Coba gunakan kata kunci nomor tiket, judul, atau nama jalan yang berbeda.'}
                    </p>
                  </div>
                  {reports.length === 0 ? (
                    <Link
                      to="/buat-laporan"
                      className="btn-shine inline-flex items-center gap-2 rounded-2xl bg-ink-950 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-black/15 transition-all hover:-translate-y-0.5 hover:bg-emerald-900"
                    >
                      <FilePlus2 className="h-4 w-4 text-mint-300" />
                      Buat Laporan Pertama
                    </Link>
                  ) : (
                    statusFilter === 'Aktif' &&
                    personalStats.selesai > 0 &&
                    !searchTerm.trim() && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('Selesai')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-emerald-800"
                      >
                        <Archive className="h-4 w-4" />
                        Lihat Arsip Pengaduan ({personalStats.selesai})
                      </button>
                    )
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredReports.map((rep) => {
                    const stepIdx = Math.max(0, TAHAPAN_TRANSPARANSI.indexOf(rep.tahap));
                    const progressPct = Math.round(
                      ((stepIdx + 1) / TAHAPAN_TRANSPARANSI.length) * 100
                    );
                    const isHighlighted = rep.ticketNumber === newTicket || rep.id === focusReportId;
                    const urgStyle = URGENCY_STYLES[rep.urgensi] || URGENCY_STYLES.Sedang;
                    const photos =
                      rep.fotoUrls && rep.fotoUrls.length > 0
                        ? rep.fotoUrls
                        : rep.fotoUrl
                          ? [rep.fotoUrl]
                          : [];
                    const currentStarValue = reviewRating[rep.id] ?? 5;

                    return (
                      <article
                        key={rep.id}
                        id={`report-card-${rep.id}`}
                        className={`group/card relative space-y-4 overflow-hidden rounded-[24px] border p-4 transition-all duration-200 sm:p-6 ${
                          isHighlighted
                            ? 'border-emerald-500/50 bg-gradient-to-br from-emerald-50/60 via-white to-mint-50/30 shadow-[0_24px_60px_-38px_rgba(4,120,87,0.5)]'
                            : 'border-slate-200/85 bg-gradient-to-br from-white via-white to-slate-50/60 shadow-[0_14px_38px_-32px_rgba(4,35,27,0.3)] hover:border-emerald-300/80 hover:shadow-[0_22px_50px_-34px_rgba(4,120,87,0.28)]'
                        }`}
                      >
                        {/* Garis Aksen Kiri Berwarna Sesuai Urgensi / Highlight */}
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${
                            isHighlighted
                              ? 'from-emerald-500 via-mint-400 to-lime-glow'
                              : urgStyle.accent
                          }`}
                        />

                        <div className="flex flex-col justify-between gap-4 pl-1.5 xl:flex-row xl:items-start">
                          <div className="min-w-0 space-y-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="rounded-lg border border-emerald-200/90 bg-emerald-50 px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight text-emerald-900">
                                {rep.ticketNumber}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${urgStyle.badge}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${urgStyle.dot}`} />
                                {rep.urgensi}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                                Kel. {rep.kelurahan}
                              </span>
                              {rep.isAnonim && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                  <Lock className="h-2.5 w-2.5 text-mint-300" />
                                  Anonim
                                </span>
                              )}
                              {rep.kasusDitutup && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                  <Lock className="h-2.5 w-2.5 text-emerald-400" />
                                  Kasus Ditutup
                                </span>
                              )}
                            </div>

                            <h3 className="font-display text-base font-extrabold leading-snug text-ink-950 sm:text-lg">
                              {rep.judul}
                            </h3>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                Dikirim {formatDateIndo(rep.createdAt, true)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5 text-emerald-600/80" />
                                {rep.lokasi}
                              </span>
                            </div>

                            {photos.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                                  <Camera className="h-3.5 w-3.5 text-emerald-700" />
                                  {photos.length} Lampiran Foto:
                                </span>
                                {photos.map((photoSrc, idx) => (
                                  <button
                                    key={`${rep.id}-photo-${idx}`}
                                    type="button"
                                    onClick={() =>
                                      setPreviewPhoto({
                                        src: photoSrc,
                                        caption: `${rep.ticketNumber} · Foto Kejadian ${idx + 1}/${photos.length}`,
                                      })
                                    }
                                    title={`Perbesar foto kejadian ${idx + 1}`}
                                    className="group relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs transition-all hover:scale-105 hover:border-emerald-400 hover:shadow-md"
                                  >
                                    <img
                                      src={photoSrc}
                                      alt={`Foto kejadian ${idx + 1} ${rep.ticketNumber}`}
                                      loading="lazy"
                                      decoding="async"
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {rep.tahap === 'Tulis Laporan' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError('');
                                  setConfirmDeleteReport(rep);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Hapus
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setOpenReviewId((curr) => (curr === rep.id ? null : rep.id))
                              }
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                                openReviewId === rep.id
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Ulasan ({rep.reviews?.length || 0})
                            </button>
                            <Link
                              to={`/cek-status/${encodeURIComponent(rep.ticketNumber)}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Pantau
                            </Link>
                            <button
                              type="button"
                              onClick={() => setSelectedReceipt(rep)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-ink-950 px-3.5 py-2 text-xs font-bold text-white shadow-[0_12px_28px_-14px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-emerald-900"
                            >
                              <Printer className="h-3.5 w-3.5 text-mint-300" />
                              Resi QR
                            </button>
                          </div>
                        </div>

                        {/* VISUAL 5-TAHAP STEPPER TIMELINE */}
                        <div className="space-y-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3.5 pl-4 sm:p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-emerald-950">
                              Tahap Saat Ini:{' '}
                              <span className="text-emerald-700">{rep.tahap}</span>
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-700 ring-1 ring-slate-200/80 tabular-nums">
                              {progressPct}% · Langkah {stepIdx + 1}/{TAHAPAN_TRANSPARANSI.length}
                            </span>
                          </div>

                          {/* Desktop 5-Step Nodes */}
                          <div className="hidden grid-cols-5 gap-2 sm:grid">
                            {TAHAPAN_TRANSPARANSI.map((stage, idx) => {
                              const isDone = idx < stepIdx || (idx === stepIdx && rep.tahap === 'Selesai');
                              const isCurrent = idx === stepIdx && rep.tahap !== 'Selesai';
                              return (
                                <div key={stage} className="relative flex flex-col items-center gap-1.5 text-center">
                                  {idx < TAHAPAN_TRANSPARANSI.length - 1 && (
                                    <span
                                      aria-hidden="true"
                                      className={`absolute top-3.5 left-1/2 h-0.5 w-full -translate-y-1/2 ${
                                        idx < stepIdx ? 'bg-emerald-500' : 'bg-slate-200'
                                      }`}
                                    />
                                  )}
                                  <span
                                    className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold transition-all ${
                                      isDone
                                        ? 'bg-emerald-600 text-white shadow-xs'
                                        : isCurrent
                                          ? 'bg-ink-950 text-mint-300 ring-4 ring-mint-400/35'
                                          : 'border border-slate-300 bg-white text-slate-400'
                                    }`}
                                  >
                                    {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                                  </span>
                                  <span
                                    className={`text-[10.5px] leading-tight ${
                                      isDone || isCurrent
                                        ? 'font-bold text-ink-950'
                                        : 'font-medium text-slate-400'
                                    }`}
                                  >
                                    {stage}
                                  </span>
                                </div>
                              );
                            })}
                          </div>

                          {/* Mobile Progress Bar */}
                          <div className="h-2 overflow-hidden rounded-full bg-slate-200/90 sm:hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-mint-400 to-lime-glow transition-all duration-500"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        {/* PANEL ULASAN PELAPOR & BALASAN SUPER ADMIN */}
                        {openReviewId === rep.id && (
                          <div className="ml-1.5 space-y-4 rounded-2xl border border-emerald-200/60 bg-white p-4 shadow-inner sm:p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                              <div>
                                <h4 className="font-display text-xs font-extrabold tracking-wide text-ink-950 uppercase">
                                  Ulasan &amp; Balasan Resmi
                                </h4>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  Sampaikan tanggapan Anda terhadap penanganan hingga kasus ditutup
                                  oleh Super Admin.
                                </p>
                              </div>
                              {rep.kasusDitutup && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[10.5px] font-bold text-white">
                                  <Lock className="h-3 w-3 text-emerald-400" />
                                  Kasus Ditutup
                                </span>
                              )}
                            </div>

                            {rep.reviews && rep.reviews.length > 0 && (
                              <div className="space-y-2.5">
                                {rep.reviews.map((rev) => {
                                  const isAdminRev = rev.authorRole === 'super_admin';
                                  return (
                                    <div
                                      key={rev.id}
                                      className={`space-y-1.5 rounded-2xl border p-3.5 text-xs ${
                                        isAdminRev
                                          ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white'
                                          : 'border-slate-200 bg-slate-50/80'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 font-extrabold text-ink-950">
                                          {isAdminRev ? (
                                            <>
                                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                                              {rev.authorName} (Super Admin)
                                            </>
                                          ) : (
                                            'Ulasan Anda'
                                          )}
                                        </span>
                                        <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                                          {formatDateIndo(rev.createdAt, true)}
                                        </span>
                                      </div>
                                      {typeof rev.rating === 'number' && (
                                        <div className="flex items-center gap-1">
                                          {Array.from({ length: 5 }, (_, i) => (
                                            <Star
                                              key={i}
                                              className={`h-3.5 w-3.5 ${
                                                i < rev.rating!
                                                  ? 'fill-amber-400 text-amber-500'
                                                  : 'text-slate-300'
                                              }`}
                                            />
                                          ))}
                                          <span className="ml-1 font-mono text-[11px] font-bold text-slate-700">
                                            {rev.rating}/5 · {RATING_LABELS[rev.rating] || ''}
                                          </span>
                                        </div>
                                      )}
                                      <p className="leading-relaxed text-slate-700">{rev.komentar}</p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {rep.kasusDitutup ? (
                              <div className="flex items-center gap-2.5 rounded-2xl bg-ink-950 p-3.5 text-xs text-slate-100">
                                <Lock className="h-4 w-4 shrink-0 text-mint-400" />
                                <span>
                                  Kasus laporan ini telah ditutup resmi oleh{' '}
                                  <strong>{rep.kasusDitutupOleh || 'Super Admin'}</strong>
                                  {rep.kasusDitutupAt
                                    ? ` pada ${formatDateIndo(rep.kasusDitutupAt, true)}`
                                    : ''}
                                  .
                                </span>
                              </div>
                            ) : rep.tahap !== 'Selesai' ? (
                              <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                                <Clock className="h-4 w-4 shrink-0 text-amber-700" />
                                <span>
                                  Ulasan pelapor baru dapat dikirim setelah status mencapai tahap{' '}
                                  <strong>Selesai</strong> (saat ini: <strong>{rep.tahap}</strong>).
                                </span>
                              </div>
                            ) : (
                              <form
                                onSubmit={(e) => handleSubmitReview(e, rep.id)}
                                className="space-y-3 pt-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5">
                                  <span className="text-xs font-bold text-slate-700">
                                    Penilaian Layanan:
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {[1, 2, 3, 4, 5].map((star) => {
                                      const selected = currentStarValue >= star;
                                      return (
                                        <button
                                          key={star}
                                          type="button"
                                          onClick={() =>
                                            setReviewRating((prev) => ({ ...prev, [rep.id]: star }))
                                          }
                                          className="cursor-pointer rounded-lg p-1 transition-transform hover:scale-110"
                                          aria-label={`Beri ${star} bintang`}
                                        >
                                          <Star
                                            className={`h-4.5 w-4.5 ${
                                              selected
                                                ? 'fill-amber-400 text-amber-500'
                                                : 'text-slate-300'
                                            }`}
                                          />
                                        </button>
                                      );
                                    })}
                                    <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                                      {RATING_LABELS[currentStarValue]}
                                    </span>
                                  </div>
                                </div>

                                <textarea
                                  rows={2}
                                  required
                                  minLength={3}
                                  value={reviewText[rep.id] || ''}
                                  onChange={(e) =>
                                    setReviewText((prev) => ({ ...prev, [rep.id]: e.target.value }))
                                  }
                                  placeholder="Tulis ulasan atau tanggapan Anda mengenai pelayanan petugas..."
                                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-xs transition-colors focus:border-emerald-700 focus:outline-none"
                                />

                                {reviewNotice[rep.id] && (
                                  <p className="text-xs font-semibold text-emerald-800">
                                    {reviewNotice[rep.id]}
                                  </p>
                                )}

                                <button
                                  type="submit"
                                  disabled={reviewSubmittingId === rep.id}
                                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:opacity-60"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  {reviewSubmittingId === rep.id ? 'Mengirim...' : 'Kirim Ulasan'}
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {selectedReceipt && (
          <ReceiptModal
            report={selectedReceipt}
            mode="receipt"
            onClose={() => setSelectedReceipt(null)}
          />
        )}

        {confirmDeleteReport && (
          <ModalPortal>
            <div
              className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-mono text-[11px] font-bold tracking-wider text-red-700 uppercase">
                      Konfirmasi Hapus Laporan
                    </p>
                    <h3 className="font-display text-lg font-extrabold text-slate-900">
                      Hapus Tiket {confirmDeleteReport.ticketNumber}?
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReport(null)}
                    aria-label="Tutup dialog"
                    className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  Laporan <strong>{confirmDeleteReport.judul}</strong> belum diverifikasi maupun
                  ditindaklanjuti oleh petugas. Setelah dihapus, laporan ini tidak dapat dipulihkan.
                </p>
                {deleteError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                    {deleteError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteReport(null)}
                    disabled={Boolean(deletingId)}
                    className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={Boolean(deletingId)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-800 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingId ? 'Menghapus...' : 'Ya, Hapus Laporan'}
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}

        {previewPhoto && (
          <ModalPortal>
            <div
              onClick={() => setPreviewPhoto(null)}
              className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label={previewPhoto.caption}
            >
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                aria-label="Tutup pratinjau foto"
                className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition-colors hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-w-[92vw] flex-col items-center gap-3"
              >
                <img
                  src={previewPhoto.src}
                  alt={previewPhoto.caption}
                  className="max-h-[82vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl ring-1 ring-white/10"
                />
                <p className="rounded-full border border-white/10 bg-black/60 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-xs">
                  {previewPhoto.caption}
                </p>
              </div>
            </div>
          </ModalPortal>
        )}
      </div>
    </div>
  );
}
