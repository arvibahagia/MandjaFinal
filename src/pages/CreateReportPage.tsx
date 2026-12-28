import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  ImageIcon,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { markSessionCamGranted, markSessionGeoGranted } from '../components/DevicePermissionsCard';
import { LocationPickerMap } from '../components/LocationPickerMap';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmProvider';
import { apiFetch, compressImageFile, getDashboardRouteForRole } from '../lib/api';
import { isRunningInIframe } from '../lib/notifications';
import { usePublicSiteConfig } from '../lib/siteConfig';
import {
  JENIS_LAPORAN_LIST,
  KELURAHAN_LIST,
  Kelurahan,
  Report,
  URGENSI_LIST,
  Urgensi,
} from '../types';

function getLocalDateString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${day}`;
}

function getLocalTimeString(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value || '00';
  const min = parts.find((p) => p.type === 'minute')?.value || '00';
  return `${h}:${min}`;
}

const URGENCY_CARD_META: Record<
  Urgensi,
  { desc: string; dot: string; active: string; idle: string }
> = {
  Rendah: {
    desc: 'Pantauan rutin',
    dot: 'bg-sky-500',
    active: 'border-sky-500 bg-sky-50/90 text-sky-950 ring-2 ring-sky-400/25 shadow-xs',
    idle: 'border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/40',
  },
  Sedang: {
    desc: 'Tindak lanjut harian',
    dot: 'bg-amber-500',
    active: 'border-amber-500 bg-amber-50/90 text-amber-950 ring-2 ring-amber-400/25 shadow-xs',
    idle: 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/40',
  },
  Tinggi: {
    desc: 'Butuh respon cepat',
    dot: 'bg-orange-500',
    active: 'border-orange-500 bg-orange-50/90 text-orange-950 ring-2 ring-orange-400/25 shadow-xs',
    idle: 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50/40',
  },
  Darurat: {
    desc: 'Prioritas utama 24/7',
    dot: 'bg-rose-500',
    active: 'border-rose-500 bg-rose-50/90 text-rose-950 ring-2 ring-rose-400/25 shadow-xs',
    idle: 'border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50/40',
  },
};

function FormSection({
  step,
  title,
  description,
  icon: Icon,
  completed,
  children,
}: {
  step: string;
  title: string;
  description: string;
  icon: typeof FileText;
  completed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-white via-white to-slate-50/50 p-4 shadow-[0_14px_38px_-32px_rgba(4,35,27,0.28)] sm:p-6">
      <div className="mb-4 flex items-start gap-3.5 border-b border-slate-100 pb-4">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl font-mono text-xs font-extrabold transition-all ${
            completed
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
              : 'bg-gradient-to-br from-emerald-50 to-mint-50 text-emerald-900 ring-1 ring-emerald-200/80'
          }`}
        >
          {completed ? <Check className="h-4 w-4" /> : step}
        </span>
        <div className="min-w-0">
          <h2 className="font-display flex items-center gap-2 text-sm font-extrabold text-ink-950 sm:text-[15px]">
            <Icon className="h-4 w-4 text-emerald-700" />
            {title}
          </h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-500">{description}</p>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function CreateReportPage() {
  const { user, loading } = useAuth();
  const confirmAction = useConfirm();
  const navigate = useNavigate();

  const [namaPelapor, setNamaPelapor] = useState(user?.namaLengkap || '');
  const [isAnonim, setIsAnonim] = useState(false);
  const [waApiEnabled, setWaApiEnabled] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [judul, setJudul] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan>(user?.kelurahan || 'Jatihandap');
  const [tanggalKejadian, setTanggalKejadian] = useState(getLocalDateString);
  const [jamKejadian, setJamKejadian] = useState(getLocalTimeString);
  const { siteConfig } = usePublicSiteConfig();
  const jenisLaporanOptions =
    Array.isArray(siteConfig.jenisLaporanList) && siteConfig.jenisLaporanList.length > 0
      ? siteConfig.jenisLaporanList
      : JENIS_LAPORAN_LIST;
  const [jenisLaporan, setJenisLaporan] = useState(JENIS_LAPORAN_LIST[0]);
  const [jenisLainnya, setJenisLainnya] = useState('');
  const [isiLaporan, setIsiLaporan] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [locationMode, setLocationMode] = useState<'manual' | 'gps' | 'map'>('manual');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState('');
  const [urgensi, setUrgensi] = useState<Urgensi>('Sedang');
  const MAX_REPORT_PHOTOS = 3;
  const [fotoUrls, setFotoUrls] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraPermPromptOpen, setCameraPermPromptOpen] = useState(false);
  const [cameraPermState, setCameraPermState] = useState<
    'prompt' | 'granted' | 'denied' | 'unsupported'
  >('prompt');
  const [cameraPermBusy, setCameraPermBusy] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const REPORT_DRAFT_KEY = 'simandja_report_draft_v1';
  const [savedDraftBanner, setSavedDraftBanner] = useState<{
    judul?: string;
    kelurahan?: Kelurahan;
    jenisLaporan?: string;
    isiLaporan?: string;
    lokasi?: string;
    urgensi?: Urgensi;
    updatedAt?: string;
  } | null>(null);
  const [publicActiveReports, setPublicActiveReports] = useState<
    Array<{ ticketNumber?: string; judul?: string; kelurahan?: string; lokasi?: string; tahap?: string }>
  >([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Load saved draft & recent public reports for gentle duplicate check
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REPORT_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (parsed.judul || parsed.isiLaporan || parsed.lokasi)) {
          setSavedDraftBanner(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
    let active = true;
    fetch('/api/reports/public-map')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = Array.isArray(data.reports) ? data.reports : Array.isArray(data.items) ? data.items : [];
        setPublicActiveReports(list);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  // Auto-save form text draft to localStorage
  useEffect(() => {
    if (!judul.trim() && !isiLaporan.trim() && !lokasi.trim()) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          REPORT_DRAFT_KEY,
          JSON.stringify({
            judul,
            kelurahan,
            jenisLaporan,
            isiLaporan,
            lokasi,
            urgensi,
            updatedAt: new Date().toISOString(),
          })
        );
      } catch {
        // ignore quota errors
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [judul, kelurahan, jenisLaporan, isiLaporan, lokasi, urgensi]);

  const similarReports = useMemo(() => {
    const words = judul
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    if (words.length === 0 || publicActiveReports.length === 0) return [];
    return publicActiveReports
      .filter((r) => {
        if (r.tahap === 'Selesai') return false;
        if (r.kelurahan && r.kelurahan !== kelurahan) return false;
        const hay = `${r.judul || ''} ${r.lokasi || ''}`.toLowerCase();
        return words.some((w) => hay.includes(w));
      })
      .slice(0, 2);
  }, [judul, kelurahan, publicActiveReports]);
  const [dailyQuota, setDailyQuota] = useState<{
    limit: number;
    used: number;
    remaining: number;
    dateWib: string;
  } | null>(null);

  const loadDailyQuota = () => {
    apiFetch<{ limit: number; used: number; remaining: number; dateWib: string }>(
      '/api/reports/daily-quota'
    )
      .then((res) => setDailyQuota(res))
      .catch(() => null);
  };

  useEffect(() => {
    if (user?.role === 'pelapor') {
      loadDailyQuota();
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    let active = true;
    apiFetch<{ enabled: boolean }>('/api/public/whatsapp-status')
      .then((res) => {
        if (active) setWaApiEnabled(Boolean(res?.enabled));
      })
      .catch(() => {
        if (active) setWaApiEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => null);
    }
  }, [cameraOpen]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="page-canvas">
        <div className="container-shell py-10">
          <div className="mx-auto max-w-6xl space-y-4">
            <div className="h-36 animate-pulse rounded-[28px] bg-gradient-to-r from-ink-950/90 via-[#072219]/90 to-ink-900/90" />
            <div className="h-96 animate-pulse rounded-[28px] border border-slate-200 bg-white" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/masuk" state={{ from: '/buat-laporan' }} replace />;
  }

  if (user.role !== 'pelapor') {
    return <Navigate to={getDashboardRouteForRole(user.role)} replace />;
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraPermPromptOpen(false);
  };

  const openLiveCameraStream = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraPermState('unsupported');
      setCameraPermPromptOpen(true);
      setCameraError('Browser tidak mendukung kamera langsung. Gunakan tombol Pilih dari Galeri.');
      return;
    }
    setCameraPermBusy(true);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
      } catch (firstErr) {
        const name = (firstErr as Error)?.name || '';
        if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'AbortError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw firstErr;
        }
      }
      streamRef.current = stream;
      markSessionCamGranted();
      setCameraPermState('granted');
      setCameraPermPromptOpen(false);
      setCameraOpen(true);
    } catch (err) {
      const name = (err as Error)?.name || '';
      const denied =
        name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
      if (denied) {
        setCameraPermState('denied');
        setCameraPermPromptOpen(true);
        setCameraError(
          isRunningInIframe()
            ? 'Izin kamera diblokir di mode pratinjau. Izinkan lewat ikon gembok browser, buka tab baru, atau unggah foto dari galeri.'
            : 'Izin akses kamera ditolak. Izinkan kamera di pengaturan situs browser atau unggah foto dari galeri.'
        );
      } else {
        setCameraError('Kamera tidak tersedia atau sedang dipakai aplikasi lain.');
      }
    } finally {
      setCameraPermBusy(false);
    }
  };

  const handleOpenCamera = async () => {
    setCameraError('');
    if (fotoUrls.length >= MAX_REPORT_PHOTOS) {
      setCameraError(
        `Maksimal ${MAX_REPORT_PHOTOS} foto kejadian sudah terlampir. Hapus salah satu foto jika ingin mengganti.`
      );
      return;
    }
    await openLiveCameraStream();
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    if (fotoUrls.length >= MAX_REPORT_PHOTOS) {
      stopCamera();
      return;
    }
    const canvas = document.createElement('canvas');
    const maxW = 960;
    const ratio = video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
    canvas.width = Math.min(maxW, video.videoWidth || maxW);
    canvas.height = Math.round(canvas.width / ratio);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const captured = canvas.toDataURL('image/jpeg', 0.85);
      setFotoUrls((prev) => (prev.length < MAX_REPORT_PHOTOS ? [...prev, captured] : prev));
    }
    stopCamera();
  };

  const handleDetectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsFeedback('Perangkat tidak mendukung GPS. Tuliskan alamat lokasi kejadian secara manual.');
      return;
    }
    setGpsLoading(true);
    setGpsFeedback('');

    const onSuccess = (pos: GeolocationPosition) => {
      setLatitude(Number(pos.coords.latitude.toFixed(6)));
      setLongitude(Number(pos.coords.longitude.toFixed(6)));
      markSessionGeoGranted();
      setGpsLoading(false);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setGpsLoading(false);
      if (err.code === 1) {
        setGpsFeedback(
          isRunningInIframe()
            ? 'Izin lokasi GPS diblokir di frame pratinjau. Izinkan di ikon gembok browser atau buka tab baru.'
            : 'Izin lokasi GPS ditolak browser. Aktifkan izin lokasi di ikon gembok bilah alamat.'
        );
      } else {
        setGpsFeedback('Sinyal GPS belum terbaca. Pastikan GPS/Wi-Fi aktif lalu coba lagi.');
      }
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err.code !== err.PERMISSION_DENIED) {
          navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 120000,
          });
        } else {
          onFinalError(err);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setCameraPermPromptOpen(false);
    setCameraError('');
    setError('');

    const remainingSlots = MAX_REPORT_PHOTOS - fotoUrls.length;
    if (remainingSlots <= 0) {
      setError(`Maksimal ${MAX_REPORT_PHOTOS} foto kejadian per laporan.`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setCameraError(
        `Maksimal ${MAX_REPORT_PHOTOS} foto kejadian. Hanya ${remainingSlots} foto pertama yang ditambahkan.`
      );
    }

    try {
      const compressedList: string[] = [];
      for (const file of toProcess) {
        const compressed = await compressImageFile(file);
        compressedList.push(compressed);
      }
      setFotoUrls((prev) => [...prev, ...compressedList].slice(0, MAX_REPORT_PHOTOS));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRemovePhoto = (index: number) => {
    setFotoUrls((prev) => prev.filter((_, idx) => idx !== index));
    setCameraError('');
  };

  const quotaReached = dailyQuota !== null && dailyQuota.remaining <= 0;

  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number';
  const hasLocation = lokasi.trim().length >= 3 || hasCoords;
  const step1Done = isAnonim || namaPelapor.trim().length >= 2;
  const step2Done =
    judul.trim().length >= 3 &&
    Boolean(tanggalKejadian) &&
    Boolean(jamKejadian) &&
    hasLocation &&
    isiLaporan.trim().length >= 5 &&
    (jenisLaporan !== 'Lainnya (Sebutkan)' || jenisLainnya.trim().length >= 2);
  const step3Done = fotoUrls.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quotaReached) {
      setError(
        `Batas harian tercapai: akun Anda sudah mengirim ${dailyQuota.limit} laporan hari ini. Silakan coba lagi besok.`
      );
      return;
    }
    if (!step1Done) {
      setError('Nama pelapor wajib diisi (atau centang Laporkan secara Anonim).');
      return;
    }
    if (!judul.trim() || judul.trim().length < 3) {
      setError('Judul laporan wajib diisi minimal 3 karakter.');
      return;
    }
    if (!tanggalKejadian || !jamKejadian) {
      setError('Tanggal dan jam kejadian wajib diisi.');
      return;
    }
    if (jenisLaporan === 'Lainnya (Sebutkan)' && jenisLainnya.trim().length < 2) {
      setError('Sebutkan jenis laporan khusus wajib diisi.');
      return;
    }
    if (!hasLocation) {
      setError('Isi lokasi secara manual, ambil koordinat GPS, atau pilih titik di peta.');
      return;
    }
    if (isiLaporan.trim().length < 5) {
      setError('Isi / uraian kejadian wajib diisi minimal 5 karakter.');
      return;
    }
    if (fotoUrls.length === 0) {
      setError('Foto bukti kejadian wajib dilampirkan minimal 1 foto.');
      return;
    }
    const resolvedLokasi =
      lokasi.trim() ||
      (hasCoords ? `Titik Koordinat: ${latitude}, ${longitude} (Kel. ${kelurahan})` : '');

    const confirmed = await confirmAction({
      title: 'Konfirmasi Kirim Laporan',
      message: 'Apakah Anda yakin seluruh data laporan pengaduan masyarakat sudah benar dan lengkap?',
      confirmLabel: 'Ya, Kirim Laporan',
      variant: 'primary',
    });
    if (!confirmed) return;

    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        report: Report;
        quota?: { limit: number; used: number; remaining: number; dateWib: string };
      }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          namaPelapor: namaPelapor || user.namaLengkap,
          isAnonim,
          ...(waApiEnabled && whatsappNumber.trim()
            ? { whatsappNumber: whatsappNumber.trim() }
            : {}),
          judul,
          kelurahan,
          tanggalKejadian,
          jamKejadian,
          jenisLaporan,
          jenisLainnya: jenisLaporan === 'Lainnya (Sebutkan)' ? jenisLainnya : undefined,
          isiLaporan,
          fotoUrl: fotoUrls[0],
          fotoUrls,
          lokasi: resolvedLokasi,
          latitude,
          longitude,
          urgensi,
        }),
      });
      try {
        window.localStorage.removeItem(REPORT_DRAFT_KEY);
      } catch {
        // ignore storage errors
      }
      if (res.quota) setDailyQuota(res.quota);
      navigate('/dashboard', { state: { newTicket: res.report.ticketNumber } });
    } catch (err) {
      setError((err as Error).message);
      loadDailyQuota();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-canvas">
      <div className="relative container-shell py-4 sm:py-6 lg:py-7">
        <div className="mx-auto grid max-w-6xl items-start gap-6 lg:grid-cols-12">
          {/* ASIDE PANDUAN EKSKLUSIF */}
          <aside className="order-2 lg:order-1 lg:col-span-4">
            <div className="relative overflow-hidden rounded-[28px] border border-emerald-500/20 bg-gradient-to-br from-[#040b09] via-[#062119] to-[#0a3025] p-6 text-white shadow-[0_40px_90px_-48px_rgba(4,11,9,0.9)] lg:sticky lg:top-24">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <div className="absolute -top-20 -right-16 h-56 w-56 animate-aurora rounded-full bg-emerald-500/25 blur-[80px]" />
                <div className="absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-mint-400/15 blur-[80px]" />
                <div className="bg-grid-mint absolute inset-0 opacity-20" />
              </div>

              <div className="relative">
                <p className="eyebrow text-mint-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Formulir Pengaduan Resmi
                </p>
                <h2 className="font-display mt-3 text-2xl leading-tight font-extrabold tracking-tight">
                  Suara Anda,{' '}
                  <span className="bg-gradient-to-r from-mint-200 via-mint-400 to-lime-glow bg-clip-text text-transparent">
                    aksi nyata kami.
                  </span>
                </h2>
                <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  Lengkapi detail kejadian sedetail mungkin agar petugas Satgas Linmas dapat
                  bergerak cepat, akurat, dan tepat sasaran.
                </p>

                <div className="mt-6 space-y-4">
                  {[
                    { icon: FileText, title: 'Tulis kronologi', desc: 'Jelaskan kondisi & lokasi lengkap' },
                    { icon: ShieldCheck, title: 'Verifikasi petugas', desc: 'Piket Mako & Admin Kelurahan' },
                    { icon: MapPin, title: 'Tindak lanjut lapangan', desc: 'Personel menuju titik kejadian' },
                    { icon: CheckCircle2, title: 'Selesai & terarsip', desc: 'Resi QR digital permanen' },
                  ].map(({ icon: Icon, title, desc }, idx) => (
                    <div key={title} className="flex items-start gap-3">
                      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/20 bg-white/[0.06] text-mint-300">
                        <Icon className="h-4 w-4" />
                        {idx < 3 && (
                          <span className="absolute top-full left-1/2 h-3.5 w-px -translate-x-1/2 bg-white/15" />
                        )}
                      </span>
                      <div className="pt-0.5">
                        <p className="text-xs font-bold text-white">{title}</p>
                        <p className="text-[11px] text-slate-400">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 rounded-2xl border border-white/[0.1] bg-white/[0.05] p-4 backdrop-blur-xs">
                  <p className="flex items-center gap-2 text-xs font-bold text-white">
                    <Lock className="h-3.5 w-3.5 text-mint-400" />
                    Data Anda Terlindungi
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                    Identitas hanya digunakan untuk verifikasi penanganan, selaras dengan UU
                    Pelindungan Data Pribadi.
                  </p>
                </div>

                <a
                  href="https://wa.me/62811131025"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-4 py-3 transition-all hover:border-mint-400/40 hover:bg-white/[0.08]"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Phone className="h-3.5 w-3.5 text-mint-400" />
                    Posko Siaga 24 Jam
                  </span>
                  <span className="font-mono text-[11px] font-bold text-mint-300">
                    0811 131 025
                  </span>
                </a>
              </div>
            </div>
          </aside>

          {/* FORM UTAMA MEWAH */}
          <div className="order-1 lg:order-2 lg:col-span-8">
            <div className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_36px_90px_-52px_rgba(4,35,27,0.4)]">
              {/* HERO HEADER FORM — Obsidian Emerald */}
              <div className="relative overflow-hidden bg-gradient-to-br from-[#040b09] via-[#062119] to-[#0a3025] px-5 py-6 text-white sm:px-8 sm:py-7">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-mint-400/15 blur-3xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
                />

                <div className="relative space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-slate-100 transition-colors hover:border-mint-400/40 hover:bg-white/[0.12]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 text-mint-300" />
                      Kembali ke Dashboard
                    </Link>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/30 bg-mint-400/10 px-3 py-1 font-mono text-[10px] font-bold tracking-wider text-mint-300 uppercase">
                      <Clock className="h-3 w-3" />
                      Respon Piket 24/7
                    </span>
                  </div>

                  <div>
                    <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                      Buat Laporan Kejadian
                    </h1>
                    <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                      Laporan Anda diteruskan langsung ke piket Mako Satgas Linmas Kecamatan
                      Mandalajati dan Admin Kelurahan terkait.
                    </p>
                  </div>

                  {/* Step Pills Progress */}
                  <div className="grid grid-cols-3 gap-1.5 pt-1 sm:gap-2">
                    {[
                      { code: '01', label: 'Identitas', done: step1Done },
                      { code: '02', label: 'Detail', done: step2Done },
                      { code: '03', label: 'Foto Bukti', done: step3Done },
                    ].map((st) => (
                      <div
                        key={st.code}
                        className={`flex min-w-0 items-center gap-1.5 rounded-xl border px-2 py-2 text-[10.5px] font-bold transition-all sm:gap-2 sm:px-3 sm:text-[11px] ${
                          st.done
                            ? 'border-mint-400/45 bg-mint-400/15 text-mint-200'
                            : 'border-white/10 bg-white/[0.04] text-slate-300'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] ${
                            st.done
                              ? 'bg-mint-400 text-ink-950'
                              : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {st.done ? <Check className="h-3 w-3" /> : st.code}
                        </span>
                        <span className="truncate">{st.label}</span>
                      </div>
                    ))}
                  </div>

                  {/* Kuota Harian di dalam Header */}
                  {dailyQuota && (
                    <div
                      className={`flex flex-col gap-2.5 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                        quotaReached
                          ? 'border-rose-400/40 bg-rose-950/50 text-rose-100'
                          : dailyQuota.remaining <= 2
                            ? 'border-amber-400/40 bg-amber-950/40 text-amber-100'
                            : 'border-white/10 bg-white/[0.05] text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold">
                          {quotaReached
                            ? 'Batas harian tercapai (5/5 laporan)'
                            : `Kuota laporan hari ini: ${dailyQuota.remaining} dari ${dailyQuota.limit} tersisa`}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-300">
                          {quotaReached
                            ? 'Setiap akun maksimal mengirim 5 laporan per hari (WIB). Direset otomatis pukul 00.00 WIB.'
                            : `Terpakai ${dailyQuota.used} dari maksimal ${dailyQuota.limit} laporan per akun hari ini.`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                        {Array.from({ length: dailyQuota.limit }).map((_, i) => {
                          const usedSlot = i < dailyQuota.used;
                          return (
                            <span
                              key={i}
                              className={`h-2 w-6 rounded-full transition-colors ${
                                usedSlot
                                  ? quotaReached
                                    ? 'bg-rose-400'
                                    : 'bg-mint-400'
                                  : 'bg-white/20'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* BODY FORM */}
              <div className="bg-slate-50/40 p-3.5 sm:p-5">
                {error && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800 sm:text-sm"
                  >
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  {savedDraftBanner && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
                      <span>
                        Draft laporan sebelumnya tersimpan otomatis
                        {savedDraftBanner.judul ? `: "${savedDraftBanner.judul.slice(0, 40)}"` : ''}.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (savedDraftBanner.judul) setJudul(savedDraftBanner.judul);
                            if (savedDraftBanner.kelurahan) setKelurahan(savedDraftBanner.kelurahan);
                            if (savedDraftBanner.jenisLaporan) setJenisLaporan(savedDraftBanner.jenisLaporan);
                            if (savedDraftBanner.isiLaporan) setIsiLaporan(savedDraftBanner.isiLaporan);
                            if (savedDraftBanner.lokasi) setLokasi(savedDraftBanner.lokasi);
                            if (savedDraftBanner.urgensi) setUrgensi(savedDraftBanner.urgensi);
                            setSavedDraftBanner(null);
                          }}
                          className="cursor-pointer rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800"
                        >
                          Pulihkan Draft
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              window.localStorage.removeItem(REPORT_DRAFT_KEY);
                            } catch {
                              // ignore
                            }
                            setSavedDraftBanner(null);
                          }}
                          className="cursor-pointer rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  )}

                  {similarReports.length > 0 && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 space-y-1">
                      <p className="font-bold">Periksa — ada laporan aktif serupa di Kel. {kelurahan}:</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                        {similarReports.map((sr, idx) => (
                          <li key={sr.ticketNumber || idx}>
                            {sr.ticketNumber ? <span className="font-mono font-bold">{sr.ticketNumber}</span> : null}{' '}
                            {sr.judul || sr.lokasi}
                            {sr.ticketNumber ? (
                              <Link
                                to={`/cek-status/${encodeURIComponent(sr.ticketNumber)}`}
                                className="ml-1.5 font-semibold text-emerald-800 underline"
                              >
                                Cek
                              </Link>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <FormSection
                    step="01"
                    title="Identitas Pelapor"
                    description="Anda dapat menyembunyikan nama dari tampilan publik dan resi digital."
                    icon={UserIcon}
                    completed={step1Done}
                  >
                    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                            isAnonim
                              ? 'bg-ink-950 text-mint-300'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          <Lock className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="text-xs font-bold text-ink-950">Mode Anonim</p>
                          <p className="text-[10.5px] text-slate-500">
                            {isAnonim
                              ? 'Aktif — nama Anda disembunyikan di halaman publik.'
                              : 'Nonaktif — nama pelapor ditampilkan sesuai isian.'}
                          </p>
                        </div>
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[11px] font-bold text-emerald-950 shadow-xs select-none transition-colors hover:border-emerald-300">
                        <input
                          type="checkbox"
                          checked={isAnonim}
                          onChange={(e) => setIsAnonim(e.target.checked)}
                          className="h-4 w-4 rounded accent-emerald-700"
                        />
                        Kirim sebagai anonim
                      </label>
                    </div>

                    <div>
                      <label htmlFor="rep-name" className="field-label">
                        Nama Pelapor
                      </label>
                      <input
                        id="rep-name"
                        type="text"
                        required
                        value={namaPelapor}
                        onChange={(e) => setNamaPelapor(e.target.value)}
                        disabled={isAnonim}
                        className="field rounded-2xl disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>

                    {waApiEnabled && (
                      <div>
                        <label htmlFor="rep-wa" className="field-label">
                          Nomor WhatsApp <span className="font-normal text-slate-400">(opsional — untuk update resi otomatis)</span>
                        </label>
                        <input
                          id="rep-wa"
                          type="tel"
                          inputMode="tel"
                          value={whatsappNumber}
                          onChange={(e) => setWhatsappNumber(e.target.value)}
                          placeholder="Contoh: 081234567890"
                          className="field rounded-2xl"
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          Nomor resi &amp; pembaruan status penanganan akan dikirim otomatis ke WhatsApp Anda.
                        </p>
                      </div>
                    )}
                  </FormSection>

                  <FormSection
                    step="02"
                    title="Detail Kejadian"
                    description="Informasi ini menentukan tingkat prioritas dan penugasan personel lapangan."
                    icon={FileText}
                    completed={step2Done}
                  >
                    <div>
                      <label htmlFor="rep-title" className="field-label">
                        Judul Laporan
                      </label>
                      <input
                        id="rep-title"
                        type="text"
                        required
                        value={judul}
                        onChange={(e) => setJudul(e.target.value)}
                        placeholder="Ringkasan singkat kejadian (contoh: Saluran air meluap di RW 04)"
                        className="field rounded-2xl"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label htmlFor="rep-kel" className="field-label">
                          Kelurahan
                        </label>
                        <select
                          id="rep-kel"
                          value={kelurahan}
                          onChange={(e) => setKelurahan(e.target.value as Kelurahan)}
                          className="field rounded-2xl"
                        >
                          {KELURAHAN_LIST.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="rep-date" className="field-label">
                          Tanggal Kejadian *
                        </label>
                        <input
                          id="rep-date"
                          type="date"
                          required
                          value={tanggalKejadian}
                          onChange={(e) => setTanggalKejadian(e.target.value)}
                          className="field min-w-0 rounded-2xl font-mono text-sm"
                        />
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="rep-time" className="field-label">
                          Jam Kejadian (WIB) *
                        </label>
                        <input
                          id="rep-time"
                          type="time"
                          required
                          value={jamKejadian}
                          onChange={(e) => setJamKejadian(e.target.value)}
                          className="field min-w-0 rounded-2xl font-mono text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="rep-jenis" className="field-label">
                        Jenis Laporan
                      </label>
                      <select
                        id="rep-jenis"
                        value={jenisLaporan}
                        onChange={(e) => setJenisLaporan(e.target.value)}
                        className="field rounded-2xl"
                      >
                        {jenisLaporanOptions.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </select>
                    </div>

                    {jenisLaporan === 'Lainnya (Sebutkan)' && (
                      <div>
                        <label htmlFor="rep-lainnya" className="field-label text-emerald-900">
                          Sebutkan Jenis Laporan Khusus
                        </label>
                        <input
                          id="rep-lainnya"
                          type="text"
                          required
                          value={jenisLainnya}
                          onChange={(e) => setJenisLainnya(e.target.value)}
                          placeholder="Tuliskan kategori kejadian secara spesifik..."
                          className="field rounded-2xl border-emerald-400 bg-emerald-50/40"
                        />
                      </div>
                    )}

                    {/* VISUAL URGENCY SELECTOR CARDS */}
                    <div className="space-y-2">
                      <span className="field-label mb-0">Tingkat Urgensi</span>
                      <div
                        role="group"
                        aria-label="Pilih tingkat urgensi"
                        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                      >
                        {URGENSI_LIST.map((u) => {
                          const meta = URGENCY_CARD_META[u];
                          const active = urgensi === u;
                          return (
                            <button
                              key={u}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setUrgensi(u)}
                              className={`flex cursor-pointer flex-col items-start rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                                active ? meta.active : meta.idle
                              }`}
                            >
                              <span className="flex items-center gap-1.5 text-xs font-extrabold">
                                <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                                {u}
                              </span>
                              <span className="mt-0.5 text-[10.5px] opacity-75">{meta.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="rep-lokasi" className="field-label mb-0">
                          Lokasi Kejadian * (pilih salah satu atau kombinasikan)
                        </label>
                      </div>

                      <div
                        role="tablist"
                        aria-label="Pilih metode lokasi kejadian"
                        className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={locationMode === 'manual'}
                          onClick={() => setLocationMode('manual')}
                          className={`cursor-pointer rounded-xl px-2 py-2 text-[11px] font-bold transition-colors ${
                            locationMode === 'manual'
                              ? 'bg-white text-emerald-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Tulis Manual
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={locationMode === 'gps'}
                          onClick={() => {
                            setLocationMode('gps');
                            handleDetectGps();
                          }}
                          className={`cursor-pointer rounded-xl px-2 py-2 text-[11px] font-bold transition-colors ${
                            locationMode === 'gps'
                              ? 'bg-white text-emerald-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          GPS Otomatis
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={locationMode === 'map'}
                          onClick={() => setLocationMode('map')}
                          className={`cursor-pointer rounded-xl px-2 py-2 text-[11px] font-bold transition-colors ${
                            locationMode === 'map'
                              ? 'bg-white text-emerald-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pilih di Peta
                        </button>
                      </div>

                      {locationMode === 'manual' && (
                        <input
                          id="rep-lokasi"
                          type="text"
                          required={!hasCoords}
                          value={lokasi}
                          onChange={(e) => setLokasi(e.target.value)}
                          placeholder="Contoh: Jl. Pasir Impun RT 02 RW 06, depan Masjid Al-Ikhlas"
                          className="field rounded-2xl"
                        />
                      )}

                      {locationMode === 'gps' && (
                        <div className="space-y-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                          <button
                            type="button"
                            onClick={handleDetectGps}
                            disabled={gpsLoading}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 shadow-xs transition-colors hover:bg-emerald-50 disabled:opacity-60"
                          >
                            <Navigation className="h-3.5 w-3.5 text-emerald-700" />
                            {gpsLoading ? 'Mengambil Koordinat GPS...' : 'Ambil Koordinat GPS Sekarang'}
                          </button>
                          <input
                            id="rep-lokasi"
                            type="text"
                            value={lokasi}
                            onChange={(e) => setLokasi(e.target.value)}
                            placeholder="Patokan tambahan (opsional jika GPS sudah terbaca)"
                            className="field rounded-xl bg-white"
                          />
                        </div>
                      )}

                      {locationMode === 'map' && (
                        <div className="space-y-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-3">
                          <LocationPickerMap
                            latitude={latitude}
                            longitude={longitude}
                            kelurahan={kelurahan}
                            onSelect={(lat, lng) => {
                              setLatitude(lat);
                              setLongitude(lng);
                              setGpsFeedback('');
                            }}
                            onAddressSelect={(addr) => {
                              setLokasi(addr);
                            }}
                          />
                          <input
                            id="rep-lokasi"
                            type="text"
                            value={lokasi}
                            onChange={(e) => setLokasi(e.target.value)}
                            placeholder="Patokan tambahan (opsional jika titik peta sudah dipilih)"
                            className="field rounded-xl bg-white"
                          />
                        </div>
                      )}

                      {typeof latitude === 'number' && typeof longitude === 'number' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200/70">
                            <MapPin className="h-3 w-3" />
                            Titik terpasang: {latitude}, {longitude}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setLatitude(undefined);
                              setLongitude(undefined);
                            }}
                            className="cursor-pointer text-[11px] font-semibold text-rose-700 hover:underline"
                          >
                            Hapus titik
                          </button>
                        </div>
                      )}
                      {gpsFeedback && (
                        <p className="text-[11px] font-semibold text-amber-800">{gpsFeedback}</p>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="rep-isi" className="field-label mb-0">
                          Isi / Uraian Kejadian *
                        </label>
                        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                          {isiLaporan.length} karakter
                        </span>
                      </div>
                      <textarea
                        id="rep-isi"
                        required
                        rows={4}
                        value={isiLaporan}
                        onChange={(e) => setIsiLaporan(e.target.value)}
                        placeholder="Jelaskan kronologi kejadian, kondisi terkini, serta bantuan yang dibutuhkan..."
                        className="field resize-y rounded-2xl"
                      />
                    </div>
                  </FormSection>

                  <FormSection
                    step="03"
                    title="Foto Bukti Kejadian *"
                    description="Wajib minimal 1 foto (maksimal 3 foto) kejadian untuk mempercepat verifikasi petugas."
                    icon={Camera}
                    completed={step3Done}
                  >
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={fotoUrls.length >= MAX_REPORT_PHOTOS}
                          onClick={handleOpenCamera}
                          className="flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-ink-950 px-4 py-3.5 text-xs font-bold text-white shadow-md shadow-black/15 transition-all hover:-translate-y-0.5 hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                        >
                          <Camera className="h-4 w-4 text-mint-300" />
                          Buka Kamera Langsung
                        </button>

                        <label
                          className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-emerald-300/80 bg-emerald-50/40 px-4 py-3.5 text-xs font-bold text-emerald-900 transition-all ${
                            fotoUrls.length >= MAX_REPORT_PHOTOS
                              ? 'cursor-not-allowed opacity-50'
                              : 'cursor-pointer hover:border-emerald-500 hover:bg-emerald-50'
                          }`}
                        >
                          <ImageIcon className="h-4 w-4 text-emerald-700" />
                          Pilih dari Galeri ({fotoUrls.length}/{MAX_REPORT_PHOTOS})
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={fotoUrls.length >= MAX_REPORT_PHOTOS}
                            onChange={handlePhotoChange}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {fotoUrls.length > 0 && (
                        <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
                          {fotoUrls.map((src, idx) => (
                            <div
                              key={`${idx}-${src.slice(0, 24)}`}
                              className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-xs"
                            >
                              <img
                                src={src}
                                alt={`Pratinjau foto kejadian ${idx + 1}`}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-xs">
                                Foto {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                aria-label={`Hapus foto ${idx + 1}`}
                                title={`Hapus foto ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition-transform hover:scale-105 hover:bg-red-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {cameraPermPromptOpen && !cameraOpen && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
                        <div className="flex items-start gap-2.5">
                          <Camera className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                          <div className="space-y-0.5">
                            <p className="font-bold">
                              {cameraPermState === 'denied'
                                ? 'Izin Kamera Diblokir'
                                : cameraPermState === 'unsupported'
                                  ? 'Kamera Tidak Didukung'
                                  : 'Izin Akses Kamera Diperlukan'}
                            </p>
                            <p className="text-[11px] leading-relaxed text-amber-900">
                              {cameraPermState === 'denied'
                                ? cameraError ||
                                  'Aktifkan izin Kamera lewat ikon gembok browser, lalu coba lagi atau gunakan Pilih dari Galeri.'
                                : cameraPermState === 'unsupported'
                                  ? 'Perangkat/browser tidak mendukung kamera langsung. Silakan gunakan tombol Pilih dari Galeri.'
                                  : 'Izin kamera hanya digunakan untuk mengambil foto bukti secara langsung.'}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {cameraPermState !== 'unsupported' && (
                            <button
                              type="button"
                              disabled={cameraPermBusy}
                              onClick={openLiveCameraStream}
                              className="cursor-pointer rounded-lg bg-ink-950 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                            >
                              {cameraPermBusy
                                ? 'Membuka...'
                                : cameraPermState === 'denied'
                                  ? 'Coba Lagi'
                                  : 'Izinkan Kamera'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setCameraPermPromptOpen(false);
                              setCameraError('');
                            }}
                            className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                    {cameraError && !cameraPermPromptOpen && (
                      <p className="text-xs font-semibold text-red-700">{cameraError}</p>
                    )}
                    {cameraOpen && (
                      <div className="space-y-2.5 rounded-2xl border border-slate-300 bg-slate-950 p-3">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="h-56 w-full rounded-xl object-cover"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <X className="h-3.5 w-3.5" /> Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleCapturePhoto}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-mint-400 px-4 py-2 text-xs font-extrabold text-ink-950 hover:bg-mint-300"
                          >
                            <Camera className="h-3.5 w-3.5" /> Ambil Foto
                          </button>
                        </div>
                      </div>
                    )}
                  </FormSection>

                  <div className="space-y-3 rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 p-4 sm:p-5">
                    {error && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
                      >
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <span>{error}</span>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting || quotaReached}
                      className="btn-shine group flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#040b09] via-[#072a1f] to-[#0a382a] px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_18px_40px_-16px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                    >
                      <Send className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-0.5" />
                      {submitting
                        ? 'Mengirim Laporan...'
                        : quotaReached
                          ? 'Batas 5 Laporan Hari Ini Tercapai'
                          : 'Kirim Laporan Sekarang'}
                    </button>

                    <p className="flex items-center justify-center gap-1.5 px-2 text-center text-[11px] leading-relaxed text-slate-500">
                      <ShieldCheck className="hidden h-3.5 w-3.5 shrink-0 text-emerald-700 sm:inline" />
                      <span>
                        Identitas pelapor dilindungi oleh Satgas Linmas Kecamatan Mandalajati dan
                        hanya digunakan untuk keperluan verifikasi penanganan lapangan (selaras
                        dengan UU Pelindungan Data Pribadi).
                      </span>
                    </p>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
