import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Building2,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Flame,
  Layers,
  Map as MapIcon,
  MapPin,
  Navigation,
  Satellite,
  ShieldAlert,
} from 'lucide-react';
import type { Kelurahan, PatrolReport, Report, TahapLaporan } from '../types';
import { formatDateIndo } from '../lib/api';
import {
  MANDALAJATI_DISTRICT_CENTER,
  MANDALAJATI_GEOFENCE_AREAS,
  MANDALAJATI_MAP_BOUNDS,
  MANDALAJATI_MAP_MIN_ZOOM,
  MANDALAJATI_OFFICE_POINTS,
} from '../lib/geofence';

interface DistrictReportMapProps {
  reports: Report[];
  patrolFindings?: PatrolReport[];
  onSelectReport?: (report: Report) => void;
  compact?: boolean;
}

type BasemapId = 'light' | 'osm' | 'satellite';
type HeatRadiusMode = 'tight' | 'balanced' | 'wide';

interface HeatPoint {
  lat: number;
  lng: number;
  weight: number;
}

const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim() || '';

const BASEMAP_CONFIG: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  light: CARTO_API_KEY
    ? {
        label: 'Peta Bersih',
        url: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`,
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 19,
      }
    : {
        label: 'Peta Bersih',
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      },
  osm: {
    label: 'Peta Jalan',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
  },
};

const HEAT_RADIUS_PX: Record<HeatRadiusMode, number> = {
  tight: 30,
  balanced: 46,
  wide: 68,
};

const KELURAHAN_CENTROIDS: Record<Kelurahan, { lat: number; lng: number }> =
  MANDALAJATI_GEOFENCE_AREAS.reduce(
    (acc, area) => {
      acc[area.kelurahan] = { lat: area.lat, lng: area.lng };
      return acc;
    },
    {} as Record<Kelurahan, { lat: number; lng: number }>
  );

function getFallbackLatLng(seedStr: string, kel: Kelurahan): { lat: number; lng: number } {
  const base = KELURAHAN_CENTROIDS[kel] || {
    lat: MANDALAJATI_DISTRICT_CENTER.lat,
    lng: MANDALAJATI_DISTRICT_CENTER.lng,
  };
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

function getUrgencyWeight(report: Report): number {
  const cat = getMarkerCategory(report.tahap);
  let base = 1.0;
  if (report.urgensi === 'Darurat') base = 2.6;
  else if (report.urgensi === 'Tinggi') base = 1.9;
  else if (report.urgensi === 'Sedang') base = 1.25;
  if (cat === 'baru') base *= 1.2;
  else if (cat === 'selesai') base *= 0.65;
  return base;
}

// 256-entry scientific thermal palette (transparent -> teal -> emerald -> gold -> orange -> crimson)
function buildHeatmapPalette(): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8ClampedArray(256 * 4);

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(15, 118, 110, 0)');
  grad.addColorStop(0.18, 'rgba(14, 165, 233, 0.35)');
  grad.addColorStop(0.38, 'rgba(16, 185, 129, 0.58)');
  grad.addColorStop(0.58, 'rgba(250, 204, 21, 0.78)');
  grad.addColorStop(0.78, 'rgba(249, 115, 22, 0.9)');
  grad.addColorStop(1.0, 'rgba(220, 38, 38, 0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

function createKernelStamp(radius: number): HTMLCanvasElement {
  const size = radius * 2;
  const stamp = document.createElement('canvas');
  stamp.width = size;
  stamp.height = size;
  const ctx = stamp.getContext('2d');
  if (!ctx) return stamp;

  const grad = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.35, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.7, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return stamp;
}

function createHeatmapLayer(
  initialPoints: HeatPoint[],
  initialRadius: number
): L.Layer & { setPoints: (pts: HeatPoint[]) => void; setRadius: (r: number) => void } {
  const palette = buildHeatmapPalette();
  let points = initialPoints;
  let radius = initialRadius;
  let stamp = createKernelStamp(radius);
  let canvas: HTMLCanvasElement | null = null;
  let mapRef: L.Map | null = null;

  const draw = () => {
    if (!canvas || !mapRef) return;
    const size = mapRef.getSize();
    if (size.x <= 0 || size.y <= 0) return;

    if (canvas.width !== size.x || canvas.height !== size.y) {
      canvas.width = size.x;
      canvas.height = size.y;
    }

    const topLeft = mapRef.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(canvas, topLeft);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, size.x, size.y);
    if (points.length === 0) return;

    const maxWeight = Math.max(2.2, ...points.map((p) => p.weight));

    for (const pt of points) {
      const cp = mapRef.latLngToContainerPoint([pt.lat, pt.lng]);
      if (
        cp.x < -radius ||
        cp.y < -radius ||
        cp.x > size.x + radius ||
        cp.y > size.y + radius
      ) {
        continue;
      }
      ctx.globalAlpha = Math.max(0.18, Math.min(0.92, pt.weight / (maxWeight * 1.15)));
      ctx.drawImage(stamp, cp.x - radius, cp.y - radius);
    }

    ctx.globalAlpha = 1;
    const imgData = ctx.getImageData(0, 0, size.x, size.y);
    const pixels = imgData.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (alpha === 0) continue;
      const offset = alpha * 4;
      pixels[i] = palette[offset];
      pixels[i + 1] = palette[offset + 1];
      pixels[i + 2] = palette[offset + 2];
      // Crisp institutional opacity curve: strong hotspots, light edges
      pixels[i + 3] = Math.min(220, Math.round(palette[offset + 3] * 0.92));
    }
    ctx.putImageData(imgData, 0, 0);
  };

  const CustomHeatLayer = L.Layer.extend({
    onAdd(map: L.Map) {
      mapRef = map;
      canvas = L.DomUtil.create('canvas', 'leaflet-zoom-hide') as HTMLCanvasElement;
      canvas.style.pointerEvents = 'none';
      canvas.style.position = 'absolute';
      canvas.style.zIndex = '350';
      const pane = map.getPane('overlayPane');
      if (pane) pane.appendChild(canvas);
      map.on('moveend zoomend resize viewreset', draw);
      draw();
    },
    onRemove(map: L.Map) {
      map.off('moveend zoomend resize viewreset', draw);
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
      canvas = null;
      mapRef = null;
    },
    setPoints(nextPoints: HeatPoint[]) {
      points = nextPoints;
      draw();
    },
    setRadius(nextRadius: number) {
      radius = nextRadius;
      stamp = createKernelStamp(radius);
      draw();
    },
  });

  return new (CustomHeatLayer as unknown as new () => L.Layer & {
    setPoints: (pts: HeatPoint[]) => void;
    setRadius: (r: number) => void;
  })();
}

export function DistrictReportMap({
  reports,
  patrolFindings = [],
  onSelectReport,
  compact = false,
}: DistrictReportMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const heatLayerRef = useRef<
    (L.Layer & { setPoints: (pts: HeatPoint[]) => void; setRadius: (r: number) => void }) | null
  >(null);
  const markerGroupRef = useRef<L.LayerGroup | null>(null);
  const officeGroupRef = useRef<L.LayerGroup | null>(null);

  const [basemap, setBasemap] = useState<BasemapId>('light');
  const [heatRadius, setHeatRadius] = useState<HeatRadiusMode>('balanced');
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showPins, setShowPins] = useState(true);
  const [showOffices, setShowOffices] = useState(true);
  const [showPatrol, setShowPatrol] = useState(true);
  const [filterKel, setFilterKel] = useState<string>('Semua');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [copiedCoords, setCopiedCoords] = useState(false);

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
        const hasGps =
          typeof r.latitude === 'number' &&
          Number.isFinite(r.latitude) &&
          typeof r.longitude === 'number' &&
          Number.isFinite(r.longitude);
        const coords = hasGps
          ? { lat: r.latitude!, lng: r.longitude! }
          : getFallbackLatLng(r.id + r.ticketNumber, r.kelurahan);
        const category = getMarkerCategory(r.tahap);
        const weight = getUrgencyWeight(r);
        return {
          report: r,
          hasGps,
          coords,
          category,
          weight,
        };
      }),
    [validReports]
  );

  const patrolPins = useMemo(
    () =>
      validPatrol.map((p) => {
        const hasGps =
          typeof p.latitude === 'number' &&
          Number.isFinite(p.latitude) &&
          typeof p.longitude === 'number' &&
          Number.isFinite(p.longitude);
        const coords = hasGps
          ? { lat: p.latitude!, lng: p.longitude! }
          : getFallbackLatLng(p.id, p.kelurahan);
        return { patrol: p, hasGps, coords };
      }),
    [validPatrol]
  );

  const heatPoints = useMemo<HeatPoint[]>(() => {
    const pts: HeatPoint[] = reportPins.map((p) => ({
      lat: p.coords.lat,
      lng: p.coords.lng,
      weight: p.weight,
    }));
    if (showPatrol) {
      for (const pp of patrolPins) {
        pts.push({ lat: pp.coords.lat, lng: pp.coords.lng, weight: 1.15 });
      }
    }
    return pts;
  }, [reportPins, patrolPins, showPatrol]);

  const counts = useMemo(() => {
    let baru = 0;
    let proses = 0;
    let selesai = 0;
    let gpsVerified = 0;
    for (const p of reportPins) {
      if (p.category === 'baru') baru += 1;
      else if (p.category === 'proses') proses += 1;
      else selesai += 1;
      if (p.hasGps) gpsVerified += 1;
    }
    return { baru, proses, selesai, gpsVerified, total: reportPins.length };
  }, [reportPins]);

  const kelurahanDensity = useMemo(() => {
    const scoreMap = new Map<Kelurahan, { count: number; score: number }>();
    for (const area of MANDALAJATI_GEOFENCE_AREAS) {
      scoreMap.set(area.kelurahan, { count: 0, score: 0 });
    }
    for (const p of reportPins) {
      const curr = scoreMap.get(p.report.kelurahan) || { count: 0, score: 0 };
      curr.count += 1;
      curr.score += p.weight;
      scoreMap.set(p.report.kelurahan, curr);
    }
    const rows = Array.from(scoreMap.entries()).map(([kelurahan, val]) => ({
      kelurahan,
      count: val.count,
      score: Math.round(val.score * 10) / 10,
    }));
    rows.sort((a, b) => b.score - a.score || b.count - a.count);
    const maxScore = Math.max(1, ...rows.map((r) => r.score));
    return { rows, maxScore, hotspot: rows[0]?.score > 0 ? rows[0] : null };
  }, [reportPins]);

  const selectedPin = useMemo(
    () => reportPins.find((p) => p.report.id === selectedPinId) || reportPins[0] || null,
    [reportPins, selectedPinId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [MANDALAJATI_DISTRICT_CENTER.lat, MANDALAJATI_DISTRICT_CENTER.lng],
      zoom: 14,
      minZoom: MANDALAJATI_MAP_MIN_ZOOM,
      maxZoom: 19,
      maxBounds: MANDALAJATI_MAP_BOUNDS,
      maxBoundsViscosity: 1.0,
      zoomControl: false,
      scrollWheelZoom: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 120 }).addTo(map);

    const cfg = BASEMAP_CONFIG.light;
    const tile = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileLayerRef.current = tile;

    const heatLayer = createHeatmapLayer([], HEAT_RADIUS_PX.balanced);
    heatLayer.addTo(map);
    heatLayerRef.current = heatLayer;

    officeGroupRef.current = L.layerGroup().addTo(map);
    markerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = window.setTimeout(() => map.invalidateSize(), 200);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      heatLayerRef.current = null;
      officeGroupRef.current = null;
      markerGroupRef.current = null;
    };
  }, []);

  // Switch basemap dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = BASEMAP_CONFIG[basemap];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [basemap]);

  // Toggle and update weighted KDE heatmap layer
  useEffect(() => {
    const map = mapRef.current;
    const heat = heatLayerRef.current;
    if (!map || !heat) return;
    if (showHeatmap) {
      if (!map.hasLayer(heat)) heat.addTo(map);
      heat.setRadius(HEAT_RADIUS_PX[heatRadius]);
      heat.setPoints(heatPoints);
    } else if (map.hasLayer(heat)) {
      map.removeLayer(heat);
    }
  }, [showHeatmap, heatRadius, heatPoints]);

  // Render official Kecamatan & Kelurahan office pins
  useEffect(() => {
    const group = officeGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showOffices) return;

    for (const office of MANDALAJATI_OFFICE_POINTS) {
      const isDistrict = office.id === 'kantor-kecamatan-mandalajati';
      const icon = L.divIcon({
        className: '',
        html: isDistrict
          ? `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;background:#0f172a;border:2px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.4);color:#fcd34d;font:800 12px/1 ui-monospace,monospace;">M</div>`
          : `<div style="display:flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:4px;background:#ffffff;border:2px solid #0f172a;box-shadow:0 2px 8px rgba(15,23,42,0.28);color:#0f172a;font:700 10px/1 ui-monospace,monospace;">K</div>`,
        iconSize: isDistrict ? [28, 28] : [20, 20],
        iconAnchor: isDistrict ? [14, 14] : [10, 10],
      });
      L.marker([office.lat, office.lng], { icon, zIndexOffset: isDistrict ? 500 : 300 })
        .bindTooltip(
          `<div style="font-family:system-ui,sans-serif;font-size:11px;"><strong>${office.officeName}</strong><br/><span style="color:#475569;">${office.lat.toFixed(6)}, ${office.lng.toFixed(6)}</span></div>`,
          { direction: 'top', offset: [0, -10] }
        )
        .addTo(group);
    }
  }, [showOffices]);

  // Render citizen report markers & patrol findings
  useEffect(() => {
    const group = markerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (showPatrol) {
      for (const pp of patrolPins) {
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:12px;height:12px;transform:rotate(45deg);background:#0284c7;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(2,132,199,0.5);"></div>`,
          iconSize: [12, 12],
          iconAnchor: [6, 6],
        });
        L.marker([pp.coords.lat, pp.coords.lng], { icon })
          .bindTooltip(
            `<div style="font-size:11px;"><strong>Patroli: ${pp.patrol.judul}</strong><br/>Kel. ${pp.patrol.kelurahan}</div>`,
            { direction: 'top', offset: [0, -8] }
          )
          .addTo(group);
      }
    }

    if (showPins) {
      for (const p of reportPins) {
        const isSelected = selectedPin?.report.id === p.report.id;
        const color =
          p.category === 'baru'
            ? '#dc2626'
            : p.category === 'proses'
              ? '#d97706'
              : '#047857';
        const ring = isSelected ? '0 0 0 4px rgba(15,23,42,0.28),' : '';
        const size = isSelected ? 18 : 13;
        const icon = L.divIcon({
          className: '',
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:${isSelected ? '3px' : '2px'} solid ${isSelected ? '#0f172a' : '#ffffff'};box-shadow:${ring} 0 2px 6px rgba(15,23,42,0.35);transition:all .15s;"></div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        L.marker([p.coords.lat, p.coords.lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : p.category === 'baru' ? 400 : 200,
        })
          .on('click', () => setSelectedPinId(p.report.id))
          .bindTooltip(
            `<div style="font-family:system-ui,sans-serif;font-size:11px;"><strong>${p.report.ticketNumber}</strong> · ${p.report.tahap}<br/>${p.report.judul}</div>`,
            { direction: 'top', offset: [0, -8] }
          )
          .addTo(group);
      }
    }
  }, [reportPins, patrolPins, showPins, showPatrol, selectedPin]);

  // Smooth camera focus when filtering kelurahan
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (filterKel === 'Semua') {
      map.flyTo([MANDALAJATI_DISTRICT_CENTER.lat, MANDALAJATI_DISTRICT_CENTER.lng], 14, {
        duration: 0.6,
      });
      return;
    }
    const target = KELURAHAN_CENTROIDS[filterKel as Kelurahan];
    if (target) {
      map.flyTo([target.lat, target.lng], 15, { duration: 0.6 });
    }
  }, [filterKel]);

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    setFilterKel('Semua');
    map.flyTo([MANDALAJATI_DISTRICT_CENTER.lat, MANDALAJATI_DISTRICT_CENTER.lng], 14, {
      duration: 0.6,
    });
  };

  const handleFocusPin = (pin: (typeof reportPins)[number]) => {
    setSelectedPinId(pin.report.id);
    mapRef.current?.flyTo([pin.coords.lat, pin.coords.lng], 16, { duration: 0.5 });
  };

  const handleCopyCoords = async (lat: number, lng: number) => {
    try {
      await navigator.clipboard.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-xl border border-slate-300 bg-white">
      {/* Top Institutional Control Header */}
      <div
        className={`flex flex-col border-b border-slate-800 bg-ink-950 text-white lg:flex-row lg:items-center lg:justify-between ${
          compact ? 'gap-2 px-3 py-2.5 sm:px-4' : 'gap-3 px-4 py-3.5 sm:px-5'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold tracking-[0.14em] text-mint-300 uppercase sm:text-[11px]">
            <MapPin className="h-3.5 w-3.5" />
            <span>Analisis Geospasial · Kec. Mandalajati</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-300 tabular-nums">
              {counts.gpsVerified}/{counts.total} GPS Akurat
            </span>
          </div>
          {!compact && (
            <h3 className="font-display mt-1 text-sm font-bold tracking-tight sm:text-base">
              Peta Sebaran Kejadian &amp; Kernel Density Heatmap
            </h3>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterKel}
            onChange={(e) => setFilterKel(e.target.value)}
            aria-label="Filter wilayah peta"
            className="h-8 rounded-md border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-white focus:border-mint-400 focus:outline-none"
          >
            <option value="Semua">Semua Wilayah (4 Kel.)</option>
            {MANDALAJATI_GEOFENCE_AREAS.map((area) => (
              <option key={area.kelurahan} value={area.kelurahan}>
                Kel. {area.kelurahan}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold transition-colors ${
              showHeatmap
                ? 'border-orange-400 bg-orange-500 text-slate-950'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Heatmap
          </button>

          <button
            type="button"
            onClick={() => setShowPins((v) => !v)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
              showPins
                ? 'border-emerald-500 bg-emerald-700 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            Titik ({counts.total})
          </button>

          <button
            type="button"
            onClick={() => setShowOffices((v) => !v)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
              showOffices
                ? 'border-slate-400 bg-slate-800 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Kantor
          </button>

          {patrolFindings.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPatrol((v) => !v)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold transition-colors ${
                showPatrol
                  ? 'border-sky-500 bg-sky-700 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Patroli ({validPatrol.length})
            </button>
          )}
        </div>
      </div>

      {/* Sub-toolbar: Basemap switcher, Heatmap radius & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white">
            {(['light', 'osm', 'satellite'] as const).map((id) => {
              const Icon = id === 'satellite' ? Satellite : MapIcon;
              const active = basemap === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBasemap(id)}
                  className={`inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    id !== 'light' ? 'border-l border-slate-200' : ''
                  } ${active ? 'bg-ink-950 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{BASEMAP_CONFIG[id].label}</span>
                </button>
              );
            })}
          </div>

          {showHeatmap && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Radius:</span>
              <div className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white">
                {(
                  [
                    { key: 'tight', label: 'Fokus' },
                    { key: 'balanced', label: 'Standar' },
                    { key: 'wide', label: 'Luas' },
                  ] as const
                ).map((mode, idx) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setHeatRadius(mode.key)}
                    className={`cursor-pointer px-2 py-1 text-[11px] font-semibold transition-colors ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      heatRadius === mode.key
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Crosshair className="h-3 w-3 text-emerald-700" />
            Pusatkan Peta
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-red-700 tabular-nums">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600" />
            Baru ({counts.baru})
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-700 tabular-nums">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-600" />
            Proses ({counts.proses})
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-800 tabular-nums">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-700" />
            Selesai ({counts.selesai})
          </span>
        </div>
      </div>

      {/* Main Map Canvas + Institutional Inspector Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="relative flex flex-col lg:col-span-8">
          <div
            ref={containerRef}
            className={`relative z-0 w-full bg-slate-100 ${
              compact ? 'h-[240px] sm:h-[290px] lg:h-[320px]' : 'h-[340px] sm:h-[420px]'
            }`}
            aria-label="Peta interaktif dan heatmap kejadian Kecamatan Mandalajati"
          />

          {/* Continuous Heatmap Scale Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-2 text-[11px] text-slate-600">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink-950">Intensitas Rawan:</span>
              <span className="text-[10px] text-slate-500">Rendah</span>
              <div
                aria-hidden="true"
                className="h-2 w-28 rounded-[2px] sm:w-40"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(14,165,233,0.45) 0%, #10b981 30%, #facc15 58%, #f97316 80%, #dc2626 100%)',
                }}
              />
              <span className="text-[10px] font-bold text-red-700">Kritis</span>
            </div>
            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
              WGS84 · Mako: {MANDALAJATI_DISTRICT_CENTER.lat.toFixed(6)},{' '}
              {MANDALAJATI_DISTRICT_CENTER.lng.toFixed(6)}
            </span>
          </div>
        </div>

        {/* Right Inspector & Kelurahan Density Ranking */}
        <div className="flex flex-col divide-y divide-slate-200 border-t border-slate-200 bg-white lg:col-span-4 lg:border-t-0 lg:border-l">
          {/* Selected Incident Detail */}
          <div className="p-4 sm:p-5">
            <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
              Inspektor Titik Laporan
            </p>
            {selectedPin ? (
              <div className="mt-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleFocusPin(selectedPin)}
                    className="cursor-pointer font-mono text-xs font-bold text-ink-950 underline decoration-slate-300 underline-offset-4 hover:text-emerald-700"
                  >
                    {selectedPin.report.ticketNumber}
                  </button>
                  <span
                    className={`rounded-[4px] border px-2 py-0.5 text-[10px] font-bold ${
                      selectedPin.category === 'baru'
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : selectedPin.category === 'proses'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {selectedPin.report.tahap}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm leading-snug font-bold text-ink-950">
                    {selectedPin.report.judul}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Kel. {selectedPin.report.kelurahan} · Urgensi{' '}
                    <strong className="font-semibold text-slate-700">
                      {selectedPin.report.urgensi}
                    </strong>{' '}
                    · {formatDateIndo(selectedPin.report.createdAt, true)}
                  </p>
                </div>

                <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <p className="font-medium text-slate-800">{selectedPin.report.lokasi}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 tabular-nums">
                      <Navigation className="h-3 w-3 text-emerald-700" />
                      {selectedPin.coords.lat.toFixed(6)}, {selectedPin.coords.lng.toFixed(6)}
                    </span>
                    <span
                      className={`text-[10px] font-bold ${
                        selectedPin.hasGps ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {selectedPin.hasGps ? 'GPS Asli' : 'Estimasi Kel.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 pt-1 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCoords(selectedPin.coords.lat, selectedPin.coords.lng)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 text-slate-700 hover:text-emerald-700"
                    >
                      {copiedCoords ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-700" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Salin Koordinat
                        </>
                      )}
                    </button>
                    <a
                      href={`https://www.google.com/maps?q=${selectedPin.coords.lat},${selectedPin.coords.lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                    >
                      Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {onSelectReport && (
                  <button
                    type="button"
                    onClick={() => onSelectReport(selectedPin.report)}
                    className="w-full cursor-pointer rounded-md bg-ink-950 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-ink-800"
                  >
                    Buka Detail &amp; Disposisi Laporan
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500">
                Belum ada titik laporan aktif untuk wilayah yang dipilih.
              </p>
            )}
          </div>

          {/* Kelurahan Density Ranking Table */}
          <div className={compact ? 'flex-1 p-3 sm:p-4' : 'flex-1 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                Indeks Kepadatan per Kelurahan
              </p>
              {kelurahanDensity.hotspot && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700">
                  <ShieldAlert className="h-3 w-3" />
                  Terpadat: {kelurahanDensity.hotspot.kelurahan}
                </span>
              )}
            </div>

            <div
              className={
                compact
                  ? 'mt-2.5 grid grid-cols-2 gap-1.5'
                  : 'mt-3 divide-y divide-slate-200 border-y border-slate-200'
              }
            >
              {kelurahanDensity.rows.map((row) => {
                const pct =
                  row.score > 0 ? Math.max(4, Math.round((row.score / kelurahanDensity.maxScore) * 100)) : 0;
                const isActive = filterKel === row.kelurahan;
                return (
                  <button
                    key={row.kelurahan}
                    type="button"
                    onClick={() =>
                      setFilterKel((prev) => (prev === row.kelurahan ? 'Semua' : row.kelurahan))
                    }
                    className={`w-full cursor-pointer text-left transition-colors ${
                      compact
                        ? 'rounded-md border border-slate-200 px-2.5 py-2'
                        : 'px-1.5 py-2.5'
                    } ${isActive ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
                      <span className="truncate font-semibold text-ink-950">
                        {compact ? row.kelurahan : `Kel. ${row.kelurahan}`}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] font-bold text-ink-950 tabular-nums sm:text-[11px]">
                        {row.count}
                        {!compact && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            (Indeks {row.score.toFixed(1)})
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-[2px] bg-slate-200/80">
                      <div
                        className="h-full rounded-[2px] transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            pct >= 75 ? '#dc2626' : pct >= 45 ? '#d97706' : '#0f766e',
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
            {!compact && (
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                Indeks memperhitungkan jumlah laporan, tingkat urgensi (Darurat/Tinggi), dan status
                penanganan. Identitas pelapor disamarkan.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
