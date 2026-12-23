import type { Config, FaceResult, Human } from '@vladmandic/human';
import type { FaceVerificationSettings } from '../types';

export const DEFAULT_FACE_SETTINGS: FaceVerificationSettings = {
  minSimilarity: 0.7,
  minLiveness: 0.6,
  minAntispoof: 0.6,
  allowFaceAttendance: true,
  allowManualFallback: true,
};

export const HUMAN_CDN_MODELS_PATH =
  'https://cdn.jsdelivr.net/npm/@vladmandic/human/models/';

export const HUMAN_WASM_CDN_PATH =
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm/dist/';

let humanSingleton: Human | null = null;
let humanInitPromise: Promise<Human> | null = null;

function buildHumanConfig(backend: 'webgl' | 'wasm' | 'cpu'): Partial<Config> {
  return {
    modelBasePath: HUMAN_CDN_MODELS_PATH,
    wasmPath: HUMAN_WASM_CDN_PATH,
    backend,
    debug: false,
    async: true,
    cacheModels: true,
    warmup: 'none',
    cacheSensitivity: 0,
    filter: {
      enabled: true,
      equalization: false,
      flip: false,
    },
    face: {
      enabled: true,
      detector: {
        enabled: true,
        rotation: false,
        maxDetected: 3,
        minConfidence: 0.5,
        return: false,
      },
      mesh: { enabled: false },
      iris: { enabled: false },
      emotion: { enabled: false },
      description: {
        enabled: true,
        minConfidence: 0.2,
      },
      antispoof: {
        enabled: true,
      },
      liveness: {
        enabled: true,
      },
    },
    body: { enabled: false },
    hand: { enabled: false },
    object: { enabled: false },
    gesture: { enabled: false },
    segmentation: { enabled: false },
  };
}

function areCoreFaceModelsLoaded(instance: Human): boolean {
  try {
    const loaded = instance.models.loaded();
    return (
      Array.isArray(loaded) &&
      loaded.includes('blazeface') &&
      loaded.includes('faceres')
    );
  } catch {
    return false;
  }
}

