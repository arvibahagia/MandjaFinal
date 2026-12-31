import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import type { Human } from '@vladmandic/human';
import type { FaceVerificationSettings } from '../types';
import { apiFetch } from '../lib/api';
import { FaceSilhouetteGuide } from './FaceSilhouetteGuide';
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
import {
  FACE_LIVENESS_CHALLENGES,
  type FaceEngineId,
  type FaceLivenessChallengeId,
} from '../lib/faceEngine/types';
import {
  checkActiveLivenessChallenge,
  createChallengeTracker,
} from '../lib/faceEngine/livenessChallenges';
import {
  computeInterFrameConsistency,
  cropFaceToCanvas,
  initOnnxFaceEngine,
  runMiniFASNetAntiSpoof,
} from '../lib/faceEngine/onnxEngine';

export interface FaceVerificationResultPayload {
  foto_bukti: string;
  skor_kemiripan: number;
  skor_liveness: number;
  skor_antispoof: number;
  liveEmbedding: number[];
  faceChallengeToken: string;
  faceEngine?: FaceEngineId;
  faceChallengesPassed?: FaceLivenessChallengeId[];
  faceFrameCount?: number;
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
  const [requiredChallenges, setRequiredChallenges] = useState<FaceLivenessChallengeId[]>([]);
  const [passedChallenges, setPassedChallenges] = useState<FaceLivenessChallengeId[]>([]);
  const [activeEngineId, setActiveEngineId] = useState<FaceEngineId>('human-v1');
  const requiredChallengesRef = useRef<FaceLivenessChallengeId[]>([]);
  const passedChallengesRef = useRef<FaceLivenessChallengeId[]>([]);
  const challengeTrackerRef = useRef(createChallengeTracker());
  const activeEngineRef = useRef<FaceEngineId>('human-v1');
  const onnxAntispoofReadyRef = useRef(false);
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
    setRequiredChallenges([]);
    setPassedChallenges([]);
    requiredChallengesRef.current = [];
    passedChallengesRef.current = [];
    challengeTrackerRef.current = createChallengeTracker();
    setLiveScores(null);
    setAutoCaptured(false);
    setOvalState('red');
    setStatusText('Menyiapkan Kamera & AI...');

