import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSearch,
  Lock,
  MapPin,
  Maximize2,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo } from '../lib/api';
import { Report, TAHAPAN_TRANSPARANSI } from '../types';
import { PageHero } from '../components/ui/PageHero';
import { ModalPortal } from '../components/ModalPortal';
import QrScannerModal from '../components/QrScannerModal';

export function TrackStatusPage() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const { subscribeWsEvent, wsRef } = useAuth();

  const [query, setQuery] = useState(ticketId || '');
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedTicket, setCopiedTicket] = useState(false);

  // QR image reader modal (without requesting live camera permission)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMsg, setScannerMsg] = useState('');

  // Photo evidence lightbox
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; caption: string } | null>(null);

  // KTA QR verification state (when opened from /cek-status#kta=...&tte=...)
  const [ktaVerification, setKtaVerification] = useState<{
    loading: boolean;
    valid: boolean;
    nomorKta: string;
    tteCode?: string;
    error?: string;
    data?: {
      nomorKta: string;
      namaLengkap: string;
      jabatan: string;
      unitTugas: string;
      kelurahan?: string;
      status: string;
      tanggalTerbit: string;
      berlakuHingga: string;
      tte?: {
        enabled?: boolean;
        signatureCode?: string;
        signerName?: string;
        signerTitle?: string;
      };
    };
  } | null>(null);

  const fetchTicket = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/track/${encodeURIComponent(clean)}`
      );
      setReport(res.report);
    } catch (err) {
      setReport(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ticketId) {
      setQuery(ticketId);
      setKtaVerification(null);
      fetchTicket(ticketId);
    } else {
      setReport(null);
    }
  }, [ticketId]);

  useEffect(() => {
    const checkKtaHash = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (!hash) return;
      const params = new URLSearchParams(hash);
      const nomorKta = (params.get('kta') || '').trim();
      const tteCode = (params.get('tte') || '').trim();
      if (!nomorKta) return;

      setKtaVerification({ loading: true, valid: false, nomorKta, tteCode });
      apiFetch<{
        valid: boolean;
        kta?: {
          nomorKta: string;
          namaLengkap: string;
          jabatan: string;
          unitTugas: string;
          kelurahan?: string;
          status: string;
          tanggalTerbit: string;
          berlakuHingga: string;
          tte?: {
            enabled?: boolean;
            signatureCode?: string;
            signerName?: string;
            signerTitle?: string;
          };
        };
        error?: string;
      }>(
        `/api/kta/verify?nomor=${encodeURIComponent(nomorKta)}${
          tteCode ? `&tte=${encodeURIComponent(tteCode)}` : ''
        }`
      )
        .then((res) => {
          setKtaVerification({
            loading: false,
            valid: Boolean(res.valid && res.kta),
            nomorKta,
            tteCode,
            data: res.kta,
            error: res.valid ? undefined : res.error || 'Data KTA tidak cocok atau tidak aktif.',
          });
        })
        .catch((err) => {
          setKtaVerification({
            loading: false,
            valid: false,
            nomorKta,
            tteCode,
            error: (err as Error)?.message || 'KTA tidak ditemukan dalam basis data resmi.',
          });
        });
    };

    checkKtaHash();
    window.addEventListener('hashchange', checkKtaHash);
    return () => window.removeEventListener('hashchange', checkKtaHash);
  }, []);

  useEffect(() => {
    const ticket = report?.ticketNumber || null;
    const sendTrackSub = () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'track:subscribe', ticketNumber: ticket }));
      }
    };
    sendTrackSub();
    return () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'track:subscribe', ticketNumber: null }));
      }
    };
  }, [report?.ticketNumber, wsRef]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'ws:open' && report?.ticketNumber) {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({ type: 'track:subscribe', ticketNumber: report.ticketNumber })
          );
        }
        return;
      }
      if (evt.type === 'report:updated') {
        const updated = evt.payload as Report & { publicSummaryOnly?: boolean };
        if (updated?.publicSummaryOnly) {
          if (report?.ticketNumber && report.ticketNumber === updated.ticketNumber) {
            apiFetch<{ report: Report }>(
              `/api/reports/track/${encodeURIComponent(report.ticketNumber)}`
            )
              .then((res) => setReport(res.report))
              .catch(() => null);
          }
          return;
        }
        setReport((curr) => (curr && curr.ticketNumber === updated.ticketNumber ? updated : curr));
      }
    });
  }, [subscribeWsEvent, report?.ticketNumber, wsRef]);

  const startQrScan = () => {
    setScannerOpen(true);
    setScannerMsg(
      'Unggah gambar resi/QR Code yang Anda miliki, atau pindai QR Code pada resi menggunakan kamera HP bawaan untuk langsung membuka halaman status.'
    );
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const WinWithBarcode = window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => {
        detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
      };
    };
    if (!WinWithBarcode.BarcodeDetector) {
      setScannerMsg(
        'Browser ini tidak mendukung pembacaan gambar QR otomatis. Silakan ketik nomor tiket secara manual atau pindai langsung dengan kamera HP Anda.'
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const detector = new WinWithBarcode.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await detector.detect(bitmap);
      bitmap.close();
      if (codes.length > 0 && codes[0].rawValue) {
        const raw = codes[0].rawValue.trim();
        const match = raw.match(/SMJ-\d{4}-\d+/i);
        if (match) {
          setScannerOpen(false);
          navigate(`/cek-status/${encodeURIComponent(match[0].toUpperCase())}`);
          return;
        }
        try {
          const parsedUrl = new URL(raw);
          if (parsedUrl.hash.startsWith('#kta=')) {
            setScannerMsg('QR Code ini adalah kartu KTA anggota, bukan resi laporan.');
            return;
          }
          const pathMatch = parsedUrl.pathname.match(/\/cek-status\/([^/?#]+)/i);
          if (pathMatch?.[1]) {
            setScannerOpen(false);
            navigate(`/cek-status/${encodeURIComponent(decodeURIComponent(pathMatch[1]))}`);
            return;
          }
        } catch {
          // bukan URL lengkap, lanjut ke fallback teks biasa
        }
        setScannerOpen(false);
        navigate(`/cek-status/${encodeURIComponent(raw)}`);
        return;
      }
      setScannerMsg('QR Code tidak terbaca pada gambar tersebut. Pastikan gambar resi jelas.');
    } catch {
      setScannerMsg('Gagal membaca gambar QR. Silakan masukkan nomor tiket secara manual.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim().toUpperCase();
    if (!clean) return;
    navigate(`/cek-status/${encodeURIComponent(clean)}`);
  };

  const handleCopyTicket = (ticket: string) => {
    navigator.clipboard?.writeText(ticket).catch(() => null);
    setCopiedTicket(true);
    window.setTimeout(() => setCopiedTicket(false), 1800);
  };

  const currentStepIndex = report ? TAHAPAN_TRANSPARANSI.indexOf(report.tahap) : -1;
  const progressPercent =
    currentStepIndex >= 0
      ? Math.round((currentStepIndex / (TAHAPAN_TRANSPARANSI.length - 1)) * 100)
      : 0;

  return (
    <div className="bg-[#f3f6f3]">
      <PageHero
        eyebrow="Pelacakan Progres Laporan"
        title={
          <>
            Cek status laporan Anda,{' '}
            <span className="text-gradient-mint">real-time.</span>
          </>
        }
        description="Masukkan nomor resi/tiket pelaporan atau pindai QR Code yang tertera pada resi resmi Anda."
        icon={Search}
        meta={
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-slate-200">
              <QrCode className="h-3.5 w-3.5 text-mint-400" />
              Resi Digital + QR Code
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-slate-200">
              <Zap className="h-3.5 w-3.5 text-mint-400" />
              Sinkronisasi langsung petugas
            </span>
          </div>
        }
        size="compact"
      />

      <div className="relative z-10 container-shell -mt-7 max-w-4xl space-y-6 pb-14">
        {/* Elevated Gradient Search Bar */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-emerald-200/80 bg-white/95 p-4 shadow-[0_30px_70px_-40px_rgba(4,35,27,0.5)] backdrop-blur-xl sm:p-5"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-emerald-700" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Nomor tiket laporan"
                placeholder="Nomor tiket (SMJ-2026-0001)"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pr-10 pl-11 font-mono text-sm font-semibold text-ink-950 uppercase transition-all focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/15 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setError('');
                    if (ticketId) navigate('/cek-status');
                  }}
                  aria-label="Bersihkan pencarian"
                  className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="btn-shine inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-ink-950 via-emerald-950 to-ink-900 px-6 py-3.5 text-sm font-bold whitespace-nowrap text-white shadow-[0_14px_30px_-14px_rgba(4,35,27,0.8)] transition-all hover:-translate-y-0.5"
            >
              <Search className="h-4 w-4 text-mint-300" />
              Lacak Status
            </button>
            <button
              type="button"
              onClick={startQrScan}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white px-4 py-3.5 text-sm font-semibold whitespace-nowrap text-emerald-950 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
            >
              <QrCode className="h-4 w-4 text-emerald-700" />
              Pindai QR
            </button>
          </div>
        </form>

        {/* KTA QR Verification Card */}
        {ktaVerification && (
          <div
            className={`rounded-3xl border p-5 shadow-xs sm:p-6 ${
              ktaVerification.loading
                ? 'border-slate-200 bg-white'
                : ktaVerification.valid
                  ? 'border-emerald-300 bg-gradient-to-br from-emerald-50/90 via-white to-mint-100/40'
                  : 'border-red-200 bg-red-50'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    ktaVerification.loading
                      ? 'bg-slate-100 text-slate-600'
                      : ktaVerification.valid
                        ? 'bg-emerald-700 text-white'
                        : 'bg-red-100 text-red-700'
                  }`}
                >
                  {ktaVerification.valid ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <p className="font-mono text-[10px] font-bold tracking-wider uppercase text-slate-500">
                    Verifikasi QR Kartu Tanda Anggota (KTA)
                  </p>
                  <h2 className="font-display mt-0.5 text-base font-bold text-ink-950">
                    {ktaVerification.loading
                      ? 'Memverifikasi keaslian KTA...'
                      : ktaVerification.valid
                        ? 'KTA Resmi Terverifikasi'
                        : 'KTA Tidak Ditemukan / Tidak Valid'}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-slate-600">
                    No. KTA: {ktaVerification.nomorKta}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setKtaVerification(null);
                  if (window.location.hash.includes('kta=')) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  }
                }}
                aria-label="Tutup hasil verifikasi KTA"
                className="cursor-pointer rounded-full p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!ktaVerification.loading && ktaVerification.valid && ktaVerification.data && (
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <div className="rounded-xl border border-emerald-200/80 bg-white/90 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Nama Anggota</p>
                  <p className="mt-0.5 font-bold text-slate-900">{ktaVerification.data.namaLengkap}</p>
                </div>
                <div className="rounded-xl border border-emerald-200/80 bg-white/90 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Jabatan / Unit</p>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {ktaVerification.data.jabatan} · {ktaVerification.data.unitTugas}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200/80 bg-white/90 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Status &amp; Masa Berlaku</p>
                  <p className="mt-0.5 font-semibold text-emerald-800">
                    {ktaVerification.data.status} · s.d. {formatDateIndo(ktaVerification.data.berlakuHingga)}
                  </p>
                </div>
                {ktaVerification.data.tte?.signatureCode && (
                  <div className="rounded-xl border border-emerald-200/80 bg-white/90 p-3 sm:col-span-2 lg:col-span-3">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Tanda Tangan Elektronik (TTE)</p>
                    <p className="mt-0.5 text-slate-700">
                      <strong className="font-mono">{ktaVerification.data.tte.signatureCode}</strong>
                      {ktaVerification.data.tte.signerName
                        ? ` · Ditandatangani oleh ${ktaVerification.data.tte.signerName} (${ktaVerification.data.tte.signerTitle || 'Pejabat Berwenang'})`
                        : ''}
                    </p>
                  </div>
                )}
              </div>
            )}

            {!ktaVerification.loading && !ktaVerification.valid && (
              <p className="mt-3 text-xs font-medium text-red-800">
                {ktaVerification.error || 'Nomor KTA atau kode TTE tidak terdaftar pada sistem resmi LAPOR SiMandja.'}
              </p>
            )}
          </div>
        )}

        {/* Empty Idle Guide State */}
        {!report && !loading && !error && !ktaVerification && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Nomor Resi Resmi',
                desc: 'Setiap laporan warga otomatis menerbitkan tiket unik berformat SMJ-TAHUN-NOMOR.',
                icon: FileSearch,
              },
              {
                step: '02',
                title: 'Pembacaan QR Resi',
                desc: 'Unggah tangkapan layar atau foto QR Code resi untuk membuka status secara instan.',
                icon: QrCode,
              },
              {
                step: '03',
                title: 'Transparansi Real-Time',
                desc: 'Pantau pergerakan petugas dari verifikasi, menuju lokasi, penanganan, hingga tuntas.',
                icon: Zap,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.step}
                  className="group relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-emerald-300"
                >
                  <div className="h-1 w-14 rounded-full bg-gradient-to-r from-emerald-600 to-mint-400" />
                  <div className="mt-4 flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-mint-100/60 text-emerald-800 ring-1 ring-emerald-200/70">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-extrabold text-slate-300">
                      {card.step}
                    </span>
                  </div>
                  <h2 className="font-display mt-3.5 text-sm font-bold text-ink-950">
                    {card.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{card.desc}</p>
                </div>
              );
            })}
          </div>
        )}

        {loading && (
          <div className="h-72 animate-pulse rounded-3xl border border-slate-200 bg-white" />
        )}

        {error && (
          <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-medium text-red-800">
            <ShieldAlert className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {report && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_32px_90px_-50px_rgba(4,35,27,0.42)]"
          >
            {/* Dark Gradient Summary Header */}
            <div className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-br from-[#062119] via-ink-950 to-[#030907] px-6 pt-6 pb-5 text-white sm:px-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-8 h-64 w-64 rounded-full bg-emerald-500/25 blur-[85px]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 left-12 h-48 w-48 rounded-full bg-mint-400/15 blur-[80px]"
              />
              <div className="bg-grid-mint pointer-events-none absolute inset-0 opacity-20" />

              <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => handleCopyTicket(report.ticketNumber)}
                      title="Salin nomor resi"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-mint-400/35 bg-mint-400/15 px-3 py-1 font-mono font-bold text-mint-300 transition-colors hover:bg-mint-400/25"
                    >
                      <span>{report.ticketNumber}</span>
                      {copiedTicket ? (
                        <Check className="h-3 w-3 text-lime-glow" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-80" />
                      )}
                    </button>
                    {copiedTicket && (
                      <span className="font-mono text-[10px] font-semibold text-lime-glow">
                        Tersalin
                      </span>
                    )}
                    <span className="text-slate-300">Kel. {report.kelurahan}</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-semibold text-amber-300">
                      Urgensi {report.urgensi}
                    </span>
                  </div>

                  <h2 className="font-display mt-3 text-xl leading-tight font-bold break-words [overflow-wrap:anywhere] text-balance sm:text-2xl">
                    {report.judul}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-300">
                    Pelapor: <strong className="text-white">{report.namaPelapor}</strong> · Dikirim{' '}
                    <span className="font-mono">{formatDateIndo(report.createdAt, true)}</span>
                  </p>
                </div>

                <div className="shrink-0 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-left backdrop-blur-md sm:text-right">
                  <p className="font-mono text-[10px] tracking-wider text-slate-400 uppercase">
                    Tahapan Saat Ini
                  </p>
                  <p className="font-display mt-0.5 flex items-center gap-2 text-sm font-extrabold text-mint-300 sm:justify-end">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
                    </span>
                    {report.tahap}
                  </p>
                  {report.officerStage && (
                    <p className="mt-1 font-mono text-[10px] text-lime-glow">
                      Aksi Petugas: {report.officerStage}
                    </p>
                  )}
                  {report.assignedNames && report.assignedNames.length > 0 && (
                    <p className="mt-0.5 text-[10px] text-slate-300">
                      Petugas: {report.assignedNames.join(', ')}
                    </p>
                  )}
                </div>
              </div>

              {/* Overall Completion Gradient Bar */}
              <div className="relative mt-6 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono tracking-wider text-slate-300 uppercase">
                    Progres Penyelesaian
                  </span>
                  <span className="font-mono font-extrabold text-mint-300 tabular-nums">
                    {progressPercent}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(progressPercent, 8)}%` }}
                    transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-mint-400 to-lime-glow"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-8 p-6 sm:p-8">
              {/* 5-Step Gradient Stepper */}
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                    5 Tahapan Transparansi Publik
                  </h3>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 tabular-nums">
                    Langkah {Math.max(currentStepIndex + 1, 1)} / {TAHAPAN_TRANSPARANSI.length}
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute top-4 right-4 left-4 hidden h-1 rounded-full bg-slate-200 sm:block">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-700 via-mint-400 to-lime-glow"
                    />
                  </div>

                  <div className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                    {TAHAPAN_TRANSPARANSI.map((step, idx) => {
                      const reached = idx <= currentStepIndex;
                      const isCurrent = idx === currentStepIndex;
                      return (
                        <div
                          key={step}
                          className={`relative rounded-2xl border p-3.5 transition-all ${
                            isCurrent
                              ? 'border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-mint-100/40 shadow-sm'
                              : reached
                                ? 'border-emerald-200/80 bg-slate-50/80'
                                : 'border-slate-200 bg-white opacity-60'
                          }`}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                                isCurrent
                                  ? 'bg-gradient-to-br from-emerald-700 to-emerald-900 text-white shadow-xs'
                                  : reached
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {reached ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                              0{idx + 1}
                            </span>
                          </div>
                          <p
                            className={`text-xs leading-snug font-bold ${
                              reached ? 'text-ink-950' : 'text-slate-500'
                            }`}
                          >
                            {step}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Structured Details + Evidence Photo Lightbox */}
              <div className="grid grid-cols-1 gap-6 border-t border-slate-200/80 pt-6 md:grid-cols-12">
                <div className="min-w-0 space-y-4 md:col-span-7">
                  <h3 className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                    Rincian Laporan &amp; Lokasi
                  </h3>
                  <p className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere] text-slate-800">
                    {report.isiLaporan}
                  </p>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-3">
                      <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Lokasi Kejadian
                      </p>
                      <p className="mt-1 flex min-w-0 items-start gap-1.5 text-xs font-semibold text-slate-800">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{report.lokasi}</span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                      <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Waktu Kejadian
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        <span>
                          {report.tanggalKejadian}
                          {report.jamKejadian ? ` · ${report.jamKejadian} WIB` : ''}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-white p-3">
                      <p className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Kategori Gangguan
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-800">
                        {report.jenisLaporan}
                        {report.jenisLainnya ? ` — ${report.jenisLainnya}` : ''}
                      </p>
                    </div>
                    {typeof report.latitude === 'number' && typeof report.longitude === 'number' && (
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3">
                        <p className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase">
                          Koordinat GPS Terkunci
                        </p>
                        <a
                          href={`https://maps.google.com/?q=${report.latitude},${report.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-800 hover:underline"
                        >
                          <span>
                            {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const reportPhotos =
                    Array.isArray(report.fotoUrls) && report.fotoUrls.length > 0
                      ? report.fotoUrls.slice(0, 3)
                      : report.fotoUrl
                        ? [report.fotoUrl]
                        : [];
                  if (reportPhotos.length === 0) return null;
                  return (
                    <div className="md:col-span-5">
                      <p className="mb-2 font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                        Foto Bukti Awal ({reportPhotos.length} Foto)
                      </p>
                      {reportPhotos.length === 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              src: reportPhotos[0],
                              caption: `Foto bukti laporan ${report.ticketNumber}`,
                            })
                          }
                          className="group relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
                        >
                          <img
                            src={reportPhotos[0]}
                            alt="Dokumentasi laporan"
                            referrerPolicy="no-referrer"
                            className="h-56 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-ink-950/80 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                            <Maximize2 className="h-3 w-3 text-mint-300" />
                            Perbesar Foto
                          </span>
                        </button>
                      ) : (
                        <div className="grid grid-cols-2 gap-2.5">
                          {reportPhotos.map((src, idx) => (
                            <button
                              key={`${idx}-${src.slice(0, 24)}`}
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  src,
                                  caption: `Foto bukti ${idx + 1}/${reportPhotos.length} · ${report.ticketNumber}`,
                                })
                              }
                              className={`group relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 ${
                                idx === 0 && reportPhotos.length === 3 ? 'col-span-2' : ''
                              }`}
                            >
                              <img
                                src={src}
                                alt={`Dokumentasi laporan ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className={`${
                                  idx === 0 && reportPhotos.length === 3 ? 'h-44' : 'h-32'
                                } w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]`}
                              />
                              <span className="absolute bottom-2 left-2 rounded-md bg-ink-950/75 px-2 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur-xs">
                                Foto {idx + 1}
                              </span>
                              <span className="absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink-950/80 text-mint-300 backdrop-blur-xs">
                                <Maximize2 className="h-3.5 w-3.5" />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Connected Vertical Gradient Progress Timeline */}
              <div className="space-y-4 border-t border-slate-200/80 pt-6">
                <h3 className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                  Linimasa Penanganan Lapangan
                </h3>

                {Array.isArray(report.assignedNames) && report.assignedNames.length > 0 && (
                  <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3 text-xs text-emerald-950">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                      Status Disposisi Petugas
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      Didisposisikan ke: <strong>{report.assignedNames.join(', ')}</strong>
                      {report.assignedBy ? (
                        <> · Oleh: <strong>{report.assignedBy}</strong></>
                      ) : null}
                    </p>
                  </div>
                )}

                <div className="relative space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-[9px] before:w-0.5 before:rounded-full before:bg-gradient-to-b before:from-emerald-600 before:via-mint-400 before:to-slate-200">
                  {report.progressHistory.map((item, idx) => (
                    <div key={item.id} className="relative">
                      <span
                        className={`absolute top-4 -left-6 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white shadow-xs ${
                          idx === report.progressHistory.length - 1
                            ? 'bg-gradient-to-br from-emerald-600 to-mint-400 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                      </span>

                      <div className="space-y-2 rounded-2xl border border-slate-200/90 bg-slate-50/75 p-4 transition-colors hover:border-emerald-200">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-100 to-mint-100 px-3 py-0.5 font-bold text-emerald-950">
                            {item.tahap}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {formatDateIndo(item.timestamp, true)}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-slate-800">{item.catatan}</p>
                        <p className="text-[11px] font-medium text-slate-500">
                          Diubah oleh: <strong className="text-slate-700">{item.updatedBy}</strong>{' '}
                          <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                            {item.updatedByRole === 'cs'
                              ? 'CS Layanan Pengaduan'
                              : item.updatedByRole === 'admin_kelurahan'
                                ? 'Admin Kelurahan'
                                : item.updatedByRole === 'super_admin'
                                  ? 'Admin Kecamatan'
                                  : item.updatedByRole === 'anggota'
                                    ? 'Petugas Lapangan'
                                    : 'Petugas'}
                          </span>
                        </p>
                        {item.fotoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                src: item.fotoUrl!,
                                caption: `Dokumentasi ${item.tahap} — ${item.updatedBy}`,
                              })
                            }
                            className="group relative mt-2 inline-block cursor-pointer overflow-hidden rounded-xl border border-slate-200"
                          >
                            <img
                              src={item.fotoUrl}
                              alt="Foto dokumentasi progres"
                              referrerPolicy="no-referrer"
                              className="max-h-48 object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reviews & Case Closure */}
              {((report.reviews && report.reviews.length > 0) || report.kasusDitutup) && (
                <div className="space-y-4 border-t border-slate-200/80 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                      Ulasan Pelapor &amp; Tanggapan Super Admin
                    </h3>
                    {report.kasusDitutup && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-ink-950 to-emerald-950 px-3 py-1 text-[10px] font-bold text-white">
                        <Lock className="h-3.5 w-3.5 text-mint-300" />
                        Kasus Ditutup Resmi
                      </span>
                    )}
                  </div>

                  {report.reviews && report.reviews.length > 0 && (
                    <div className="space-y-2.5">
                      {report.reviews.map((rev) => {
                        const isAdminRev = rev.authorRole === 'super_admin';
                        return (
                          <div
                            key={rev.id}
                            className={`space-y-1.5 rounded-2xl border p-4 text-xs ${
                              isAdminRev
                                ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-mint-100/20'
                                : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-ink-950">
                                {rev.authorName} ({isAdminRev ? 'Super Admin' : 'Pelapor'})
                              </span>
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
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
                                <span className="ml-1 font-mono text-[10px] font-bold text-slate-700">
                                  {rev.rating}/5
                                </span>
                              </div>
                            )}
                            <p className="text-sm text-slate-800">{rev.komentar}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {report.kasusDitutup && (
                    <div className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#062119] via-ink-950 to-[#0a2d22] p-4 text-xs text-slate-100">
                      <Lock className="h-4 w-4 shrink-0 text-mint-400" />
                      <span>
                        Kasus ditutup resmi oleh{' '}
                        <strong className="text-white">
                          {report.kasusDitutupOleh || 'Super Admin'}
                        </strong>
                        {report.kasusDitutupAt
                          ? ` pada ${formatDateIndo(report.kasusDitutupAt, true)}`
                          : ''}
                        .
                      </span>
                    </div>
                  )}
                </div>
              )}

              <p className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Halaman ini menampilkan data resmi yang tercatat di sistem LAPOR SiMandja.
              </p>
            </div>
          </motion.div>
        )}
      </div>

      {/* Cross-browser live camera & photo QR scanner modal */}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Pindai QR Resi Laporan"
        onScan={(rawValue) => {
          const raw = String(rawValue || '').trim();
          const match = raw.match(/SMJ-\d{4}-\d+/i);
          if (match) {
            navigate(`/cek-status/${encodeURIComponent(match[0].toUpperCase())}`);
            return;
          }
          try {
            const parsedUrl = new URL(raw);
            if (parsedUrl.hash.startsWith('#kta=')) {
              setError('QR Code ini adalah kartu KTA anggota, bukan resi laporan.');
              return;
            }
            const pathMatch = parsedUrl.pathname.match(/\/cek-status\/([^/?#]+)/i);
            if (pathMatch?.[1]) {
              navigate(`/cek-status/${encodeURIComponent(decodeURIComponent(pathMatch[1]))}`);
              return;
            }
          } catch {
            // bukan URL lengkap, lanjut ke teks biasa
          }
          navigate(`/cek-status/${encodeURIComponent(raw)}`);
        }}
      />

      {/* Photo Lightbox Modal */}
      {previewPhoto && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/85 p-3 backdrop-blur-sm sm:p-4"
            onClick={() => setPreviewPhoto(null)}
          >
            <div
              className="relative max-h-[90dvh] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border border-white/15 bg-ink-950 p-2 shadow-2xl sm:max-w-3xl sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                aria-label="Tutup pratinjau foto"
                className="absolute top-4 right-4 z-10 cursor-pointer rounded-full bg-ink-950/80 p-2 text-white hover:bg-ink-800"
              >
                <X className="h-4 w-4" />
              </button>
              <img
                src={previewPhoto.src}
                alt={previewPhoto.caption}
                referrerPolicy="no-referrer"
                className="max-h-[76dvh] w-auto max-w-full rounded-xl object-contain sm:rounded-2xl"
              />
              <p className="px-3 py-2 text-center text-xs font-medium text-slate-300">
                {previewPhoto.caption}
              </p>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
