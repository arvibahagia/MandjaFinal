import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FilePlus2,
  FileText,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Printer,
  Search,
  Send,
  Settings,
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
import { Report, TAHAPAN_TRANSPARANSI } from '../types';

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
    return { total, aktif, selesai };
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
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200/80 rounded-3xl shadow-[0_20px_50px_-45px_rgba(4,35,27,0.35)] animate-pulse" />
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
      });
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

  return (
    <div className="page-canvas">
      <div className="relative mx-auto w-full space-y-5 px-4 py-5 sm:px-6 lg:px-5 lg:py-6">
      {/* TOP BAR PELAPOR — Khusus Mobile/Tablet (Desktop Menyatu di Panel Kiri Full) */}
      <header className="relative z-30 rounded-2xl border border-white/10 bg-gradient-to-r from-ink-950 via-[#072018] to-ink-900 p-3 text-white shadow-[0_24px_60px_-34px_rgba(4,11,9,0.85)] sm:p-3.5 lg:hidden">
        <div className="flex flex-col gap-2.5">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.namaLengkap}
                  className="h-9 w-9 shrink-0 rounded-xl border border-white/15 object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-mint-400 px-3 py-1.5 text-[11px] font-extrabold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Buat Laporan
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

      {/* DESKTOP 2-KOLOM FULL KIRI: IDENTITAS + KONTROL + MENU DI KIRI, TAMPILAN TERPILIH DI KANAN */}
      <div className="lg:flex lg:items-start lg:gap-5">
        <aside className="hidden shrink-0 self-start lg:block lg:w-[272px]">
          <DashboardSidebarMenu
            ariaLabel="Menu Dashboard Pelapor"
            caption="Pilih Menu Pelapor"
            activeId={statusFilter === 'Selesai' ? 'arsip' : 'aktif'}
            theme="dark"
            groups={pelaporMenuGroups}
            headerSlot={
              <div className="space-y-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.namaLengkap}
                      className="h-9 w-9 shrink-0 rounded-xl border border-white/15 object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/25 bg-mint-400/15 text-mint-300">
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

                <div className="grid grid-cols-2 gap-1.5">
                  <Link
                    to="/buat-laporan"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-mint-400 px-2.5 py-1.5 text-[11px] font-extrabold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Buat Laporan
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-900/70 bg-red-950/60 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-red-200 transition-colors hover:bg-red-900/75"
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
      {/* Ringkasan Singkat Laporan */}
      <div className="grid grid-cols-3 gap-3">
        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-xs">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Total</p>
            <p className="font-display text-xl font-extrabold text-ink-950 tabular-nums sm:text-2xl">
              {personalStats.total}
            </p>
          </div>
          <div className="hidden h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 sm:flex">
            <FileText className="h-4 w-4" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-xs">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Ditangani</p>
            <p className="font-display text-xl font-extrabold text-amber-700 tabular-nums sm:text-2xl">
              {personalStats.aktif}
            </p>
          </div>
          <div className="hidden h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 sm:flex">
            <Clock className="h-4 w-4" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-3.5 py-3 shadow-xs">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Selesai</p>
            <p className="font-display text-xl font-extrabold text-emerald-800 tabular-nums sm:text-2xl">
              {personalStats.selesai}
            </p>
          </div>
          <div className="hidden h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 sm:flex">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>
      </div>

      {newTicket && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>
              Laporan Anda berhasil dikirim dengan nomor tiket{' '}
              <strong className="font-mono">{newTicket}</strong>. Anda dapat mengunduh resi atau
              memantau pembaruan melalui ikon lonceng notifikasi di bagian atas.
            </span>
          </div>
        </div>
      )}

      {deleteNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <span>{deleteNotice}</span>
          <button
            type="button"
            onClick={() => setDeleteNotice('')}
            className="text-emerald-800 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Spacious Full-Width Riwayat Laporan + Resi + Ulasan */}
      <section className="relative space-y-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_30px_80px_-55px_rgba(4,35,27,0.35)] sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="eyebrow text-emerald-700">
              <span aria-hidden="true" className="h-px w-5 bg-emerald-500/70" />
              {statusFilter === 'Selesai' ? 'Arsip Laporan Pengaduan' : 'Pengaduan Aktif'}
            </p>
            <h2 className="font-display mt-1.5 text-xl font-extrabold text-ink-950">
              {statusFilter === 'Selesai'
                ? 'Arsip Pengaduan Selesai, Resi & Ulasan'
                : 'Laporan Sedang Ditangani (Belum Selesai)'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {statusFilter === 'Selesai'
                ? 'Laporan yang sudah selesai ditangani otomatis masuk ke arsip ini. Anda dapat mengunduh resi atau memberi ulasan.'
                : 'Pantau 5 tahapan penanganan secara nyaman sesuai prioritas urgensi dan waktu terbaru.'}
            </p>
          </div>
          <div className="flex w-fit items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setStatusFilter('Aktif')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                statusFilter === 'Aktif'
                  ? 'bg-white text-ink-950 shadow-sm'
                  : 'text-slate-600 hover:text-ink-950'
              }`}
            >
              <span>Pengaduan Aktif</span>
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                {personalStats.aktif}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('Selesai')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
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
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nomor tiket, judul laporan, atau lokasi kejadian..."
              className="field pl-10 text-xs"
            />
          </div>
        )}

        {loadingReports ? (
          <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
        ) : filteredReports.length === 0 ? (
          <div className="space-y-3 rounded-3xl border border-dashed border-slate-300 p-12 text-center">
            <p className="text-sm text-slate-600">
              {reports.length === 0
                ? 'Anda belum pernah mengirimkan laporan pengaduan.'
                : statusFilter === 'Aktif' && personalStats.selesai > 0 && !searchTerm.trim()
                  ? 'Seluruh laporan pengaduan Anda sudah selesai ditangani dan masuk ke Arsip Pengaduan.'
                  : 'Tidak ada laporan yang cocok dengan filter pencarian.'}
            </p>
            {reports.length === 0 ? (
              <Link
                to="/buat-laporan"
                className="btn-shine inline-flex items-center gap-1.5 rounded-full bg-mint-400 px-5 py-2.5 text-xs font-bold text-ink-950 transition-all hover:-translate-y-0.5 hover:bg-mint-300"
              >
                <FilePlus2 className="h-4 w-4" />
                Buat Laporan Pertama
              </Link>
            ) : (
              statusFilter === 'Aktif' &&
              personalStats.selesai > 0 &&
              !searchTerm.trim() && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('Selesai')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white transition-all hover:bg-emerald-800"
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
              return (
                <article
                  key={rep.id}
                  id={`report-card-${rep.id}`}
                  className={`card-lift relative space-y-4 overflow-hidden rounded-3xl border p-5 sm:p-6 ${
                    isHighlighted
                      ? 'border-emerald-500/40 bg-emerald-50/40 shadow-[0_24px_60px_-45px_rgba(4,120,87,0.6)]'
                      : 'border-slate-200/80 bg-gradient-to-br from-white to-slate-50/70 hover:border-emerald-300/60'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-0 left-0 w-1 ${
                      isHighlighted
                        ? 'bg-gradient-to-b from-emerald-500 via-mint-400 to-lime-glow'
                        : 'bg-transparent'
                    }`}
                  />
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono font-bold text-emerald-800">
                          {rep.ticketNumber}
                        </span>
                        <span>Kel. {rep.kelurahan}</span>
                        <span aria-hidden="true">·</span>
                        <span>Urgensi: {rep.urgensi}</span>
                        {rep.isAnonim && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-700">Mode Anonim</span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-bold text-ink-950">
                        {rep.judul}
                      </h3>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>Dikirim {formatDateIndo(rep.createdAt, true)}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {rep.lokasi}
                        </span>
                      </p>
                      {(() => {
                        const photos =
                          rep.fotoUrls && rep.fotoUrls.length > 0
                            ? rep.fotoUrls
                            : rep.fotoUrl
                              ? [rep.fotoUrl]
                              : [];
                        if (photos.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-2 pt-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                              <Camera className="h-3 w-3 text-emerald-700" />
                              {photos.length} Foto:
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
                                className="group relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs transition-all hover:scale-105 hover:border-emerald-400"
                              >
                                <img
                                  src={photoSrc}
                                  alt={`Foto kejadian ${idx + 1} ${rep.ticketNumber}`}
                                  className="h-full w-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {rep.tahap === 'Tulis Laporan' && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setConfirmDeleteReport(rep);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus Laporan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReviewId((curr) => (curr === rep.id ? null : rep.id))
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          openReviewId === rep.id
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Ulasan &amp; Balasan ({rep.reviews?.length || 0})
                      </button>
                      <Link
                        to={`/cek-status/${rep.ticketNumber}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Pantau Status
                      </Link>
                      <button
                        type="button"
                        onClick={() => setSelectedReceipt(rep)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink-950 px-3.5 py-2 text-xs font-semibold text-white shadow-[0_12px_28px_-16px_rgba(4,11,9,0.9)] transition-all hover:-translate-y-0.5 hover:bg-ink-800"
                      >
                        <Printer className="h-3.5 w-3.5 text-mint-300" />
                        Unduh / Cetak Resi
                      </button>
                    </div>
                  </div>

                  {/* Visual 5-Stage Progress Meter */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-emerald-900">
                        <span>Tahap Saat Ini: {rep.tahap}</span>
                        {rep.kasusDitutup && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                            <Lock className="h-3 w-3" />
                            Kasus Ditutup
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {stepIdx + 1} / {TAHAPAN_TRANSPARANSI.length}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200/90">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-mint-400 to-lime-glow transition-all duration-500"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Panel Ulasan Pelapor & Balasan Super Admin */}
                  {openReviewId === rep.id && (
                    <div className="mt-3 space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                            Ulasan Pelapor &amp; Balasan Super Admin
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Sampaikan ulasan atau tanggapan penanganan hingga kasus ditutup oleh
                            Super Admin.
                          </p>
                        </div>
                        {rep.kasusDitutup && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold">
                            <Lock className="w-3 h-3" />
                            Kasus Ditutup
                          </span>
                        )}
                      </div>

                      {rep.reviews && rep.reviews.length > 0 && (
                        <div className="space-y-2">
                          {rep.reviews.map((rev) => {
                            const isAdminRev = rev.authorRole === 'super_admin';
                            return (
                              <div
                                key={rev.id}
                                className={`p-3 rounded-xl border text-xs space-y-1 ${
                                  isAdminRev
                                    ? 'bg-emerald-50/70 border-emerald-200'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900">
                                    {isAdminRev ? `${rev.authorName} (Super Admin)` : 'Ulasan Anda'}
                                  </span>
                                  <span className="font-mono text-slate-500 tabular-nums">
                                    {formatDateIndo(rev.createdAt, true)}
                                  </span>
                                </div>
                                {typeof rev.rating === 'number' && (
                                  <div className="flex items-center gap-1">
                                    {Array.from({ length: 5 }, (_, i) => (
                                      <Star
                                        key={i}
                                        className={`w-3.5 h-3.5 ${
                                          i < rev.rating!
                                            ? 'fill-amber-400 text-amber-500'
                                            : 'text-slate-300'
                                        }`}
                                      />
                                    ))}
                                    <span className="text-[11px] font-mono font-bold text-slate-700 ml-1">
                                      {rev.rating}/5
                                    </span>
                                  </div>
                                )}
                                <p className="text-slate-700 leading-relaxed">{rev.komentar}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {rep.kasusDitutup ? (
                        <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-xs flex items-center gap-2">
                          <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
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
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>
                            Ulasan pelapor baru dapat dikirim setelah status laporan mencapai tahap{' '}
                            <strong>Selesai</strong> (status saat ini: <strong>{rep.tahap}</strong>).
                          </span>
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) => handleSubmitReview(e, rep.id)}
                          className="space-y-2.5 pt-1"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Penilaian Layanan:
                            </span>
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => {
                                const selected = (reviewRating[rep.id] ?? 5) >= star;
                                return (
                                  <button
                                    key={star}
                                    type="button"
                                    onClick={() =>
                                      setReviewRating((prev) => ({ ...prev, [rep.id]: star }))
                                    }
                                    className="p-0.5 cursor-pointer"
                                    aria-label={`Beri ${star} bintang`}
                                  >
                                    <Star
                                      className={`w-4 h-4 ${
                                        selected
                                          ? 'fill-amber-400 text-amber-500'
                                          : 'text-slate-300'
                                      }`}
                                    />
                                  </button>
                                );
                              })}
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
                            placeholder="Tulis ulasan atau tanggapan lanjutan Anda untuk Super Admin..."
                            className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:border-emerald-700"
                          />

                          {reviewNotice[rep.id] && (
                            <p className="text-xs font-semibold text-emerald-800">
                              {reviewNotice[rep.id]}
                            </p>
                          )}

                          <button
                            type="submit"
                            disabled={reviewSubmittingId === rep.id}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" />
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
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold text-red-700 uppercase tracking-wider">
                  Konfirmasi Hapus Laporan
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Hapus Tiket {confirmDeleteReport.ticketNumber}?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Laporan <strong>{confirmDeleteReport.judul}</strong> belum diverifikasi maupun
              ditindaklanjuti oleh petugas. Setelah dihapus, laporan ini tidak dapat dipulihkan.
            </p>
            {deleteError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 p-2.5 rounded-xl">
                {deleteError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                disabled={Boolean(deletingId)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(deletingId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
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
            className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={previewPhoto.caption}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Tutup pratinjau foto"
              className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-w-[92vw] flex-col items-center gap-2.5"
            >
              <img
                src={previewPhoto.src}
                alt={previewPhoto.caption}
                className="max-h-[82vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
              />
              <p className="rounded-full bg-black/60 px-3.5 py-1 text-xs font-semibold text-white">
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