    const requestFreshChallenge = async (preserveProgress = false): Promise<string> => {
      const challengeRes = await apiFetch<{
        challengeToken: string;
        expiresAt: number;
        challenges?: FaceLivenessChallengeId[];
      }>('/api/attendance/face-challenge', {
        method: 'POST',
        body: JSON.stringify({ purpose: mode }),
      });
      if (!cancelled) {
        challengeTokenRef.current = challengeRes.challengeToken;
        challengeExpiresAtRef.current = challengeRes.expiresAt;
        if (!preserveProgress && Array.isArray(challengeRes.challenges)) {
          const valid = challengeRes.challenges.filter(
            (id): id is FaceLivenessChallengeId => id in FACE_LIVENESS_CHALLENGES
          );
          requiredChallengesRef.current = valid;
          passedChallengesRef.current = [];
          challengeTrackerRef.current = createChallengeTracker();
          setRequiredChallenges(valid);
          setPassedChallenges([]);
        }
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
          requestFreshChallenge(true)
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

        const wantOnnx = (settingsRef.current?.preferredEngine || 'auto') !== 'human';
        const [human, stream, , onnxStatus] = await Promise.all([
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
          requestFreshChallenge(false),
          wantOnnx
            ? initOnnxFaceEngine({
                arcfaceUrl: settingsRef.current?.arcfaceOnnxUrl,
                antispoofUrl: settingsRef.current?.minifasnetOnnxUrl,
              })
            : Promise.resolve(null),
        ]);

        if (onnxStatus?.available && !cancelled) {
          onnxAntispoofReadyRef.current = onnxStatus.antispoofReady;
          const eng: FaceEngineId = onnxStatus.arcfaceReady ? 'onnx-arcface' : 'human-v1';
          activeEngineRef.current = eng;
          setActiveEngineId(eng);
        } else if (!cancelled) {
          onnxAntispoofReadyRef.current = false;
          activeEngineRef.current = 'human-v1';
          setActiveEngineId('human-v1');
        }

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
                    ? 'Cahaya gelap/redup: Auto-Cahaya aktif, atau nyalakan Lampu Layar'
                    : lighting.condition === 'overexposed'
                      ? 'Terlalu terang/silau: hindari sorot cahaya langsung ke kamera'
                      : lighting.condition === 'backlit'
                        ? 'Backlight terdeteksi: geser agar wajah tidak membelakangi cahaya'
                        : 'Wajah tidak terdeteksi: posisikan wajah di dalam oval'
                );
              } else if (faces.length > 1) {
                stableGreenCountRef.current = 0;
                embeddingBufferRef.current = [];
                setOvalState('red');
                setSpoofWarning('');
                setLiveScores(null);
                setStatusText('Terdeteksi lebih dari 1 wajah: pastikan hanya Anda di kamera');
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
                  const { liveness, antispoof: humanAntispoof } = extractAntiSpoofScores(face);
                  let antispoof = humanAntispoof;
                  if (onnxAntispoofReadyRef.current && Array.isArray(face.box)) {
                    try {
                      const crop = cropFaceToCanvas(v, face.box as [number, number, number, number], 80, 1.35);
                      const miniScore = await runMiniFASNetAntiSpoof(crop);
                      if (miniScore !== null) {
                        antispoof = effectiveSettings.strictAntiSpoof
                          ? Math.min(humanAntispoof, miniScore)
                          : humanAntispoof * 0.45 + miniScore * 0.55;
                      }
                    } catch {
                      // fallback silently to Human anti-spoof
                    }
                  }

                  // Track Active Liveness Challenges issued by server
                  const activeChallenges = requiredChallengesRef.current;
                  let allChallengesDone = activeChallenges.length === 0;
                  let nextPendingChallenge: FaceLivenessChallengeId | null = null;
                  if (activeChallenges.length > 0) {
                    const currentIdx = passedChallengesRef.current.length;
                    if (currentIdx < activeChallenges.length) {
                      const targetId = activeChallenges[currentIdx];
                      const ok = checkActiveLivenessChallenge(
                        targetId,
                        face,
                        challengeTrackerRef.current
                      );
                      if (ok) {
                        const updated = [...passedChallengesRef.current, targetId];
                        passedChallengesRef.current = updated;
                        setPassedChallenges(updated);
                        challengeTrackerRef.current = createChallengeTracker();
                      }
                    }
                    const remainingIdx = passedChallengesRef.current.length;
                    allChallengesDone = remainingIdx >= activeChallenges.length;
                    nextPendingChallenge = allChallengesDone ? null : activeChallenges[remainingIdx];
                  }

                  const simPct = Math.round(sim * 1000) / 10;
                  const livePct = Math.round(liveness * 1000) / 10;
                  const antiPct = Math.round(antispoof * 1000) / 10;

                  const effectiveMinAnti = effectiveSettings.strictAntiSpoof
                    ? Math.min(0.92, effectiveSettings.minAntispoof + 0.08)
                    : effectiveSettings.minAntispoof;
                  const passAntiSpoof =
                    liveness >= effectiveSettings.minLiveness &&
                    antispoof >= effectiveMinAnti &&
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
                  } else if (!allChallengesDone && nextPendingChallenge) {
                    stableGreenCountRef.current = 0;
                    setLiveScores({
                      similarity: simPct,
                      liveness: livePct,
                      antispoof: antiPct,
                      frames: 0,
                    });
                    setSpoofWarning('');
                    setOvalState('yellow');
                    setStatusText(FACE_LIVENESS_CHALLENGES[nextPendingChallenge].instruction);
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
                    // Verified real + active liveness + matching! Collect 3 consecutive consistent frames
                    const nextBuf =
                      liveArr.length >= 64
                        ? [...embeddingBufferRef.current.slice(-2), liveArr]
                        : embeddingBufferRef.current;
                    const consistency = computeInterFrameConsistency(nextBuf);
                    if (nextBuf.length >= 2 && consistency < 0.65) {
                      // Face changed mid-scan — reset buffer to block mid-capture swap
                      stableGreenCountRef.current = 0;
                      embeddingBufferRef.current = liveArr.length >= 64 ? [liveArr] : [];
                      setOvalState('yellow');
                      setStatusText('Wajah berubah saat memindai. Tahan posisi wajah Anda.');
                    } else {
                      embeddingBufferRef.current = nextBuf;
                      stableGreenCountRef.current += 1;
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
                          activeChallenge = await requestFreshChallenge(true);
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
                          faceEngine: activeEngineRef.current,
                          faceChallengesPassed: passedChallengesRef.current,
                          faceFrameCount: Math.max(1, embeddingBufferRef.current.length),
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
                        `Verifikasi multi-frame (${frameCount}/3): tahan posisi wajah sebentar...`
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

  const circleRingClass =
    ovalState === 'green'
      ? 'ring-emerald-400/40'
      : ovalState === 'yellow'
        ? 'ring-amber-400/40'
        : 'ring-rose-400/30';

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-white sm:bg-slate-900/50 sm:p-4 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Verifikasi Wajah Langsung"
    >
      <div
        className={`flex h-full w-full flex-col justify-between overflow-y-auto px-5 py-4 transition-colors duration-200 sm:h-auto sm:max-h-[94vh] sm:max-w-md sm:rounded-3xl sm:border sm:border-slate-200/80 sm:px-7 sm:py-6 sm:shadow-2xl ${
          screenFlashOn ? 'bg-[#ffffff] ring-4 ring-amber-200/60' : 'bg-white'
        }`}
      >
        {/* Top Bar (minimal & clean) */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-slate-500">
              {mode === 'clock_out' ? 'Akhiri Piket' : 'Absensi Wajah'} · {employeeName}
              {challengeSecondsLeft !== null ? ` · ${challengeSecondsLeft}d` : ''}
            </p>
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
              title="Nyalakan Lampu Layar putih ekstra terang untuk kondisi gelap"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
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
              aria-label="Tutup kamera verifikasi"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Center: Title + Circular Camera + Head Silhouette + Dark Status Toast */}
        <div className="my-auto flex flex-col items-center py-6">
          <h3 className="mb-7 text-center text-[21px] font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            Posisikan wajahmu dalam lingkaran
          </h3>

          {/* Circular Camera Frame */}
          <div
            className={`relative h-[268px] w-[268px] shrink-0 overflow-hidden rounded-full bg-slate-100 ring-8 transition-all duration-200 sm:h-[296px] sm:w-[296px] ${circleRingClass}`}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover"
            />

            {/* Head & Ears SVG Silhouette Guide */}
            {!cameraError && !loadingAi && !autoCaptured && (
              <FaceSilhouetteGuide state={ovalState} />
            )}

            {/* Loading AI Overlay */}
            {loadingAi && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-900/80 px-6 text-center text-white">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
                <p className="text-xs font-bold">Menyiapkan Kamera &amp; AI...</p>
                <p className="text-[10.5px] leading-snug text-slate-300">
                  3D FaceMesh &amp; anti-spoofing aktif
                </p>
              </div>
            )}

            {/* Camera Error Overlay */}
            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 px-6 text-center text-white">
                <AlertTriangle className="h-8 w-8 text-rose-400" />
                <p className="text-xs font-bold">Kamera Tidak Tersedia</p>
                <p className="text-[10.5px] leading-snug text-slate-300">{cameraError}</p>
              </div>
            )}

            {/* Auto-Captured Success Overlay */}
            {autoCaptured && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-600/90 px-6 text-center text-white">
                <CheckCircle2 className="h-12 w-12 text-white" />
                <p className="text-sm font-extrabold">Terverifikasi!</p>
                <p className="text-[11px] text-emerald-50">
                  {mode === 'clock_out' ? 'Mengakhiri piket...' : 'Mencatat kehadiran...'}
                </p>
              </div>
            )}
          </div>

          {/* Dark Rounded Instruction Banner (exact reference style) */}
          <div className="mt-7 w-full max-w-[340px] space-y-2">
            {spoofWarning && !loadingAi && !cameraError && !autoCaptured && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{spoofWarning}</span>
              </div>
            )}

            <div className="flex items-center gap-3 rounded-2xl bg-[#1f2023] px-4 py-3.5 text-white shadow-lg">
              {autoCaptured ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              ) : loadingAi ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-emerald-400" />
              ) : ovalState === 'green' ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              ) : ovalState === 'yellow' ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-amber-400" />
              ) : (
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              )}
              <p className="text-[13px] font-medium leading-snug text-white">
                {cameraError
                  ? cameraError
                  : autoCaptured
                    ? mode === 'clock_out'
                      ? 'Wajah terverifikasi! Mengakhiri sesi piket...'
                      : 'Wajah terverifikasi! Mencatat kehadiran...'
                    : statusText}
              </p>
            </div>

            {requiredChallenges.length > 0 && !loadingAi && !cameraError && !autoCaptured && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {requiredChallenges.map((cid, idx) => {
                  const done = passedChallenges.includes(cid);
                  const isCurrent = !done && idx === passedChallenges.length;
                  return (
                    <span
                      key={cid}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                        done
                          ? 'bg-emerald-100 text-emerald-800'
                          : isCurrent
                            ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {done && <CheckCircle2 className="h-3 w-3" />}
                      <span>
                        {idx + 1}. {FACE_LIVENESS_CHALLENGES[cid].label}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            {lightingInfo && lightingInfo.hint && !(lowLightDetected && screenFlashOn) && !loadingAi && !cameraError && !autoCaptured && (
              <p className="flex items-center justify-center gap-1.5 px-2 pt-1 text-center text-[11px] font-medium text-amber-700">
                <Sun className="h-3.5 w-3.5 shrink-0" />
                <span>{lightingInfo.hint}</span>
              </p>
            )}
          </div>
        </div>

        {/* Minimalist Telemetry Strip at Very Bottom */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span className="font-mono font-semibold uppercase tracking-wide">
              Engine: {activeEngineId === 'onnx-arcface' ? 'ArcFace ONNX' : 'Human AI + Liveness'}
            </span>
            {challengeSecondsLeft !== null && (
              <span className="font-mono tabular-nums">Sesi {challengeSecondsLeft} dtk</span>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-xl bg-slate-50 px-1.5 py-1.5">
              <p className="text-[9.5px] font-medium text-slate-400">Kemiripan</p>
              <p className="font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                {liveScores ? `${Math.round(liveScores.similarity)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minSimilarity ?? 0.7) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-1.5 py-1.5">
              <p className="text-[9.5px] font-medium text-slate-400">Liveness</p>
              <p className="font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                {liveScores ? `${Math.round(liveScores.liveness)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minLiveness ?? 0.6) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-1.5 py-1.5">
              <p className="text-[9.5px] font-medium text-slate-400">Anti-Spoof</p>
              <p className="font-mono text-[11px] font-bold text-slate-800 tabular-nums">
                {liveScores ? `${Math.round(liveScores.antispoof)}%` : '—'}
                <span className="ml-0.5 text-[9px] font-normal text-slate-400">
                  /{Math.round((settings?.minAntispoof ?? 0.6) * 100)}
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-1.5 py-1.5">
              <p className="text-[9.5px] font-medium text-slate-400">Frame</p>
              <p className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums">
                {liveScores ? `${liveScores.frames}/3` : '0/3'}
              </p>
            </div>
          </div>
          {lightingInfo && (
            <p className="text-center text-[10px] text-slate-400">
              Cahaya: {lightingInfo.label}
              {lightingInfo.needsEnhance ? ' · Auto-Cahaya aktif' : ''} · Absen otomatis saat
              lingkaran hijau
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
