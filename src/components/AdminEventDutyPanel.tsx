import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Flag,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { downloadCsvFile } from '../lib/sla';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';
import { DutyStatusBadge } from './DutyStatusBadge';
import {
  KELURAHAN_LIST,
  type EventDutyType,
  type EventStatus,
  type EventTargetScope,
  type Kelurahan,
  type PublicUser,
  type SpecialEventAttendance,
  type SpecialEventWithStats,
} from '../types';

interface AdminEventDutyPanelProps {
  usersList: PublicUser[];
  isSuperAdmin: boolean;
  onEventsChanged?: () => void;
}

function getTodayWibDateStr(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

function formatDateIdShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const idx = Math.max(0, Math.min(11, Number(m) - 1));
  return `${Number(d)} ${months[idx]} ${y}`;
}

function formatScopeLabel(ev: SpecialEventWithStats): string {
  if (ev.targetScope === 'semua') return 'Semua Anggota (Kec + 4 Kel)';
  if (ev.targetScope === 'kecamatan') return 'Hanya Satgas Kecamatan';
  if (ev.targetScope === 'kelurahan') {
    return ev.targetKelurahan
      ? `Kelurahan ${ev.targetKelurahan}`
      : 'Semua Kelurahan (4 Kel)';
  }
  const n = ev.targetUserIds?.length || ev.targetCount || 0;
  return `Perorangan (${n} anggota)`;
}

