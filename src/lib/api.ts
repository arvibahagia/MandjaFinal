import { UserRole } from '../types';

const LEGACY_TOKEN_KEY = 'simandja_auth_token';
const DEVICE_KEY = 'simandja_device_id';
const REMEMBER_ME_KEY = 'simandja_remember_me';

// Keep auth token strictly in JS memory; persistent sessions use HttpOnly cookies issued by the server.
let inMemoryAuthToken: string | null = null;

try {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
  }
} catch {
  // ignore storage restriction
}

export function getAuthPersistPreference(): boolean {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) !== '0';
  } catch {
    return true;
  }
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function setAuthToken(token: string | null, _persist = true) {
  inMemoryAuthToken = token ? token.trim() || null : null;
  try {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(LEGACY_TOKEN_KEY);
      sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = 'dev-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return 'dev-ephemeral';
  }
}

const PUBLIC_CACHEABLE_GET_PATHS = [
  '/api/site-config',
  '/api/custom-pages/public',
  '/api/posts',
  '/api/reports/public-stats',
  '/api/reports/public-map',
  '/api/home-popups/active',
  '/api/maintenance',
];

const PUBLIC_GET_CACHE_TTL_MS = 15_000;
const publicGetCache = new Map<string, { data: unknown; expiresAt: number }>();
const inflightGetMap = new Map<string, Promise<unknown>>();

function isPublicCacheableGet(url: string, method: string): boolean {
  if (method !== 'GET') return false;
  return PUBLIC_CACHEABLE_GET_PATHS.some((p) => url === p || url.startsWith(`${p}?`));
}

