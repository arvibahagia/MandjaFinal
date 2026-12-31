import { useMemo, useState } from 'react';
import { Flame, Layers, MapPin, Navigation, ShieldAlert } from 'lucide-react';
import type { Kelurahan, PatrolReport, Report, TahapLaporan } from '../types';
import { formatDateIndo } from '../lib/api';
import {
  MANDALAJATI_DISTRICT_CENTER,
  MANDALAJATI_GEOFENCE_AREAS,
} from '../lib/geofence';

interface DistrictReportMapProps {
  reports: Report[];
  patrolFindings?: PatrolReport[];
  onSelectReport?: (report: Report) => void;
}

// Bounding box Kec. Mandalajati, Kota Bandung
const LAT_MIN = -6.912;
const LAT_MAX = -6.876;
const LNG_MIN = 107.658;
const LNG_MAX = 107.694;

const SVG_W = 800;
const SVG_H = 500;

const KELURAHAN_COLORS_MAP: Record<Kelurahan, string> = {
  Sindangjaya: '#e2e8f0',
  'Pasir Impun': '#dbeafe',
  Jatihandap: '#dcfce7',
  Karangpamulang: '#fef3c7',
};

const KELURAHAN_CENTROIDS: Record<Kelurahan, { lat: number; lng: number; color: string }> =
  MANDALAJATI_GEOFENCE_AREAS.reduce(
    (acc, area) => {
      acc[area.kelurahan] = {
        lat: area.lat,
        lng: area.lng,
        color: KELURAHAN_COLORS_MAP[area.kelurahan],
      };
      return acc;
    },
    {} as Record<Kelurahan, { lat: number; lng: number; color: string }>
  );

