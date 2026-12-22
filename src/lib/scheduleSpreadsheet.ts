import type { ScheduleMemberRow, ShiftCode, UnitShiftSchedule } from '../types';
import { daysInMonth, formatMonthYearIndo } from './kecamatanSchedule';

export interface SpreadsheetImportResult {
  members: ScheduleMemberRow[];
  detectedDays: number;
  warnings: string[];
  fileType: 'xlsx' | 'csv';
}

const SKIP_NAME_PATTERNS = [
  /^catatan\b/i,
  /^keterangan\b/i,
  /^mengetahui\b/i,
  /^kasi\.?\s/i,
  /^nip\.?\s/i,
  /^camat\b/i,
  /^lurah\b/i,
  /^jumlah\b/i,
  /^total\b/i,
  /^jadwal\s+piket/i,
  /^tanggal\b/i,
  /^nama(\s+lengkap|\s+anggota)?$/i,
  /^no\.?$/i,
  /^bulan\b/i,
];

function parseShiftCodeFromText(raw: unknown): ShiftCode | null {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[.\-_]/g, ' ')
    .replace(/\s+/g, ' ');
  if (!s) return null;
  if (s === 'P' || s === 'PAGI' || s === 'MASUK PAGI' || s === 'PIKET PAGI' || s === 'SHIFT PAGI') {
    return 'P';
  }
  if (
    s === 'M' ||
    s === 'MALAM' ||
    s === 'MASUK MALAM' ||
    s === 'PIKET MALAM' ||
    s === 'SHIFT MALAM'
  ) {
    return 'M';
  }
  if (s === 'L' || s === 'LIBUR' || s === 'LEPAS' || s === 'LEPAS PIKET' || s === 'OFF') {
    return 'L';
  }
  if (s === 'N' || s === 'NS' || s === 'NON SHIFT' || s === 'NONSHIFT') {
    return 'N';
  }
  // Single leading letter fallback only for compact codes like "P1" / "M*"
  if (/^P\s*\d*$/.test(s)) return 'P';
  if (/^M\s*\d*$/.test(s)) return 'M';
  if (/^L\s*\d*$/.test(s)) return 'L';
  if (/^N\s*\d*$/.test(s)) return 'N';
  return null;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function normalizeHexColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '').toUpperCase();
  if (!/^[0-9A-F]{6,8}$/.test(cleaned)) return null;
  return cleaned.slice(-6);
}

function parseShiftCodeFromHex(rawHex: string | null | undefined): ShiftCode | null {
  const hex = normalizeHexColor(rawHex);
  if (!hex) return null;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return null;
  const { h, s, l } = rgbToHsl(r, g, b);
  if (s < 0.22 || l > 0.96 || l < 0.08) return null;
  // Red / Rose
  if (h <= 22 || h >= 335) return 'M';
  // Yellow / Amber
  if (h > 22 && h <= 68) return 'L';
  // Lime / Green
  if (h > 68 && h <= 165) return 'P';
  // Cyan / Sky / Blue
  if (h > 165 && h <= 255) return 'N';
  return null;
}

function isGrayHex(rawHex: string | null | undefined): boolean {
  const hex = normalizeHexColor(rawHex);
  if (!hex) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return false;
  const { s, l } = rgbToHsl(r, g, b);
  return s <= 0.14 && l >= 0.45 && l <= 0.91;
}

// Standard legacy Excel indexed color palette (indices 0..63)
const EXCEL_INDEXED_COLORS: Record<number, string> = {
  0: '000000',
  1: 'FFFFFF',
  2: 'FF0000',
  3: '00FF00',
  4: '0000FF',
  5: 'FFFF00',
  6: 'FF00FF',
  7: '00FFFF',
  8: '000000',
  9: 'FFFFFF',
  10: 'FF0000',
  11: '00FF00',
  12: '0000FF',
  13: 'FFFF00',
  14: 'FF00FF',
  15: '00FFFF',
  16: '800000',
  17: '008000',
  18: '000080',
  19: '808000',
  22: 'C0C0C0',
  23: '808080',
  40: '00CCFF',
  41: 'CCFFFF',
  42: 'CCFFCC',
  43: 'FFFF99',
  44: '99CCFF',
  45: 'FF99CC',
  48: '3366FF',
  49: '33CCCC',
  50: '99CC00',
  51: 'FFCC00',
  52: 'FF9900',
  53: 'FF6600',
  55: '969696',
  57: '339966',
};

