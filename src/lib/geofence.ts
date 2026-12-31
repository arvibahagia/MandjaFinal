import type { Kelurahan } from '../types';

export interface MandalajatiGeofenceArea {
  kelurahan: Kelurahan;
  lat: number;
  lng: number;
  radiusKm: number;
}

export interface OfficeGeofencePoint {
  id: string;
  officeName: string;
  kelurahan: Kelurahan;
  lat: number;
  lng: number;
  radiusMeters: number;
}

// Radius ketat absensi: harus sangat dekat dengan Kantor Kecamatan atau Kantor Kelurahan
export const OFFICE_GEOFENCE_RADIUS_METERS = 100;
export const MAX_GPS_ACCURACY_BUFFER_METERS = 25;
export const MAX_ALLOWED_GPS_ACCURACY_METERS = 100;

// Koordinat resmi Kantor Kecamatan Mandalajati & 4 Kantor Kelurahan (Kota Bandung)
export const MANDALAJATI_OFFICE_POINTS: OfficeGeofencePoint[] = [
  {
    id: 'kantor-kecamatan-mandalajati',
    officeName: 'Kantor Kecamatan Mandalajati',
    kelurahan: 'Karangpamulang',
    lat: -6.895217,
    lng: 107.677077,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-pasir-impun',
    officeName: 'Kantor Kelurahan Pasir Impun',
    kelurahan: 'Pasir Impun',
    lat: -6.894955,
    lng: 107.677378,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-karangpamulang',
    officeName: 'Kantor Kelurahan Karangpamulang',
    kelurahan: 'Karangpamulang',
    lat: -6.8984,
    lng: 107.6742,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-jatihandap',
    officeName: 'Kantor Kelurahan Jatihandap',
    kelurahan: 'Jatihandap',
    lat: -6.89397,
    lng: 107.66537,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
  {
    id: 'kantor-kelurahan-sindangjaya',
    officeName: 'Kantor Kelurahan Sindangjaya',
    kelurahan: 'Sindangjaya',
    lat: -6.90033,
    lng: 107.68362,
    radiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
  },
];

export const MANDALAJATI_GEOFENCE_AREAS: MandalajatiGeofenceArea[] = [
  { kelurahan: 'Jatihandap', lat: -6.89397, lng: 107.66537, radiusKm: 0.1 },
  { kelurahan: 'Karangpamulang', lat: -6.8984, lng: 107.6742, radiusKm: 0.1 },
  { kelurahan: 'Pasir Impun', lat: -6.894955, lng: 107.677378, radiusKm: 0.1 },
  { kelurahan: 'Sindangjaya', lat: -6.90033, lng: 107.68362, radiusKm: 0.1 },
];

export const MANDALAJATI_DISTRICT_CENTER = {
  lat: -6.895217,
  lng: 107.677077,
  radiusKm: 0.1,
};

// Batas geografis ketat wilayah Kecamatan Mandalajati (4 Kelurahan + margin tepi tipis)
export const MANDALAJATI_MAP_BOUNDS: [[number, number], [number, number]] = [
  [-6.912, 107.656], // Barat Daya (SW)
  [-6.876, 107.696], // Timur Laut (NE)
];
export const MANDALAJATI_MAP_MIN_ZOOM = 13;

export interface GeofenceCheckResult {
  inside: boolean;
  nearestKelurahan: Kelurahan;
  nearestOfficeName: string;
  distanceMeters: number;
  distanceKm: number;
  minRadiusMeters?: number;
  maxRadiusMeters: number;
  tooClose?: boolean;
  accuracyMeters?: number;
  accuracyTooLow?: boolean;
}

export interface GpsSample {
  lat: number;
  lng: number;
  accuracy: number | null;
  altitude: number | null;
  altitudeAccuracy: number | null;
  speed: number | null;
  heading: number | null;
  timestamp: number;
}

export interface FakeGpsAnalysis {
  suspected: boolean;
  reasons: string[];
  primaryReason?: string;
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistanceIndo(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function checkMandalajatiGeofence(
  lat: number,
  lng: number,
  accuracyMeters?: number,
  bounds?: { minRadiusMeters?: number; maxRadiusMeters?: number }
): GeofenceCheckResult {
  const validAccuracy =
    typeof accuracyMeters === 'number' && Number.isFinite(accuracyMeters) && accuracyMeters >= 0
      ? accuracyMeters
      : undefined;

  const accuracyTooLow =
    validAccuracy !== undefined && validAccuracy > MAX_ALLOWED_GPS_ACCURACY_METERS;

  const accuracyBufferMeters =
    validAccuracy !== undefined && !accuracyTooLow
      ? Math.min(MAX_GPS_ACCURACY_BUFFER_METERS, validAccuracy)
      : 0;

  const effectiveMinRadius =
    typeof bounds?.minRadiusMeters === 'number' && Number.isFinite(bounds.minRadiusMeters)
      ? Math.max(0, Math.round(bounds.minRadiusMeters))
      : 0;
  const overrideMaxRadius =
    typeof bounds?.maxRadiusMeters === 'number' && Number.isFinite(bounds.maxRadiusMeters)
      ? Math.max(10, Math.round(bounds.maxRadiusMeters))
      : undefined;

  let nearestOffice = MANDALAJATI_OFFICE_POINTS[0];
  let minDistMeters = Infinity;
  let insideAnyOffice = false;
  let tooCloseAnyOffice = false;

  for (const office of MANDALAJATI_OFFICE_POINTS) {
    const officeMaxRadius = overrideMaxRadius ?? office.radiusMeters;
    const distMeters = haversineMeters(lat, lng, office.lat, office.lng);
    if (distMeters < minDistMeters) {
      minDistMeters = distMeters;
      nearestOffice = office;
    }
    if (!accuracyTooLow && distMeters <= officeMaxRadius + accuracyBufferMeters) {
      if (effectiveMinRadius > 0 && distMeters < effectiveMinRadius) {
        tooCloseAnyOffice = true;
      } else {
        insideAnyOffice = true;
      }
    }
  }

  const roundedMeters = Number.isFinite(minDistMeters) ? Math.round(minDistMeters) : 999999;

  return {
    inside: insideAnyOffice,
    nearestKelurahan: nearestOffice.kelurahan,
    nearestOfficeName: nearestOffice.officeName,
    distanceMeters: roundedMeters,
    distanceKm: Math.round((roundedMeters / 1000) * 100) / 100,
    minRadiusMeters: effectiveMinRadius,
    maxRadiusMeters: overrideMaxRadius ?? nearestOffice.radiusMeters,
    tooClose: !insideAnyOffice && tooCloseAnyOffice,
    accuracyMeters: validAccuracy !== undefined ? Math.round(validAccuracy) : undefined,
    accuracyTooLow,
  };
}

function countDecimalPlaces(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const str = String(value);
  if (str.includes('e') || str.includes('E')) return 6;
  const idx = str.indexOf('.');
  return idx === -1 ? 0 : str.length - idx - 1;
}

export function isGeolocationApiTampered(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return false;
    const geo = navigator.geolocation;
    const getPosStr = Function.prototype.toString.call(geo.getCurrentPosition);
    const watchPosStr = Function.prototype.toString.call(geo.watchPosition);
    if (!getPosStr.includes('[native code]') || !watchPosStr.includes('[native code]')) {
      return true;
    }
    const proto = Object.getPrototypeOf(geo);
    if (proto && proto.getCurrentPosition !== geo.getCurrentPosition) {
      return true;
    }
    if (proto && proto.watchPosition !== geo.watchPosition) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function analyzeFakeGpsSamples(
  samples: GpsSample[],
  apiTampered = false
): FakeGpsAnalysis {
  const reasons: string[] = [];

  if (apiTampered) {
    reasons.push('API lokasi perangkat terdeteksi dimodifikasi (ekstensi/script Fake GPS).');
  }

  if (!Array.isArray(samples) || samples.length === 0) {
    return {
      suspected: reasons.length > 0,
      reasons,
      primaryReason: reasons[0],
    };
  }

  const now = Date.now();

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) {
      reasons.push('Format koordinat GPS tidak valid.');
      break;
    }

    // 1. Akurasi buatan / terlalu sempurna (<= 1 meter atau 0): ciri kuat Mock Location / DevTools
    if (s.accuracy === null || !Number.isFinite(s.accuracy) || s.accuracy <= 1) {
      reasons.push(
        `Akurasi GPS tidak wajar (${s.accuracy ?? 0} m), terindikasi aplikasi Fake GPS / Mock Location.`
      );
      break;
    }

    // 2. Timestamp dimanipulasi / basi (> 45 detik selisih dari waktu nyata)
    if (Number.isFinite(s.timestamp) && Math.abs(now - s.timestamp) > 45_000) {
      reasons.push('Timestamp GPS tidak sinkron dengan waktu nyata (indikasi lokasi palsu/cache).');
      break;
    }

    // 3. Ketinggian 0 mdpl persis di wilayah Bandung (~700-850 mdpl): ciri khas aplikasi Mock Location Android
    if (
      typeof s.altitude === 'number' &&
      Number.isFinite(s.altitude) &&
      Math.abs(s.altitude) < 10 &&
      (s.altitudeAccuracy === null || s.altitudeAccuracy === 0)
    ) {
      reasons.push(
        'Data elevasi GPS tidak wajar (0 mdpl untuk wilayah Bandung), terindikasi Mock Location / Fake GPS.'
      );
      break;
    }

    // 4. Kecepatan gerak tidak masuk akal saat absen (> 45 m/s atau > 162 km/jam)
    if (typeof s.speed === 'number' && Number.isFinite(s.speed) && s.speed > 45) {
      reasons.push('Kecepatan pergerakan GPS tidak wajar saat absensi (indikasi spoofing).');
      break;
    }

    // 5. Koordinat bulat hasil input manual (<= 3 angka di belakang koma pada lintang & bujur)
    if (countDecimalPlaces(s.lat) <= 3 && countDecimalPlaces(s.lng) <= 3) {
      reasons.push('Koordinat terlalu bulat seperti hasil input manual Fake GPS.');
      break;
    }
  }

  // 6. Cek anomali antar sampel (teleportasi / mundur waktu / pola statis identik buatan)
  if (samples.length >= 2) {
    let identicalCoordsCount = 0;
    for (let i = 1; i < samples.length; i++) {
      const prev = samples[i - 1];
      const curr = samples[i];
      const dtMs = curr.timestamp - prev.timestamp;
      if (dtMs < -1000) {
        reasons.push('Urutan waktu GPS tidak konsisten (indikasi manipulasi lokasi).');
        break;
      }
      const distMeters = haversineMeters(prev.lat, prev.lng, curr.lat, curr.lng);
      const dtSec = Math.max(0.25, Math.abs(dtMs) / 1000);
      if (distMeters > 80 && distMeters / dtSec > 40) {
        reasons.push(
          `Terdeteksi lompatan lokasi tidak wajar (${Math.round(distMeters)} m dalam ${dtSec.toFixed(1)} dtk, indikasi Fake GPS).`
        );
        break;
      }
      if (
        prev.lat === curr.lat &&
        prev.lng === curr.lng &&
        prev.accuracy === curr.accuracy &&
        dtMs >= 400
      ) {
        identicalCoordsCount++;
      }
    }

    const latest = samples[samples.length - 1];
    if (
      samples.length >= 3 &&
      identicalCoordsCount >= 2 &&
      latest.accuracy !== null &&
      latest.accuracy <= 5 &&
      (latest.altitude === 0 || (latest.speed === 0 && latest.heading === 0))
    ) {
      reasons.push(
        'Koordinat GPS statis sempurna tanpa fluktuasi sinyal satelit (indikasi aplikasi Fake GPS).'
      );
    }
  }

  return {
    suspected: reasons.length > 0,
    reasons,
    primaryReason: reasons[0],
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar kamera.'));
    img.src = src;
  });
}

interface CropRegion {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

interface DetectedFaceBox {
  boundingBox: { x: number; y: number; width: number; height: number };
}

interface BrowserFaceDetector {
  detect(image: HTMLImageElement): Promise<DetectedFaceBox[]>;
}

async function detectPrimaryFaceBox(img: HTMLImageElement): Promise<CropRegion | null> {
  try {
    const DetectorCtor = (
      window as unknown as {
        FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => BrowserFaceDetector;
      }
    ).FaceDetector;
    if (!DetectorCtor) return null;
    const detector = new DetectorCtor({ fastMode: true, maxDetectedFaces: 2 });
    const faces = await detector.detect(img);
    if (!Array.isArray(faces) || faces.length === 0) {
      return { sx: -1, sy: -1, sw: 0, sh: 0 };
    }
    const primary = faces.reduce((best, curr) =>
      curr.boundingBox.width * curr.boundingBox.height >
      best.boundingBox.width * best.boundingBox.height
        ? curr
        : best
    );
    const { x, y, width, height } = primary.boundingBox;
    const padX = width * 0.08;
    const padY = height * 0.08;
    const sx = Math.max(0, x - padX);
    const sy = Math.max(0, y - padY);
    const sw = Math.min(img.width - sx, width + padX * 2);
    const sh = Math.min(img.height - sy, height + padY * 2);
    if (sw < 30 || sh < 30) return null;
    return { sx, sy, sw, sh };
  } catch {
    return null;
  }
}

function sampleFaceFeatures(
  img: HTMLImageElement,
  size = 16,
  crop?: CropRegion | null
): { lumas: number[]; edges: number[] } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { lumas: [], edges: [] };

  const sx = crop && crop.sw > 0 ? crop.sx : img.width * 0.2;
  const sy = crop && crop.sh > 0 ? crop.sy : img.height * 0.16;
  const sw = crop && crop.sw > 0 ? crop.sw : img.width * 0.6;
  const sh = crop && crop.sh > 0 ? crop.sh : img.height * 0.62;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const lumas: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    lumas.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  const edges: number[] = [];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const idx = y * size + x;
      const gx = lumas[idx + 1] - lumas[idx - 1];
      const gy = lumas[idx + size] - lumas[idx - size];
      edges.push(Math.sqrt(gx * gx + gy * gy));
    }
  }
  return { lumas, edges };
}

