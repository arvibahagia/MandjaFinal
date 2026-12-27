import type { ScheduleMemberRow, ShiftCode } from '../types';
import { daysInMonth, DEFAULT_SHIFT_LEGEND, hexToRgb } from './kecamatanSchedule';

export interface SchedulePhotoOcrResult {
  members: ScheduleMemberRow[];
  detectedRows: number;
  detectedColors: { P: number; M: number; L: number; N: number };
  warnings: string[];
}

export interface SchedulePhotoOcrProgress {
  stage: string;
  percent: number;
}

export type ShiftColorMap = Record<ShiftCode, string>;

type Rgb = { r: number; g: number; b: number };

function rgbToHsv({ r, g, b }: Rgb): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  let h = 0;
  if (d !== 0) {
    if (max === rn) {
      h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    } else if (max === gn) {
      h = ((bn - rn) / d + 2) * 60;
    } else {
      h = ((rn - gn) / d + 4) * 60;
    }
  }
  return { h, s, v };
}

/**
 * Jarak warna perseptual (redmean) agar pencocokan warna foto tetap akurat
 * walaupun pencahayaan kamera sedikit berubah.
 */
function colorDistanceSq(a: Rgb, b: Rgb): number {
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
}

function buildShiftClassifier(colorMap?: Partial<ShiftColorMap>) {
  const targets: Array<{ code: ShiftCode; rgb: Rgb; isNeutral: boolean }> = (
    ['P', 'M', 'L', 'N'] as const
  ).map((code) => {
    const hex = colorMap?.[code] || DEFAULT_SHIFT_LEGEND[code].color;
    const [r, g, b] = hexToRgb(hex);
    const { s } = rgbToHsv({ r, g, b });
    return { code, rgb: { r, g, b }, isNeutral: s < 0.18 };
  });

  const hasNeutralTarget = targets.some((t) => t.isNeutral);
  const maxDistSq = 185 * 185;

  return (r: number, g: number, b: number): ShiftCode | null => {
    const { s, v } = rgbToHsv({ r, g, b });
    // Abaikan putih kertas & hitam teks/border
    if (v < 0.18 || (s < 0.08 && v > 0.91)) return null;
    if (!hasNeutralTarget && s < 0.2) return null;

    const px: Rgb = { r, g, b };
    let bestCode: ShiftCode | null = null;
    let bestDist = maxDistSq;
    for (const t of targets) {
      const dist = colorDistanceSq(px, t.rgb);
      if (dist < bestDist) {
        bestDist = dist;
        bestCode = t.code;
      }
    }
    return bestCode;
  };
}

interface Band {
  start: number;
  end: number;
}

function findContiguousBands(
  scores: number[],
  threshold: number,
  minSize: number,
  maxGap = 2
): Band[] {
  const bands: Band[] = [];
  let inBand = false;
  let start = 0;
  let gap = 0;

  for (let i = 0; i < scores.length; i++) {
    if (scores[i] >= threshold) {
      if (!inBand) {
        inBand = true;
        start = i;
      }
      gap = 0;
    } else if (inBand) {
      gap += 1;
      if (gap > maxGap) {
        const end = i - gap;
        if (end - start + 1 >= minSize) {
          bands.push({ start, end });
        }
        inBand = false;
        gap = 0;
      }
    }
  }
  if (inBand) {
    const end = scores.length - 1 - gap;
    if (end - start + 1 >= minSize) {
      bands.push({ start, end });
    }
  }
  return bands;
}

function loadFileToCanvas(file: File, maxWidth = 2200): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxWidth) {
          const ratio = maxWidth / width;
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Browser tidak mendukung Canvas 2D untuk membaca foto.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal memuat foto jadwal. Pastikan format PNG, JPG, atau WebP valid.'));
    };
    img.src = url;
  });
}