const MAX_XLSX_COMPRESSED_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_XLSX_UNCOMPRESSED_BYTES = 30 * 1024 * 1024; // 30 MB

function isSafeZipEntryPath(name: string): boolean {
  if (!name || name.includes('\0') || name.startsWith('/') || name.startsWith('\\')) {
    return false;
  }
  const segments = name.split(/[\\/]+/);
  return !segments.some((seg) => seg === '..');
}

function findZipEntry(files: Record<string, Uint8Array>, targetPath: string): Uint8Array | undefined {
  const normalized = targetPath.replace(/^\/+/, '').toLowerCase();
  for (const [key, data] of Object.entries(files)) {
    if (key.replace(/^\/+/, '').toLowerCase() === normalized) {
      return data;
    }
  }
  return undefined;
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function indexToColLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function parseXmlDocument(bytes: Uint8Array): Document {
  const text = new TextDecoder('utf-8').decode(bytes);
  return new DOMParser().parseFromString(text, 'application/xml');
}

function getElementsByLocalName(parent: Document | Element, localName: string): Element[] {
  const all = parent.getElementsByTagName('*');
  const out: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName) {
      out.push(el);
    }
  }
  return out;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) {
      out.push(child);
    }
  }
  return out;
}

function parseSharedStrings(files: Record<string, Uint8Array>): string[] {
  const bytes = findZipEntry(files, 'xl/sharedStrings.xml');
  if (!bytes) return [];
  const doc = parseXmlDocument(bytes);
  const siList = getElementsByLocalName(doc, 'si');
  return siList.map((si) => {
    const tNodes = getElementsByLocalName(si, 't');
    return tNodes.map((t) => t.textContent || '').join('');
  });
}

function parseCellStyleFillHexes(files: Record<string, Uint8Array>): (string | null)[] {
  const bytes = findZipEntry(files, 'xl/styles.xml');
  if (!bytes) return [];
  const doc = parseXmlDocument(bytes);

  const fillsContainer = getElementsByLocalName(doc, 'fills')[0];
  const fillHexes: (string | null)[] = [];
  if (fillsContainer) {
    const fillNodes = getDirectChildrenByLocalName(fillsContainer, 'fill');
    for (const fillEl of fillNodes) {
      const patternFill = getDirectChildrenByLocalName(fillEl, 'patternFill')[0];
      if (!patternFill) {
        fillHexes.push(null);
        continue;
      }
      const patternType = (patternFill.getAttribute('patternType') || '').toLowerCase();
      if (!patternType || patternType === 'none') {
        fillHexes.push(null);
        continue;
      }
      const fgColor = getDirectChildrenByLocalName(patternFill, 'fgColor')[0];
      const bgColor = getDirectChildrenByLocalName(patternFill, 'bgColor')[0];
      const colorEl = fgColor || bgColor;
      if (!colorEl) {
        fillHexes.push(null);
        continue;
      }
      const rgbAttr = colorEl.getAttribute('rgb');
      const indexedAttr = colorEl.getAttribute('indexed');
      let hex = normalizeHexColor(rgbAttr);
      if (!hex && indexedAttr !== null) {
        const idx = Number(indexedAttr);
        if (Number.isFinite(idx) && EXCEL_INDEXED_COLORS[idx]) {
          hex = EXCEL_INDEXED_COLORS[idx];
        }
      }
      fillHexes.push(hex);
    }
  }

  const cellXfsContainer = getElementsByLocalName(doc, 'cellXfs')[0];
  if (!cellXfsContainer) return [];
  const xfNodes = getDirectChildrenByLocalName(cellXfsContainer, 'xf');
  return xfNodes.map((xf) => {
    const fillId = Number(xf.getAttribute('fillId'));
    if (!Number.isFinite(fillId) || fillId < 0 || fillId >= fillHexes.length) {
      return null;
    }
    return fillHexes[fillId] ?? null;
  });
}