function pearsonCorrelation(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  const meanA = a.reduce((s, v) => s + v, 0) / a.length;
  const meanB = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const denom = Math.sqrt(denA * denB);
  return denom > 0 ? num / denom : 0;
}

function normalizedZDiff(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 1;
  const meanA = a.reduce((s, v) => s + v, 0) / a.length;
  const meanB = b.reduce((s, v) => s + v, 0) / b.length;
  const stdA = Math.sqrt(a.reduce((s, v) => s + (v - meanA) ** 2, 0) / a.length) || 1;
  const stdB = Math.sqrt(b.reduce((s, v) => s + (v - meanB) ** 2, 0) / b.length) || 1;
  let diffSum = 0;
  for (let i = 0; i < a.length; i++) {
    diffSum += Math.abs((a[i] - meanA) / stdA - (b[i] - meanB) / stdB);
  }
  return diffSum / a.length;
}

export async function verifyCameraSnapshot(
  dataUrl: string
): Promise<{ valid: boolean; reason?: string }> {
  try {
    const img = await loadImageElement(dataUrl);
    if (img.width < 120 || img.height < 120) {
      return { valid: false, reason: 'Resolusi tangkapan kamera terlalu kecil.' };
    }
    const { lumas } = sampleFaceFeatures(img, 16, null);
    if (lumas.length === 0) {
      return { valid: false, reason: 'Tidak dapat membaca piksel gambar kamera.' };
    }
    const mean = lumas.reduce((acc, v) => acc + v, 0) / lumas.length;
    const variance =
      lumas.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / lumas.length;
    const stdDev = Math.sqrt(variance);
    if (mean < 28) {
      return {
        valid: false,
        reason: 'Gambar terlalu gelap/lensa tertutup. Arahkan wajah ke tempat terang.',
      };
    }
    if (mean > 242) {
      return {
        valid: false,
        reason: 'Gambar terlalu silau/putih. Kurangi backlight di belakang wajah.',
      };
    }
    if (stdDev < 12) {
      return {
        valid: false,
        reason: 'Kontras wajah tidak terdeteksi (kamera tertutup, dinding kosong, atau buram).',
      };
    }
    const faceBox = await detectPrimaryFaceBox(img);
    if (faceBox && faceBox.sw === 0) {
      return {
        valid: false,
        reason: 'Wajah tidak terdeteksi pada kamera. Posisikan wajah tepat di depan kamera.',
      };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Tidak dapat menganalisis gambar kamera.' };
  }
}

export async function compareFaceSnapshots(
  baselineUrl: string,
  liveUrl: string
): Promise<{ matched: boolean; similarity: number; reason?: string }> {
  const liveCheck = await verifyCameraSnapshot(liveUrl);
  if (!liveCheck.valid) {
    return { matched: false, similarity: 0, reason: liveCheck.reason };
  }
  if (!baselineUrl || !baselineUrl.startsWith('data:image/')) {
    return {
      matched: false,
      similarity: 0,
      reason: 'Sampel wajah terdaftar belum ditemukan. Silakan lakukan pendaftaran wajah ulang.',
    };
  }

  try {
    const [baseImg, liveImg] = await Promise.all([
      loadImageElement(baselineUrl),
      loadImageElement(liveUrl),
    ]);
    const [baseBox, liveBox] = await Promise.all([
      detectPrimaryFaceBox(baseImg),
      detectPrimaryFaceBox(liveImg),
    ]);

    if (liveBox && liveBox.sw === 0) {
      return {
        matched: false,
        similarity: 0,
        reason: 'Wajah tidak terdeteksi pada foto absensi. Hadapkan wajah penuh ke kamera.',
      };
    }

    const featA = sampleFaceFeatures(baseImg, 16, baseBox && baseBox.sw > 0 ? baseBox : null);
    const featB = sampleFaceFeatures(liveImg, 16, liveBox && liveBox.sw > 0 ? liveBox : null);
    if (featA.lumas.length !== featB.lumas.length || featA.lumas.length === 0) {
      return {
        matched: false,
        similarity: 0,
        reason: 'Gagal membandingkan fitur wajah. Silakan ambil ulang foto wajah.',
      };
    }

    const lumaCorr = pearsonCorrelation(featA.lumas, featB.lumas);
    const edgeCorr = pearsonCorrelation(featA.edges, featB.edges);
    const zDiff = normalizedZDiff(featA.lumas, featB.lumas);

    const lumaScore = Math.max(0, Math.min(1, lumaCorr));
    const edgeScore = Math.max(0, Math.min(1, edgeCorr));
    const zScore = Math.max(0, Math.min(1, 1 - zDiff / 1.5));
    const combined = lumaScore * 0.5 + edgeScore * 0.3 + zScore * 0.2;
    const similarityPct = Math.round(combined * 100);

    if (lumaCorr < 0.5 || edgeCorr < 0.35 || zDiff > 0.85 || similarityPct < 65) {
      return {
        matched: false,
        similarity: similarityPct,
        reason: `Wajah tidak sesuai dengan sampel terdaftar (kecocokan ${similarityPct}%, minimal 65%). Tidak dapat absen. Gunakan wajah pemilik akun yang menghadap lurus ke kamera.`,
      };
    }
    return {
      matched: true,
      similarity: Math.max(65, similarityPct),
    };
  } catch {
    return {
      matched: false,
      similarity: 0,
      reason: 'Verifikasi wajah gagal diproses. Silakan ambil ulang foto wajah yang jelas.',
    };
  }
}
