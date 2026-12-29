import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Flag,
  LogOut,
  MapPin,
  RefreshCw,
  ScanFace,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, compressImageFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';
import { DutyStatusBadge } from './DutyStatusBadge';
import {
  FaceAttendanceModal,
  type FaceVerificationResultPayload,
} from './FaceAttendanceModal';
import { DEFAULT_FACE_SETTINGS } from '../lib/faceVerification';
import type {
  AnggotaDutyStatus,
  FaceVerificationSettings,
  SpecialEventWithStats,
} from '../types';

interface AnggotaEventDutyCardProps {
  onAttendanceChanged?: (nextDutyStatus?: AnggotaDutyStatus) => void;
  compact?: boolean;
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

export function AnggotaEventDutyCard({
  onAttendanceChanged,
  compact = false,
}: AnggotaEventDutyCardProps) {
  const { user, subscribeWsEvent, showAuthToast } = useAuth();

  const [events, setEvents] = useState<SpecialEventWithStats[]>([]);
  const [todayWib, setTodayWib] = useState<string>(getTodayWibDateStr);
  const [loading, setLoading] = useState(true);

  // Face Verification AI state (sama seperti absensi piket biasa)
  const [faceSettings, setFaceSettings] =
    useState<FaceVerificationSettings>(DEFAULT_FACE_SETTINGS);
  const [faceEmbeddings, setFaceEmbeddings] = useState<number[][]>([]);
  const [faceScanOpen, setFaceScanOpen] = useState(false);
  const [faceScanMode, setFaceScanMode] = useState<'clock_in' | 'clock_out'>('clock_in');
  const [faceTargetEvent, setFaceTargetEvent] = useState<SpecialEventWithStats | null>(null);
  const [facePreparing, setFacePreparing] = useState(false);

  // Check-in / Check-out Modal state (fallback manual jika diizinkan admin)
  const [modalMode, setModalMode] = useState<'check_in' | 'check_out' | null>(null);
  const [activeEvent, setActiveEvent] = useState<SpecialEventWithStats | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [catatan, setCatatan] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const coordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Camera State
  const [cameraOpen, setCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const modalOpenRef = useRef(false);
  const cameraReqIdRef = useRef(0);

  // Lightbox for member's own submitted proof photo
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    cameraReqIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      modalOpenRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const fetchEvents = useCallback(async () => {
    try {
      const res = await apiFetch<{
        events: SpecialEventWithStats[];
        todayWib?: string;
        dutyStatus?: AnggotaDutyStatus;
      }>('/api/events', { cache: 'no-store' });
      if (!mountedRef.current) return;
      setEvents(res.events || []);
      if (res.todayWib) setTodayWib(res.todayWib);
    } catch {
      // ignore silent refresh failures
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'event:changed') {
        void fetchEvents();
        onAttendanceChanged?.();
      }
    });
  }, [subscribeWsEvent, fetchEvents, onAttendanceChanged]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopCamera();
      const reqId = ++cameraReqIdRef.current;
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Perangkat/browser tidak mendukung kamera langsung. Gunakan tombol Unggah Foto.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!mountedRef.current || !modalOpenRef.current || reqId !== cameraReqIdRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraOpen(true);
        requestAnimationFrame(() => {
          if (videoRef.current && streamRef.current === stream) {
            videoRef.current.srcObject = stream;
            void videoRef.current.play().catch(() => {});
          }
        });
      } catch {
        if (!mountedRef.current || reqId !== cameraReqIdRef.current) return;
        setCameraError(
          'Izin kamera ditolak atau tidak tersedia. Silakan izinkan kamera atau pilih foto dari galeri.'
        );
      }
    },
    [stopCamera]
  );

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxW = 960;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    setPhotoDataUrl(dataUrl);
    stopCamera();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setModalError('');
    try {
      const compressed = await compressImageFile(file, 960, 0.8);
      setPhotoDataUrl(compressed);
      stopCamera();
    } catch {
      setModalError('Gagal memproses foto. Pastikan file berupa gambar JPG/PNG/WebP.');
    }
  };

  const requestGps = (): Promise<{ lat: number; lng: number } | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        setGpsStatus('GPS tidak tersedia di perangkat ini.');
        resolve(null);
        return;
      }
      setGpsStatus('Mengambil titik lokasi GPS...');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          coordsRef.current = next;
          setCoords(next);
          setGpsStatus(
            `Lokasi terkunci (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)})`
          );
          resolve(next);
        },
        () => {
          setGpsStatus(
            'Izin lokasi GPS wajib diaktifkan untuk absen acara (bisa dari lokasi mana saja).'
          );
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  };

  const openAttendanceModal = (ev: SpecialEventWithStats, mode: 'check_in' | 'check_out') => {
    modalOpenRef.current = true;
    setActiveEvent(ev);
    setModalMode(mode);
    setPhotoDataUrl('');
    setCatatan('');
    coordsRef.current = null;
    setCoords(null);
    setGpsStatus('');
    setModalError('');
    setCameraError('');
    if (mode === 'check_in') {
      void requestGps();
    }
  };

  const closeModal = () => {
    modalOpenRef.current = false;
    stopCamera();
    setModalMode(null);
    setActiveEvent(null);
  };

  const startEventFaceAttendance = async (
    ev: SpecialEventWithStats,
    mode: 'clock_in' | 'clock_out'
  ) => {
    if (facePreparing) return;
    setFacePreparing(true);
    try {
      const [settingsRes, profileRes] = await Promise.all([
        apiFetch<{ settings: FaceVerificationSettings }>('/api/attendance/face-settings', {
          cache: 'no-store',
        }),
        apiFetch<{
          faceEmbeddings?: number[][];
          faceSampleCount?: number;
          faceRegistered?: boolean;
          embeddings?: number[][];
        }>(
          '/api/attendance/face-profile',
          { cache: 'no-store' }
        ),
      ]);
      const nextSettings = settingsRes.settings || DEFAULT_FACE_SETTINGS;
      setFaceSettings(nextSettings);
      const embList = Array.isArray(profileRes.faceEmbeddings)
        ? profileRes.faceEmbeddings
        : Array.isArray(profileRes.embeddings)
          ? profileRes.embeddings
          : [];
      setFaceEmbeddings(embList);

      if (embList.length === 0) {
        showAuthToast({
          type: 'error',
          title: 'Wajah Belum Terdaftar',
          message:
            'Data wajah Anda belum terdaftar. Silakan buka tab Absensi lalu tekan "Daftar Wajah" terlebih dahulu.',
        });
        return;
      }

      if (mode === 'clock_in') {
        const gps = await requestGps();
        if (!gps) {
          showAuthToast({
            type: 'error',
            title: 'Lokasi GPS Wajib Aktif',
            message:
              'Absensi acara boleh dilakukan dari lokasi mana saja, namun titik koordinat GPS wajib aktif. Izinkan lokasi di browser Anda lalu coba lagi.',
          });
          return;
        }
      }
      setFaceTargetEvent(ev);
      setFaceScanMode(mode);
      setFaceScanOpen(true);
    } catch (err) {
      showAuthToast({
        type: 'error',
        title: 'Gagal Memuat Data Wajah',
        message:
          err instanceof Error
            ? err.message
            : 'Tidak dapat memuat profil wajah dari server. Silakan coba lagi.',
      });
    } finally {
      setFacePreparing(false);
    }
  };

  const handleEventFaceVerified = async (result: FaceVerificationResultPayload) => {
    const ev = faceTargetEvent;
    if (!ev) return;
    let activeCoords = coordsRef.current;
    if (faceScanMode === 'clock_in' && !activeCoords) {
      activeCoords = await requestGps();
      if (!activeCoords) {
        throw new Error(
          'Titik koordinat lokasi (GPS) wajib disertakan untuk absensi acara. Aktifkan izin lokasi lalu coba lagi.'
        );
      }
    }
    const encodedEventId = encodeURIComponent(ev.id);
    const endpoint =
      faceScanMode === 'clock_in'
        ? `/api/events/${encodedEventId}/check-in`
        : `/api/events/${encodedEventId}/check-out`;

    const payload =
      faceScanMode === 'clock_in'
        ? {
            fotoUrl: result.foto_bukti,
            latitude: activeCoords?.lat,
            longitude: activeCoords?.lng,
            metodeVerifikasi: 'face',
            skor_kemiripan: result.skor_kemiripan,
            skor_liveness: result.skor_liveness,
            skor_antispoof: result.skor_antispoof,
            liveEmbedding: result.liveEmbedding,
            faceChallengeToken: result.faceChallengeToken,
          }
        : {
            fotoPulangUrl: result.foto_bukti,
            metodeVerifikasi: 'face',
            skor_kemiripan: result.skor_kemiripan,
            skor_liveness: result.skor_liveness,
            skor_antispoof: result.skor_antispoof,
            liveEmbedding: result.liveEmbedding,
            faceChallengeToken: result.faceChallengeToken,
          };

    const res = await apiFetch<{ dutyStatus?: AnggotaDutyStatus }>(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    setFaceScanOpen(false);
    setFaceTargetEvent(null);
    showAuthToast({
      type: 'success',
      title:
        faceScanMode === 'clock_in'
          ? `Absen Wajah ${ev.eventType} Berhasil`
          : `Selesai ${ev.eventType} (Wajah)`,
      message:
        faceScanMode === 'clock_in'
          ? `Kehadiran ${ev.title} terverifikasi wajah (${Math.round(result.skor_kemiripan)}%).`
          : `Absen selesai ${ev.title} terverifikasi wajah.`,
    });
    await fetchEvents();
    onAttendanceChanged?.(res.dutyStatus);
  };

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent || !modalMode || submitting) return;
    setModalError('');

    if (modalMode === 'check_in' && !photoDataUrl) {
      setModalError('Foto bukti kehadiran acara wajib diambil atau diunggah terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const encodedEventId = encodeURIComponent(activeEvent.id);
      const endpoint =
        modalMode === 'check_in'
          ? `/api/events/${encodedEventId}/check-in`
          : `/api/events/${encodedEventId}/check-out`;

      const payload =
        modalMode === 'check_in'
          ? {
              fotoUrl: photoDataUrl,
              catatan: catatan.trim() || undefined,
              latitude: coords?.lat,
              longitude: coords?.lng,
            }
          : {
              fotoPulangUrl: photoDataUrl || undefined,
              catatan: catatan.trim() || undefined,
            };

      const res = await apiFetch<{ dutyStatus?: AnggotaDutyStatus }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      showAuthToast({
        type: 'success',
        title:
          modalMode === 'check_in'
            ? `Absen Hadir ${activeEvent.eventType}`
            : `Selesai ${activeEvent.eventType}`,
        message:
          modalMode === 'check_in'
            ? `Kehadiran ${activeEvent.title} berhasil dicatat beserta foto bukti!`
            : `Absen selesai ${activeEvent.title} berhasil dicatat.`,
      });
      closeModal();
      await fetchEvents();
      onAttendanceChanged?.(res.dutyStatus);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Gagal mengirim absensi acara.');
    } finally {
      setSubmitting(false);
    }
  };

  const todayActiveEvents = useMemo(
    () => events.filter((e) => e.status === 'Aktif' && e.tanggal === todayWib),
    [events, todayWib]
  );

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => e.status === 'Aktif' && e.tanggal > todayWib)
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
    [events, todayWib]
  );

  if (loading || (todayActiveEvents.length === 0 && upcomingEvents.length === 0)) {
    return null;
  }

  return (
    <section className="space-y-3">
      {/* Today's Active Assigned Events */}
      {todayActiveEvents.map((ev) => {
        const myAtt = ev.myAttendance;
        const isBig = ev.eventType === 'Acara Besar';

        return (
          <div
            key={ev.id}
            className={`relative overflow-hidden rounded-2xl border p-4 shadow-md transition-all ${
              isBig
                ? 'border-rose-300/80 bg-gradient-to-br from-rose-950 via-slate-900 to-fuchsia-950 text-white'
                : 'border-sky-300/80 bg-gradient-to-br from-sky-950 via-slate-900 to-indigo-950 text-white'
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <DutyStatusBadge
                    variant={isBig ? 'acara_besar' : 'acara'}
                    label={ev.eventType}
                    surface="dark"
                    size="sm"
                  />
                  <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[10.5px] font-bold text-white tabular-nums">
                    {ev.startTime}–{ev.endTime} WIB
                  </span>
                  {myAtt ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 px-2 py-0.5 text-[10.5px] font-bold text-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      {myAtt.status === 'Selesai'
                        ? `Selesai (${myAtt.jamMasukWib}–${myAtt.jamKeluarWib || ''})`
                        : `Sudah Hadir ${myAtt.jamMasukWib} WIB`}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10.5px] font-bold text-amber-200">
                      Belum Absen
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-display text-sm font-extrabold text-white sm:text-base">
                    {ev.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-200">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                      {ev.lokasi}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                      <CalendarDays className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      {formatDateIdShort(ev.tanggal)}
                    </span>
                  </div>
                  {!compact && ev.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200/90">
                      {ev.description}
                    </p>
                  )}
                </div>
              </div>

              {/* Right Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 sm:flex-col sm:items-end">
                {!myAtt ? (
                  <button
                    type="button"
                    disabled={facePreparing}
                    onClick={() => void startEventFaceAttendance(ev, 'clock_in')}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold shadow-lg transition-transform active:scale-95 disabled:opacity-60 ${
                      isBig
                        ? 'bg-rose-400 text-rose-950 hover:bg-rose-300'
                        : 'bg-sky-400 text-sky-950 hover:bg-sky-300'
                    }`}
                  >
                    <ScanFace className="h-4 w-4" />
                    {facePreparing ? 'Menyiapkan...' : 'Absen Wajah'}
                  </button>
                ) : myAtt.status === 'Hadir' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {myAtt.fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(myAtt.fotoUrl)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-[11px] font-bold text-white hover:bg-white/20"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Foto Bukti
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={facePreparing}
                      onClick={() => void startEventFaceAttendance(ev, 'clock_out')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-emerald-950 hover:bg-emerald-300 disabled:opacity-60"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {facePreparing ? 'Menyiapkan...' : 'Selesai (Wajah)'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {myAtt.fotoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewUrl(myAtt.fotoUrl)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300/35 bg-emerald-500/20 px-3 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Lihat Bukti Hadir
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Upcoming Assigned Events Strip */}
      {!compact && upcomingEvents.length > 0 && (
        <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-sky-950">
              <Flag className="h-3.5 w-3.5 text-sky-600" />
              Jadwal Penugasan Acara Mendatang ({upcomingEvents.length})
            </p>
            <button
              type="button"
              onClick={() => void fetchEvents()}
              className="cursor-pointer text-[11px] font-semibold text-sky-700 hover:underline"
            >
              <RefreshCw className="inline h-3 w-3 mr-1" />
              Segarkan
            </button>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {upcomingEvents.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-sky-200/70 bg-white px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                        ev.eventType === 'Acara Besar'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {ev.eventType}
                    </span>
                    <span className="truncate font-bold text-slate-900">{ev.title}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {formatDateIdShort(ev.tanggal)} · {ev.startTime}–{ev.endTime} WIB · {ev.lokasi}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Check-in / Check-out Modal */}
      {modalMode && activeEvent && (
        <ModalPortal>
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeEvent.eventType === 'Acara Besar' ? (
                      <CalendarDays className="h-4 w-4 text-rose-600 shrink-0" />
                    ) : (
                      <Flag className="h-4 w-4 text-sky-600 shrink-0" />
                    )}
                    <h3 className="truncate font-display text-sm font-extrabold text-slate-900 sm:text-base">
                      {modalMode === 'check_in'
                        ? `Absen Hadir ${activeEvent.eventType}`
                        : `Selesai / Pulang ${activeEvent.eventType}`}
                    </h3>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {activeEvent.title} · {activeEvent.startTime}–{activeEvent.endTime} WIB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Tutup modal absensi"
                  className="flex h-11 w-11 sm:h-8 sm:w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitAttendance} className="overflow-y-auto p-5 space-y-4">
                {modalError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* Event Summary Box */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <div className="flex items-center gap-2 font-mono font-bold text-slate-800">
                    <Clock className="h-3.5 w-3.5 text-emerald-700" />
                    <span>
                      {formatDateIdShort(activeEvent.tanggal)} · {activeEvent.startTime}–{activeEvent.endTime} WIB
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                    <span>{activeEvent.lokasi}</span>
                  </div>
                </div>

                {/* Photo Proof Capture / Upload */}
                <div className="space-y-2.5">
                  <label className="block text-xs font-bold text-slate-800">
                    {modalMode === 'check_in'
                      ? 'Foto Bukti Kehadiran Acara * (Wajib)'
                      : 'Foto Bukti Selesai Acara (Opsional)'}
                  </label>

                  {cameraOpen ? (
                    <div className="space-y-2 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 p-2">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="aspect-[4/3] w-full rounded-xl bg-black object-cover"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <button
                          type="button"
                          onClick={() => {
                            const next = facingMode === 'user' ? 'environment' : 'user';
                            setFacingMode(next);
                            void startCamera(next);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
                        >
                          <SwitchCamera className="h-3.5 w-3.5" />
                          Putar Kamera
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="cursor-pointer rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={captureFromCamera}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-400"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Ambil Foto
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : photoDataUrl ? (
                    <div className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-slate-100">
                      <img
                        src={photoDataUrl}
                        alt="Pratinjau foto bukti kehadiran acara"
                        className="max-h-60 w-full object-cover"
width={640} height={400} />
                      <button
                        type="button"
                        onClick={() => setPhotoDataUrl('')}
                        className="absolute top-2 right-2 inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-900"
                      >
                        <X className="h-3.5 w-3.5" />
                        Ganti Foto
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void startCamera(facingMode)}
                        className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/70 px-3 py-5 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100/70"
                      >
                        <Camera className="h-5 w-5 text-emerald-700" />
                        <span>Buka Kamera</span>
                      </button>
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100">
                        <Upload className="h-5 w-5 text-slate-500" />
                        <span>Unggah Galeri</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}

                  {cameraError && (
                    <p className="text-[11px] font-medium text-amber-700">{cameraError}</p>
                  )}
                </div>

                {/* Optional GPS indicator for check-in */}
                {modalMode === 'check_in' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
                    <span className="truncate text-slate-600">
                      <MapPin className="inline h-3.5 w-3.5 mr-1 text-emerald-700" />
                      {gpsStatus || 'Titik GPS opsional'}
                    </span>
                    <button
                      type="button"
                      onClick={requestGps}
                      className="shrink-0 cursor-pointer font-bold text-emerald-700 hover:underline"
                    >
                      Perbarui GPS
                    </button>
                  </div>
                )}

                {/* Optional Notes */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Catatan Kehadiran (Opsional)
                  </label>
                  <textarea
                    rows={2}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder={
                      modalMode === 'check_in'
                        ? 'Contoh: Sudah tiba di lokasi pengamanan, siap bertugas...'
                        : 'Contoh: Acara selesai dengan aman dan kondusif...'
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || (modalMode === 'check_in' && !photoDataUrl)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting
                      ? 'Mengirim...'
                      : modalMode === 'check_in'
                        ? 'Kirim Absen Hadir'
                        : 'Konfirmasi Selesai Acara'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Photo Preview Lightbox */}
      {previewUrl && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
            onClick={() => setPreviewUrl(null)}
          >
            <div
              className="relative max-h-[90dvh] w-full max-w-xl overflow-hidden rounded-3xl border border-white/15 bg-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
                <span className="text-xs font-extrabold">Foto Bukti Kehadiran Acara</span>
                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex max-h-[76dvh] items-center justify-center bg-black p-2">
                <img
                  src={previewUrl}
                  alt="Foto bukti kehadiran acara"
                  className="max-h-[72dvh] max-w-full rounded-xl object-contain"
width={640} height={400} />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      <FaceAttendanceModal
        open={faceScanOpen}
        onClose={() => {
          setFaceScanOpen(false);
          setFaceTargetEvent(null);
        }}
        onVerified={handleEventFaceVerified}
        storedEmbeddings={faceEmbeddings}
        settings={faceSettings}
        employeeName={user?.namaLengkap || 'Anggota'}
        mode={faceScanMode}
      />
    </section>
  );
}
