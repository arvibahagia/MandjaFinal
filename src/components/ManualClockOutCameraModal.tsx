import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Loader2, LogOut, SwitchCamera, X } from 'lucide-react';
import { stopMediaStream } from '../lib/faceVerification';

interface ManualClockOutCameraModalProps {
  open: boolean;
  onClose: () => void;
  onCaptured: (photoDataUrl: string) => void | Promise<void>;
  employeeName: string;
  shiftLabel: string;
  submitting?: boolean;
}

export const ManualClockOutCameraModal: React.FC<ManualClockOutCameraModalProps> = ({
  open,
  onClose,
  onCaptured,
  employeeName,
  shiftLabel,
  submitting = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const openRef = useRef(open);
  const streamReqIdRef = useRef(0);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraReady, setCameraReady] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedPhoto, setCapturedPhoto] = useState('');

  const cleanupCamera = useCallback(() => {
    streamReqIdRef.current += 1;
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
    setCameraReady(false);
  }, []);

  const startStream = useCallback(
    async (targetFacing: 'user' | 'environment') => {
      cleanupCamera();
      const reqId = ++streamReqIdRef.current;
      setCameraError('');
      setSwitching(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Browser tidak mendukung kamera langsung. Gunakan Chrome/Safari pada koneksi HTTPS.'
          );
        }
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: targetFacing }, width: { ideal: 960 }, height: { ideal: 720 } },
            audio: false,
          });
        } catch (err) {
          const name = (err as Error)?.name || '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
            throw err;
          }
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: targetFacing }, width: { ideal: 960 }, height: { ideal: 720 } },
            audio: false,
          });
        }
        if (!openRef.current || reqId !== streamReqIdRef.current) {
          stopMediaStream(stream);
          return;
        }
        streamRef.current = stream;
        setFacingMode(targetFacing);
        setCameraReady(true);
        requestAnimationFrame(() => {
          if (videoRef.current && streamRef.current === stream) {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.setAttribute('playsinline', 'true');
            void videoRef.current.play().catch(() => null);
          }
        });
      } catch (err) {
        if (!openRef.current || reqId !== streamReqIdRef.current) return;
        const name = (err as Error)?.name || '';
        const denied =
          name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError';
        setCameraError(
          denied
            ? 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser untuk mengambil foto bukti akhiri piket.'
            : err instanceof Error
              ? err.message
              : 'Kamera tidak tersedia atau sedang digunakan aplikasi lain.'
        );
      } finally {
        if (openRef.current && reqId === streamReqIdRef.current) {
          setSwitching(false);
        }
      }
    },
    [cleanupCamera]
  );

  useEffect(() => {
    openRef.current = open;
    if (!open) {
      cleanupCamera();
      setCapturedPhoto('');
      setCameraError('');
      return;
    }
    setCapturedPhoto('');
    void startStream('user');
    return () => {
      openRef.current = false;
      cleanupCamera();
    };
  }, [open, startStream, cleanupCamera]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxW = 720;
    const scale = Math.min(1, maxW / video.videoWidth);
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facingMode === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedPhoto(dataUrl);
    cleanupCamera();
  };

  const handleConfirm = async () => {
    if (!capturedPhoto || submitting) return;
    setCameraError('');
    try {
      await onCaptured(capturedPhoto);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal mengirim foto bukti akhiri piket.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[88] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Foto Bukti Langsung Akhiri Piket Manual"
    >
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-950 text-white shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-bold">Foto Bukti Langsung: Akhiri Piket</h3>
            <p className="truncate text-[11px] text-slate-400">
              Cadangan Manual · {employeeName} ({shiftLabel})
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              cleanupCamera();
              onClose();
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Tutup modal kamera"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {capturedPhoto ? (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-xl border border-emerald-400/50 bg-black">
                <img
                  src={capturedPhoto}
                  alt="Pratinjau foto akhiri piket"
                  className="aspect-[4/3] w-full object-cover"
width={640} height={400} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setCapturedPhoto('');
                    void startStream(facingMode);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Foto Ulang
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirm()}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <LogOut className="h-4 w-4" />
                      Konfirmasi Akhiri Piket
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  }`}
                />
                {!cameraReady && !cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 text-xs text-slate-300">
                    <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
                    <span>Menyiapkan kamera langsung...</span>
                  </div>
                )}
                {cameraError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/95 px-5 text-center">
                    <AlertTriangle className="h-8 w-8 text-rose-400" />
                    <p className="text-xs font-semibold text-rose-200">{cameraError}</p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={switching}
                  onClick={() => void startStream(facingMode === 'user' ? 'environment' : 'user')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                >
                  <SwitchCamera className="h-3.5 w-3.5" />
                  {facingMode === 'user' ? 'Kamera Belakang' : 'Kamera Depan'}
                </button>
                <button
                  type="button"
                  disabled={!cameraReady || switching || Boolean(cameraError)}
                  onClick={handleSnap}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  Ambil Foto Bukti
                </button>
              </div>
              <p className="text-center text-[10.5px] text-slate-400">
                Akhiri piket manual wajib menggunakan kamera langsung di lokasi (unggah dari galeri dinonaktifkan).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
