import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { Human } from '@vladmandic/human';
import {
  analyzeFrameLighting,
  captureMirroredVideoFrame,
  detectFaceAdaptive,
  evaluateFaceInOval,
  extractAntiSpoofScores,
  getHumanInstance,
  stopMediaStream,
  type LightingAnalysis,
} from '../lib/faceVerification';
import { apiFetch } from '../lib/api';

interface FaceEnrollmentModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (result: { faceSampleCount: number; faceSampleUrl?: string }) => void;
  employeeName: string;
}

const ENROLLMENT_STEPS = [
  {
    step: 1,
    title: 'Posisi Normal',
    guide: 'Hadap lurus ke kamera dengan ekspresi santai dan pencahayaan merata.',
  },
  {
    step: 2,
    title: 'Sedikit Lebih Dekat',
    guide: 'Dekatkan wajah sedikit ke bingkai oval agar detail wajah terekam jelas.',
  },
  {
    step: 3,
    title: 'Variasi Sudut Ringan (Kiri)',
    guide: 'Miringkan wajah sangat ringan ke kiri (±10°) tetap menghadap bingkai.',
  },
  {
    step: 4,
    title: 'Variasi Sudut Ringan (Kanan)',
    guide: 'Miringkan wajah sangat ringan ke kanan (±10°) dengan cahaya cukup.',
  },
  {
    step: 5,
    title: 'Variasi Pencahayaan / Senyum Ringan',
    guide: 'Hadap lurus kembali dengan senyum ringan untuk akurasi terbaik.',
  },
] as const;

