import type { Config, FaceResult, Human, Result } from '@vladmandic/human';
import type { FaceVerificationSettings } from '../types';

export const DEFAULT_ARCFACE_ONNX_URL =
  'https://huggingface.co/aabahagia/Absensi/resolve/main/w600k_r50.onnx';
export const DEFAULT_MINIFASNET_ONNX_URL =
  'https://huggingface.co/aabahagia/Absensi/resolve/main/minifasnet_v2.onnx';

export const DEFAULT_FACE_SETTINGS: FaceVerificationSettings = {
  minSimilarity: 0.7,
  minLiveness: 0.6,
  minAntispoof: 0.6,
  allowFaceAttendance: true,
  allowManualFallback: true,
  arcfaceOnnxUrl:
    (import.meta.env.VITE_ARCFACE_ONNX_URL || '').trim() || DEFAULT_ARCFACE_ONNX_URL,
  minifasnetOnnxUrl:
    (import.meta.env.VITE_MINIFASNET_ONNX_URL || '').trim() || DEFAULT_MINIFASNET_ONNX_URL,
  minAttendanceRadiusMeters: 0,
  maxAttendanceRadiusMeters: 100,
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
      equalization: true,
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
      mesh: { enabled: true },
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
export const OVEREXPOSED_THRESHOLD = 198;

export type LightingCondition =
  | 'very_dark'
  | 'dim'
  | 'optimal'
  | 'bright'
  | 'overexposed'
  | 'backlit';

export interface LightingAnalysis {
  luma: number;
  bgLuma: number;
  shadowRatio: number;
  highlightRatio: number;
  condition: LightingCondition;
  label: string;
  hint: string;
  needsEnhance: boolean;
}

let brightnessCanvas: HTMLCanvasElement | null = null;
let enhanceCanvas: HTMLCanvasElement | null = null;
const lutCache = new Map<string, Uint8ClampedArray>();

function getOrBuildLut(
  key: string,
  gamma: number,
  exposureScale: number,
  shadowLift: number,
  contrast: number
): Uint8ClampedArray {
  const existing = lutCache.get(key);
  if (existing) return existing;

  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    let v = (i / 255) * exposureScale;
    v = Math.max(0, Math.min(1, v));
    // Adaptive gamma curve
    v = Math.pow(v, gamma);
    // Lift dark shadows gently without crushing midtones
    let px = v * 255 + shadowLift * (1 - v);
    // Gentle contrast around midpoint 128
    px = (px - 128) * contrast + 128;
    lut[i] = Math.max(0, Math.min(255, Math.round(px)));
  }
  lutCache.set(key, lut);
  return lut;
}

/**
 * Analyzes central face area vs outer background luminance using a 48x48 offscreen canvas.
 * Detects very_dark, dim, backlit, bright, overexposed, and optimal lighting locally in <1ms.
 */
