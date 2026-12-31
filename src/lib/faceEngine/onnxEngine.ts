import type { InferenceSession } from 'onnxruntime-web';
import type { OnnxEngineStatus } from './types';

const MODEL_CACHE_NAME = 'simandja-face-onnx-v1';

const DEFAULT_ARCFACE_URL = (import.meta.env.VITE_ARCFACE_ONNX_URL || '').trim();
const DEFAULT_MINIFASNET_URL = (import.meta.env.VITE_MINIFASNET_ONNX_URL || '').trim();

let ortModulePromise: Promise<typeof import('onnxruntime-web')> | null = null;
let arcfaceSession: InferenceSession | null = null;
let antispoofSession: InferenceSession | null = null;
let loadedArcfaceUrl = '';
let loadedAntispoofUrl = '';
let initPromise: Promise<OnnxEngineStatus> | null = null;
let cachedStatus: OnnxEngineStatus = {
  available: false,
  arcfaceReady: false,
  antispoofReady: false,
  provider: 'none',
  reason: 'Model ONNX opsional belum dikonfigurasi (menggunakan fallback @vladmandic/human).',
};

function hasGpuSupport(): boolean {
  try {
    return typeof navigator !== 'undefined' && 'gpu' in navigator;
  } catch {
    return false;
  }
}