export function AdminEventDutyPanel({
  usersList,
  isSuperAdmin,
  onEventsChanged,
}: AdminEventDutyPanelProps) {
  const { subscribeWsEvent, showAuthToast } = useAuth();

  const [events, setEvents] = useState<SpecialEventWithStats[]>([]);
  const [todayWib, setTodayWib] = useState<string>(getTodayWibDateStr);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter & Search
  const [statusFilter, setStatusFilter] = useState<'Semua' | EventStatus>('Semua');
  const [searchTerm, setSearchTerm] = useState('');

  // Form Modal (Create / Edit)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<EventDutyType>('Acara Besar');
  const [targetScope, setTargetScope] = useState<EventTargetScope>('semua');
  const [targetKelurahan, setTargetKelurahan] = useState<string>('Semua Kelurahan');
  const [targetUserIds, setTargetUserIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [tanggal, setTanggal] = useState<string>(getTodayWibDateStr);
  const [startTime, setStartTime] = useState('07:30');
  const [endTime, setEndTime] = useState('15:00');
  const [lokasi, setLokasi] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Selected event for Attendance Recap modal
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    caption: string;
    subcaption?: string;
  } | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);

  const activeAnggota = useMemo(
    () =>
      usersList
        .filter((u) => u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif')
        .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap, 'id')),
    [usersList]
  );

  const filteredMemberOptions = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return activeAnggota;
    return activeAnggota.filter(
      (u) =>
        u.namaLengkap.toLowerCase().includes(q) ||
        (u.unitTugas || '').toLowerCase().includes(q) ||
        (u.kelurahan || '').toLowerCase().includes(q)
    );
  }, [activeAnggota, memberSearch]);

  const previewTargetCount = useMemo(() => {
    if (targetScope === 'semua') return activeAnggota.length;
    if (targetScope === 'kecamatan') {
      return activeAnggota.filter(
        (u) =>
          u.unitTugas === 'Satgas Linmas Kecamatan' ||
          u.memberCategory === 'satgas' ||
          (!u.unitTugas && !u.kelurahan)
      ).length;
    }
    if (targetScope === 'kelurahan') {
      if (targetKelurahan && targetKelurahan !== 'Semua Kelurahan') {
        return activeAnggota.filter(
          (u) => u.kelurahan === targetKelurahan || u.unitTugas === targetKelurahan
        ).length;
      }
      return activeAnggota.filter((u) => {
        const isKec =
          u.unitTugas === 'Satgas Linmas Kecamatan' ||
          (u.memberCategory === 'satgas' && !u.kelurahan);
        return !isKec && Boolean(u.kelurahan || u.unitTugas);
      }).length;
    }
    return targetUserIds.length;
  }, [activeAnggota, targetScope, targetKelurahan, targetUserIds]);

  const fetchEvents = useCallback(async () => {
    setError('');
    try {
      const res = await apiFetch<{
        events: SpecialEventWithStats[];
        todayWib?: string;
      }>('/api/events');
      setEvents(res.events || []);
      if (res.todayWib) setTodayWib(res.todayWib);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar penugasan acara.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'event:changed') {
        void fetchEvents();
        onEventsChanged?.();
      }
    });
  }, [subscribeWsEvent, fetchEvents, onEventsChanged]);

  const openCreateModal = () => {
    setEditingId(null);
    setTitle('');
    setEventType('Acara Besar');
    setTargetScope('semua');
    setTargetKelurahan('Semua Kelurahan');
    setTargetUserIds([]);
    setMemberSearch('');
    setTanggal(todayWib || getTodayWibDateStr());
    setStartTime('07:30');
    setEndTime('15:00');
    setLokasi('');
    setDescription('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (ev: SpecialEventWithStats) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setEventType(ev.eventType);
    setTargetScope(ev.targetScope);
    setTargetKelurahan(ev.targetKelurahan || 'Semua Kelurahan');
    setTargetUserIds(ev.targetUserIds || []);
    setMemberSearch('');
    setTanggal(ev.tanggal);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setLokasi(ev.lokasi);
    setDescription(ev.description || '');
    setFormError('');
    setFormOpen(true);
  };

  const toggleMemberSelection = (userId: string) => {
    setTargetUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (title.trim().length < 3) {
      setFormError('Judul acara wajib diisi minimal 3 karakter.');
      return;
    }
    if (lokasi.trim().length < 2) {
      setFormError('Lokasi acara wajib diisi.');
      return;
    }
    if (endTime <= startTime) {
      setFormError('Jam selesai acara harus lebih besar dari jam mulai.');
      return;
    }
    if (targetScope === 'perorangan' && targetUserIds.length === 0) {
      setFormError('Pilih minimal 1 anggota untuk penugasan perorangan.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        eventType,
        targetScope,
        targetKelurahan:
          targetScope === 'kelurahan' && targetKelurahan !== 'Semua Kelurahan'
            ? (targetKelurahan as Kelurahan)
            : undefined,
        targetUserIds: targetScope === 'perorangan' ? targetUserIds : undefined,
        tanggal,
        startTime,
        endTime,
        lokasi: lokasi.trim(),
        description: description.trim() || undefined,
      };

      if (editingId) {
        await apiFetch(`/api/events/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showAuthToast({
          type: 'success',
          title: 'Penugasan Acara Diperbarui',
          message: 'Perubahan jadwal dan target acara berhasil disimpan.',
        });
      } else {
        const res = await apiFetch<{ notifiedCount?: number }>('/api/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showAuthToast({
          type: 'success',
          title: `Penugasan ${eventType} Aktif`,
          message: `Status ditetapkan untuk ${res.notifiedCount ?? previewTargetCount} anggota dan notifikasi telah dikirim.`,
        });
      }

      setFormOpen(false);
      await fetchEvents();
      onEventsChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan penugasan acara.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeStatus = async (ev: SpecialEventWithStats, nextStatus: EventStatus) => {
    setBusyActionId(ev.id);
    try {
      await apiFetch(`/api/events/${encodeURIComponent(ev.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showAuthToast({
        type: 'success',
        title: 'Status Acara Diperbarui',
        message: `Status acara "${ev.title}" diubah menjadi ${nextStatus}.`,
      });
      await fetchEvents();
      onEventsChanged?.();
    } catch (err) {
      showAuthToast({
        type: 'error',
        title: 'Gagal Memperbarui Status',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status acara.',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteEvent = async (ev: SpecialEventWithStats) => {
    setBusyActionId(ev.id);
    try {
      await apiFetch(`/api/events/${encodeURIComponent(ev.id)}`, { method: 'DELETE' });
      if (selectedEventId === ev.id) setSelectedEventId(null);
      setConfirmDeleteEventId(null);
      showAuthToast({
        type: 'success',
        title: 'Acara Dihapus',
        message: `Penugasan acara "${ev.title}" telah dihapus.`,
      });
      await fetchEvents();
      onEventsChanged?.();
    } catch (err) {
      showAuthToast({
        type: 'error',
        title: 'Gagal Menghapus Acara',
        message: err instanceof Error ? err.message : 'Gagal menghapus acara.',
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleExportEventCsv = (ev: SpecialEventWithStats) => {
    const attendances = ev.attendances || [];
    const headers = [
      'Nama Anggota',
      'Unit / Kelurahan',
      'Tanggal',
      'Jam Acara',
      'Jam Hadir (WIB)',
      'Jam Selesai (WIB)',
      'Ketepatan',
      'Telat (Menit)',
      'Status',
      'Catatan',
      'Koordinat GPS',
    ];
    const rows = attendances.map((a) => [
      a.namaAnggota,
      a.unitTugas,
      a.tanggal,
      `${ev.startTime}-${ev.endTime} WIB`,
      a.jamMasukWib,
      a.jamKeluarWib || '-',
      a.ketepatan,
      String(a.telatMenit || 0),
      a.status,
      a.catatan || '-',
      a.latitude && a.longitude ? `${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}` : '-',
    ]);
    const safeTitle = ev.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    downloadCsvFile(`kehadiran-acara-${safeTitle || ev.id}-${ev.tanggal}.csv`, headers, rows);
    showAuthToast({
      type: 'success',
      title: 'Export CSV Berhasil',
      message: 'Rekap kehadiran acara berhasil diunduh dalam format Excel/CSV.',
    });
  };

  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== 'Semua' && ev.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.lokasi.toLowerCase().includes(q) ||
        ev.eventType.toLowerCase().includes(q) ||
        formatScopeLabel(ev).toLowerCase().includes(q)
      );
    });
  }, [events, statusFilter, searchTerm]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || null,
    [events, selectedEventId]
  );

  const todayActiveEventsCount = useMemo(
    () => events.filter((e) => e.status === 'Aktif' && e.tanggal === todayWib).length,
    [events, todayWib]
  );

  const totalAttendancesCount = useMemo(
    () => events.reduce((acc, e) => acc + (e.attendedCount || 0), 0),
    [events]
  );

  return (
    <div className="space-y-5">
      {/* Header Panel */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_20px_50px_-45px_rgba(4,35,27,0.35)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                <CalendarDays className="h-3.5 w-3.5" />
                Status Acara Besar &amp; Acara Tertentu
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                Hari ini (WIB): {formatDateIdShort(todayWib)}
              </span>
            </div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">
              Penugasan Acara &amp; Absensi Kehadiran Anggota
            </h2>
            <p className="text-xs leading-relaxed text-slate-500">
              {isSuperAdmin
                ? 'Tetapkan status Acara Besar atau Acara untuk Semua Anggota, Hanya Kecamatan, Kelurahan tertentu, atau Perorangan. Status di dashboard anggota otomatis berubah sehingga anggota dapat absen sesuai jam acara disertai foto bukti kehadiran.'
                : 'Pantau penugasan Acara Besar / Acara dari Admin Kecamatan dan rekap kehadiran anggota di wilayah kelurahan Anda.'}
            </p>
          </div>

          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5 sm:shrink-0">
            <button
              type="button"
              onClick={() => void fetchEvents()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            {isSuperAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-900"
              >
                <Plus className="h-4 w-4" />
                Tetapkan Acara Baru
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-rose-200/70 bg-rose-50/50 p-3">
            <p className="text-[11px] font-semibold text-rose-700">Acara Aktif Hari Ini</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-rose-950 tabular-nums">
              {todayActiveEventsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/50 p-3">
            <p className="text-[11px] font-semibold text-emerald-700">Total Acara Aktif</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-emerald-950 tabular-nums">
              {events.filter((e) => e.status === 'Aktif').length}
            </p>
          </div>
          <div className="rounded-2xl border border-sky-200/70 bg-sky-50/50 p-3">
            <p className="text-[11px] font-semibold text-sky-700">Total Absen Terkumpul</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-sky-950 tabular-nums">
              {totalAttendancesCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-semibold text-slate-600">Anggota Aktif Tersedia</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 tabular-nums">
              {activeAnggota.length}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['Semua', 'Aktif', 'Selesai', 'Dibatalkan'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                statusFilter === st
                  ? 'bg-emerald-800 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari judul, lokasi, target..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-emerald-500 focus:bg-white"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Event Cards Grid */}
      {loading ? (
        <div className="flex min-h-[180px] items-center justify-center rounded-3xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
            Memuat data penugasan acara...
          </div>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Flag className="mx-auto h-9 w-9 text-slate-300" />
          <h3 className="mt-3 font-display text-sm font-bold text-slate-800">
            Belum ada penugasan acara
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {isSuperAdmin
              ? 'Klik tombol "Tetapkan Acara Baru" untuk mengatur jadwal Acara Besar / Acara dan mengaktifkan absensi anggota.'
              : 'Belum ada penugasan acara dari Admin Kecamatan untuk wilayah Anda.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredEvents.map((ev) => {
            const isToday = ev.tanggal === todayWib;
            const ratio =
              ev.targetCount > 0
                ? Math.min(100, Math.round((ev.attendedCount / ev.targetCount) * 100))
                : 0;
            const isBusy = busyActionId === ev.id;

            return (
              <div
                key={ev.id}
                className={`flex flex-col justify-between rounded-3xl border bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5 ${
                  ev.status === 'Aktif' && isToday
                    ? 'border-rose-300/90 ring-1 ring-rose-100'
                    : 'border-slate-200/85'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <DutyStatusBadge
                        variant={ev.eventType === 'Acara Besar' ? 'acara_besar' : 'acara'}
                        label={ev.eventType}
                        surface="light"
                        size="sm"
                      />
                      {isToday && ev.status === 'Aktif' && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          HARI INI
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          ev.status === 'Aktif'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : ev.status === 'Selesai'
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      {formatDateIdShort(ev.tanggal)}
                    </span>
                  </div>

                  {/* Title & Meta */}
                  <div>
                    <h3 className="font-display text-base font-extrabold text-slate-900">
                      {ev.title}
                    </h3>
                    {ev.description && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                        {ev.description}
                      </p>
                    )}
                  </div>

                  {/* Info Pills Grid */}
                  <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-xs sm:grid-cols-2">
                    <div className="flex items-center gap-2 text-slate-700">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span className="font-mono font-bold tabular-nums">
                        {ev.startTime} – {ev.endTime} WIB
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700">
                      <Users className="h-3.5 w-3.5 shrink-0 text-sky-700" />
                      <span className="truncate font-semibold">{formatScopeLabel(ev)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 sm:col-span-2">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                      <span className="truncate">{ev.lokasi}</span>
                    </div>
                  </div>

                  {/* Attendance Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">
                        Kehadiran Anggota
                      </span>
                      <span className="font-mono font-extrabold text-emerald-800 tabular-nums">
                        {ev.attendedCount} / {ev.targetCount} hadir ({ratio}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-900"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Kehadiran &amp; Foto ({ev.attendedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportEventCsv(ev)}
                      disabled={ev.attendedCount === 0}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV
                    </button>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(ev)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      {ev.status === 'Aktif' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleChangeStatus(ev, 'Selesai')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Akhiri Acara
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleChangeStatus(ev, 'Aktif')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Mulai Acara
                        </button>
                      )}
                      {confirmDeleteEventId === ev.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteEvent(ev)}
                            className="cursor-pointer rounded-xl bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-60"
                          >
                            {isBusy ? 'Menghapus...' : 'Yakin Hapus'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteEventId(null)}
                            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteEventId(ev.id)}
                          className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                          title="Hapus penugasan acara"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {formOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-4">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900">
                    {editingId ? 'Edit Penugasan Acara' : 'Tetapkan Acara Besar / Acara Tertentu'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Status anggota di dashboard otomatis berubah dan membuka absen foto bukti kehadiran.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitForm} className="overflow-y-auto p-5 space-y-4">
                {formError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Event Type Toggle */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Status yang Tampil di Dashboard Anggota
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['Acara Besar', 'Acara'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setEventType(t)}
                        className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-extrabold transition-all ${
                          eventType === t
                            ? t === 'Acara Besar'
                              ? 'border-rose-500 bg-rose-50 text-rose-900 ring-2 ring-rose-200'
                              : 'border-sky-500 bg-sky-50 text-sky-900 ring-2 ring-sky-200'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t === 'Acara Besar' ? (
                          <Flag className="h-4 w-4 text-rose-600" />
                        ) : (
                          <Flag className="h-4 w-4 text-sky-600" />
                        )}
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Nama / Judul Acara *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Pengamanan Upacara HUT RI / Pengamanan Kunjungan Wali Kota"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

                {/* Date & Time Window */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Tanggal Pelaksanaan *
                    </label>
                    <input
                      type="date"
                      required
                      value={tanggal}
                      onChange={(e) => setTanggal(e.target.value)}
                      className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-emerald-600 sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Jam Mulai (WIB) *
                    </label>
                    <input
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-emerald-600 sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Jam Selesai (WIB) *
                    </label>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-emerald-600 sm:text-xs"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 -mt-2">
                  Absensi anggota dibuka otomatis 60 menit sebelum jam mulai hingga jam selesai acara (WIB).
                </p>

                {/* Target Scope Selector */}
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800">
                      Target Penetapan Anggota *
                    </label>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-emerald-800">
                      {previewTargetCount} anggota terdampak
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'semua', label: 'Semua Anggota', icon: Users },
                        { id: 'kecamatan', label: 'Hanya Kecamatan', icon: Building2 },
                        { id: 'kelurahan', label: 'Kelurahan', icon: MapPin },
                        { id: 'perorangan', label: 'Perorangan', icon: UserCheck },
                      ] as const
                    ).map((opt) => {
                      const OptIcon = opt.icon;
                      const active = targetScope === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTargetScope(opt.id)}
                          className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-bold transition-all ${
                            active
                              ? 'border-emerald-600 bg-emerald-800 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <OptIcon className="h-4 w-4" />
                          <span className="text-center leading-tight">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Kelurahan Dropdown */}
                  {targetScope === 'kelurahan' && (
                    <div className="pt-1">
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        Pilih Kelurahan Tujuan
                      </label>
                      <select
                        value={targetKelurahan}
                        onChange={(e) => setTargetKelurahan(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600"
                      >
                        <option value="Semua Kelurahan">Semua 4 Kelurahan (di luar Kecamatan)</option>
                        {KELURAHAN_LIST.map((kel) => (
                          <option key={kel} value={kel}>
                            Kelurahan {kel}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Perorangan Multi-Select */}
                  {targetScope === 'perorangan' && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="relative flex-1 min-w-[180px]">
                          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                            placeholder="Cari nama atau unit anggota..."
                            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTargetUserIds(filteredMemberOptions.map((u) => u.id))}
                            className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            Pilih Semua
                          </button>
                          <button
                            type="button"
                            onClick={() => setTargetUserIds([])}
                            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Bersihkan
                          </button>
                        </div>
                      </div>

                      <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                        {filteredMemberOptions.length === 0 ? (
                          <p className="p-3 text-center text-xs text-slate-500">
                            Tidak ada anggota yang cocok.
                          </p>
                        ) : (
                          filteredMemberOptions.map((m) => {
                            const checked = targetUserIds.includes(m.id);
                            return (
                              <label
                                key={m.id}
                                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                                  checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleMemberSelection(m.id)}
                                    className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                                  />
                                  <span className="truncate font-semibold text-slate-900">
                                    {m.namaLengkap}
                                  </span>
                                </div>
                                <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {m.unitTugas || m.kelurahan || 'Kecamatan'}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Location */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Lokasi Acara *
                  </label>
                  <input
                    type="text"
                    required
                    value={lokasi}
                    onChange={(e) => setLokasi(e.target.value)}
                    placeholder="Contoh: Halaman Kantor Kecamatan Mandalajati / Lapangan Jatihandap"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Instruksi / Keterangan Tambahan (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Seragam yang digunakan, titik kumpul, perlengkapan, atau arahan pimpinan..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || previewTargetCount === 0}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Tetapkan & Kirim Notifikasi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Attendance Recap & Photo Proof Modal */}
      {selectedEvent && (
        <ModalPortal>
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/90 px-5 py-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DutyStatusBadge
                      variant={selectedEvent.eventType === 'Acara Besar' ? 'acara_besar' : 'acara'}
                      label={selectedEvent.eventType}
                      surface="light"
                      size="sm"
                    />
                    <span className="font-mono text-xs font-bold text-slate-600">
                      {formatDateIdShort(selectedEvent.tanggal)} · {selectedEvent.startTime}–{selectedEvent.endTime} WIB
                    </span>
                  </div>
                  <h3 className="font-display text-base font-extrabold text-slate-900">
                    {selectedEvent.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedEvent.lokasi} · {formatScopeLabel(selectedEvent)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleExportEventCsv(selectedEvent)}
                    disabled={(selectedEvent.attendances || []).length === 0}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEventId(null)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto p-5 space-y-5">
                {/* Attendance Cards */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
                      Anggota Sudah Absen ({(selectedEvent.attendances || []).length} / {selectedEvent.targetCount})
                    </h4>
                  </div>

                  {(selectedEvent.attendances || []).length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                      Belum ada anggota yang melakukan absen kehadiran pada acara ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {(selectedEvent.attendances || []).map((att: SpecialEventAttendance) => (
                        <div
                          key={att.id}
                          className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxPhoto({
                                url: att.fotoUrl,
                                caption: `Bukti Kehadiran · ${att.namaAnggota}`,
                                subcaption: `${att.unitTugas} · Masuk ${att.jamMasukWib} WIB (${att.ketepatan})`,
                              })
                            }
                            className="group relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                            title="Klik untuk perbesar foto bukti kehadiran"
                          >
                            <img
                              src={att.fotoUrl}
                              alt={`Bukti hadir ${att.namaAnggota}`}
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
width={640} height={400} />
                            <span className="absolute right-1 bottom-1 rounded bg-slate-950/75 px-1 py-0.5 text-[9px] font-bold text-white">
                              Hadir
                            </span>
                          </button>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <p className="truncate text-xs font-extrabold text-slate-900">
                                {att.namaAnggota}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  att.ketepatan === 'Tepat Waktu'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {att.ketepatan === 'Telat'
                                  ? `Telat ${att.telatMenit} mnt`
                                  : 'Tepat Waktu'}
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-slate-500">
                              {att.unitTugas}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-700">
                              <span>Masuk: {att.jamMasukWib} WIB</span>
                              {att.jamKeluarWib && (
                                <span className="text-emerald-700 font-bold">
                                  · Selesai: {att.jamKeluarWib} WIB
                                </span>
                              )}
                            </div>
                            {att.catatan && (
                              <p className="text-[11px] text-slate-600 line-clamp-2">
                                “{att.catatan}”
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {att.fotoPulangUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxPhoto({
                                      url: att.fotoPulangUrl!,
                                      caption: `Bukti Selesai Acara · ${att.namaAnggota}`,
                                      subcaption: `Selesai ${att.jamKeluarWib || ''} WIB`,
                                    })
                                  }
                                  className="cursor-pointer text-[10.5px] font-bold text-sky-700 hover:underline"
                                >
                                  Lihat Foto Selesai
                                </button>
                              )}
                              {att.latitude !== undefined && att.longitude !== undefined && (
                                <a
                                  href={`https://www.openstreetmap.org/?mlat=${att.latitude}&mlon=${att.longitude}#map=17/${att.latitude}/${att.longitude}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 hover:underline"
                                >
                                  <MapPin className="h-3 w-3" />
                                  Peta GPS
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Members Not Yet Checked In */}
                {selectedEvent.targetUsersPreview && selectedEvent.targetUsersPreview.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    {(() => {
                      const attendedIds = new Set(
                        (selectedEvent.attendances || []).map((a) => a.userId)
                      );
                      const pending = selectedEvent.targetUsersPreview.filter(
                        (u) => !attendedIds.has(u.id)
                      );
                      return (
                        <>
                          <h4 className="text-xs font-extrabold tracking-wide text-slate-600 uppercase">
                            Belum Absen ({pending.length})
                          </h4>
                          {pending.length === 0 ? (
                            <p className="text-xs font-semibold text-emerald-700">
                              Seluruh anggota target telah tercatat hadir!
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {pending.map((u) => (
                                <span
                                  key={u.id}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                                >
                                  <span>{u.namaLengkap}</span>
                                  <span className="text-[10px] text-slate-500">
                                    · {u.unitTugas || u.kelurahan || 'Kecamatan'}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Fullscreen Photo Proof Lightbox */}
      {lightboxPhoto && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
            onClick={() => setLightboxPhoto(null)}
          >
            <div
              className="relative max-h-[90dvh] w-full max-w-2xl overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold">{lightboxPhoto.caption}</p>
                  {lightboxPhoto.subcaption && (
                    <p className="truncate text-[11px] text-slate-300">
                      {lightboxPhoto.subcaption}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex max-h-[76dvh] items-center justify-center bg-black p-2">
                <img
                  src={lightboxPhoto.url}
                  alt={lightboxPhoto.caption}
                  className="max-h-[72dvh] max-w-full rounded-xl object-contain"
width={640} height={400} />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