export function clearPublicApiCache() {
  publicGetCache.clear();
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = String(options.method || 'GET').toUpperCase();

  // Invalidate client public read cache whenever any mutation happens
  if (method !== 'GET' && method !== 'HEAD') {
    publicGetCache.clear();
  }

  const canUsePublicCache = isPublicCacheableGet(url, method) && !options.signal;
  if (canUsePublicCache) {
    const cached = publicGetCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const inflight = inflightGetMap.get(url);
    if (inflight) {
      return inflight as Promise<T>;
    }
  }

  const exec = async (): Promise<T> => {
    const token = getAuthToken();
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    headers.set('x-device-id', getDeviceId());
    headers.set('x-requested-with', 'XMLHttpRequest');

    let res: Response;
    try {
      res = await fetch(url, {
        credentials: 'include',
        ...options,
        headers,
      });
    } catch (netErr) {
      if (typeof window !== 'undefined' && !(options.signal?.aborted)) {
        window.dispatchEvent(new CustomEvent('simandja:server-down', { detail: { reason: 'network' } }));
      }
      throw netErr;
    }
    if (res.status === 429 && method === 'GET') {
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      res = await fetch(url, {
        credentials: 'include',
        ...options,
        headers,
      });
    }
    const data = await res.json().catch(() => ({}));
    if (
      (res.status === 502 || res.status === 503 || res.status === 504) &&
      typeof window !== 'undefined' &&
      !data?.error
    ) {
      window.dispatchEvent(
        new CustomEvent('simandja:server-down', { detail: { status: res.status } })
      );
    }
    if (!res.ok) {
      const fallbackMsg =
        res.status === 429
          ? 'Server sedang padat sesaat. Silakan tunggu beberapa detik lalu coba lagi.'
          : res.status >= 502 && res.status <= 504
            ? 'Server sedang dalam pemeliharaan atau tidak dapat dijangkau sementara.'
            : 'Terjadi kesalahan pada server.';
      const err = new Error(data.error || fallbackMsg) as Error & {
        status?: number;
        data?: Record<string, unknown>;
      };
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (typeof window !== 'undefined' && url.startsWith('/api/')) {
      window.dispatchEvent(new CustomEvent('simandja:server-up'));
    }
    if (canUsePublicCache) {
      publicGetCache.set(url, {
        data,
        expiresAt: Date.now() + PUBLIC_GET_CACHE_TTL_MS,
      });
    }
    return data as T;
  };

  if (canUsePublicCache) {
    const promise = exec().finally(() => {
      inflightGetMap.delete(url);
    });
    inflightGetMap.set(url, promise);
    return promise;
  }

  return exec();
}

export function compressImageFile(file: File, maxWidth = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxWidth / img.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export interface ProcessedPostImage {
  dataUrl: string;
  width: number;
  height: number;
  originalSizeKb: number;
  compressedSizeKb: number;
  appliedMode: 'cover' | 'smart-fit';
}

export async function processPostCoverImage(
  file: File,
  options?: {
    targetWidth?: number;
    targetHeight?: number;
    maxTargetKb?: number;
    fitMode?: 'auto' | 'cover';
  }
): Promise<ProcessedPostImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const targetW = options?.targetWidth ?? 1200;
  const targetH = options?.targetHeight ?? 750;
  const maxTargetKb = options?.maxTargetKb ?? 190;
  const requestedMode = options?.fitMode ?? 'auto';
  const originalSizeKb = Math.max(1, Math.round(file.size / 1024));

  // Load image with EXIF auto-orientation support when available
  let drawSource: CanvasImageSource;
  let srcW = 0;
  let srcH = 0;
  let closeBitmap: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      drawSource = bitmap;
      srcW = bitmap.width;
      srcH = bitmap.height;
      closeBitmap = () => bitmap.close();
    } catch {
      drawSource = await loadHtmlImageFromFile(file);
      srcW = (drawSource as HTMLImageElement).naturalWidth || (drawSource as HTMLImageElement).width;
      srcH = (drawSource as HTMLImageElement).naturalHeight || (drawSource as HTMLImageElement).height;
    }
  } else {
    drawSource = await loadHtmlImageFromFile(file);
    srcW = (drawSource as HTMLImageElement).naturalWidth || (drawSource as HTMLImageElement).width;
    srcH = (drawSource as HTMLImageElement).naturalHeight || (drawSource as HTMLImageElement).height;
  }

  try {
    if (!srcW || !srcH) {
      throw new Error('Dimensi gambar tidak terbaca. Silakan pilih file gambar lain.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar otomatis.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const srcAspect = srcW / srcH;
    // Landscape photos close to 16:10 look crisp edge-to-edge; portrait/square/flyer/ultrawide
    // use blurred ambient backdrop + full centered sharp photo so nothing gets chopped off.
    const isNearEditorialLandscape = srcAspect >= 1.28 && srcAspect <= 2.05;
    const appliedMode: 'cover' | 'smart-fit' =
      requestedMode === 'cover' || isNearEditorialLandscape ? 'cover' : 'smart-fit';

    if (appliedMode === 'cover') {
      const scale = Math.max(targetW / srcW, targetH / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const offsetX = (targetW - drawW) / 2;
      // Slightly favor upper third so heads/subjects are preserved neatly
      const offsetY = (targetH - drawH) * 0.35;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(drawSource, offsetX, offsetY, drawW, drawH);
    } else {
      // 1. Soft blurred ambient background filling 16:10 cleanly
      const bgScale = Math.max(targetW / srcW, targetH / srcH) * 1.12;
      const bgW = srcW * bgScale;
      const bgH = srcH * bgScale;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.filter = 'blur(26px) brightness(0.72) saturate(1.1)';
      ctx.drawImage(drawSource, (targetW - bgW) / 2, (targetH - bgH) / 2, bgW, bgH);
      ctx.restore();

      // 2. Full uncropped sharp foreground image fitted neatly with subtle padding & shadow
      const padX = Math.round(targetW * 0.03);
      const padY = Math.round(targetH * 0.035);
      const availW = targetW - padX * 2;
      const availH = targetH - padY * 2;
      const fgScale = Math.min(availW / srcW, availH / srcH);
      const fgW = Math.round(srcW * fgScale);
      const fgH = Math.round(srcH * fgScale);
      const fgX = Math.round((targetW - fgW) / 2);
      const fgY = Math.round((targetH - fgH) / 2);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(drawSource, fgX, fgY, fgW, fgH);
      ctx.restore();
    }

    // Iterative quality compression until output fits cleanly under target size
    const qualities = [0.84, 0.78, 0.72, 0.65, 0.58];
    let bestDataUrl = canvas.toDataURL('image/jpeg', qualities[0]);
    const estimateBytes = (dataUrl: string) => {
      const base64Part = dataUrl.split(',')[1] || '';
      return Math.round((base64Part.length * 3) / 4);
    };

    for (const q of qualities) {
      bestDataUrl = canvas.toDataURL('image/jpeg', q);
      if (estimateBytes(bestDataUrl) <= maxTargetKb * 1024) {
        break;
      }
    }

    const compressedSizeKb = Math.max(1, Math.round(estimateBytes(bestDataUrl) / 1024));
    return {
      dataUrl: bestDataUrl,
      width: targetW,
      height: targetH,
      originalSizeKb,
      compressedSizeKb,
      appliedMode,
    };
  } finally {
    if (closeBitmap) closeBitmap();
  }
}

function loadHtmlImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => resolve(img);
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function formatDateIndo(iso: string, withTime = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  if (!withTime) return datePart;
  const timePart = d.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timePart} WIB`;
}

export function getDashboardRouteForRole(role?: UserRole): string {
  if (role === 'super_admin') return '/admin';
  if (role === 'cs') return '/cs';
  if (role === 'admin_kelurahan') return '/admin-kelurahan';
  if (role === 'anggota') return '/anggota';
  return '/dashboard';
}

