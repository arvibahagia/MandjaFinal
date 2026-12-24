import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ScanFace, ShieldAlert, Sun, X } from 'lucide-react';
import type { Human } from '@vladmandic/human';
import type { FaceVerificationSettings } from '../types';
import { apiFetch } from '../lib/api';
import {
  analyzeFaceCropTexture,
  analyzeFrameLighting,
  averageAndNormalizeEmbeddings,
  captureMirroredVideoFrame,
  computeBestSimilarity,
  computeEyeAspectRatio,
  DEFAULT_FACE_SETTINGS,
  detectFaceAdaptive,
  evaluateFaceInOval,
  extractAntiSpoofScores,
  extractHeadPoseAngles,
  getHumanInstance,
  stopMediaStream,
  type LightingAnalysis,
} from '../lib/faceVerification';

export interface FaceVerificationResultPayload {
  foto_bukti: string;
  skor_kemiripan: number;
  skor_liveness: number;
  skor_antispoof: number;
  liveEmbedding: number[];
  faceChallengeToken: string;
}

interface FaceAttendanceModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: (result: FaceVerificationResultPayload) => void | Promise<void>;
  storedEmbeddings: number[][];
  settings: FaceVerificationSettings;
  employeeName: string;
  mode?: 'clock_in' | 'clock_out';
}