export function analyzeFrameLighting(video: HTMLVideoElement): LightingAnalysis {
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw <= 0 || vh <= 0) {
    return {
      luma: 128,
      bgLuma: 128,
      shadowRatio: 0,
      highlightRatio: 0,
      condition: 'optimal',
      label: 'Optimal',
      hint: '',
      needsEnhance: false,
    };
  }

  try {
    if (!brightnessCanvas) {
      brightnessCanvas = document.createElement('canvas');
      brightnessCanvas.width = 48;
      brightnessCanvas.height = 48;
    }
    const ctx = brightnessCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        luma: 128,
        bgLuma: 128,
        shadowRatio: 0,
        highlightRatio: 0,
        condition: 'optimal',
        label: 'Optimal',
        hint: '',
        needsEnhance: false,
      };
    }

    ctx.drawImage(video, 0, 0, vw, vh, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;

    let centerSum = 0;
    let centerCount = 0;
    let bgSum = 0;
    let bgCount = 0;
    let shadowCount = 0;
    let highlightCount = 0;

    // Sample every 2nd pixel on X and Y for crisp speed
    for (let y = 0; y < 48; y += 2) {
      for (let x = 0; x < 48; x += 2) {
        const idx = (y * 48 + x) * 4;
        const yVal = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        const inCenter = x >= 10 && x <= 38 && y >= 8 && y <= 40;
        if (inCenter) {
          centerSum += yVal;
          centerCount += 1;
          if (yVal < 45) shadowCount += 1;
          if (yVal > 235) highlightCount += 1;
        } else {
          bgSum += yVal;
          bgCount += 1;
        }
      }
    }

    const luma = centerCount > 0 ? Math.round(centerSum / centerCount) : 128;
    const bgLuma = bgCount > 0 ? Math.round(bgSum / bgCount) : luma;
    const shadowRatio = centerCount > 0 ? shadowCount / centerCount : 0;
    const highlightRatio = centerCount > 0 ? highlightCount / centerCount : 0;

    if (luma < 42 || shadowRatio > 0.65) {
      return {
        luma,
        bgLuma,
        shadowRatio,
        highlightRatio,
        condition: 'very_dark',
        label: 'Sangat Gelap',
        hint: 'Auto-Cahaya aktif: nyalakan Lampu Layar di kanan atas agar lebih jelas.',
        needsEnhance: true,
      };
    }
    if (bgLuma - luma > 55 && bgLuma > 165 && luma < 118) {
      return {
        luma,
        bgLuma,
        shadowRatio,
        highlightRatio,
        condition: 'backlit',
        label: 'Backlight',
        hint: 'Latar lebih terang dari wajah. Auto-Cahaya menyeimbangkan bayangan wajah.',
        needsEnhance: true,
      };
    }
    if (luma < 72 || shadowRatio > 0.42) {
      return {
        luma,
        bgLuma,
        shadowRatio,
        highlightRatio,
        condition: 'dim',
        label: 'Redup',
        hint: 'Cahaya redup. Auto-Cahaya membantu mencerahkan detail wajah.',
        needsEnhance: true,
      };
    }
    if (luma > 205 || highlightRatio > 0.35) {
      return {
        luma,
        bgLuma,
        shadowRatio,
        highlightRatio,
        condition: 'overexposed',
        label: 'Terlalu Terang',
        hint: 'Cahaya berlebih/silau. Auto-Cahaya meredam pantulan; hindari sorot langsung.',
        needsEnhance: true,
      };
    }
    if (luma > 175 || highlightRatio > 0.18) {
      return {
        luma,
        bgLuma,
        shadowRatio,
        highlightRatio,
        condition: 'bright',
        label: 'Terang',
        hint: 'Cahaya kuat. Auto-Cahaya menjaga kontras wajah.',
        needsEnhance: true,
      };
    }

    return {
      luma,
      bgLuma,
      shadowRatio,
      highlightRatio,
      condition: 'optimal',
      label: 'Optimal',
      hint: '',
      needsEnhance: false,
    };
  } catch {
    return {
      luma: 128,
      bgLuma: 128,
      shadowRatio: 0,
      highlightRatio: 0,
      condition: 'optimal',
      label: 'Optimal',
      hint: '',
      needsEnhance: false,
    };
  }
}

/**
 * Measures average perceived luminance (0..255) in the central oval area of the video feed.
 * Uses a tiny 48x48 offscreen canvas for negligible CPU cost on mobile devices.
 */
export function measureVideoFrameBrightness(video: HTMLVideoElement): number {
  return analyzeFrameLighting(video).luma;
}