function projectCoord(lat: number, lng: number): { x: number; y: number } {
  const clampedLng = Math.max(LNG_MIN, Math.min(LNG_MAX, lng));
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
  const x = ((clampedLng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * (SVG_W - 80) + 40;
  const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * (SVG_H - 70) + 35;
  return { x, y };
}

function getFallbackLatLng(seedStr: string, kel: Kelurahan): { lat: number; lng: number } {
  const base = KELURAHAN_CENTROIDS[kel] || KELURAHAN_CENTROIDS['Pasir Impun'];
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  const dLat = (((hash % 100) - 50) / 50) * 0.0028;
  const dLng = ((((hash >> 5) % 100) - 50) / 50) * 0.0032;
  return { lat: base.lat + dLat, lng: base.lng + dLng };
}

function getMarkerCategory(tahap: TahapLaporan): 'baru' | 'proses' | 'selesai' {
  if (tahap === 'Selesai') return 'selesai';
  if (tahap === 'Tindak Lanjut' || tahap === 'Beri Tanggapan') return 'proses';
  return 'baru';
}

export function DistrictReportMap({
  reports,
  patrolFindings = [],
  onSelectReport,
}: DistrictReportMapProps) {
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showPatrol, setShowPatrol] = useState(true);
  const [filterKel, setFilterKel] = useState<string>('Semua');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const validReports = useMemo(
    () =>
      reports.filter(
        (r) => !r.isSpam && (filterKel === 'Semua' || r.kelurahan === filterKel)
      ),
    [reports, filterKel]
  );

  const validPatrol = useMemo(
    () =>
      patrolFindings.filter(
        (p) => filterKel === 'Semua' || p.kelurahan === filterKel
      ),
    [patrolFindings, filterKel]
  );

  const reportPins = useMemo(
    () =>
      validReports.map((r) => {
        const hasGps = typeof r.latitude === 'number' && typeof r.longitude === 'number';
        const coords = hasGps
          ? { lat: r.latitude!, lng: r.longitude! }
          : getFallbackLatLng(r.id + r.ticketNumber, r.kelurahan);
        const pos = projectCoord(coords.lat, coords.lng);
        const category = getMarkerCategory(r.tahap);
        return {
          report: r,
          hasGps,
          coords,
          pos,
          category,
        };
      }),
    [validReports]
  );

  const patrolPins = useMemo(
    () =>
      validPatrol.map((p) => {
        const hasGps = typeof p.latitude === 'number' && typeof p.longitude === 'number';
        const coords = hasGps
          ? { lat: p.latitude!, lng: p.longitude! }
          : getFallbackLatLng(p.id, p.kelurahan);
        const pos = projectCoord(coords.lat, coords.lng);
        return { patrol: p, hasGps, coords, pos };
      }),
    [validPatrol]
  );

  const counts = useMemo(() => {
    let baru = 0;
    let proses = 0;
    let selesai = 0;
    for (const p of reportPins) {
      if (p.category === 'baru') baru += 1;
      else if (p.category === 'proses') proses += 1;
      else selesai += 1;
    }
    return { baru, proses, selesai, total: reportPins.length };
  }, [reportPins]);

  const hotspotKelurahan = useMemo(() => {
    const map = new Map<Kelurahan, number>();
    for (const p of reportPins) {
      map.set(p.report.kelurahan, (map.get(p.report.kelurahan) || 0) + (p.report.urgensi === 'Darurat' ? 2 : 1));
    }
    let topKel: Kelurahan | null = null;
    let topScore = 0;
    for (const [k, score] of map.entries()) {
      if (score > topScore) {
        topScore = score;
        topKel = k;
      }
    }
    return topKel ? { kelurahan: topKel, score: topScore } : null;
  }, [reportPins]);

  const selectedPin = useMemo(
    () => reportPins.find((p) => p.report.id === selectedPinId) || reportPins[0] || null,
    [reportPins, selectedPinId]
  );

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
      {/* Header Controls */}
      <div className="px-4 sm:px-5 py-3.5 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-400">
            Peta Kejadian Kecamatan Mandalajati
          </p>
          <h3 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-400" />
            Distribusi Titik Laporan &amp; Heatmap Daerah Rawan
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterKel}
            onChange={(e) => setFilterKel(e.target.value)}
            aria-label="Filter wilayah peta"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-white"
          >
            <option value="Semua">Semua Kelurahan (4 Wilayah)</option>
            <option value="Jatihandap">Kel. Jatihandap</option>
            <option value="Pasir Impun">Kel. Pasir Impun</option>
            <option value="Sindangjaya">Kel. Sindangjaya</option>
            <option value="Karangpamulang">Kel. Karangpamulang</option>
          </select>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              showHeatmap
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Heatmap Rawan: {showHeatmap ? 'AKTIF' : 'NONAKTIF'}
          </button>

          <button
            type="button"
            onClick={() => setShowPatrol((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              showPatrol
                ? 'bg-sky-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Patroli ({validPatrol.length})
          </button>
        </div>
      </div>

      {/* Color Code Legend & Stats */}
      <div className="px-4 sm:px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
            <span className="w-3 h-3 rounded-full bg-red-600 ring-2 ring-red-200 inline-block" />
            Merah: Baru ({counts.baru})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
            <span className="w-3 h-3 rounded-full bg-amber-400 ring-2 ring-amber-200 inline-block" />
            Kuning: Proses ({counts.proses})
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
            <span className="w-3 h-3 rounded-full bg-emerald-600 ring-2 ring-emerald-200 inline-block" />
            Hijau: Selesai ({counts.selesai})
          </span>
          {showPatrol && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700">
              <span className="w-3 h-3 rotate-45 bg-sky-600 inline-block" />
              Biru: Temuan Patroli ({validPatrol.length})
            </span>
          )}
        </div>

        {hotspotKelurahan && (
          <span className="inline-flex items-center gap-1.5 font-bold text-orange-800 bg-orange-100 border border-orange-200 px-2.5 py-1 rounded-md">
            <ShieldAlert className="w-3.5 h-3.5 text-orange-600" />
            Titik Rawan Tertinggi: Kel. {hotspotKelurahan.kelurahan}
          </span>
        )}
      </div>

      {/* Map Canvas & Selected Pin Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 bg-slate-100 relative overflow-hidden">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Peta sebaran kejadian Kecamatan Mandalajati"
          >
            <defs>
              <radialGradient id="heatHigh" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#dc2626" stopOpacity="0.65" />
                <stop offset="45%" stopColor="#f97316" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="heatMed" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f97316" stopOpacity="0.48" />
                <stop offset="55%" stopColor="#facc15" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
              </radialGradient>
              <pattern id="gridMap" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#cbd5e1" strokeWidth="0.6" strokeDasharray="3 3" />
              </pattern>
            </defs>

            {/* Background & Grid */}
            <rect width={SVG_W} height={SVG_H} fill="#f1f5f9" />
            <rect width={SVG_W} height={SVG_H} fill="url(#gridMap)" />

            {/* 4 Kelurahan Schematic Boundaries in Kec. Mandalajati */}
            <g opacity="0.88">
              {/* Sindangjaya (North-East) */}
              <polygon
                points="420,40 745,55 755,215 470,225 405,150"
                fill="#e2e8f0"
                stroke="#64748b"
                strokeWidth="1.8"
              />
              <text x="590" y="128" textAnchor="middle" className="fill-slate-600 text-[13px] font-bold">
                KEL. SINDANGJAYA
              </text>

              {/* Pasir Impun (Central-North) */}
              <polygon
                points="235,95 420,40 470,225 360,310 215,245"
                fill="#dbeafe"
                stroke="#3b82f6"
                strokeWidth="1.8"
              />
              <text x="342" y="180" textAnchor="middle" className="fill-blue-900 text-[13px] font-bold">
                KEL. PASIR IMPUN
              </text>

              {/* Jatihandap (West) */}
              <polygon
                points="60,185 235,95 215,245 310,365 110,395 55,295"
                fill="#dcfce7"
                stroke="#16a34a"
                strokeWidth="1.8"
              />
              <text x="175" y="275" textAnchor="middle" className="fill-emerald-900 text-[13px] font-bold">
                KEL. JATIHANDAP
              </text>

              {/* Karangpamulang (South) */}
              <polygon
                points="215,245 360,310 470,225 755,215 735,445 140,450 310,365"
                fill="#fef3c7"
                stroke="#d97706"
                strokeWidth="1.8"
              />
              <text x="485" y="365" textAnchor="middle" className="fill-amber-900 text-[13px] font-bold">
                KEL. KARANGPAMULANG
              </text>
            </g>

            {/* Arterial Roads */}
            <g fill="none" stroke="#94a3b8" strokeLinecap="round">
              {/* Jl. A.H. Nasution (Southern border East-West) */}
              <path d="M 40 438 Q 380 422 760 418" strokeWidth="6" stroke="#cbd5e1" />
              <path d="M 40 438 Q 380 422 760 418" strokeWidth="2.5" stroke="#475569" strokeDasharray="8 6" />
              <text x="410" y="454" textAnchor="middle" className="fill-slate-700 text-[11px] font-mono font-bold">
                Jl. A.H. Nasution (Arteri Timur Bandung)
              </text>

              {/* Jl. Pasir Impun */}
              <path d="M 380 425 L 365 260 L 395 95" strokeWidth="3.5" stroke="#64748b" />
              {/* Jl. Jatihandap */}
              <path d="M 190 430 L 185 255 L 220 120" strokeWidth="3" stroke="#64748b" />
              {/* Jl. Cikadut / Sindangjaya */}
              <path d="M 555 422 L 545 220 L 620 90" strokeWidth="3" stroke="#64748b" />
            </g>

            {/* Mako Kec. Mandalajati Office Pin */}
            {(() => {
              const mako = projectCoord(
                MANDALAJATI_DISTRICT_CENTER.lat,
                MANDALAJATI_DISTRICT_CENTER.lng
              );
              return (
                <g transform={`translate(${mako.x}, ${mako.y})`}>
                  <rect x="-11" y="-11" width="22" height="22" rx="5" fill="var(--color-emerald-900, #064e3b)" stroke="#fff" strokeWidth="2" />
                  <text x="0" y="4" textAnchor="middle" className="fill-amber-300 text-[11px] font-bold">
                    M
                  </text>
                  <text x="0" y="23" textAnchor="middle" className="fill-slate-900 text-[10px] font-bold">
                    Mako Kec. Mandalajati
                  </text>
                </g>
              );
            })()}

            {/* Heatmap Layer */}
            {showHeatmap && (
              <g pointerEvents="none">
                {reportPins.map((p) => {
                  const isHigh = p.report.urgensi === 'Darurat' || p.report.urgensi === 'Tinggi' || p.category === 'baru';
                  const radius = isHigh ? 68 : 48;
                  return (
                    <circle
                      key={`heat-${p.report.id}`}
                      cx={p.pos.x}
                      cy={p.pos.y}
                      r={radius}
                      fill={isHigh ? 'url(#heatHigh)' : 'url(#heatMed)'}
                    />
                  );
                })}
                {showPatrol &&
                  patrolPins.map((pp) => (
                    <circle
                      key={`heat-pat-${pp.patrol.id}`}
                      cx={pp.pos.x}
                      cy={pp.pos.y}
                      r={44}
                      fill="url(#heatMed)"
                    />
                  ))}
              </g>
            )}

            {/* Patrol Findings Markers */}
            {showPatrol &&
              patrolPins.map((pp) => (
                <g
                  key={`pat-${pp.patrol.id}`}
                  transform={`translate(${pp.pos.x}, ${pp.pos.y})`}
                >
                  <title>{`Temuan Patroli: ${pp.patrol.judul} (${pp.patrol.kelurahan})`}</title>
                  <polygon
                    points="0,-9 9,0 0,9 -9,0"
                    fill="#0284c7"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              ))}

            {/* Citizen Report Markers (Red: Baru, Yellow: Proses, Green: Selesai) */}
            {reportPins.map((p) => {
              const fillColor =
                p.category === 'baru'
                  ? '#dc2626'
                  : p.category === 'proses'
                    ? '#facc15'
                    : '#059669';
              const strokeColor = p.report.id === selectedPin?.report.id ? '#0f172a' : '#ffffff';
              const isSelected = p.report.id === selectedPin?.report.id;
              return (
                <g
                  key={p.report.id}
                  transform={`translate(${p.pos.x}, ${p.pos.y})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedPinId(p.report.id)}
                >
                  <title>{`${p.report.ticketNumber}: ${p.report.judul} (${p.report.tahap})`}</title>
                  {p.category === 'baru' && (
                    <circle r="15" fill={fillColor} opacity="0.24" />
                  )}
                  <circle
                    r={isSelected ? 10 : 8}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? 3 : 2}
                  />
                  {isSelected && (
                    <text
                      y="-14"
                      textAnchor="middle"
                      className="fill-slate-950 text-[10px] font-mono font-bold"
                    >
                      {p.report.ticketNumber}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Incident Panel */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 p-4 flex flex-col justify-between bg-white">
          {selectedPin ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  {selectedPin.report.ticketNumber}
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                    selectedPin.category === 'baru'
                      ? 'bg-red-100 text-red-800'
                      : selectedPin.category === 'proses'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {selectedPin.category === 'baru'
                    ? 'Merah · Baru'
                    : selectedPin.category === 'proses'
                      ? 'Kuning · Proses'
                      : 'Hijau · Selesai'}
                </span>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-sm leading-snug">
                  {selectedPin.report.judul}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Kel. {selectedPin.report.kelurahan} · {selectedPin.report.urgensi} ·{' '}
                  {formatDateIndo(selectedPin.report.createdAt, true)}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs space-y-1">
                <p className="text-slate-700 font-medium">{selectedPin.report.lokasi}</p>
                <p className="font-mono text-[11px] text-slate-500 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-emerald-700" />
                  {selectedPin.coords.lat.toFixed(5)}, {selectedPin.coords.lng.toFixed(5)}
                  {!selectedPin.hasGps && ' (Estimasi Kelurahan)'}
                </p>
              </div>

              <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                {selectedPin.report.isiLaporan}
              </p>

              {onSelectReport && (
                <button
                  type="button"
                  onClick={() => onSelectReport(selectedPin.report)}
                  className="w-full py-2 px-3 bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Buka Detail &amp; Disposisi Laporan
                </button>
              )}
            </div>
          ) : (
            <div className="text-center py-10 text-xs text-slate-500">
              Belum ada titik laporan valid untuk wilayah yang dipilih.
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-200 text-[11px] text-slate-500">
            Menampilkan <strong>{reportPins.length}</strong> titik laporan aktif (non-spam). Klik titik pada peta untuk melihat detail koordinat.
          </div>
        </div>
      </div>
    </div>
  );
}