function resolveFirstWorksheetBytes(files: Record<string, Uint8Array>): Uint8Array | undefined {
  const wbBytes = findZipEntry(files, 'xl/workbook.xml');
  const relsBytes = findZipEntry(files, 'xl/_rels/workbook.xml.rels');
  if (wbBytes && relsBytes) {
    const wbDoc = parseXmlDocument(wbBytes);
    const relsDoc = parseXmlDocument(relsBytes);
    const firstSheet = getElementsByLocalName(wbDoc, 'sheet')[0];
    const relId =
      firstSheet?.getAttribute('r:id') ||
      firstSheet?.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id'
      );
    if (relId) {
      const relNodes = getElementsByLocalName(relsDoc, 'Relationship');
      const match = relNodes.find((r) => r.getAttribute('Id') === relId);
      const target = match?.getAttribute('Target');
      if (target) {
        const cleanTarget = target.replace(/^\/+/, '');
        const resolved = cleanTarget.startsWith('xl/') ? cleanTarget : `xl/${cleanTarget}`;
        const hit = findZipEntry(files, resolved);
        if (hit) return hit;
      }
    }
  }
  return findZipEntry(files, 'xl/worksheets/sheet1.xml');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function shouldSkipName(name: string): boolean {
  const cleaned = name.trim();
  if (!cleaned || cleaned.length < 2) return true;
  if (/^\d+$/.test(cleaned)) return true;
  return SKIP_NAME_PATTERNS.some((re) => re.test(cleaned));
}

function parseBoolPppk(raw: unknown): boolean {
  const s = String(raw ?? '')
    .trim()
    .toUpperCase();
  return ['YA', 'Y', 'TRUE', '1', 'PPPK', 'PPPK PW', 'PW', '✓', 'V', 'X'].includes(s);
}

function inferAssignmentType(days: ShiftCode[]): 'shift' | 'non_shift' {
  const nCount = days.filter((d) => d === 'N').length;
  const pmCount = days.filter((d) => d === 'P' || d === 'M').length;
  return nCount >= 5 && pmCount === 0 ? 'non_shift' : 'shift';
}

function normalizeDaysLength(days: ShiftCode[], targetDays: number): ShiftCode[] {
  const out: ShiftCode[] = [];
  for (let i = 0; i < targetDays; i++) {
    out.push(days[i] || 'L');
  }
  return out;
}

function parseCsvText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLines = text.split(/\r?\n/).slice(0, 8).join('\n');
  const commaCount = (firstLines.match(/,/g) || []).length;
  const semiCount = (firstLines.match(/;/g) || []).length;
  const tabCount = (firstLines.match(/\t/g) || []).length;
  const delimiter = tabCount > semiCount && tabCount > commaCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

interface DetectedColumns {
  headerRowIdx: number;
  noColIdx: number;
  nameColIdx: number;
  pppkColIdx: number;
  dayCols: { day: number; colIdx: number }[];
}

function detectHeaderColumns(grid: string[][]): DetectedColumns | null {
  const maxScan = Math.min(grid.length, 15);
  let best: DetectedColumns | null = null;

  for (let r = 0; r < maxScan; r++) {
    const row = grid[r];
    if (!row) continue;

    let noColIdx = -1;
    let nameColIdx = -1;
    let pppkColIdx = -1;
    const dayCols: { day: number; colIdx: number }[] = [];

    for (let c = 0; c < row.length; c++) {
      const cell = String(row[c] ?? '').trim();
      const upper = cell.toUpperCase();

      if (noColIdx === -1 && (upper === 'NO' || upper === 'NO.' || upper === 'NOMOR')) {
        noColIdx = c;
      } else if (
        nameColIdx === -1 &&
        (upper.includes('NAMA') || upper === 'ANGGOTA' || upper === 'PETUGAS' || upper === 'PERSONIL')
      ) {
        nameColIdx = c;
      } else if (
        pppkColIdx === -1 &&
        (upper.includes('PPPK') || upper === 'STATUS' || upper === 'KATEGORI')
      ) {
        pppkColIdx = c;
      }

      if (/^\d{1,2}$/.test(cell)) {
        const dayNum = Number(cell);
        if (dayNum >= 1 && dayNum <= 31 && !dayCols.some((d) => d.day === dayNum)) {
          dayCols.push({ day: dayNum, colIdx: c });
        }
      }
    }

    if (dayCols.length >= 7) {
      if (nameColIdx === -1) {
        // Fallback: column immediately before first day column (or column after NO)
        const firstDayCol = Math.min(...dayCols.map((d) => d.colIdx));
        nameColIdx = noColIdx >= 0 && noColIdx + 1 < firstDayCol ? noColIdx + 1 : Math.max(0, firstDayCol - 1);
      }
      const candidate: DetectedColumns = { headerRowIdx: r, noColIdx, nameColIdx, pppkColIdx, dayCols };
      if (!best || candidate.dayCols.length > best.dayCols.length) {
        best = candidate;
      }
    }
  }

  return best;
}