function buildAutoLevelsLut(data: Uint8ClampedArray): Uint8ClampedArray | null {
  const hist = new Uint32Array(256);
  let total = 0;
  // Subsample pixels by 4 for sub-millisecond performance on mobile
  for (let i = 0; i < data.length; i += 16) {
    const y = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[y < 0 ? 0 : y > 255 ? 255 : y] += 1;
    total += 1;
  }
  if (total < 64) return null;

  const pLowTarget = Math.floor(total * 0.02);
  const pHighTarget = Math.floor(total * 0.98);
  let cum = 0;
  let pLow = 0;
  let pHigh = 255;
  for (let i = 0; i < 256; i += 1) {
    cum += hist[i];
    if (cum >= pLowTarget) {
      pLow = i;
      break;
    }
  }
  cum = 0;
  for (let i = 255; i >= 0; i -= 1) {
    cum += hist[i];
    if (total - cum <= pHighTarget) {
      pHigh = i;
      break;
    }
  }
  if (pHigh - pLow < 20) return null;

  const lut = new Uint8ClampedArray(256);
  const span = Math.max(1, pHigh - pLow);
  // Target balanced mid-range brightness (20..240) to preserve skin detail without clipping
  for (let i = 0; i < 256; i += 1) {
    const norm = Math.max(0, Math.min(1, (i - pLow) / span));
    const gammaAdjusted = Math.pow(norm, 0.92);
    lut[i] = Math.max(0, Math.min(255, Math.round(14 + gammaAdjusted * 228)));
  }
  return lut;
}

/**
 * Builds an exposure-normalized offscreen canvas using a 256-entry RGB lookup table
 * or percentile auto-levels (p2..p98). 100% free, zero external APIs, ~1-3ms per frame.
 */
export function buildEnhancedFrameCanvas(
  video: HTMLVideoElement,
  lighting: LightingAnalysis,
  mode: 'auto' | 'boost' | 'darken' | 'autolevels' = 'auto'
): HTMLCanvasElement | null {
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw <= 0 || vh <= 0) return null;

  try {
    const maxWidth = 640;
    const scale = vw > maxWidth ? maxWidth / vw : 1;
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));

    if (!enhanceCanvas) {
      enhanceCanvas = document.createElement('canvas');
    }
    if (enhanceCanvas.width !== width || enhanceCanvas.height !== height) {
      enhanceCanvas.width = width;
      enhanceCanvas.height = height;
    }
    const ctx = enhanceCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, vw, vh, 0, 0, width, height);

    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;

    let lut: Uint8ClampedArray | null = null;
    if (mode === 'autolevels') {
      lut = buildAutoLevelsLut(data);
    } else if (mode === 'boost' || (mode === 'auto' && lighting.condition === 'very_dark')) {
      lut = getOrBuildLut('boost', 0.52, 1.18, 22, 1.12);
    } else if (mode === 'auto' && lighting.condition === 'backlit') {
      lut = getOrBuildLut('backlit', 0.6, 1.08, 18, 1.08);
    } else if (mode === 'auto' && lighting.condition === 'dim') {
      lut = getOrBuildLut('dim', 0.72, 1.05, 10, 1.06);
    } else if (mode === 'darken' || (mode === 'auto' && lighting.condition === 'overexposed')) {
      lut = getOrBuildLut('overexposed', 1.42, 0.84, 0, 1.08);
    } else if (mode === 'auto' && lighting.condition === 'bright') {
      lut = getOrBuildLut('bright', 1.22, 0.94, 0, 1.04);
    } else {
      return enhanceCanvas;
    }

    if (!lut) return enhanceCanvas;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = lut[data[i]];
      data[i + 1] = lut[data[i + 1]];
      data[i + 2] = lut[data[i + 2]];
    }
    ctx.putImageData(img, 0, 0);
    return enhanceCanvas;
  } catch {
    return null;
  }
}

/**
 * Runs @vladmandic/human face detection with 3-tier adaptive lighting preprocessing
 * (adaptive LUT -> alternate exposure/raw -> p2..p98 auto-levels stretch) so faces
 * stay readable across dark, dim, backlit, bright, and overexposed conditions:
 * 100% free & client-side with zero paid APIs.
 */
