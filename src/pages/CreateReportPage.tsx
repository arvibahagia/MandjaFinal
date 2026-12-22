import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Camera,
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
import { useAuth } from '../context/AuthContext';
import { apiFetch, compressImageFile, getDashboardRouteForRole } from '../lib/api';
import { isRunningInIframe } from '../lib/notifications';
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

function FormSection({
  step,
  title,
  description,
  icon: Icon,
  children,
}: {
  step: string;
  title: string;
  description: string;
  icon: typeof FileText;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-slate-200/80 pt-6 first:border-t-0 first:pt-0">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 font-mono text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-100">
          {step}
        </span>
        <div>
          <h2 className="font-display flex items-center gap-2 text-sm font-bold text-ink-950">
            <Icon className="h-3.5 w-3.5 text-emerald-700" />
            {title}
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</p>
        </div>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function CreateReportPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  const [namaPelapor, setNamaPelapor] = useState(user?.namaLengkap || '');
  const [isAnonim, setIsAnonim] = useState(false);
  const [judul, setJudul] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan>(user?.kelurahan || 'Jatihandap');
  const [tanggalKejadian, setTanggalKejadian] = useState(getLocalDateString);
  const [jamKejadian, setJamKejadian] = useState(getLocalTimeString);
  const [jenisLaporan, setJenisLaporan] = useState(JENIS_LAPORAN_LIST[0]);
  const [jenisLainnya, setJenisLainnya] = useState('');
  const [isiLaporan, setIsiLaporan] = useState('');
  const [lokasi, setLokasi] = useState('');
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

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
        <div className="container-shell py-12">
          <div className="mx-auto h-96 max-w-3xl animate-pulse rounded-3xl border border-slate-200 bg-white" />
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
      setCameraError(`Maksimal ${MAX_REPORT_PHOTOS} foto kejadian sudah terlampir. Hapus salah satu foto jika ingin mengganti.`);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quotaReached) {
      setError(
        `Batas harian tercapai: akun Anda sudah mengirim ${dailyQuota.limit} laporan hari ini. Silakan coba lagi besok.`
      );
      return;
    }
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
          judul,
          kelurahan,
          tanggalKejadian,
          jamKejadian,
          jenisLaporan,
          jenisLainnya: jenisLaporan === 'Lainnya (Sebutkan)' ? jenisLainnya : undefined,
          isiLaporan,
          fotoUrl: fotoUrls[0] || undefined,
          fotoUrls: fotoUrls.length > 0 ? fotoUrls : undefined,
          lokasi,
          latitude,
          longitude,
          urgensi,
        }),
      });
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
      <div className="relative container-shell py-10 lg:py-14">
        <div className="mx-auto grid max-w-6xl items-start gap-6 lg:grid-cols-12">
          {/* Aside */}
          <aside className="order-2 lg:order-1 lg:col-span-4">
            <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-6 text-white shadow-[0_40px_90px_-50px_rgba(4,11,9,0.9)] lg:sticky lg:top-28">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <div className="absolute -top-20 -right-16 h-56 w-56 animate-aurora rounded-full bg-emerald-500/25 blur-[80px]" />
                <div className="bg-grid-mint absolute inset-0 opacity-25" />
              </div>

              <div className="relative">
                <p className="eyebrow text-mint-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Formulir Pengaduan Resmi
                </p>
                <h2 className="font-display mt-3 text-2xl leading-tight font-extrabold tracking-tight">
                  Suara Anda,{' '}
                  <span className="text-gradient-mint">aksi nyata kami.</span>
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                  Lengkapi data kejadian sedetail mungkin agar petugas dapat bergerak lebih cepat
                  dan tepat sasaran.
                </p>

                <div className="mt-7 space-y-4">
                  {[
                    { icon: FileText, title: 'Tulis kronologi', desc: 'Jelaskan kondisi & lokasi' },
                    { icon: ShieldCheck, title: 'Verifikasi petugas', desc: 'Piket Mako & kelurahan' },
                    { icon: MapPin, title: 'Tindak lanjut', desc: 'Personel menuju lokasi' },
                    { icon: CheckCircle2, title: 'Selesai & terarsip', desc: 'Resi digital permanen' },
                  ].map(({ icon: Icon, title, desc }, idx) => (
                    <div key={title} className="flex items-start gap-3">
                      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-mint-300">
                        <Icon className="h-3.5 w-3.5" />
                        {idx < 3 && (
                          <span className="absolute top-full left-1/2 h-3 w-px -translate-x-1/2 bg-white/10" />
                        )}
                      </span>
                      <div className="pt-0.5">
                        <p className="text-xs font-semibold text-white">{title}</p>
                        <p className="text-[10px] text-slate-500">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-7 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                  <p className="flex items-center gap-2 text-[11px] font-semibold text-white">
                    <Lock className="h-3.5 w-3.5 text-mint-400" />
                    Data Anda terlindungi
                  </p>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
                    Identitas hanya digunakan untuk verifikasi penanganan, selaras dengan UU
                    Perlindungan Data Pribadi.
                  </p>
                </div>

                <a
                  href="https://wa.me/62811131025"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 transition-colors hover:border-mint-400/30 hover:bg-white/[0.06]"
                >
                  <span className="flex items-center gap-2 text-[11px] font-medium text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-mint-400" />
                    Butuh bantuan?
                  </span>
                  <span className="font-mono text-[10px] font-bold text-mint-300">0811 131 025</span>
                </a>
              </div>
            </div>
          </aside>

          {/* Form */}
          <div className="order-1 lg:order-2 lg:col-span-8">
            <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_30px_80px_-50px_rgba(4,35,27,0.35)]">
              <div className="border-b border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 px-6 py-6 sm:px-8">
                <p className="eyebrow text-emerald-700">
                  <span aria-hidden="true" className="h-px w-5 bg-emerald-500/70" />
                  Laporan Warga
                </p>
                <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-ink-950 sm:text-3xl">
                  Buat Laporan Kejadian
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                  Laporan langsung diteruskan ke piket Mako Satgas Linmas Kecamatan Mandalajati dan
                  Admin Kelurahan terkait.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" /> Respon piket 24 jam
                  </span>
                  <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-slate-400" /> Opsi anonim
                  </span>
                  <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-slate-400" /> Lampiran foto
                  </span>
                </div>

                {dailyQuota && (
                  <div
                    className={`mt-4 flex flex-col gap-2.5 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                      quotaReached
                        ? 'border-red-200 bg-red-50/90 text-red-900'
                        : dailyQuota.remaining <= 2
                          ? 'border-amber-200 bg-amber-50/80 text-amber-950'
                          : 'border-emerald-200/80 bg-white text-ink-950'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold">
                        {quotaReached
                          ? 'Batas harian tercapai (5/5 laporan)'
                          : `Kuota laporan hari ini: ${dailyQuota.remaining} dari ${dailyQuota.limit} tersisa`}
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-80">
                        {quotaReached
                          ? 'Setiap akun maksimal mengirim 5 laporan per hari (WIB). Kuota otomatis direset besok pukul 00.00 WIB.'
                          : `Terpakai ${dailyQuota.used} dari maksimal ${dailyQuota.limit} laporan per akun per hari.`}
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
                                  ? 'bg-red-500'
                                  : 'bg-emerald-600'
                                : 'bg-slate-200'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-8">
                {error && (
                  <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-7">
                  <FormSection
                    step="01"
                    title="Identitas Pelapor"
                    description="Anda dapat menyembunyikan identitas dari tampilan publik dan resi."
                    icon={UserIcon}
                  >
                    <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs font-semibold text-slate-700">Nama Pelapor</span>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-emerald-900 select-none">
                        <input
                          type="checkbox"
                          checked={isAnonim}
                          onChange={(e) => setIsAnonim(e.target.checked)}
                          className="h-4 w-4 rounded accent-emerald-800"
                        />
                        <Lock className="h-3.5 w-3.5" />
                        Kirim sebagai anonim
                      </label>
                    </div>
                    <input
                      id="rep-name"
                      type="text"
                      required
                      value={namaPelapor || user.namaLengkap}
                      onChange={(e) => setNamaPelapor(e.target.value)}
                      disabled={isAnonim}
                      className="field disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </FormSection>

                  <FormSection
                    step="02"
                    title="Detail Kejadian"
                    description="Informasi ini menentukan prioritas dan penugasan personel."
                    icon={FileText}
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
                        className="field"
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
                          className="field"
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
                          Tanggal Kejadian
                        </label>
                        <input
                          id="rep-date"
                          type="date"
                          required
                          value={tanggalKejadian}
                          onChange={(e) => setTanggalKejadian(e.target.value)}
                          className="field font-mono"
                        />
                      </div>
                      <div>
                        <label htmlFor="rep-time" className="field-label">
                          Jam Kejadian (WIB)
                        </label>
                        <input
                          id="rep-time"
                          type="time"
                          required
                          value={jamKejadian}
                          onChange={(e) => setJamKejadian(e.target.value)}
                          className="field font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="rep-jenis" className="field-label">
                          Jenis Laporan
                        </label>
                        <select
                          id="rep-jenis"
                          value={jenisLaporan}
                          onChange={(e) => setJenisLaporan(e.target.value)}
                          className="field"
                        >
                          {JENIS_LAPORAN_LIST.map((j) => (
                            <option key={j} value={j}>
                              {j}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="rep-urg" className="field-label">
                          Tingkat Urgensi
                        </label>
                        <select
                          id="rep-urg"
                          value={urgensi}
                          onChange={(e) => setUrgensi(e.target.value as Urgensi)}
                          className="field"
                        >
                          {URGENSI_LIST.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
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
                          className="field border-emerald-400 bg-emerald-50/40"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="rep-lokasi" className="field-label mb-0">
                          Lokasi Kejadian Lengkap (Jalan, RT/RW, Patokan)
                        </label>
                        <button
                          type="button"
                          onClick={handleDetectGps}
                          disabled={gpsLoading}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                        >
                          <Navigation className="h-3 w-3" />
                          {gpsLoading ? 'Mengambil GPS...' : 'Ambil Koordinat GPS'}
                        </button>
                      </div>
                      <input
                        id="rep-lokasi"
                        type="text"
                        required
                        value={lokasi}
                        onChange={(e) => setLokasi(e.target.value)}
                        placeholder="Contoh: Jl. Pasir Impun RT 02 RW 06, depan Masjid Al-Ikhlas"
                        className="field"
                      />
                      {typeof latitude === 'number' && typeof longitude === 'number' && (
                        <p className="font-mono text-[11px] font-semibold text-emerald-800">
                          Titik GPS terpasang: {latitude}, {longitude}
                        </p>
                      )}
                      {gpsFeedback && (
                        <p className="text-[11px] font-semibold text-amber-800">{gpsFeedback}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="rep-isi" className="field-label">
                        Isi / Uraian Kejadian
                      </label>
                      <textarea
                        id="rep-isi"
                        required
                        rows={4}
                        value={isiLaporan}
                        onChange={(e) => setIsiLaporan(e.target.value)}
                        placeholder="Jelaskan kronologi kejadian, kondisi terkini, serta bantuan yang dibutuhkan..."
                        className="field resize-y"
                      />
                    </div>
                  </FormSection>

                  <FormSection
                    step="03"
                    title="Foto Bukti Kejadian"
                    description="Opsional, maksimal 3 foto kejadian untuk mempercepat verifikasi petugas."
                    icon={Camera}
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={fotoUrls.length >= MAX_REPORT_PHOTOS}
                          onClick={handleOpenCamera}
                          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Camera className="h-4 w-4 text-mint-300" />
                          Buka Kamera Langsung
                        </button>
                        <label
                          className={`inline-flex items-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors ${
                            fotoUrls.length >= MAX_REPORT_PHOTOS
                              ? 'cursor-not-allowed opacity-50'
                              : 'cursor-pointer hover:border-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          <ImageIcon className="h-4 w-4" />
                          Pilih dari Galeri
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={fotoUrls.length >= MAX_REPORT_PHOTOS}
                            onChange={handlePhotoChange}
                            className="hidden"
                          />
                        </label>
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 font-mono text-[11px] font-bold tabular-nums ${
                            fotoUrls.length >= MAX_REPORT_PHOTOS
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          {fotoUrls.length}/{MAX_REPORT_PHOTOS} Foto
                        </span>
                      </div>

                      {fotoUrls.length > 0 && (
                        <div className="grid grid-cols-3 gap-3 sm:max-w-md">
                          {fotoUrls.map((src, idx) => (
                            <div
                              key={`${idx}-${src.slice(0, 24)}`}
                              className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 aspect-[4/3]"
                            >
                              <img
                                src={src}
                                alt={`Pratinjau foto kejadian ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-xs">
                                Foto {idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                aria-label={`Hapus foto ${idx + 1}`}
                                title={`Hapus foto ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition-transform hover:scale-105 hover:bg-red-700"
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
                        <div className="flex items-center gap-1.5 shrink-0">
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
                          className="h-52 w-full rounded-xl object-cover"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" /> Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleCapturePhoto}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-mint-400 px-3.5 py-1.5 text-xs font-bold text-ink-950"
                          >
                            <Camera className="h-3.5 w-3.5" /> Ambil Foto
                          </button>
                        </div>
                      </div>
                    )}
                  </FormSection>

                  <div className="space-y-3 border-t border-slate-200/80 pt-6">
                    <button
                      type="submit"
                      disabled={submitting || quotaReached}
                      className="btn-shine group flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-ink-950 px-6 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-18px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Send className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-0.5" />
                      {submitting
                        ? 'Mengirim Laporan...'
                        : quotaReached
                          ? 'Batas 5 Laporan Hari Ini Tercapai'
                          : 'Kirim Laporan'}
                    </button>

                    <p className="px-2 text-center text-[11px] leading-relaxed text-slate-500">
                      &ldquo;Identitas pelapor dilindungi oleh Satgas Linmas Kecamatan Mandalajati
                      dan hanya digunakan untuk keperluan verifikasi penanganan lapangan&rdquo;
                      (selaras dengan UU Pelindungan Data Pribadi).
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