async function fetchModelWithCache(url: string): Promise<ArrayBuffer> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const hit = await cache.match(url);
      if (hit) {
        return await hit.arrayBuffer();
      }
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} saat mengunduh model ONNX.`);
      }
      await cache.put(url, res.clone());
      return await res.arrayBuffer();
    } catch {
      // Fallback to direct fetch if Cache Storage is unavailable (e.g. private mode)
    }
  }
  const direct = await fetch(url, { mode: 'cors' });
  if (!direct.ok) {
    throw new Error(`HTTP ${direct.status} saat mengunduh model ONNX.`);
  }
  return await direct.arrayBuffer();
}

export function l2Normalize(vec: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (!Number.isFinite(norm) || norm <= 1e-8) return vec;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!Number.isFinite(denom) || denom <= 1e-8) return 0;
  return dot / denom;
}

/**
 * Checks inter-frame consistency to prevent swapping photos/faces mid-capture.
 * Returns minimum pairwise cosine similarity across buffered frame embeddings.
 */
export function computeInterFrameConsistency(frames: number[][]): number {
  if (frames.length < 2) return 1;
  let minSim = 1;
  for (let i = 0; i < frames.length; i += 1) {
    for (let j = i + 1; j < frames.length; j += 1) {
      const s = cosineSimilarity(frames[i], frames[j]);
      if (s < minSim) minSim = s;
    }
  }
  return minSim;
}

export function getOnnxEngineStatus(): OnnxEngineStatus {
  return cachedStatus;
}

export async function initOnnxFaceEngine(options?: {
  arcfaceUrl?: string;
  antispoofUrl?: string;
}): Promise<OnnxEngineStatus> {
  const arcUrl = (
    options?.arcfaceUrl !== undefined ? options.arcfaceUrl : DEFAULT_ARCFACE_URL
  ).trim();
  const antiUrl = (
    options?.antispoofUrl !== undefined ? options.antispoofUrl : DEFAULT_MINIFASNET_URL
  ).trim();

  if (arcUrl !== loadedArcfaceUrl) {
    arcfaceSession = null;
    loadedArcfaceUrl = arcUrl;
  }
  if (antiUrl !== loadedAntispoofUrl) {
    antispoofSession = null;
    loadedAntispoofUrl = antiUrl;
  }

  const arcReady = !arcUrl || Boolean(arcfaceSession);
  const antiReady = !antiUrl || Boolean(antispoofSession);
  if (arcUrl || antiUrl) {
    if (arcReady && antiReady && cachedStatus.available) {
      return cachedStatus;
    }
  }
  if (initPromise) return initPromise;

  if (!arcUrl && !antiUrl) {
    cachedStatus = {
      available: false,
      arcfaceReady: false,
      antispoofReady: false,
      provider: 'none',
      reason: 'URL model ONNX dikosongkan (menggunakan fallback @vladmandic/human).',
    };
    return cachedStatus;
  }

  initPromise = (async () => {
    try {
      if (!ortModulePromise) {
        ortModulePromise = import('onnxruntime-web');
      }
      const ort = await ortModulePromise;
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
      const providers: Array<'webgpu' | 'wasm'> = hasGpuSupport() ? ['webgpu', 'wasm'] : ['wasm'];
      let activeProvider: 'webgpu' | 'wasm' | 'none' = 'none';

      if (arcUrl && !arcfaceSession) {
        const buf = await fetchModelWithCache(arcUrl);
        arcfaceSession = await ort.InferenceSession.create(buf, {
          executionProviders: providers,
          graphOptimizationLevel: 'all',
        });
        activeProvider = hasGpuSupport() ? 'webgpu' : 'wasm';
      }

      if (antiUrl && !antispoofSession) {
        const buf = await fetchModelWithCache(antiUrl);
        antispoofSession = await ort.InferenceSession.create(buf, {
          executionProviders: providers,
          graphOptimizationLevel: 'all',
        });
        if (activeProvider === 'none') {
          activeProvider = hasGpuSupport() ? 'webgpu' : 'wasm';
        }
      }

      cachedStatus = {
        available: Boolean(arcfaceSession || antispoofSession),
        arcfaceReady: Boolean(arcfaceSession),
        antispoofReady: Boolean(antispoofSession),
        provider: activeProvider,
      };
      return cachedStatus;
    } catch (err) {
      cachedStatus = {
        available: false,
        arcfaceReady: false,
        antispoofReady: false,
        provider: 'none',
        reason:
          err instanceof Error
            ? `ONNX fallback ke Human: ${err.message}`
            : 'ONNX gagal dimuat, menggunakan fallback @vladmandic/human.',
      };
      return cachedStatus;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

function imageToChwFloat32(
  source: HTMLCanvasElement | HTMLVideoElement,
  width: number,
  height: number,
  normalize: 'arcface' | 'unit'
): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tidak dapat membuat konteks 2D untuk praproses model ONNX.');
  }
  ctx.drawImage(source, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const channelSize = width * height;
  const out = new Float32Array(3 * channelSize);

  for (let i = 0; i < channelSize; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    if (normalize === 'arcface') {
      out[i] = (r - 127.5) / 128;
      out[channelSize + i] = (g - 127.5) / 128;
      out[2 * channelSize + i] = (b - 127.5) / 128;
    } else {
      out[i] = r / 255;
      out[channelSize + i] = g / 255;
      out[2 * channelSize + i] = b / 255;
    }
  }
  return out;
}

/**
 * Generates an L2-normalized ArcFace 512-dim embedding from a cropped 112x112 face canvas.
 * Returns null if ArcFace ONNX session is not loaded.
 */
export async function runArcFaceEmbedding(
  faceCanvas: HTMLCanvasElement
): Promise<number[] | null> {
  if (!arcfaceSession || !ortModulePromise) return null;
  const ort = await ortModulePromise;
  const inputName = arcfaceSession.inputNames[0];
  const outputName = arcfaceSession.outputNames[0];
  const data = imageToChwFloat32(faceCanvas, 112, 112, 'arcface');
  const tensor = new ort.Tensor('float32', data, [1, 3, 112, 112]);
  const outputs = await arcfaceSession.run({ [inputName]: tensor });
  const raw = outputs[outputName]?.data as Float32Array | undefined;
  if (!raw || raw.length < 128) return null;
  return l2Normalize(Array.from(raw));
}

/**
 * Runs passive MiniFASNet anti-spoofing on an 80x80 face crop canvas.
 * Returns probability [0..1] of being a REAL live face, or null if not loaded.
 */
export async function runMiniFASNetAntiSpoof(
  faceCanvas: HTMLCanvasElement
): Promise<number | null> {
  if (!antispoofSession || !ortModulePromise) return null;
  const ort = await ortModulePromise;
  const inputName = antispoofSession.inputNames[0];
  const outputName = antispoofSession.outputNames[0];
  const data = imageToChwFloat32(faceCanvas, 80, 80, 'unit');
  const tensor = new ort.Tensor('float32', data, [1, 3, 80, 80]);
  const outputs = await antispoofSession.run({ [inputName]: tensor });
  const raw = outputs[outputName]?.data as Float32Array | undefined;
  if (!raw || raw.length < 2) return null;
  // Softmax over [spoof_paper, real, spoof_screen] or [spoof, real]
  let maxLogit = -Infinity;
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] > maxLogit) maxLogit = raw[i];
  }
  const exps = Array.from(raw, (v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  const probs = exps.map((v) => v / sum);
  // Convention: index 1 = real face for MiniFASNetV2 3-class or 2-class
  return Math.max(0, Math.min(1, probs[1] ?? 0));
}

export function cropFaceToCanvas(
  video: HTMLVideoElement,
  box: [number, number, number, number],
  size: number,
  expandScale = 1.25
): HTMLCanvasElement {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const [x, y, w, h] = box;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const side = Math.max(w, h) * expandScale;
  const sx = Math.max(0, Math.round(cx - side / 2));
  const sy = Math.max(0, Math.round(cy - side / 2));
  const sw = Math.min(vw - sx, Math.round(side));
  const sh = Math.min(vh - sy, Math.round(side));

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx && sw > 0 && sh > 0) {
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, size, size);
  }
  return canvas;
}
