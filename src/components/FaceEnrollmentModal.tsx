import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { Human } from '@vladmandic/human';
import { FaceSilhouetteGuide } from './FaceSilhouetteGuide';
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
  const circleRingClass =
    frameStatus === 'green'
      ? 'ring-emerald-400/40'
      : frameStatus === 'yellow'
        ? 'ring-amber-400/40'
        : 'ring-rose-400/30';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-white sm:bg-slate-900/50 sm:p-4 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Daftar Wajah Pegawai"
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[94vh] sm:max-w-md sm:rounded-3xl sm:border sm:border-slate-200/80 sm:shadow-2xl ${
          screenFlashOn ? 'ring-4 ring-amber-200/60' : ''
        }`}
      >
        {/* Minimal Clean Top Bar */}
        <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-slate-500">
              Daftar Wajah ({samples.length}/5) · {employeeName}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScreenFlashOn((v) => !v)}
              title="Nyalakan Lampu Layar putih ekstra terang untuk kondisi gelap"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                screenFlashOn
                  ? 'border-amber-300 bg-amber-100 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{screenFlashOn ? 'Terang' : 'Lampu'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup modal daftar wajah"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col items-center justify-center space-y-4 overflow-y-auto px-5 py-3 sm:px-6">
          <div className="w-full text-center">
            <h3 className="text-[20px] font-extrabold tracking-tight text-slate-900 sm:text-[22px]">
              {samples.length < 5
                ? currentStep.title
                : 'Semua sampel siap disimpan'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {samples.length < 5
                ? currentStep.guide
                : 'Klik tombol Simpan Data Wajah di bawah.'}
            </p>
            <div className="mx-auto mt-3 flex max-w-[240px] gap-1.5">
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

          {/* Circular Camera Viewport + Head & Ears SVG Silhouette */}
          <div
            className={`relative h-[244px] w-[244px] shrink-0 overflow-hidden rounded-full bg-slate-100 ring-8 transition-all duration-200 sm:h-[268px] sm:w-[268px] ${circleRingClass}`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />

            {!cameraError && !loadingAi && <FaceSilhouetteGuide state={frameStatus} />}

            {/* Loading overlay */}
            {loadingAi && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/80 px-5 text-center text-white">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                <p className="text-xs font-semibold">Menyiapkan Kamera &amp; AI...</p>
              </div>
            )}

            {/* Error overlay */}
            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 px-5 text-center text-white">
                <AlertTriangle className="h-8 w-8 text-rose-400" />
                <p className="text-xs font-bold">Kamera Tidak Dapat Diakses</p>
                <p className="text-[10.5px] leading-snug text-slate-300">{cameraError}</p>
              </div>
            )}
          </div>

          {/* Dark Rounded Instruction Banner */}
          {!loadingAi && !cameraError && (
            <div className="w-full max-w-[330px] space-y-1.5">
              <div className="flex items-center gap-3 rounded-2xl bg-[#1f2023] px-4 py-3 text-white shadow-lg">
                {frameStatus === 'green' ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                ) : frameStatus === 'yellow' ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-400" />
                ) : (
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
                )}
                <p className="text-[12.5px] font-medium leading-snug text-white">
                  {guideMessage}
                </p>
              </div>

              {lightingInfo && lightingInfo.hint && !(lowLightDetected && screenFlashOn) && (
                <p className="flex items-center justify-center gap-1.5 pt-0.5 text-center text-[11px] font-medium text-amber-700">
                  <Sun className="h-3.5 w-3.5 shrink-0" />
                  <span>{lightingInfo.hint}</span>
                </p>
              )}
            </div>
          )}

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