export async function detectFaceAdaptive(
  human: Human,
  video: HTMLVideoElement,
  lighting: LightingAnalysis
): Promise<{ result: Result; usedEnhanced: boolean }> {
  if (lighting.needsEnhance) {
    // Tier 1: lighting-matched LUT
    const enhanced = buildEnhancedFrameCanvas(video, lighting, 'auto');
    if (enhanced) {
      const enhancedResult = await human.detect(enhanced);
      if ((enhancedResult.face?.length || 0) > 0) {
        return { result: enhancedResult, usedEnhanced: true };
      }
    }
    // Tier 2: raw frame fallback
    const rawResult = await human.detect(video);
    if ((rawResult.face?.length || 0) > 0) {
      return { result: rawResult, usedEnhanced: false };
    }
    // Tier 3: percentile auto-levels recovery
    const autoCanvas = buildEnhancedFrameCanvas(video, lighting, 'autolevels');
    if (autoCanvas) {
      const autoResult = await human.detect(autoCanvas);
      if ((autoResult.face?.length || 0) > 0) {
        return { result: autoResult, usedEnhanced: true };
      }
    }
    return { result: rawResult, usedEnhanced: false };
  }

  // Tier 1: raw frame
  const rawResult = await human.detect(video);
  if ((rawResult.face?.length || 0) > 0) {
    return { result: rawResult, usedEnhanced: false };
  }

  // Tier 2: directional boost/darken pass
  const fallbackMode = lighting.luma >= 150 ? 'darken' : 'boost';
  const fallbackCanvas = buildEnhancedFrameCanvas(video, lighting, fallbackMode);
  if (fallbackCanvas) {
    const fallbackResult = await human.detect(fallbackCanvas);
    if ((fallbackResult.face?.length || 0) > 0) {
      return { result: fallbackResult, usedEnhanced: true };
    }
  }

  // Tier 3: percentile auto-levels recovery
  const autoCanvas = buildEnhancedFrameCanvas(video, lighting, 'autolevels');
  if (autoCanvas) {
    const autoResult = await human.detect(autoCanvas);
    if ((autoResult.face?.length || 0) > 0) {
      return { result: autoResult, usedEnhanced: true };
    }
  }
  return { result: rawResult, usedEnhanced: false };
}

/**
 * Fuses multiple live face embedding vectors (2–5 consecutive frames) via
 * pure element-wise mean WITHOUT L2 re-normalization, preserving the exact
 * vector magnitude expected by @vladmandic/human's Euclidean/Minkowski
 * similarity() metric (and server-side verification).
 */
export function averageAndNormalizeEmbeddings(samples: Array<number[] | Float32Array>): number[] {
  const valid = samples
    .filter((s) => s && s.length >= 64)
    .map((s) => Array.from(s, (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)));
  if (valid.length === 0) return [];
  const dim = valid[0].length;
  const aligned = valid.filter((v) => v.length === dim);
  if (aligned.length === 0) return [];
  if (aligned.length === 1) return aligned[0];

  const sum = new Array<number>(dim).fill(0);
  for (const vec of aligned) {
    for (let i = 0; i < dim; i += 1) {
      sum[i] += vec[i];
    }
  }
  return sum.map((v) => v / aligned.length);
}

/**
 * Computes average Eye Aspect Ratio (EAR) from 468-point 3D FaceMesh landmarks.
 * Lower values (< 0.21) indicate closed eyes / natural blink for active liveness.
 */