function cleanMemberName(raw: string): string {
  return raw
    .replace(/[|¦_~`^[\]{}<>]/g, ' ')
    .replace(/^\s*\d{1,3}[\s.)-]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export async function parseSchedulePhotoLocal(
  file: File,
  year: number,
  month: number,
  onProgress?: (p: SchedulePhotoOcrProgress) => void,
  colorMap?: Partial<ShiftColorMap>
): Promise<SchedulePhotoOcrResult> {
  const warnings: string[] = [];
  const totalDays = daysInMonth(year, month);
  const classifyShiftPixel = buildShiftClassifier(colorMap);

  onProgress?.({ stage: 'Memuat & menyiapkan foto jadwal...', percent: 10 });
  const canvas = await loadFileToCanvas(file);
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Tidak dapat membaca piksel gambar.');
  }
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  onProgress?.({ stage: 'Mendeteksi area tabel & warna shift...', percent: 22 });

  // 1. Hitung kepadatan piksel berwarna shift per baris (scan tiap baris y agar garis tipis 1px tidak terlewat)
  const rowColoredCount = new Array<number>(height).fill(0);
  const colColoredCount = new Array<number>(width).fill(0);
  const stepX = width > 1600 ? 2 : 1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += stepX) {
      const idx = rowOffset + x * 4;
      const code = classifyShiftPixel(data[idx], data[idx + 1], data[idx + 2]);
      if (code) {
        rowColoredCount[y] += stepX;
        colColoredCount[x] += 1;
      }
    }
  }
  if (stepX === 2) {
    for (let x = 1; x < width; x += 2) colColoredCount[x] = colColoredCount[x - 1];
  }

  // Cari batas horizontal grid warna (kolom tanggal 1..N)
  const maxColColor = Math.max(...colColoredCount, 1);
  const colThreshold = Math.max(height * 0.08, maxColColor * 0.28);
  const colBands = findContiguousBands(
    colColoredCount,
    colThreshold,
    Math.max(8, Math.round(width * 0.01)),
    8
  );

  // Cari batas vertikal area berwarna (dengan maxGap = 0 agar garis border 1-2px langsung memisah baris)
  const maxRowColor = Math.max(...rowColoredCount, 1);
  const rowThreshold = Math.max(width * 0.14, maxRowColor * 0.34);
  let rowBands = findContiguousBands(
    rowColoredCount,
    rowThreshold,
    Math.max(6, Math.round(height * 0.012)),
    0
  );

  if (rowBands.length === 0 || colBands.length === 0) {
    throw new Error(
      'Warna tabel jadwal (Hijau/Merah/Kuning/Biru) tidak terdeteksi. Pastikan foto lurus, terang, tidak miring, dan tabel berwarna terlihat jelas.'
    );
  }

  const gridX0 = colBands[0].start;
  const gridX1 = colBands[colBands.length - 1].end;
  const gridWidth = gridX1 - gridX0 + 1;

  if (gridWidth < width * 0.3) {
    warnings.push(
      'Area kolom tanggal tampak cukup sempit. Periksa kembali hasil pemetaan kolom di tabel.'
    );
  }

  // 1b. Pecah band yang tergabung (karena garis border antar baris sangat tipis 1px / terkompresi JPEG)
  // menggunakan tinggi baris satuan (unit row height = persentil terbawah dari band yang terdeteksi).
  const sortedHeights = rowBands
    .map((b) => b.end - b.start + 1)
    .sort((a, b) => a - b);
  const unitH = sortedHeights[0] || 16;

  const splitRows: Band[] = [];
  for (const band of rowBands) {
    const bh = band.end - band.start + 1;
    const count = Math.max(1, Math.round(bh / unitH));
    if (count === 1 || bh < unitH * 1.6) {
      splitRows.push(band);
    } else {
      const subH = bh / count;
      for (let j = 0; j < count; j++) {
        const s = Math.round(band.start + j * subH);
        const e = Math.round(band.start + (j + 1) * subH) - 1;
        if (e >= s) splitRows.push({ start: s, end: e });
      }
    }
  }
  rowBands = splitRows;

  // Filter band anomali yang terlalu tipis (noise/legend) atau jauh lebih tebal dari baris normal
  const heights = rowBands.map((b) => b.end - b.start + 1).sort((a, b) => a - b);
  const medianRowH = heights[Math.floor(heights.length / 2)] || 16;
  rowBands = rowBands.filter((b) => {
    const bh = b.end - b.start + 1;
    return bh >= Math.max(6, medianRowH * 0.45) && bh <= medianRowH * 2.2;
  });

  if (rowBands.length === 0) {
    throw new Error('Baris anggota tidak dapat dipisahkan dari foto. Coba potong (crop) foto agar hanya menampilkan tabel jadwal.');
  }

  // 2. Deteksi warna shift untuk setiap sel (baris × tanggal 1..totalDays)
  const colWidth = gridWidth / totalDays;
  const colorTotals = { P: 0, M: 0, L: 0, N: 0 };
  const rowsData: Array<{
    band: Band;
    days: ShiftCode[];
    pppkPw: boolean;
  }> = [];

  for (const band of rowBands) {
    const rowH = band.end - band.start + 1;
    const yStart = Math.floor(band.start + rowH * 0.22);
    const yEnd = Math.ceil(band.end - rowH * 0.22);
    const days: ShiftCode[] = [];

    for (let d = 0; d < totalDays; d++) {
      const cellX0 = gridX0 + d * colWidth;
      const cellX1 = gridX0 + (d + 1) * colWidth;
      const xStart = Math.floor(cellX0 + colWidth * 0.22);
      const xEnd = Math.ceil(cellX1 - colWidth * 0.22);

      const votes = { P: 0, M: 0, L: 0, N: 0 };
      for (let y = yStart; y <= yEnd; y++) {
        if (y < 0 || y >= height) continue;
        const rowOffset = y * width * 4;
        for (let x = xStart; x <= xEnd; x++) {
          if (x < 0 || x >= width) continue;
          const idx = rowOffset + x * 4;
          const c = classifyShiftPixel(data[idx], data[idx + 1], data[idx + 2]);
          if (c) votes[c] += 1;
        }
      }

      let winner: ShiftCode = 'L';
      let best = -1;
      for (const code of ['P', 'M', 'L', 'N'] as const) {
        if (votes[code] > best) {
          best = votes[code];
          winner = code;
        }
      }
      if (best <= 0) winner = 'L';
      days.push(winner);
      colorTotals[winner] += 1;
    }

    // Deteksi arsiran abu-abu pada kolom NAMA (indikasi PPPK PW)
    let pppkPw = false;
    if (gridX0 > 24) {
      const nameSampleX0 = Math.floor(gridX0 * 0.22);
      const nameSampleX1 = Math.floor(gridX0 * 0.92);
      let lumSum = 0;
      let lumCount = 0;
      for (let y = yStart; y <= yEnd; y += 2) {
        if (y < 0 || y >= height) continue;
        const rowOffset = y * width * 4;
        for (let x = nameSampleX0; x <= nameSampleX1; x += 2) {
          if (x < 0 || x >= width) continue;
          const idx = rowOffset + x * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const { s, v } = rgbToHsv({ r, g, b });
          // Abaikan piksel teks hitam pekat
          if (v > 0.35 && s < 0.2) {
            lumSum += v;
            lumCount += 1;
          }
        }
      }
      if (lumCount > 10) {
        const avgV = lumSum / lumCount;
        // Abu-abu PPPK PW biasanya memiliki brightness sekitar 0.62–0.88
        pppkPw = avgV < 0.89 && avgV > 0.52;
      }
    }

    rowsData.push({ band, days, pppkPw });
  }

  // 3. Crop kolom NAMA di sebelah kiri grid warna lalu baca memakai Tesseract.js lokal
  let names: string[] = rowsData.map((_, i) => `ANGGOTA ${i + 1}`);
  if (gridX0 >= 30) {
    try {
      onProgress?.({ stage: 'Memuat mesin OCR lokal (Tesseract.js)...', percent: 38 });
      const { createWorker } = await import('tesseract.js');

      const cropY0 = Math.max(0, rowBands[0].start - Math.round(medianRowH * 0.35));
      const cropY1 = Math.min(height - 1, rowBands[rowBands.length - 1].end + Math.round(medianRowH * 0.35));
      const cropW = Math.max(10, Math.floor(gridX0));
      const cropH = Math.max(10, cropY1 - cropY0 + 1);

      const scale = cropW < 360 ? 2 : 1.5;
      const nameCanvas = document.createElement('canvas');
      nameCanvas.width = Math.round(cropW * scale);
      nameCanvas.height = Math.round(cropH * scale);
      const nctx = nameCanvas.getContext('2d', { willReadFrequently: true });

      if (nctx) {
        nctx.fillStyle = '#ffffff';
        nctx.fillRect(0, 0, nameCanvas.width, nameCanvas.height);
        nctx.drawImage(canvas, 0, cropY0, cropW, cropH, 0, 0, nameCanvas.width, nameCanvas.height);

        // Tingkatkan kontras grayscale agar nama tajam terbaca Tesseract
        const nImg = nctx.getImageData(0, 0, nameCanvas.width, nameCanvas.height);
        const nd = nImg.data;
        for (let i = 0; i < nd.length; i += 4) {
          const gray = 0.299 * nd[i] + 0.587 * nd[i + 1] + 0.114 * nd[i + 2];
          // Angkat background abu-abu menjadi putih, pertajam teks gelap
          const val = gray > 155 ? 255 : Math.max(0, Math.min(255, (gray - 60) * 2.2));
          nd[i] = val;
          nd[i + 1] = val;
          nd[i + 2] = val;
        }
        nctx.putImageData(nImg, 0, 0);

        const worker = await createWorker('eng', 1, {
          logger: (m: { status?: string; progress?: number }) => {
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              onProgress?.({
                stage: `Membaca nama anggota... ${Math.round(m.progress * 100)}%`,
                percent: Math.min(95, 45 + Math.round(m.progress * 50)),
              });
            }
          },
        });

        try {
          const ocrResult = await worker.recognize(nameCanvas);
          const pageData = ocrResult?.data as {
            lines?: Array<{ text: string; bbox: { y0: number; y1: number } }>;
            blocks?: Array<{
              paragraphs?: Array<{
                lines?: Array<{ text: string; bbox: { y0: number; y1: number } }>;
              }>;
            }>;
            text?: string;
          };
          const extractedLines: Array<{ text: string; bbox: { y0: number; y1: number } }> = [];
          if (Array.isArray(pageData?.blocks)) {
            for (const block of pageData.blocks) {
              for (const para of block.paragraphs || []) {
                for (const line of para.lines || []) {
                  if (line?.bbox) extractedLines.push(line);
                }
              }
            }
          }
          const textLines =
            extractedLines.length > 0
              ? extractedLines
              : Array.isArray(pageData?.lines)
                ? pageData.lines
                : [];

          if (textLines.length > 0) {
            const matchedNames = rowsData.map((row, idx) => {
              const rowMidY = ((row.band.start + row.band.end) / 2 - cropY0) * scale;
              const rowTol = Math.max(12, ((row.band.end - row.band.start + 1) * scale) * 0.65);

              let bestText = '';
              let bestDist = rowTol;
              for (const line of textLines) {
                const lMidY = (line.bbox.y0 + line.bbox.y1) / 2;
                const dist = Math.abs(lMidY - rowMidY);
                if (dist <= bestDist) {
                  const cleaned = cleanMemberName(line.text || '');
                  if (cleaned.length >= 2) {
                    bestDist = dist;
                    bestText = cleaned;
                  }
                }
              }
              return bestText || `ANGGOTA ${idx + 1}`;
            });
            names = matchedNames;
          } else if (ocrResult?.data?.text) {
            const fallbackLines = ocrResult.data.text
              .split('\n')
              .map(cleanMemberName)
              .filter((t) => t.length >= 2);
            if (fallbackLines.length > 0) {
              names = rowsData.map((_, idx) => fallbackLines[idx] || `ANGGOTA ${idx + 1}`);
            }
          }
        } finally {
          await worker.terminate();
        }
      }
    } catch {
      warnings.push(
        'Nama anggota tidak terbaca otomatis oleh Tesseract.js (kemungkinan koneksi CDN terhambat), tetapi seluruh warna shift berhasil dideteksi. Silakan lengkapi nama di tabel.'
      );
    }
  } else {
    warnings.push(
      'Kolom NAMA di sebelah kiri warna shift tidak terlihat. Silakan isi nama anggota secara manual di tabel.'
    );
  }

  onProgress?.({ stage: 'Menyusun tabel jadwal...', percent: 100 });

  const unreadCount = names.filter((n, i) => n === `ANGGOTA ${i + 1}`).length;
  if (unreadCount > 0 && unreadCount < names.length) {
    warnings.push(`${unreadCount} baris nama perlu diperiksa/dilengkapi secara manual.`);
  }

  const members: ScheduleMemberRow[] = rowsData.map((r, idx) => ({
    no: idx + 1,
    nama: names[idx] || `ANGGOTA ${idx + 1}`,
    pppkPw: r.pppkPw,
    days: r.days,
  }));

  return {
    members,
    detectedRows: members.length,
    detectedColors: colorTotals,
    warnings,
  };
}