export async function getHumanInstance(
  onProgress?: (label: string) => void
): Promise<Human> {
  if (humanSingleton && areCoreFaceModelsLoaded(humanSingleton)) {
    return humanSingleton;
  }
  if (humanInitPromise) return humanInitPromise;

  humanInitPromise = (async () => {
    onProgress?.('Menyiapkan Kamera & AI...');
    const mod = await import('@vladmandic/human');
    const HumanCtor = mod.Human || mod.default;

    const backendsToTry: Array<'webgl' | 'wasm' | 'cpu'> = ['webgl', 'wasm', 'cpu'];
    let lastError: unknown = null;

    for (const backend of backendsToTry) {
      try {
        const instance = new HumanCtor(buildHumanConfig(backend));
        await instance.init();
        await instance.load();

        if (!areCoreFaceModelsLoaded(instance)) {
          throw new Error(
            'Model AI deteksi wajah belum selesai diunduh dari CDN. Periksa koneksi internet Anda lalu coba lagi.'
          );
        }

        try {
          await instance.warmup();
        } catch {
          // Warmup is optional; continue safely
        }

        humanSingleton = instance;
        return instance;
      } catch (err) {
        lastError = err;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(
          'Gagal memuat model AI wajah. Pastikan koneksi internet stabil lalu muat ulang halaman.'
        );
  })();

  try {
    return await humanInitPromise;
  } catch (err) {
    humanInitPromise = null;
    humanSingleton = null;
    throw err;
  }
}

export interface OvalAlignmentResult {
  aligned: boolean;
  reason?: string;
}

/**
 * Evaluates whether the detected face sits neatly inside the centered oval frame
 * and is neither too far away nor cut off at the edges.
 */
export function evaluateFaceInOval(
  face: FaceResult,
  videoWidth: number,
  videoHeight: number
): OvalAlignmentResult {
  const [rawX, rawY, rawW, rawH] =
    Array.isArray(face.boxRaw) && face.boxRaw.length === 4
      ? face.boxRaw
      : [
          face.box[0] / Math.max(1, videoWidth),
          face.box[1] / Math.max(1, videoHeight),
          face.box[2] / Math.max(1, videoWidth),
          face.box[3] / Math.max(1, videoHeight),
        ];

  const centerX = rawX + rawW / 2;
  const centerY = rawY + rawH / 2;

  if (rawW < 0.2 || rawH < 0.24) {
    return {
      aligned: false,
      reason: 'Wajah terlalu jauh. Dekatkan wajah ke bingkai oval.',
    };
  }
  if (rawW > 0.78 || rawH > 0.85) {
    return {
      aligned: false,
      reason: 'Wajah terlalu dekat. Mundurkan sedikit agar pas di oval.',
    };
  }

  // Normalized distance from frame center (0.5, 0.48)
  const dx = Math.abs(centerX - 0.5);
  const dy = Math.abs(centerY - 0.48);
  if (dx > 0.19 || dy > 0.21) {
    return {
      aligned: false,
      reason: 'Posisikan wajah tepat di tengah bingkai oval.',
    };
  }

  return { aligned: true };
}

/**
 * Compares live face embedding against all stored employee samples (3–5)
 * using human.match.similarity() and returns the highest similarity score (0..1).
 */
export function computeBestSimilarity(
  human: Human,
  liveEmbedding: number[] | Float32Array | undefined,
  storedEmbeddings: number[][]
): number {
  if (!liveEmbedding || liveEmbedding.length < 64 || storedEmbeddings.length === 0) {
    return 0;
  }
  const liveArr = Array.from(liveEmbedding);
  let best = 0;
  for (const sample of storedEmbeddings) {
    if (!Array.isArray(sample) || sample.length !== liveArr.length) continue;
    const score = human.match.similarity(liveArr, sample);
    if (Number.isFinite(score) && score > best) {
      best = score;
    }
  }
  return Math.max(0, Math.min(1, best));
}

/**
 * Extracts normalized liveness & anti-spoofing scores (0..1) from a Human FaceResult.
 */
export function extractAntiSpoofScores(face: FaceResult): {
  liveness: number;
  antispoof: number;
} {
  const rawLive = typeof face.live === 'number' && Number.isFinite(face.live) ? face.live : 0;
  const rawReal = typeof face.real === 'number' && Number.isFinite(face.real) ? face.real : 0;
  return {
    liveness: Math.max(0, Math.min(1, rawLive)),
    antispoof: Math.max(0, Math.min(1, rawReal)),
  };
}

/**
 * Captures a clean, compressed JPEG selfie snapshot from the front camera video element.
 */
export function captureMirroredVideoFrame(
  video: HTMLVideoElement,
  maxWidth = 720,
  quality = 0.82
): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const width = Math.max(1, Math.round(vw * scale));
  const height = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Mirror horizontally to match natural front-camera preview
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export const LOW_LIGHT_THRESHOLD = 58;

let brightnessCanvas: HTMLCanvasElement | null = null;

/**
 * Measures average perceived luminance (0..255) in the central oval area of the video feed.
 * Uses a tiny 48x48 offscreen canvas for negligible CPU cost on mobile devices.
 */
export function measureVideoFrameBrightness(video: HTMLVideoElement): number {
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw <= 0 || vh <= 0) return 128;

  try {
    if (!brightnessCanvas) {
      brightnessCanvas = document.createElement('canvas');
      brightnessCanvas.width = 48;
      brightnessCanvas.height = 48;
    }
    const ctx = brightnessCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 128;

    // Sample center 60% crop where the face sits
    const sx = Math.round(vw * 0.2);
    const sy = Math.round(vh * 0.15);
    const sw = Math.max(1, Math.round(vw * 0.6));
    const sh = Math.max(1, Math.round(vh * 0.65));
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;

    let total = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 16) {
      // ITU-R BT.601 luma
      total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count += 1;
    }
    return count > 0 ? Math.round(total / count) : 128;
  } catch {
    return 128;
  }
}

/**
 * Safely stops all active media tracks on a MediaStream.
 */
export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore individual track stop errors
      }
    });
  } catch {
    // ignore stream cleanup errors
  }
}