export function computeEyeAspectRatio(face: FaceResult): number | null {
  const mesh = face.mesh;
  if (!Array.isArray(mesh) || mesh.length < 390) return null;

  const dist = (a: ReadonlyArray<number | undefined>, b: ReadonlyArray<number | undefined>) => {
    const dx = (a[0] ?? 0) - (b[0] ?? 0);
    const dy = (a[1] ?? 0) - (b[1] ?? 0);
    return Math.hypot(dx, dy);
  };

  try {
    // Left eye: corners 33/133, top/bottom 159/145
    const lH = dist(mesh[33], mesh[133]);
    const lV = dist(mesh[159], mesh[145]);
    // Right eye: corners 362/263, top/bottom 386/374
    const rH = dist(mesh[362], mesh[263]);
    const rV = dist(mesh[386], mesh[374]);
    if (lH <= 1 || rH <= 1) return null;
    const ear = (lV / lH + rV / rH) / 2;
    return Number.isFinite(ear) ? Math.round(ear * 1000) / 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Extracts 3D head pose angles (degrees) from Human FaceResult rotation data.
 */
export function extractHeadPoseAngles(
  face: FaceResult
): { yaw: number; pitch: number; roll: number } | null {
  const angle = face.rotation?.angle;
  if (!angle) return null;
  const toDeg = (rad: number) => Math.round((rad * 180) / Math.PI * 10) / 10;
  const yaw = typeof angle.yaw === 'number' && Number.isFinite(angle.yaw) ? toDeg(angle.yaw) : 0;
  const pitch =
    typeof angle.pitch === 'number' && Number.isFinite(angle.pitch) ? toDeg(angle.pitch) : 0;
  const roll =
    typeof angle.roll === 'number' && Number.isFinite(angle.roll) ? toDeg(angle.roll) : 0;
  return { yaw, pitch, roll };
}

export interface FaceTextureAnalysis {
  sharpness: number;
  glareRatio: number;
  likelyFlatOrBlurred: boolean;
}

let textureCanvas: HTMLCanvasElement | null = null;

/**
 * Lightweight passive anti-spoof texture check on the face crop (Laplacian sharpness
 * + specular highlight glare ratio) running locally in <1ms.
 */
export function analyzeFaceCropTexture(
  video: HTMLVideoElement,
  face: FaceResult
): FaceTextureAnalysis {
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw <= 0 || vh <= 0 || !Array.isArray(face.box) || face.box.length < 4) {
    return { sharpness: 50, glareRatio: 0, likelyFlatOrBlurred: false };
  }

  try {
    const [bx, by, bw, bh] = face.box;
    const sx = Math.max(0, Math.floor(bx));
    const sy = Math.max(0, Math.floor(by));
    const sw = Math.max(8, Math.min(vw - sx, Math.floor(bw)));
    const sh = Math.max(8, Math.min(vh - sy, Math.floor(bh)));

    const size = 64;
    if (!textureCanvas) {
      textureCanvas = document.createElement('canvas');
      textureCanvas.width = size;
      textureCanvas.height = size;
    }
    const ctx = textureCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { sharpness: 50, glareRatio: 0, likelyFlatOrBlurred: false };

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    const gray = new Float32Array(size * size);
    let glarePixels = 0;
    for (let i = 0; i < size * size; i += 1) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[i] = y;
      if (r >= 248 && g >= 248 && b >= 248) glarePixels += 1;
    }

    // 3x3 Laplacian variance for edge/skin-detail sharpness
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < size - 1; y += 1) {
      for (let x = 1; x < size - 1; x += 1) {
        const c = gray[y * size + x];
        const lap =
          gray[(y - 1) * size + x] +
          gray[(y + 1) * size + x] +
          gray[y * size + (x - 1)] +
          gray[y * size + (x + 1)] -
          4 * c;
        sum += lap;
        sumSq += lap * lap;
        count += 1;
      }
    }
    const mean = count > 0 ? sum / count : 0;
    const variance = count > 0 ? sumSq / count - mean * mean : 0;
    const sharpness = Math.round(Math.max(0, Math.min(200, Math.sqrt(Math.max(0, variance)))) * 10) / 10;
    const glareRatio = Math.round((glarePixels / (size * size)) * 1000) / 1000;

    return {
      sharpness,
      glareRatio,
      likelyFlatOrBlurred: sharpness < 1.8 || glareRatio > 0.45,
    };
  } catch {
    return { sharpness: 50, glareRatio: 0, likelyFlatOrBlurred: false };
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