export const FaceEnrollmentModal: React.FC<FaceEnrollmentModalProps> = ({
  open,
  onClose,
  onSaved,
  employeeName,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const humanRef = useRef<Human | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const [loadingAi, setLoadingAi] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const [frameStatus, setFrameStatus] = useState<'red' | 'yellow' | 'green'>('red');
  const [guideMessage, setGuideMessage] = useState('Menyiapkan Kamera & AI...');
  const [samples, setSamples] = useState<number[][]>([]);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [latestLiveEmbedding, setLatestLiveEmbedding] = useState<number[] | null>(null);
  const [latestQualityOk, setLatestQualityOk] = useState(false);
  const [lowLightDetected, setLowLightDetected] = useState(false);
  const [lightingInfo, setLightingInfo] = useState<LightingAnalysis | null>(null);
  const [screenFlashOn, setScreenFlashOn] = useState(false);

  const cleanupCamera = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
  }, []);

  const handleClose = useCallback(() => {
    cleanupCamera();
    onClose();
  }, [cleanupCamera, onClose]);

  useEffect(() => {
    if (!open) {
      cleanupCamera();
      return;
    }

    let cancelled = false;
    activeRef.current = true;
    setLoadingAi(true);
    setCameraError('');
    setSaveError('');
    setSamples([]);
    setThumbnails([]);
    setLatestLiveEmbedding(null);
    setLatestQualityOk(false);
    setLowLightDetected(false);
    setScreenFlashOn(false);
    setFrameStatus('red');
    setGuideMessage('Menyiapkan Kamera & AI...');

    const handleVisibilityOrLeave = () => {
      if (document.hidden) {
        cleanupCamera();
      }
    };
    window.addEventListener('pagehide', cleanupCamera);
    document.addEventListener('visibilitychange', handleVisibilityOrLeave);

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Browser tidak mendukung akses kamera depan. Buka aplikasi di Chrome/Safari HTTPS.'
          );
        }

        const [human, stream] = await Promise.all([
          getHumanInstance((status) => {
            if (!cancelled) setGuideMessage(status);
          }),
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          }),
        ]);

        if (cancelled || !activeRef.current) {
          stopMediaStream(stream);
          return;
        }

        humanRef.current = human;
        streamRef.current = stream;

        const video = videoRef.current;
        if (!video) {
          stopMediaStream(stream);
          return;
        }

        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();
        if (cancelled || !activeRef.current) return;

        setLoadingAi(false);
        setGuideMessage('Posisikan wajah di dalam bingkai oval.');

        let lastRun = 0;
        const detectLoop = async (ts: number) => {
          if (!activeRef.current || cancelled) return;
          const v = videoRef.current;
          const h = humanRef.current;
          if (
            v &&
            h &&
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            v.videoHeight > 0 &&
            ts - lastRun >= 240
          ) {
            lastRun = ts;
            try {
              const lighting = analyzeFrameLighting(v);
              const isTooDark = lighting.condition === 'very_dark' || lighting.condition === 'dim';
              setLightingInfo(lighting);
              setLowLightDetected(isTooDark);

              const { result: res } = await detectFaceAdaptive(h, v, lighting);
              if (!activeRef.current || cancelled) return;
              const faces = res.face || [];
              if (faces.length === 0) {
                setFrameStatus('red');
                setLatestQualityOk(false);
                setLatestLiveEmbedding(null);
                setGuideMessage(
                  isTooDark
                    ? 'Cahaya gelap/redup — Auto-Cahaya aktif, atau nyalakan Lampu Layar.'
                    : lighting.condition === 'overexposed'
                      ? 'Terlalu terang/silau — hindari sorot cahaya langsung ke kamera.'
                      : lighting.condition === 'backlit'
                        ? 'Backlight terdeteksi — geser agar wajah tidak membelakangi cahaya.'
                        : 'Wajah tidak terdeteksi. Arahkan wajah ke bingkai oval.'
                );
              } else if (faces.length > 1) {
                setFrameStatus('red');
                setLatestQualityOk(false);
                setLatestLiveEmbedding(null);
                setGuideMessage('Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah Anda sendiri.');
              } else {
                const face = faces[0];
                const oval = evaluateFaceInOval(face, v.videoWidth || 640, v.videoHeight || 480);
                if (!oval.aligned) {
                  setFrameStatus('red');
                  setLatestQualityOk(false);
                  setLatestLiveEmbedding(null);
                  setGuideMessage(oval.reason || 'Posisikan wajah di tengah bingkai oval.');
                } else {
                  const emb = face.embedding ? Array.from(face.embedding) : null;
                  const { liveness, antispoof } = extractAntiSpoofScores(face);
                  if (!emb || emb.length < 64) {
                    setFrameStatus('yellow');
                    setLatestQualityOk(false);
                    setLatestLiveEmbedding(null);
                    setGuideMessage('Memindai detail wajah...');
                  } else if (liveness < 0.35 || antispoof < 0.35) {
                    setFrameStatus('red');
                    setLatestQualityOk(false);
                    setLatestLiveEmbedding(null);
                    setGuideMessage(
                      'Wajah tidak terdeteksi asli, pastikan pencahayaan cukup dan tidak menggunakan foto.'
                    );
                  } else {
                    setFrameStatus('green');
                    setLatestLiveEmbedding(emb);
                    setLatestQualityOk(true);
                    setGuideMessage('Wajah siap! Tekan "Ambil Sampel" di bawah.');
                  }
                }
              }
            } catch {
              // keep loop resilient
            }
          }
          if (activeRef.current && !cancelled) {
            rafRef.current = window.requestAnimationFrame(detectLoop);
          }
        };

        rafRef.current = window.requestAnimationFrame(detectLoop);
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Kamera depan atau model AI gagal dimuat. Periksa izin kamera & koneksi internet.';
          setCameraError(msg);
          setLoadingAi(false);
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      window.removeEventListener('pagehide', cleanupCamera);
      document.removeEventListener('visibilitychange', handleVisibilityOrLeave);
      cleanupCamera();
    };
  }, [open, cleanupCamera]);

  const handleCaptureSample = () => {
    if (!latestQualityOk || !latestLiveEmbedding || !videoRef.current || samples.length >= 5) {
      return;
    }
    setCapturing(true);
    setSaveError('');
    try {
      const snap = captureMirroredVideoFrame(videoRef.current, 640, 0.8);
      setSamples((prev) => [...prev, latestLiveEmbedding]);
      setThumbnails((prev) => [...prev, snap]);
    } finally {
      window.setTimeout(() => setCapturing(false), 180);
    }
  };

  const handleResetSamples = () => {
    setSamples([]);
    setThumbnails([]);
    setSaveError('');
  };

  const handleSubmitEnrollment = async () => {
    if (samples.length < 3 || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      const data = await apiFetch<{
        faceSampleCount?: number;
        user?: { faceSampleUrl?: string };
      }>('/api/attendance/face-register', {
        method: 'POST',
        body: JSON.stringify({
          embeddings: samples,
          fotoUrl: thumbnails[0] || undefined,
        }),
      });
      cleanupCamera();
      onSaved({
        faceSampleCount: data.faceSampleCount || samples.length,
        faceSampleUrl: thumbnails[0] || data.user?.faceSampleUrl,
      });
    } catch (err) {
      setSaveError((err as Error).message || 'Gagal menyimpan data wajah.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const currentStep = ENROLLMENT_STEPS[Math.min(samples.length, ENROLLMENT_STEPS.length - 1)];
  const borderColor =
    frameStatus === 'green'
      ? 'border-emerald-400 shadow-[0_0_28px_rgba(16,185,129,0.55)]'
      : frameStatus === 'yellow'
        ? 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
        : 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.45)]';

  return (
    <div
      className={`fixed inset-0 z-[80] flex items-center justify-center p-3 backdrop-blur-sm transition-colors duration-200 sm:p-4 ${
        screenFlashOn ? 'bg-white/95' : 'bg-slate-950/80'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Wajah Pegawai"
    >
      <div className="flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <ScanFace className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold leading-tight">Daftar Wajah (3–5 Sampel)</h3>
              <p className="truncate text-[11px] text-slate-300">{employeeName}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScreenFlashOn((v) => !v)}
              title="Nyalakan Lampu Layar putih untuk membantu kamera saat gelap"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                screenFlashOn
                  ? 'border-amber-300 bg-amber-300 text-slate-950'
                  : 'border-white/15 bg-white/10 text-amber-200 hover:bg-white/20'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{screenFlashOn ? 'Lampu Aktif' : 'Lampu'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Tutup modal daftar wajah"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {/* Step Progress */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {samples.length < 5
                  ? `Sampel ${samples.length + 1} dari 5 · ${currentStep.title}`
                  : '5 Sampel Lengkap — Siap Disimpan'}
              </span>
              <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                {samples.length}/5
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {samples.length < 5
                ? currentStep.guide
                : 'Semua variasi wajah telah direkam. Klik tombol Simpan Data Wajah.'}
            </p>
            <div className="mt-2 flex gap-1.5">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    idx < samples.length
                      ? 'bg-emerald-500'
                      : idx === samples.length
                        ? 'bg-amber-400'
                        : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Camera Viewport + Oval Guide */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />

            {/* Dark outer overlay (or luminous white screen fill when Lampu Layar ON) with oval cutout */}
            {!cameraError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`h-[76%] w-[52%] rounded-[999px] border-[3px] transition-all duration-200 ${borderColor}`}
                  style={{
                    boxShadow: screenFlashOn
                      ? '0 0 0 9999px rgba(255, 255, 255, 0.88)'
                      : '0 0 0 9999px rgba(2, 6, 23, 0.52)',
                  }}
                />
              </div>
            )}

            {/* Loading overlay */}
            {loadingAi && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/85 px-4 text-center text-white">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                <p className="text-sm font-semibold">Menyiapkan Kamera &amp; AI...</p>
                <p className="text-[11px] text-slate-300">
                  Memuat model deteksi wajah ringan di browser Anda
                </p>
              </div>
            )}

            {/* Error overlay */}
            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 px-5 text-center text-white">
                <AlertTriangle className="h-8 w-8 text-rose-400" />
                <p className="text-sm font-bold">Kamera Tidak Dapat Diakses</p>
                <p className="text-xs text-slate-300">{cameraError}</p>
              </div>
            )}

            {/* Bottom status caption inside viewport */}
            {!loadingAi && !cameraError && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col items-center gap-1.5">
                {lightingInfo && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md ${
                      lightingInfo.condition === 'optimal'
                        ? 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200'
                        : lightingInfo.condition === 'overexposed' ||
                            lightingInfo.condition === 'bright'
                          ? 'border-sky-400/50 bg-sky-950/85 text-sky-100'
                          : 'border-amber-400/60 bg-amber-950/85 text-amber-100'
                    }`}
                  >
                    <Sun className="h-3 w-3 shrink-0" />
                    <span>
                      Cahaya: {lightingInfo.label}
                      {lightingInfo.needsEnhance ? ' · Auto-Cahaya' : ''}
                    </span>
                  </span>
                )}
                {lightingInfo && lightingInfo.hint && !(lowLightDetected && screenFlashOn) && (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-950/90 px-3 py-1 text-[11px] font-semibold text-amber-100 backdrop-blur-md">
                    <Sun className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>{lightingInfo.hint}</span>
                  </div>
                )}
                <div
                  className={`rounded-xl px-3 py-1.5 text-center text-xs font-semibold backdrop-blur-md ${
                    frameStatus === 'green'
                      ? 'bg-emerald-950/85 text-emerald-200 ring-1 ring-emerald-400/50'
                      : frameStatus === 'yellow'
                        ? 'bg-amber-950/85 text-amber-200 ring-1 ring-amber-400/50'
                        : 'bg-rose-950/85 text-rose-200 ring-1 ring-rose-400/50'
                  }`}
                >
                  {guideMessage}
                </div>
              </div>
            )}
          </div>

          {/* Captured Thumbnails Strip */}
          {thumbnails.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {thumbnails.map((thumb, idx) => (
                  <div
                    key={idx}
                    className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-emerald-300 bg-slate-200"
                  >
                    <img
                      src={thumb}
                      alt={`Sampel ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute right-0.5 bottom-0.5 rounded bg-emerald-600 px-1 font-mono text-[9px] font-bold text-white">
                      {idx + 1}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleResetSamples}
                disabled={saving}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Ulangi
              </button>
            </div>
          )}

          {saveError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{saveError}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3">
          {samples.length < 5 ? (
            <button
              type="button"
              disabled={loadingAi || Boolean(cameraError) || !latestQualityOk || capturing || saving}
              onClick={handleCaptureSample}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
              Ambil Sampel {samples.length + 1}
            </button>
          ) : null}

          <button
            type="button"
            disabled={samples.length < 3 || saving}
            onClick={handleSubmitEnrollment}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                {samples.length >= 3 ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                Simpan Wajah ({samples.length}/3 min)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