export async function parseScheduleSpreadsheet(
  file: File,
  targetYear: number,
  targetMonth: number
): Promise<SpreadsheetImportResult> {
  const nameLower = file.name.toLowerCase();
  const targetDays = daysInMonth(targetYear, targetMonth);
  const warnings: string[] = [];

  if (nameLower.endsWith('.xls')) {
    throw new Error(
      'Format .xls lama tidak didukung langsung. Simpan ulang file sebagai .xlsx (Excel Workbook) atau .csv lalu unggah kembali.'
    );
  }

  if (nameLower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const grid = parseCsvText(text);
    const cols = detectHeaderColumns(grid);
    if (!cols) {
      throw new Error(
        'Header tabel jadwal tidak ditemukan pada CSV. Pastikan terdapat kolom NAMA dan kolom tanggal 1 sampai 28/30/31.'
      );
    }

    const sortedDayCols = [...cols.dayCols].sort((a, b) => a.day - b.day);
    const members: ScheduleMemberRow[] = [];

    for (let r = cols.headerRowIdx + 1; r < grid.length; r++) {
      const row = grid[r];
      const rawName = String(row[cols.nameColIdx] ?? '').trim();
      if (shouldSkipName(rawName)) continue;

      const days: ShiftCode[] = [];
      let validCells = 0;
      for (const dc of sortedDayCols) {
        const code = parseShiftCodeFromText(row[dc.colIdx]);
        if (code) {
          days[dc.day - 1] = code;
          validCells++;
        } else {
          days[dc.day - 1] = 'L';
        }
      }
      if (validCells === 0) continue;

      const normDays = normalizeDaysLength(days, targetDays);
      const rawNo = cols.noColIdx >= 0 ? Number(row[cols.noColIdx]) : NaN;
      members.push({
        no: Number.isFinite(rawNo) && rawNo > 0 ? Math.floor(rawNo) : members.length + 1,
        nama: rawName.toUpperCase(),
        pppkPw: cols.pppkColIdx >= 0 ? parseBoolPppk(row[cols.pppkColIdx]) : false,
        assignmentType: inferAssignmentType(normDays),
        days: normDays,
      });
    }

    if (members.length === 0) {
      throw new Error(
        'Tidak ada baris anggota dengan kode jadwal (P/M/L/N) yang terbaca dari file CSV.'
      );
    }

    if (sortedDayCols.length !== targetDays) {
      warnings.push(
        `File berisi ${sortedDayCols.length} kolom tanggal, disesuaikan ke ${targetDays} hari (${formatMonthYearIndo(targetYear, targetMonth)}).`
      );
    }

    return {
      members: members.map((m, idx) => ({ ...m, no: idx + 1 })),
      detectedDays: sortedDayCols.length,
      warnings,
      fileType: 'csv',
    };
  }

  if (!nameLower.endsWith('.xlsx')) {
    throw new Error('Format file belum didukung. Gunakan file Excel (.xlsx) atau CSV (.csv).');
  }

  if (file.size > MAX_XLSX_COMPRESSED_BYTES) {
    throw new Error('Ukuran file Excel melebihi batas maksimal 15 MB.');
  }

  const { unzipSync } = await import('fflate');
  const rawBytes = new Uint8Array(await file.arrayBuffer());

  let totalUncompressed = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(rawBytes, {
      filter(entry) {
        if (!isSafeZipEntryPath(entry.name)) return false;
        const lower = entry.name.toLowerCase();
        const isNeededXml =
          lower.endsWith('.xml') || lower.endsWith('.rels');
        if (!isNeededXml) return false;
        totalUncompressed += entry.originalSize || 0;
        if (totalUncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
          throw new Error('Isi file Excel terlalu besar untuk diproses dengan aman.');
        }
        return true;
      },
    });
  } catch (err) {
    throw new Error(
      err instanceof Error && err.message.includes('terlalu besar')
        ? err.message
        : 'File .xlsx rusak atau tidak dapat dibaca. Pastikan file adalah Excel Workbook (.xlsx) yang valid.'
    );
  }

  const sheetBytes = resolveFirstWorksheetBytes(files);
  if (!sheetBytes) {
    throw new Error('File Excel kosong atau tidak memiliki lembar kerja (sheet).');
  }

  const sharedStrings = parseSharedStrings(files);
  const styleFillHexes = parseCellStyleFillHexes(files);
  const sheetDoc = parseXmlDocument(sheetBytes);
  const rowNodes = getElementsByLocalName(sheetDoc, 'row');

  const maxRows = 300;
  const maxCols = 60;
  const grid: string[][] = [];
  const fillGrid: (string | null)[][] = [];

  for (const rowEl of rowNodes) {
    const rowNumAttr = Number(rowEl.getAttribute('r'));
    const rowIdx = Number.isFinite(rowNumAttr) && rowNumAttr > 0 ? rowNumAttr - 1 : grid.length;
    if (rowIdx >= maxRows) continue;

    while (grid.length <= rowIdx) {
      grid.push([]);
      fillGrid.push([]);
    }

    const cellNodes = getDirectChildrenByLocalName(rowEl, 'c');
    let nextColIdx = 0;

    for (const cellEl of cellNodes) {
      const refAttr = cellEl.getAttribute('r') || '';
      const colMatch = refAttr.match(/^([A-Z]+)\d+$/i);
      const colIdx = colMatch ? colLettersToIndex(colMatch[1].toUpperCase()) : nextColIdx;
      nextColIdx = colIdx + 1;
      if (colIdx < 0 || colIdx >= maxCols) continue;

      const cellType = (cellEl.getAttribute('t') || '').trim();
      const styleIdx = Number(cellEl.getAttribute('s'));

      let text = '';
      if (cellType === 's') {
        const vNode = getDirectChildrenByLocalName(cellEl, 'v')[0];
        const sIdx = Number(vNode?.textContent);
        if (Number.isFinite(sIdx) && sIdx >= 0 && sIdx < sharedStrings.length) {
          text = sharedStrings[sIdx].trim();
        }
      } else if (cellType === 'inlineStr') {
        const tNodes = getElementsByLocalName(cellEl, 't');
        text = tNodes.map((t) => t.textContent || '').join('').trim();
      } else if (cellType === 'b') {
        const vNode = getDirectChildrenByLocalName(cellEl, 'v')[0];
        text = vNode?.textContent?.trim() === '1' ? 'TRUE' : 'FALSE';
      } else {
        const vNode = getDirectChildrenByLocalName(cellEl, 'v')[0];
        text = (vNode?.textContent || '').trim();
      }

      grid[rowIdx][colIdx] = text;
      fillGrid[rowIdx][colIdx] =
        Number.isFinite(styleIdx) && styleIdx >= 0 && styleIdx < styleFillHexes.length
          ? styleFillHexes[styleIdx]
          : null;
    }
  }

  const cols = detectHeaderColumns(grid);
  if (!cols) {
    throw new Error(
      'Header tabel jadwal tidak ditemukan pada Excel. Pastikan terdapat kolom NAMA dan kolom tanggal 1 sampai 28/30/31.'
    );
  }

  const sortedDayCols = [...cols.dayCols].sort((a, b) => a.day - b.day);
  const members: ScheduleMemberRow[] = [];

  for (let r = cols.headerRowIdx + 1; r < grid.length; r++) {
    const rowVals = grid[r] || [];
    const rowFills = fillGrid[r] || [];
    const rawName = String(rowVals[cols.nameColIdx] ?? '').trim();
    if (shouldSkipName(rawName)) continue;

    const days: ShiftCode[] = [];
    let validCells = 0;

    for (const dc of sortedDayCols) {
      const fromText = parseShiftCodeFromText(rowVals[dc.colIdx]);
      const fromFill = fromText ? null : parseShiftCodeFromHex(rowFills[dc.colIdx]);
      const code = fromText || fromFill;
      if (code) {
        days[dc.day - 1] = code;
        validCells++;
      } else {
        days[dc.day - 1] = 'L';
      }
    }

    if (validCells === 0) continue;

    const normDays = normalizeDaysLength(days, targetDays);
    const nameFillGray = isGrayHex(rowFills[cols.nameColIdx]);
    const noFillGray = cols.noColIdx >= 0 ? isGrayHex(rowFills[cols.noColIdx]) : false;
    const pppkFromCol =
      cols.pppkColIdx >= 0 ? parseBoolPppk(rowVals[cols.pppkColIdx]) : false;
    const rawNo = cols.noColIdx >= 0 ? Number(rowVals[cols.noColIdx]) : NaN;

    members.push({
      no: Number.isFinite(rawNo) && rawNo > 0 ? Math.floor(rawNo) : members.length + 1,
      nama: rawName.toUpperCase(),
      pppkPw: pppkFromCol || nameFillGray || noFillGray,
      assignmentType: inferAssignmentType(normDays),
      days: normDays,
    });
  }

  if (members.length === 0) {
    throw new Error(
      'Tidak ada baris anggota yang terbaca dari file Excel. Pastikan terdapat kolom NAMA dan isi kode P/M/L/N atau warna sel Hijau/Merah/Kuning/Biru.'
    );
  }

  if (sortedDayCols.length !== targetDays) {
    warnings.push(
      `File berisi ${sortedDayCols.length} kolom tanggal, disesuaikan ke ${targetDays} hari (${formatMonthYearIndo(targetYear, targetMonth)}).`
    );
  }

  return {
    members: members.map((m, idx) => ({ ...m, no: idx + 1 })),
    detectedDays: sortedDayCols.length,
    warnings,
    fileType: 'xlsx',
  };
}

