import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, QrCode, X } from 'lucide-react';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  title?: string;
}

function extractPatrolCode(raw: string): string {
  const clean = String(raw || '').trim();
  const match = clean.match(/PTR-[A-Z0-9]+-\d+/i);
  if (match) return match[0].toUpperCase();
  return clean.toUpperCase();
}

export default function QrScannerModal({
  open,
  onClose,
  onScan,
  title = 'Scan Kamera QR Titik Patroli',
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledRef = useRef(false);

  const [camError, setCamError] = useState('');
  const [camActive, setCamActive] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamActive(false);
  }, []);

  const finishScan = useCallback(
    (rawValue: string) => {
      if (handledRef.current) return;
      const code = extractPatrolCode(rawValue);
      if (!code) return;
      handledRef.current = true;
      stopCamera();
      if (navigator.vibrate) {
        try {
          navigator.vibrate(100);
        } catch {
          // ignore
        }
      }
      onScan(code);
      onClose();
    },
    [onClose, onScan, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    handledRef.current = false;
    setCamError('');

    let cancelled = false;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError(
          'Browser tidak mendukung akses kamera langsung (atau belum memakai HTTPS). Gunakan tombol "Pilih Foto QR" di bawah atau ketik kode titik.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => null);
        }
        setCamActive(true);

        const WinWithBarcode = window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<Array<{ rawValue: string }>>;
          };
        };
        const nativeDetector = WinWithBarcode.BarcodeDetector
          ? new WinWithBarcode.BarcodeDetector({ formats: ['qr_code'] })
          : null;

        let lastTick = 0;
        const scanLoop = async (ts: number) => {
          if (cancelled || handledRef.current) return;
          if (ts - lastTick >= 160 && videoRef.current && videoRef.current.readyState >= 2) {
            lastTick = ts;
            const v = videoRef.current;
            if (nativeDetector) {
              try {
                const hits = await nativeDetector.detect(v);
                if (hits.length > 0 && hits[0].rawValue) {
                  finishScan(hits[0].rawValue);
                  return;
                }
              } catch {
                // fallback to jsQR below
              }
            }
            const canvas = canvasRef.current;
            if (canvas && v.videoWidth > 0 && v.videoHeight > 0) {
              const targetW = Math.min(480, v.videoWidth);
              const scale = targetW / v.videoWidth;
              const targetH = Math.round(v.videoHeight * scale);
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, targetW, targetH);
                const imgData = ctx.getImageData(0, 0, targetW, targetH);
                const hit = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'dontInvert',
                });
                if (hit?.data) {
                  finishScan(hit.data);
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame((nextTs) => {
            void scanLoop(nextTs);
          });
        };

        rafRef.current = requestAnimationFrame((nextTs) => {
          void scanLoop(nextTs);
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/denied|permission/i.test(msg)) {
          setCamError(
            'Izin kamera ditolak. Izinkan akses kamera di browser Anda, atau gunakan tombol "Pilih Foto QR".'
          );
        } else {
          setCamError(
            'Tidak dapat membuka kamera. Pastikan perangkat memiliki kamera & memakai HTTPS, atau gunakan "Pilih Foto QR".'
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, finishScan, stopCamera]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCamError('');
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas tidak tersedia');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hit = jsQR(imgData.data, imgData.width, imgData.height);
      if (hit?.data) {
        finishScan(hit.data);
      } else {
        setCamError('QR Code tidak terbaca di foto tersebut. Pastikan foto QR jelas dan tidak blur.');
      }
    } catch {
      setCamError('Gagal membaca foto QR. Coba foto ulang dengan cahaya cukup.');
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
              <QrCode className="w-4 h-4" />
            </span>
            <h4 className="text-sm font-extrabold text-ink-900">{title}</h4>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-slate-950 aspect-square flex items-center justify-center border border-slate-200">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${camActive ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={canvasRef} className="hidden" />
          {camActive && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-52 h-52 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative overflow-hidden">
                <div className="absolute inset-x-0 top-1/2 h-0.5 bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              </div>
            </div>
          )}
          {!camActive && !camError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
              <Camera className="w-7 h-7 animate-pulse" />
              <span>Menyalakan kamera belakang...</span>
            </div>
          )}
        </div>

        {camError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 leading-relaxed">
            {camError}
          </div>
        )}

        <p className="text-center text-[11px] text-slate-500">
          Arahkan kamera ke stiker QR di pos patroli. Kode titik akan terisi otomatis.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
          >
            <ImageUp className="w-3.5 h-3.5" /> Foto QR
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
