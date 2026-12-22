import type { Report, ReportSlaInfo, SlaState, Urgensi } from '../types';

export const SLA_TARGET_MINUTES: Record<Urgensi, number> = {
  Darurat: 30,
  Tinggi: 120,
  Sedang: 720,
  Rendah: 1440,
};

export function formatDurationShort(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins < 60) return `${mins} mnt`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins > 0 ? `${hours}j ${remMins}m` : `${hours} jam`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}h ${remHours}j` : `${days} hari`;
}

export function computeReportSla(
  report: Pick<Report, 'urgensi' | 'tahap' | 'kasusDitutup' | 'createdAt'>,
  nowMs: number = Date.now()
): ReportSlaInfo {
  const targetMinutes = SLA_TARGET_MINUTES[report.urgensi] ?? 720;
  const createdMs = new Date(report.createdAt).getTime();
  const elapsedMinutes = Number.isFinite(createdMs)
    ? Math.max(0, Math.floor((nowMs - createdMs) / 60_000))
    : 0;

  if (report.tahap === 'Selesai' || report.kasusDitutup) {
    return {
      state: 'completed',
      targetMinutes,
      elapsedMinutes,
      remainingMinutes: 0,
      label: 'Selesai',
      shortLabel: 'Selesai',
    };
  }

  const remainingMinutes = targetMinutes - elapsedMinutes;
  const warningThreshold = Math.floor(targetMinutes * 0.7);
  let state: SlaState = 'ok';
  let label = `SLA Aman · Sisa ${formatDurationShort(remainingMinutes)}`;
  let shortLabel = `SLA ${formatDurationShort(remainingMinutes)}`;

  if (elapsedMinutes > targetMinutes) {
    const overdueMins = elapsedMinutes - targetMinutes;
    state = 'overdue';
    label = `Lewat SLA +${formatDurationShort(overdueMins)} (Target ${formatDurationShort(targetMinutes)})`;
    shortLabel = `Lewat SLA +${formatDurationShort(overdueMins)}`;
  } else if (elapsedMinutes >= warningThreshold) {
    state = 'warning';
    label = `Mendekati SLA · Sisa ${formatDurationShort(remainingMinutes)}`;
    shortLabel = `SLA < ${formatDurationShort(Math.max(1, remainingMinutes))}`;
  }

  return {
    state,
    targetMinutes,
    elapsedMinutes,
    remainingMinutes,
    label,
    shortLabel,
  };
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Protect Excel/Sheets from CSV formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvContent(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM so Microsoft Excel opens Indonesian characters & columns cleanly
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const csv = buildCsvContent(headers, rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