export const FaceAttendanceModal: React.FC<FaceAttendanceModalProps> = ({
  open,
  onClose,
  onVerified,
  storedEmbeddings,
  settings,
  employeeName,
  mode = 'clock_in',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const humanRef = useRef<Human | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const capturedOnceRef = useRef(false);
  const stableGreenCountRef = useRef(0);
  const embeddingBufferRef = useRef<number[][]>([]);
  const blinkDetectedRef = useRef(false);
  const lastPoseRef = useRef<{ yaw: number; pitch: number } | null>(null);
  const poseDeltaRef = useRef(0);
  const challengeTokenRef = useRef('');
  const challengeExpiresAtRef = useRef(0);
  const refreshingChallengeRef = useRef(false);
  const onVerifiedRef = useRef(onVerified);
  const storedEmbeddingsRef = useRef(storedEmbeddings);
  const settingsRef = useRef(settings);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);
  useEffect(() => {
    storedEmbeddingsRef.current = storedEmbeddings;
  }, [storedEmbeddings]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [loadingAi, setLoadingAi] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const [ovalState, setOvalState] = useState<'red' | 'yellow' | 'green'>('red');
  const [statusText, setStatusText] = useState('Menyiapkan Kamera & AI...');
  const [spoofWarning, setSpoofWarning] = useState('');
  const [lowLightDetected, setLowLightDetected] = useState(false);
  const [lightingInfo, setLightingInfo] = useState<LightingAnalysis | null>(null);
  const [screenFlashOn, setScreenFlashOn] = useState(false);
  const screenFlashManualOffRef = useRef(false);
  const veryDarkStreakRef = useRef(0);
  const [challengeSecondsLeft, setChallengeSecondsLeft] = useState<number | null>(null);
  const [liveScores, setLiveScores] = useState<{
    similarity: number;
    liveness: number;
    antispoof: number;
    frames: number;
  } | null>(null);
  const [autoCaptured, setAutoCaptured] = useState(false);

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
    capturedOnceRef.current = false;
    stableGreenCountRef.current = 0;
    embeddingBufferRef.current = [];
    blinkDetectedRef.current = false;
    lastPoseRef.current = null;
    poseDeltaRef.current = 0;
    challengeTokenRef.current = '';
    challengeExpiresAtRef.current = 0;
    refreshingChallengeRef.current = false;

    setLoadingAi(true);
    setCameraError('');
    setSpoofWarning('');
    setLowLightDetected(false);
    setScreenFlashOn(false);
    setChallengeSecondsLeft(null);
    setLiveScores(null);
    setAutoCaptured(false);
    setOvalState('red');
    setStatusText('Menyiapkan Kamera & AI...');

    const requestFreshChallenge = async (): Promise<string> => {
      const challengeRes = await apiFetch<{
        challengeToken: string;
        expiresAt: number;
      }>('/api/attendance/face-challenge', {
        method: 'POST',
        body: JSON.stringify({ purpose: mode }),
      });
      if (!cancelled) {
        challengeTokenRef.current = challengeRes.challengeToken;
        challengeExpiresAtRef.current = challengeRes.expiresAt;
        setChallengeSecondsLeft(
          Math.max(1, Math.ceil((challengeRes.expiresAt - Date.now()) / 1000))
        );
      }
      return challengeRes.challengeToken;
    };

    const challengeTicker = window.setInterval(() => {
      if (cancelled || !activeRef.current || capturedOnceRef.current) return;
      if (challengeExpiresAtRef.current > 0) {
        const left = Math.max(0, Math.ceil((challengeExpiresAtRef.current - Date.now()) / 1000));
        setChallengeSecondsLeft(left);
        if (left <= 8 && !refreshingChallengeRef.current) {
          refreshingChallengeRef.current = true;
          requestFreshChallenge()
            .catch(() => null)
            .finally(() => {
              refreshingChallengeRef.current = false;
            });
        }
      }
    }, 1000);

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
            'Browser tidak mendukung kamera depan. Gunakan Chrome/Safari pada koneksi HTTPS.'
          );
        }
        if (
          !Array.isArray(storedEmbeddingsRef.current) ||
          storedEmbeddingsRef.current.length === 0
        ) {
          throw new Error('Data wajah belum terdaftar. Silakan lakukan Daftar Wajah terlebih dahulu.');
        }

        const [human, stream] = await Promise.all([
          getHumanInstance((msg) => {
            if (!cancelled) setStatusText(msg);
          }),
          navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
            },
            audio: false,
          }),
          requestFreshChallenge(),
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
        setStatusText('Posisikan wajah di tengah bingkai oval');

        let lastTick = 0;
        const scanLoop = async (ts: number) => {
          if (!activeRef.current || cancelled || capturedOnceRef.current) return;
          const v = videoRef.current;
          const h = humanRef.current;

          if (
            v &&
            h &&
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            v.videoHeight > 0 &&
            ts - lastTick >= 220
          ) {
            lastTick = ts;
            try {
              const lighting = analyzeFrameLighting(v);
              const isTooDark = lighting.condition === 'very_dark' || lighting.condition === 'dim';
              setLightingInfo(lighting);
              setLowLightDetected(isTooDark);

              if (lighting.condition === 'very_dark') {
                veryDarkStreakRef.current += 1;
                if (veryDarkStreakRef.current >= 2 && !screenFlashManualOffRef.current) {
                  setScreenFlashOn(true);
                }
              } else {
                veryDarkStreakRef.current = 0;
              }

              const { result } = await detectFaceAdaptive(h, v, lighting);
              if (!activeRef.current || cancelled || capturedOnceRef.current) return;

              const faces = result.face || [];
              if (faces.length === 0) {
                stableGreenCountRef.current = 0;
                embeddingBufferRef.current = [];
                setOvalState('red');
                setSpoofWarning('');
                setLiveScores(null);
                setStatusText(
                  isTooDark
                    ? 'Cahaya gelap/redup — Auto-Cahaya aktif, atau nyalakan Lampu Layar'
                    : lighting.condition === 'overexposed'
                      ? 'Terlalu terang/silau — hindari sorot cahaya langsung ke kamera'
                      : lighting.condition === 'backlit'
                        ? 'Backlight terdeteksi — geser agar wajah tidak membelakangi cahaya'
                        : 'Wajah tidak terdeteksi — posisikan wajah di dalam oval'
                );
              } else if (faces.length > 1) {
                stableGreenCountRef.current = 0;
                embeddingBufferRef.current = [];
                setOvalState('red');
                setSpoofWarning('');
                setLiveScores(null);
                setStatusText('Terdeteksi lebih dari 1 wajah — pastikan hanya Anda di kamera');
              } else {
                const face = faces[0];
                const ovalCheck = evaluateFaceInOval(
                  face,
                  v.videoWidth || 640,
                  v.videoHeight || 480
                );

                if (!ovalCheck.aligned) {
                  stableGreenCountRef.current = 0;
                  embeddingBufferRef.current = [];
                  setOvalState('red');
                  setSpoofWarning('');
                  setStatusText(ovalCheck.reason || 'Posisikan wajah tepat di tengah oval');
                } else {
                  // Track 3D FaceMesh EAR blink & head pose micro-motion for enhanced live-person confidence
                  const ear = computeEyeAspectRatio(face);
                  if (ear !== null && ear < 0.21) {
                    blinkDetectedRef.current = true;
                  }
                  const pose = extractHeadPoseAngles(face);
                  if (pose) {
                    if (lastPoseRef.current) {
                      poseDeltaRef.current +=
                        Math.abs(pose.yaw - lastPoseRef.current.yaw) +
                        Math.abs(pose.pitch - lastPoseRef.current.pitch);
                    }
                    lastPoseRef.current = { yaw: pose.yaw, pitch: pose.pitch };
                  }

                  // Texture/sharpness/glare check (free passive anti-spoof boost against printed photos & screens)
                  const texture = analyzeFaceCropTexture(v, face);

                  const effectiveSettings = settingsRef.current || DEFAULT_FACE_SETTINGS;
                  const liveArr = Array.isArray(face.embedding)
                    ? Array.from(face.embedding, (n) => Number(n))
                    : [];
                  const fusedCandidate =
                    embeddingBufferRef.current.length > 0 && liveArr.length >= 64
                      ? averageAndNormalizeEmbeddings([...embeddingBufferRef.current, liveArr])
                      : liveArr;
                  const simRaw = computeBestSimilarity(
                    h,
                    liveArr,
                    storedEmbeddingsRef.current
                  );
                  const simFused =
                    embeddingBufferRef.current.length > 0 && liveArr.length >= 64
                      ? computeBestSimilarity(h, fusedCandidate, storedEmbeddingsRef.current)
                      : 0;
                  const useFused = simFused >= simRaw && embeddingBufferRef.current.length > 0;
                  const sim = useFused ? simFused : simRaw;
                  const bestFrameEmbedding = useFused ? fusedCandidate : liveArr;
                  const { liveness, antispoof } = extractAntiSpoofScores(face);
                  const simPct = Math.round(sim * 1000) / 10;
                  const livePct = Math.round(liveness * 1000) / 10;
                  const antiPct = Math.round(antispoof * 1000) / 10;

                  const passAntiSpoof =
                    liveness >= effectiveSettings.minLiveness &&
                    antispoof >= effectiveSettings.minAntispoof &&
                    !texture.likelyFlatOrBlurred;
                  const passSimilarity = sim >= effectiveSettings.minSimilarity;

                  if (!passAntiSpoof) {
                    stableGreenCountRef.current = 0;
                    embeddingBufferRef.current = [];
                    setLiveScores({
                      similarity: simPct,
                      liveness: livePct,
                      antispoof: antiPct,
                      frames: 0,
                    });
                    setOvalState('red');
                    setSpoofWarning(
                      texture.likelyFlatOrBlurred
                        ? texture.glareRatio > 0.45
                          ? 'Pantulan layar/silau terlalu tinggi terdeteksi. Hindari foto layar dan cahaya langsung.'
                          : 'Gambar wajah terlalu buram atau datar (mirip foto). Dekatkan & fokuskan kamera.'
                        : 'Wajah tidak terdeteksi asli, pastikan pencahayaan cukup dan tidak menggunakan foto'
                    );
                    setStatusText('Verifikasi keaslian wajah gagal');
                  } else if (!passSimilarity) {
                    stableGreenCountRef.current = 0;
                    embeddingBufferRef.current = [];
                    setLiveScores({
                      similarity: simPct,
                      liveness: livePct,
                      antispoof: antiPct,
                      frames: 0,
                    });
                    setSpoofWarning('');
                    setOvalState('yellow');
                    setStatusText(
                      `Memindai kecocokan wajah (${Math.round(simPct)}% / min ${Math.round(
                        effectiveSettings.minSimilarity * 100
                      )}%)...`
                    );
                  } else {
                    // Verified real + matching! Collect 3 consecutive frames & use best-scoring mean/frame
                    stableGreenCountRef.current += 1;
                    if (liveArr.length >= 64) {
                      embeddingBufferRef.current = [
                        ...embeddingBufferRef.current.slice(-2),
                        liveArr,
                      ];
                    }
                    const frameCount = Math.min(3, stableGreenCountRef.current);
                    setLiveScores({
                      similarity: simPct,
                      liveness: livePct,
                      antispoof: antiPct,
                      frames: frameCount,
                    });
                    setSpoofWarning('');
                    setOvalState('green');

                    if (stableGreenCountRef.current >= 3) {
                      capturedOnceRef.current = true;
                      setAutoCaptured(true);
                      setStatusText(
                        mode === 'clock_out'
                          ? 'Wajah cocok & terverifikasi 3-frame! Mengakhiri piket...'
                          : 'Wajah cocok & terverifikasi 3-frame! Mencatat absensi...'
                      );

                      const snapshot = captureMirroredVideoFrame(v, 720, 0.82);
                      const meanEmbedding =
                        embeddingBufferRef.current.length > 0
                          ? averageAndNormalizeEmbeddings(embeddingBufferRef.current)
                          : liveArr;
                      const meanSim = computeBestSimilarity(
                        h,
                        meanEmbedding,
                        storedEmbeddingsRef.current
                      );
                      const finalEmbedding =
                        meanSim >= sim ? meanEmbedding : bestFrameEmbedding;
                      const finalSimPct =
                        Math.round(Math.max(meanSim, sim) * 1000) / 10;
                      let activeChallenge = challengeTokenRef.current;
                      if (!activeChallenge || challengeExpiresAtRef.current < Date.now() + 2000) {
                        try {
                          activeChallenge = await requestFreshChallenge();
                        } catch {
                          // server will validate token cleanly
                        }
                      }
                      // Stop camera immediately after auto-capture to save mobile battery
                      cleanupCamera();

                      try {
                        await onVerifiedRef.current({
                          foto_bukti: snapshot,
                          skor_kemiripan: finalSimPct,
                          skor_liveness: livePct,
                          skor_antispoof: antiPct,
                          liveEmbedding: finalEmbedding,
                          faceChallengeToken: activeChallenge,
                        });
                      } catch (verifyErr) {
                        capturedOnceRef.current = false;
                        embeddingBufferRef.current = [];
                        stableGreenCountRef.current = 0;
                        setAutoCaptured(false);
                        setCameraError(
                          verifyErr instanceof Error
                            ? verifyErr.message
                            : 'Gagal mencatat absensi wajah. Silakan tutup dan coba lagi.'
                        );
                      }
                      return;
                    } else {
                      setStatusText(
                        `Verifikasi multi-frame (${frameCount}/3) — tahan posisi wajah sebentar...`
                      );
                    }
                  }
                }
              }
            } catch {
              // keep detection resilient
            }
          }

          if (activeRef.current && !cancelled && !capturedOnceRef.current) {
            rafRef.current = window.requestAnimationFrame(scanLoop);
          }
        };

        rafRef.current = window.requestAnimationFrame(scanLoop);
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Kamera depan atau model AI gagal dimuat. Periksa izin kamera perangkat.';
          setCameraError(msg);
          setLoadingAi(false);
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      window.clearInterval(challengeTicker);
      window.removeEventListener('pagehide', cleanupCamera);
      document.removeEventListener('visibilitychange', handleVisibilityOrLeave);
      cleanupCamera();
    };
  }, [open, mode, cleanupCamera]);

  if (!open) return null;

  const ovalClasses =
    ovalState === 'green'
      ? 'border-emerald-400 shadow-[0_0_32px_rgba(16,185,129,0.7)]'
      : ovalState === 'yellow'
        ? 'border-amber-400 shadow-[0_0_26px_rgba(251,191,36,0.55)]'
        : 'border-rose-500 shadow-[0_0_26px_rgba(244,63,94,0.55)]';

  return (
    <div
      className={`fixed inset-0 z-[85] flex items-center justify-center p-3 backdrop-blur-sm transition-colors duration-200 sm:p-4 ${
        screenFlashOn ? 'bg-white/95' : 'bg-slate-950/85'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Verifikasi Wajah Langsung"
    >
      <div className="flex max-h-[94vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-950 text-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <ScanFace className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-bold leading-tight">
                {mode === 'clock_out'
                  ? 'Verifikasi Wajah — Akhiri Piket'
                  : 'Verifikasi Wajah Langsung'}
              </h3>
              <p className="truncate text-[11px] text-slate-400">
                Auto-Capture · {employeeName}
                {challengeSecondsLeft !== null ? ` · Sesi ${challengeSecondsLeft} dtk` : ''}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setScreenFlashOn((v) => {
                  const next = !v;
                  screenFlashManualOffRef.current = !next;
                  return next;
                })
              }
              title="Nyalakan Lampu Layar putih untuk membantu kamera saat gelap / Piket Malam"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                screenFlashOn
                  ? 'border-amber-300 bg-amber-300 text-slate-950 shadow-[0_0_16px_rgba(252,211,77,0.7)]'
                  : 'border-white/15 bg-white/10 text-amber-200 hover:bg-white/20'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>{screenFlashOn ? 'Lampu Aktif' : 'Lampu'}</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Tutup kamera verifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Camera + Centered Oval Overlay */}
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-black sm:aspect-[4/4]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full -scale-x-100 object-cover"
          />

          {/* Dimmed outer mask (or luminous white fill when Screen Flash is ON for Night Shift) + dynamic oval border */}
          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`h-[66%] w-[60%] rounded-[999px] border-[4px] transition-all duration-200 ${ovalClasses}`}
                style={{
                  boxShadow: screenFlashOn
                    ? '0 0 0 9999px rgba(255, 255, 255, 0.9)'
                    : '0 0 0 9999px rgba(2, 6, 23, 0.62)',
                }}
              />
            </div>
          )}

          {/* Loading AI Overlay */}
          {loadingAi && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 px-5 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-emerald-400" />
              <p className="text-sm font-bold text-white">Menyiapkan Kamera &amp; AI...</p>
              <p className="max-w-xs text-xs text-slate-400">
                Memuat AI 3D FaceMesh, fusi multi-frame, &amp; anti-spoofing tekstur (100% gratis).
              </p>
            </div>
          )}

          {/* Camera Error */}
          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/95 px-6 text-center">
              <AlertTriangle className="h-9 w-9 text-rose-400" />
              <p className="text-sm font-bold text-white">Kamera Tidak Tersedia</p>
              <p className="text-xs text-slate-300">{cameraError}</p>
            </div>
          )}

          {/* Auto-Captured Confirmation Overlay */}
          {autoCaptured && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-emerald-950/85 px-6 text-center backdrop-blur-sm">
              <CheckCircle2 className="h-12 w-12 text-emerald-400" />
              <p className="text-base font-bold text-white">Verifikasi Wajah Berhasil!</p>
              <p className="text-xs text-emerald-200">
                {mode === 'clock_out'
                  ? 'Kamera dimatikan otomatis. Sedang mengakhiri sesi piket Anda...'
                  : 'Kamera dimatikan otomatis. Sedang mencatat kehadiran Anda...'}
              </p>
            </div>
          )}

          {/* Bottom live status bar */}
          {!loadingAi && !cameraError && !autoCaptured && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 space-y-2">
              {lightingInfo && (
                <div className="flex items-center justify-center">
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
                </div>
              )}

              {lightingInfo && lightingInfo.hint && !(lowLightDetected && screenFlashOn) && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-950/90 px-3 py-2 text-xs font-semibold text-amber-100 backdrop-blur-md">
                  <Sun className="h-4 w-4 shrink-0 text-amber-300" />
                  <span>{lightingInfo.hint}</span>
                </div>
              )}

              {spoofWarning && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-400/50 bg-rose-950/90 px-3 py-2 text-xs font-medium text-rose-100 backdrop-blur-md">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <span>{spoofWarning}</span>
                </div>
              )}

              <div
                className={`rounded-xl px-3 py-2 text-center text-xs font-bold backdrop-blur-md ${
                  ovalState === 'green'
                    ? 'bg-emerald-950/90 text-emerald-200 ring-1 ring-emerald-400/60'
                    : ovalState === 'yellow'
                      ? 'bg-amber-950/90 text-amber-200 ring-1 ring-amber-400/60'
                      : 'bg-rose-950/90 text-rose-200 ring-1 ring-rose-400/60'
                }`}
              >
                {statusText}
              </div>
            </div>
          )}
        </div>

        {/* Live Telemetry Footer (Compact & Non-intrusive) */}
        <div className="space-y-2 border-t border-white/10 bg-slate-900 px-4 py-3">
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-lg bg-white/5 px-1.5 py-1.5">
              <p className="text-[10px] text-slate-400">Kemiripan</p>
              <p className="font-mono text-xs font-bold text-white tabular-nums">
                {liveScores ? `${Math.round(liveScores.similarity)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minSimilarity ?? 0.7) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-white/5 px-1.5 py-1.5">
              <p className="text-[10px] text-slate-400">Liveness</p>
              <p className="font-mono text-xs font-bold text-white tabular-nums">
                {liveScores ? `${Math.round(liveScores.liveness)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minLiveness ?? 0.6) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-white/5 px-1.5 py-1.5">
              <p className="text-[10px] text-slate-400">Anti-Spoof</p>
              <p className="font-mono text-xs font-bold text-white tabular-nums">
                {liveScores ? `${Math.round(liveScores.antispoof)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minAntispoof ?? 0.6) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-lg bg-white/5 px-1.5 py-1.5">
              <p className="text-[10px] text-slate-400">Multi-Frame</p>
              <p className="font-mono text-xs font-bold text-emerald-300 tabular-nums">
                {liveScores ? `${liveScores.frames}/3` : '0/3'}
              </p>
            </div>
          </div>
          <p className="text-center text-[11px] text-slate-400">
            {mode === 'clock_out'
              ? 'Hadap kamera dengan pencahayaan cukup — absen pulang tercatat otomatis saat bingkai berwarna hijau.'
              : 'Hadap kamera dengan pencahayaan cukup — absen tercatat otomatis saat bingkai berwarna hijau.'}
          </p>
        </div>
      </div>
    </div>
  );
};