const SHIFT_STYLE_INDEX: Record<ShiftCode, number> = {
  P: 5,
  M: 6,
  L: 7,
  N: 8,
};

function buildXlsxStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF064E3B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD1D5DB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF84CC16"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEF4444"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFDE047"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF38BDF8"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="9">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="2" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
    <xf numFmtId="0" fontId="2" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="middle"/></xf>
  </cellXfs>
</styleSheet>`;
}

export async function downloadScheduleExcelTemplate(draft: UnitShiftSchedule): Promise<void> {
  const { strToU8, zipSync } = await import('fflate');
  const totalDays = daysInMonth(draft.year, draft.month);

  const rowsToWrite =
    draft.members.length > 0
      ? draft.members
      : [
          {
            no: 1,
            nama: 'CONTOH ANGGOTA',
            pppkPw: false,
            days: Array.from(
              { length: totalDays },
              (_, i) => ['P', 'P', 'M', 'M', 'L', 'L'][i % 6] as ShiftCode
            ),
          },
        ];

  const colXmlParts = [
    '<col min="1" max="1" width="5" customWidth="1"/>',
    '<col min="2" max="2" width="26" customWidth="1"/>',
    '<col min="3" max="3" width="10" customWidth="1"/>',
    `<col min="4" max="${3 + totalDays}" width="4.5" customWidth="1"/>`,
  ];

  const makeInlineCell = (colIdx: number, rowNum: number, value: string, styleIdx: number) =>
    `<c r="${indexToColLetters(colIdx)}${rowNum}" t="inlineStr" s="${styleIdx}"><is><t>${escapeXml(value)}</t></is></c>`;

  const makeNumCell = (colIdx: number, rowNum: number, value: number, styleIdx: number) =>
    `<c r="${indexToColLetters(colIdx)}${rowNum}" s="${styleIdx}"><v>${value}</v></c>`;

  const rowXmlParts: string[] = [];

  // Row 1: Header
  const headerCells = [
    makeInlineCell(0, 1, 'NO', 1),
    makeInlineCell(1, 1, 'NAMA', 1),
    makeInlineCell(2, 1, 'PPPK PW', 1),
    ...Array.from({ length: totalDays }, (_, i) => makeNumCell(3 + i, 1, i + 1, 1)),
  ];
  rowXmlParts.push(`<row r="1">${headerCells.join('')}</row>`);

  // Member rows
  rowsToWrite.forEach((m, idx) => {
    const rowNum = idx + 2;
    const cells = [
      makeNumCell(0, rowNum, idx + 1, m.pppkPw ? 3 : 2),
      makeInlineCell(1, rowNum, m.nama, m.pppkPw ? 4 : 0),
      makeInlineCell(2, rowNum, m.pppkPw ? 'YA' : '', 2),
    ];
    for (let d = 0; d < totalDays; d++) {
      const code = (m.days[d] || 'L') as ShiftCode;
      const styleIdx = SHIFT_STYLE_INDEX[code] ?? SHIFT_STYLE_INDEX.L;
      cells.push(makeInlineCell(3 + d, rowNum, code, styleIdx));
    }
    rowXmlParts.push(`<row r="${rowNum}">${cells.join('')}</row>`);
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>${colXmlParts.join('')}</cols>
  <sheetData>${rowXmlParts.join('')}</sheetData>
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Jadwal Piket" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipped = zipSync({
    '[Content_Types].xml': strToU8(contentTypesXml),
    '_rels/.rels': strToU8(rootRelsXml),
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/_rels/workbook.xml.rels': strToU8(workbookRelsXml),
    'xl/styles.xml': strToU8(buildXlsxStylesXml()),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml),
  });

  const blob = new Blob([zipped.slice().buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeUnit = draft.unitTugas.replace(/[^a-zA-Z0-9]+/g, '_');
  a.href = url;
  a.download = `Template_Jadwal_${safeUnit}_${draft.year}-${String(draft.month).padStart(2, '0')}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
