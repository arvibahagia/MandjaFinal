import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  Flame,
  Gauge,
  Layers,
  Mountain,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';

interface HazardZone {
  id: string;
  name: string;
  kelurahan: string;
  hazardType: 'Tanah Longsor' | 'Banjir / Genangan' | 'Angin Kencang' | 'Kebakaran';
  riskLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  lat: number;
  lng: number;
  radiusMeters: number;
  elevationNote: string;
  mitigation: string;
}

interface CommandPost {
  id: string;
  name: string;
  kelurahan: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  type: 'kecamatan' | 'kelurahan';
}

interface LiveReportPin {
  id: string;
  ticketNumber: string;
  judul: string;
  kategori: string;
  kelurahan: string;
  lokasi: string;
  tahap: string;
  isDisaster: boolean;
  createdAt: string;
  lat: number;
  lng: number;
}

interface KelurahanStat {
  kelurahan: string;
  areaId: string;
  center: { lat: number; lng: number };
  elevationMeters: number;
  areaKm2: number;
  rwCount: number;
  riskLevel: 'Tinggi' | 'Sedang-Tinggi' | 'Sedang';
  riskScore: number;
  dominantHazards: string[];
  hazardBreakdown: {
    longsor: number;
    banjir: number;
    angin: number;
    kebakaran: number;
  };
  poskoName: string;
  ksbStatus: string;
  mappedZoneCount: number;
  liveReportCount: number;
  liveDisasterReportCount: number;
  activeHandlingCount: number;
  resolvedCount: number;
}

interface CategoryDist {
  category: string;
  zoneCount: number;
  avgIndex: number;
  primaryKelurahan: string;
}

interface DisasterSummaryResponse {
  center: { lat: number; lng: number };
  totals: {
    totalKelurahan: number;
    totalMappedZones: number;
    highRiskZones: number;
    commandPostCount: number;
    totalLiveReports: number;
    totalDisasterReports: number;
    activeEmergencyAlerts: number;
  };
  kelurahanStats: KelurahanStat[];
  categoryDistribution: CategoryDist[];
  hazardZones: HazardZone[];
  commandPosts: CommandPost[];
  liveReports: LiveReportPin[];
  dataSources: string[];
  updatedAt: string;
}

interface WeatherResponse {
  area: {
    id: string;
    label: string;
    kelurahan: string;
    lat: number;
    lng: number;
    elevation: number;
  };
  source: string;
  fetchedAt: string;
  cached?: boolean;
  staleFallback?: boolean;
  cooldownRemainingSec?: number;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    rainProb: number;
    precipMm: number;
    windKmh: number;
    uvIndex: number;
    pressureHpa: number;
    cloudCover: number;
    condition: string;
    icon: string;
    isDaytime: boolean;
  };
  advisory: {
    level: 'Normal' | 'Waspada' | 'Siaga';
    headline: string;
    recommendation: string;
  };
  hourly: Array<{
    time: string;
    hourLabel: string;
    tempC: number;
    rainProb: number;
    precipMm: number;
    condition: string;
    icon: string;
  }>;
  daily: Array<{
    date: string;
    minTempC: number;
    maxTempC: number;
    rainProb: number;
    precipMm: number;
    condition: string;
    icon: string;
  }>;
}

type SelectedMapItem =
  | { kind: 'hazard'; item: HazardZone }
  | { kind: 'posko'; item: CommandPost }
  | { kind: 'report'; item: LiveReportPin };

type BasemapId = 'roadmap' | 'terrain' | 'satellite';

const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim() || '';

const BASEMAP_TILES: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxZoom: number; subdomains?: string }
> = {
  roadmap: CARTO_API_KEY
    ? {
        label: 'Jalan',
        url: `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`,
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        maxZoom: 19,
        subdomains: 'abcd',
      }
    : {
        label: 'Jalan',
        url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
        subdomains: 'abc',
      },
  terrain: {
    label: 'Kontur',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; World Topographic Map',
    maxZoom: 18,
  },
  satellite: {
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; World Imagery',
    maxZoom: 18,
  },
};

const KELURAHAN_TABS = [
  { id: 'kecamatan', label: 'Semua Wilayah', kelurahan: 'Semua' },
  { id: 'jatihandap', label: 'Jatihandap', kelurahan: 'Jatihandap' },
  { id: 'karangpamulang', label: 'Karangpamulang', kelurahan: 'Karangpamulang' },
  { id: 'pasir-impun', label: 'Pasir Impun', kelurahan: 'Pasir Impun' },
  { id: 'sindangjaya', label: 'Sindangjaya', kelurahan: 'Sindangjaya' },
] as const;

const HAZARD_TYPES = [
  'Semua',
  'Tanah Longsor',
  'Banjir / Genangan',
  'Angin Kencang',
  'Kebakaran',
] as const;

const DEFAULT_CENTER: [number, number] = [-6.895217, 107.677077];

function WeatherConditionIcon({
  icon,
  className = 'h-6 w-6',
}: {
  icon: string;
  className?: string;
}) {
  switch (icon) {
    case 'sun':
      return <Sun className={className} />;
    case 'partly-cloudy':
      return <CloudSun className={className} />;
    case 'fog':
      return <CloudFog className={className} />;
    case 'drizzle':
      return <CloudDrizzle className={className} />;
    case 'rain':
    case 'heavy-rain':
      return <CloudRain className={className} />;
    case 'storm':
      return <CloudLightning className={className} />;
    default:
      return <Cloud className={className} />;
  }
}

function getHazardStyle(hazardType: HazardZone['hazardType'], riskLevel: HazardZone['riskLevel']) {
  if (hazardType === 'Tanah Longsor') {
    return {
      color: riskLevel === 'Tinggi' ? '#b91c1c' : '#c2410c',
      border: '#7f1d1d',
      badgeClass: 'bg-red-50 text-red-800 border-red-200',
    };
  }
  if (hazardType === 'Banjir / Genangan') {
    return {
      color: riskLevel === 'Tinggi' ? '#1d4ed8' : '#0284c7',
      border: '#1e3a8a',
      badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    };
  }
  if (hazardType === 'Kebakaran') {
    return {
      color: '#ea580c',
      border: '#9a3412',
      badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    };
  }
  return {
    color: '#b45309',
    border: '#78350f',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

function getRiskBadgeClass(level: string) {
  if (level === 'Tinggi') return 'bg-red-50 text-red-800 border-red-200';
  if (level === 'Sedang-Tinggi') return 'bg-amber-50 text-amber-900 border-amber-200';
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
}

function formatDayShortIndo(isoDate: string) {
  try {
    const dt = new Date(`${isoDate}T12:00:00+07:00`);
    return dt.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return isoDate;
  }
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatWibDateTimeSeconds(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  const datePart = dt.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  const timePart = dt.toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timePart} WIB`;
}

export function PetaRawanBencanaPage() {
  const [summary, setSummary] = useState<DisasterSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [selectedAreaId, setSelectedAreaId] = useState<string>('kecamatan');
  const [selectedHazardType, setSelectedHazardType] = useState<string>('Semua');
  const [showHazardZones, setShowHazardZones] = useState(true);
  const [showCommandPosts, setShowCommandPosts] = useState(true);
  const [showLiveReports, setShowLiveReports] = useState(true);
  const [basemap, setBasemap] = useState<BasemapId>('roadmap');

  const [selectedItem, setSelectedItem] = useState<SelectedMapItem | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom: number } | null>(
    null
  );

  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState<string | null>(null);

  const mapSectionRef = useRef<HTMLElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const loadedBasemapRef = useRef<BasemapId | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const weatherReqIdRef = useRef(0);
  const summaryReqIdRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);

  const showRefreshFeedback = useCallback((msg: string) => {
    setRefreshFeedback(msg);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setRefreshFeedback(null);
      feedbackTimerRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const activeTab = useMemo(
    () => KELURAHAN_TABS.find((t) => t.id === selectedAreaId) || KELURAHAN_TABS[0],
    [selectedAreaId]
  );

  const fetchSummary = useCallback(async (forceRefresh = false): Promise<DisasterSummaryResponse | null> => {
    const reqId = ++summaryReqIdRef.current;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const url = forceRefresh
        ? `/api/disaster-map/summary?_t=${Date.now()}`
        : '/api/disaster-map/summary';
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal memuat data peta rawan bencana.');
      const data = (await res.json()) as DisasterSummaryResponse;
      if (reqId !== summaryReqIdRef.current) return null;
      setSummary(data);
      return data;
    } catch (err) {
      if (reqId !== summaryReqIdRef.current) return null;
      setSummaryError(
        err instanceof Error ? err.message : 'Gagal memuat data peta rawan bencana.'
      );
      return null;
    } finally {
      if (reqId === summaryReqIdRef.current) {
        setSummaryLoading(false);
      }
    }
  }, []);

  const fetchWeather = useCallback(
    async (areaId: string, forceRefresh = false): Promise<WeatherResponse | null> => {
      const reqId = ++weatherReqIdRef.current;
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const qs = new URLSearchParams({ area: areaId });
        if (forceRefresh) {
          qs.set('refresh', '1');
          qs.set('_t', String(Date.now()));
        }
        const res = await fetch(`/api/weather/mandalajati?${qs.toString()}`, {
          cache: 'no-store',
        });
        const data = (await res.json().catch(() => ({}))) as WeatherResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data?.error || 'Gagal memuat perkiraan cuaca.');
        }
        if (reqId !== weatherReqIdRef.current) return null;
        setWeather(data);
        return data;
      } catch (err) {
        if (reqId !== weatherReqIdRef.current) return null;
        setWeatherError(err instanceof Error ? err.message : 'Perkiraan cuaca belum tersedia.');
        return null;
      } finally {
        if (reqId === weatherReqIdRef.current) {
          setWeatherLoading(false);
        }
      }
    },
    []
  );

  const handleRefreshAll = useCallback(async () => {
    const [sumData, weatherData] = await Promise.all([
      fetchSummary(true),
      fetchWeather(selectedAreaId, true),
    ]);
    if (sumData && weatherData) {
      if (weatherData.staleFallback) {
        showRefreshFeedback(
          'Data peta diperbarui. Server cuaca sedang sibuk, menampilkan data cuaca terakhir.'
        );
      } else if (weatherData.cached && (weatherData.cooldownRemainingSec || 0) > 0) {
        showRefreshFeedback(
          `Data peta diperbarui. Cuaca masih terbaru (${formatWibDateTimeSeconds(weatherData.fetchedAt)}).`
        );
      } else {
        showRefreshFeedback(
          `Data peta & cuaca berhasil diperbarui (${formatWibDateTimeSeconds(weatherData.fetchedAt)}).`
        );
      }
    } else if (sumData) {
      showRefreshFeedback('Data peta berhasil diperbarui, namun cuaca gagal dimuat ulang.');
    } else if (weatherData) {
      showRefreshFeedback(
        `Data cuaca diperbarui (${formatWibDateTimeSeconds(weatherData.fetchedAt)}), namun data peta gagal dimuat ulang.`
      );
    }
  }, [fetchSummary, fetchWeather, selectedAreaId, showRefreshFeedback]);

  const handleRefreshWeatherOnly = useCallback(async () => {
    const weatherData = await fetchWeather(selectedAreaId, true);
    if (!weatherData) return;
    if (weatherData.staleFallback) {
      showRefreshFeedback(
        'Server cuaca sedang sibuk, menampilkan data cuaca terakhir yang tersimpan.'
      );
    } else if (weatherData.cached && (weatherData.cooldownRemainingSec || 0) > 0) {
      showRefreshFeedback(
        `Data cuaca masih terbaru (${formatWibDateTimeSeconds(weatherData.fetchedAt)}).`
      );
    } else {
      showRefreshFeedback(
        `Cuaca berhasil diperbarui (${formatWibDateTimeSeconds(weatherData.fetchedAt)}).`
      );
    }
  }, [fetchWeather, selectedAreaId, showRefreshFeedback]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    fetchWeather(selectedAreaId);
  }, [selectedAreaId, fetchWeather]);

  const handleSelectArea = useCallback(
    (areaId: string) => {
      setSelectedAreaId(areaId);
      setSelectedItem(null);
      if (areaId === 'kecamatan') {
        setFocusTarget({ lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1], zoom: 14 });
        return;
      }
      const match = summary?.kelurahanStats.find((k) => k.areaId === areaId);
      if (match) {
        setFocusTarget({ lat: match.center.lat, lng: match.center.lng, zoom: 15 });
      }
    },
    [summary]
  );

  const filteredHazardZones = useMemo(() => {
    if (!summary) return [];
    return summary.hazardZones.filter((z) => {
      const matchKel =
        activeTab.kelurahan === 'Semua' || z.kelurahan === activeTab.kelurahan;
      const matchType =
        selectedHazardType === 'Semua' || z.hazardType === selectedHazardType;
      return matchKel && matchType;
    });
  }, [summary, activeTab.kelurahan, selectedHazardType]);

  const filteredCommandPosts = useMemo(() => {
    if (!summary) return [];
    if (activeTab.kelurahan === 'Semua') return summary.commandPosts;
    return summary.commandPosts.filter(
      (p) => p.type === 'kecamatan' || p.kelurahan === activeTab.kelurahan
    );
  }, [summary, activeTab.kelurahan]);

  const filteredLiveReports = useMemo(() => {
    if (!summary) return [];
    if (activeTab.kelurahan === 'Semua') return summary.liveReports;
    return summary.liveReports.filter(
      (r) => r.kelurahan.toLowerCase() === activeTab.kelurahan.toLowerCase()
    );
  }, [summary, activeTab.kelurahan]);

  const handleSelectHazardZone = useCallback((zone: HazardZone) => {
    setSelectedItem({ kind: 'hazard', item: zone });
    setFocusTarget({ lat: zone.lat, lng: zone.lng, zoom: 15 });
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || leafletMapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 14,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    const initialTile = BASEMAP_TILES.roadmap;
    tileLayerRef.current = L.tileLayer(initialTile.url, {
      attribution: initialTile.attribution,
      maxZoom: initialTile.maxZoom,
      ...(initialTile.subdomains ? { subdomains: initialTile.subdomains } : {}),
    }).addTo(map);
    loadedBasemapRef.current = 'roadmap';

    overlayGroupRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    map.on('click', () => {
      setSelectedItem(null);
    });

    // Ensure accurate sizing after initial layout settles and on resize/orientation change
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
      loadedBasemapRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Switch free basemap tile layer (skip initial redundant reload on mount)
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || loadedBasemapRef.current === basemap) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = BASEMAP_TILES[basemap];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
    }).addTo(map);
    loadedBasemapRef.current = basemap;
  }, [basemap]);

  // Smoothly pan/zoom camera when area or hazard zone changes
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom, {
      duration: 0.65,
    });
  }, [focusTarget]);

  // Render hazard radius circles, hazard markers, Posko Siaga labels, and live citizen reports
  useEffect(() => {
    const group = overlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (showHazardZones) {
      for (const zone of filteredHazardZones) {
        const style = getHazardStyle(zone.hazardType, zone.riskLevel);

        const circle = L.circle([zone.lat, zone.lng], {
          radius: zone.radiusMeters,
          color: style.color,
          weight: zone.riskLevel === 'Tinggi' ? 2 : 1.5,
          opacity: zone.riskLevel === 'Tinggi' ? 0.78 : 0.55,
          fillColor: style.color,
          fillOpacity: zone.riskLevel === 'Tinggi' ? 0.18 : 0.11,
        });
        circle.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSelectedItem({ kind: 'hazard', item: zone });
        });
        circle.addTo(group);

        const dot = L.circleMarker([zone.lat, zone.lng], {
          radius: zone.riskLevel === 'Tinggi' ? 8 : 6.5,
          color: '#ffffff',
          weight: 2,
          fillColor: style.color,
          fillOpacity: 1,
        });
        dot.bindTooltip(`${zone.name} (${zone.hazardType})`, {
          direction: 'top',
          offset: [0, -8],
        });
        dot.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSelectedItem({ kind: 'hazard', item: zone });
        });
        dot.addTo(group);
      }
    }

    if (showCommandPosts) {
      for (const post of filteredCommandPosts) {
        const shortLabel = escapeHtmlText(
          post.type === 'kecamatan' ? 'Posko Kec. Mandalajati' : `Posko ${post.kelurahan}`
        );
        const icon = L.divIcon({
          className: 'simandja-posko-marker',
          html: `<div style="display:inline-flex;align-items:center;gap:4px;background:#047857;color:#ffffff;border:1.5px solid #064e3b;border-radius:6px;padding:2px 7px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.28);transform:translate(-50%,-50%);">${shortLabel}</div>`,
          iconSize: [0, 0],
        });
        const marker = L.marker([post.lat, post.lng], { icon });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSelectedItem({ kind: 'posko', item: post });
        });
        marker.addTo(group);
      }
    }

    if (showLiveReports) {
      for (const rep of filteredLiveReports) {
        const pin = L.circleMarker([rep.lat, rep.lng], {
          radius: 7,
          color: '#ffffff',
          weight: 2,
          fillColor: rep.isDisaster ? '#7c3aed' : '#0f766e',
          fillOpacity: 0.95,
        });
        pin.bindTooltip(`${rep.ticketNumber}: ${rep.judul}`, {
          direction: 'top',
          offset: [0, -8],
        });
        pin.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          setSelectedItem({ kind: 'report', item: rep });
        });
        pin.addTo(group);
      }
    }
  }, [
    filteredHazardZones,
    filteredCommandPosts,
    filteredLiveReports,
    showHazardZones,
    showCommandPosts,
    showLiveReports,
  ]);

  const advisoryBannerStyle = useMemo(() => {
    const lvl = weather?.advisory?.level;
    if (lvl === 'Siaga') {
      return 'border-red-200 bg-red-50 text-red-950';
    }
    if (lvl === 'Waspada') {
      return 'border-amber-200 bg-amber-50 text-amber-950';
    }
    return 'border-emerald-200 bg-emerald-50 text-emerald-950';
  }, [weather?.advisory?.level]);

  return (
    <div className="theme-page-bg min-h-screen w-full max-w-full pb-16">
      {/* Modern Gradient Hero Header */}
      <section className="relative isolate overflow-hidden bg-ink-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="theme-glow-primary absolute -top-32 left-[-8%] h-[420px] w-[420px] animate-aurora rounded-full blur-[110px]" />
          <div className="theme-glow-secondary absolute top-0 right-[-6%] h-[380px] w-[380px] animate-aurora-slow rounded-full blur-[110px]" />
          <div className="bg-grid-mint mask-fade-b absolute inset-0 opacity-40" />
          <div className="theme-motif-overlay absolute inset-0" />
          <div className="theme-hero-fade absolute inset-x-0 bottom-0 h-20 sm:h-24" />
        </div>

        <div className="relative mx-auto w-full max-w-[1280px] px-3.5 pt-9 pb-16 sm:px-6 sm:pt-12 sm:pb-20 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="min-w-0 max-w-3xl space-y-3.5">
              <p className="eyebrow text-mint-300">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                <span aria-hidden="true" className="h-px w-6 bg-mint-400/60" />
                Pemantauan Wilayah · Kecamatan Mandalajati
              </p>
              <h1 className="font-display text-[1.85rem] leading-[1.1] font-extrabold tracking-tight text-balance sm:text-4xl lg:text-[2.6rem]">
                Peta Rawan Bencana &amp;{' '}
                <span className="text-gradient-mint">Cuaca Real-Time.</span>
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                Pemetaan titik rawan longsor, banjir cileuncang, angin kencang, dan kebakaran di 4
                kelurahan (Jatihandap, Karangpamulang, Pasir Impun, Sindangjaya) dengan prakiraan
                cuaca aktual.
              </p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-mint-400" />
                  <strong className="font-mono font-bold text-white tabular-nums">
                    {summary?.totals.totalMappedZones ?? 0}
                  </strong>{' '}
                  titik rawan
                </span>
                <span aria-hidden="true" className="text-white/20">
                  ·
                </span>
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-mint-400" />
                  <strong className="font-mono font-bold text-white tabular-nums">
                    {summary?.totals.totalKelurahan ?? 4}
                  </strong>{' '}
                  kelurahan
                </span>
                <span aria-hidden="true" className="hidden text-white/20 sm:inline">
                  ·
                </span>
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-mint-400" />
                  Sumber resmi terverifikasi
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              <button
                type="button"
                disabled={summaryLoading || weatherLoading}
                onClick={handleRefreshAll}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap text-slate-100 backdrop-blur-xs transition-colors hover:bg-white/15 disabled:cursor-wait disabled:opacity-65 sm:flex-none"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${summaryLoading || weatherLoading ? 'animate-spin' : ''}`}
                />
                {summaryLoading || weatherLoading ? 'Memperbarui...' : 'Perbarui Data'}
              </button>
              <Link
                to="/buat-laporan"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-mint-400 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-ink-950 transition-colors hover:bg-mint-300 sm:flex-none"
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                Laporkan Bencana
              </Link>
            </div>
          </div>

          {/* 4-Kelurahan Filter Strip */}
          <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-4 sm:gap-2">
            <span className="mr-1 w-full text-[11px] font-medium text-slate-300 sm:w-auto sm:text-xs">
              Fokus Wilayah:
            </span>
            {KELURAHAN_TABS.map((tab) => {
              const active = selectedAreaId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectArea(tab.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap backdrop-blur-xs transition-colors sm:px-3 sm:text-xs ${
                    active
                      ? 'bg-mint-400 text-ink-950 shadow-xs'
                      : 'border border-white/15 bg-ink-950/60 text-slate-100 hover:bg-white/15'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="relative mx-auto -mt-4 w-full max-w-[1280px] space-y-5 px-3.5 sm:-mt-5 sm:space-y-6 sm:px-6 lg:px-8">
        {/* Top KPI Strip */}
        <section
          aria-label="Ringkasan Statistik Wilayah"
          className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4"
        >
          <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs sm:p-4">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
              Cakupan Wilayah
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
              <span className="font-display text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">
                {summary?.totals.totalKelurahan ?? 4} Kel.
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums sm:text-xs">
                48 RW
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:text-[11px]">
              Jatihandap, Karangpamulang, Pasir Impun, Sindangjaya
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs sm:p-4">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
              Titik Rawan Terpetakan
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
              <span className="font-display text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">
                {summary?.totals.totalMappedZones ?? 12} Zona
              </span>
              <span className="font-mono text-[11px] font-semibold text-red-700 tabular-nums sm:text-xs">
                {summary?.totals.highRiskZones ?? 5} Tinggi
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:text-[11px]">
              Longsor KBU, banjir cileuncang, angin, kebakaran
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs sm:p-4">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
              Posko Siaga Linmas
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
              <span className="font-display text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">
                {summary?.totals.commandPostCount ?? 5} Posko
              </span>
              <span className="font-mono text-[11px] font-semibold text-emerald-700 sm:text-xs">
                24/7
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:text-[11px]">
              1 Kantor Kecamatan &amp; 4 Kantor Kelurahan
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs sm:p-4">
            <p className="truncate text-[11px] font-medium text-slate-500 sm:text-xs">
              Laporan Warga Live
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1">
              <span className="font-display text-lg font-bold text-slate-900 tabular-nums sm:text-2xl">
                {summary?.totals.totalLiveReports ?? 0}
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums sm:text-xs">
                {summary?.totals.totalDisasterReports ?? 0} Bencana
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500 sm:text-[11px]">
              Tersinkronisasi langsung dari LAPOR SiMandja
            </p>
          </div>
        </section>

        {refreshFeedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900"
          >
            <span className="min-w-0 break-words">{refreshFeedback}</span>
            <button
              type="button"
              onClick={() => setRefreshFeedback(null)}
              aria-label="Tutup pemberitahuan"
              className="shrink-0 cursor-pointer rounded p-0.5 text-emerald-700 hover:bg-emerald-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {summaryError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 sm:text-sm">
            {summaryError}
          </div>
        )}

        {/* Primary Workspace: Interactive Free OpenStreetMap (Left) + Live Weather (Right) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
          {/* Interactive Map Card */}
          <section
            ref={mapSectionRef}
            className="flex min-w-0 max-w-full scroll-mt-20 flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs lg:col-span-7 xl:col-span-8"
          >
            <div className="flex flex-col gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                    Peta Interaktif Titik Rawan — {activeTab.label}
                  </h2>
                  <p className="text-[11px] text-slate-500 sm:text-xs">
                    Klik penanda atau lingkaran radius untuk melihat detail kerawanan &amp; mitigasi.
                  </p>
                </div>

                {/* Free Basemap Switcher */}
                <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                  {(Object.keys(BASEMAP_TILES) as BasemapId[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={basemap === mode}
                      onClick={() => setBasemap(mode)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 whitespace-nowrap transition-colors ${
                        basemap === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {BASEMAP_TILES[mode].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hazard Type + Layer Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {HAZARD_TYPES.map((type) => {
                    const active = selectedHazardType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedHazardType(type)}
                        className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                          active
                            ? 'border-ink-950 bg-ink-950 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {type}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-700">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showHazardZones}
                      onChange={(e) => setShowHazardZones(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 accent-emerald-700"
                    />
                    Zona Rawan ({filteredHazardZones.length})
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showCommandPosts}
                      onChange={(e) => setShowCommandPosts(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 accent-emerald-700"
                    />
                    Posko ({filteredCommandPosts.length})
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={showLiveReports}
                      onChange={(e) => setShowLiveReports(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 accent-emerald-700"
                    />
                    Laporan Live ({filteredLiveReports.length})
                  </label>
                </div>
              </div>
            </div>

            {/* Leaflet Map Viewport (z-0 keeps map below sticky navbar) */}
            <div className="relative z-0 h-[320px] w-full bg-slate-100 sm:h-[420px] lg:h-[500px]">
              <div ref={mapContainerRef} className="h-full w-full" />
            </div>

            {/* Selected Marker Detail Panel (Zero XSS, Crisp on Mobile & Desktop) */}
            {selectedItem && (
              <div className="border-t border-emerald-200 bg-emerald-50/40 px-3.5 py-3.5 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {selectedItem.kind === 'hazard' && (
                      <>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${getHazardStyle(selectedItem.item.hazardType, selectedItem.item.riskLevel).badgeClass}`}
                          >
                            {selectedItem.item.hazardType}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${getRiskBadgeClass(selectedItem.item.riskLevel)}`}
                          >
                            Risiko {selectedItem.item.riskLevel}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                            Kel. {selectedItem.item.kelurahan} · Radius {selectedItem.item.radiusMeters} m
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {selectedItem.item.name}
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-700">
                          {selectedItem.item.elevationNote}
                        </p>
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                          <strong className="text-slate-900">Langkah Mitigasi:</strong>{' '}
                          {selectedItem.item.mitigation}
                        </div>
                        <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                          Koordinat: {selectedItem.item.lat.toFixed(5)},{' '}
                          {selectedItem.item.lng.toFixed(5)}
                        </p>
                      </>
                    )}

                    {selectedItem.kind === 'posko' && (
                      <>
                        <span className="inline-block rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Posko Siaga Satgas Linmas
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">
                          {selectedItem.item.name}
                        </h3>
                        <p className="text-xs text-slate-700">{selectedItem.item.address}</p>
                        <p className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                          WA / Piket 24 Jam: {selectedItem.item.phone} · Koordinat:{' '}
                          {selectedItem.item.lat.toFixed(5)}, {selectedItem.item.lng.toFixed(5)}
                        </p>
                      </>
                    )}

                    {selectedItem.kind === 'report' && (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-800">
                            {selectedItem.item.ticketNumber}
                          </span>
                          <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {selectedItem.item.tahap}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {selectedItem.item.judul}
                        </h3>
                        <p className="text-xs text-slate-600">
                          {selectedItem.item.kategori} · Kel. {selectedItem.item.kelurahan} ·{' '}
                          {selectedItem.item.lokasi}
                        </p>
                        <Link
                          to={`/cek-status/${encodeURIComponent(selectedItem.item.ticketNumber)}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                        >
                          Lihat Progres Tiket
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="shrink-0 cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-slate-900"
                    aria-label="Tutup detail lokasi"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Map Legend Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[11px] text-slate-600 sm:px-5">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                  Tanah Longsor
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                  Banjir / Genangan
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                  Angin Kencang
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full bg-orange-600" />
                  Kebakaran
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-700" />
                  Posko Siaga
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
                  Laporan Live
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                CARTO · OpenStreetMap · Esri
              </span>
            </div>
          </section>

          {/* Real-Time Weather Forecast Panel */}
          <aside className="flex min-w-0 max-w-full flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs lg:col-span-5 xl:col-span-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="font-display truncate text-sm font-bold text-slate-900 sm:text-base">
                  Perkiraan Cuaca Real-Time
                </h2>
                <p className="truncate text-[11px] text-slate-500 sm:text-xs">
                  {weather?.area.label || activeTab.label} ·{' '}
                  <span className="font-mono tabular-nums">
                    {weather?.area.elevation ?? 785} mdpl
                  </span>
                </p>
              </div>
              <button
                type="button"
                disabled={weatherLoading}
                onClick={handleRefreshWeatherOnly}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
                title="Muat ulang cuaca aktual"
              >
                <RefreshCw className={`h-3 w-3 shrink-0 ${weatherLoading ? 'animate-spin' : ''}`} />
                {weatherLoading ? 'Memuat...' : 'Segarkan'}
              </button>
            </div>

            <div className="flex min-w-0 flex-1 flex-col gap-3.5 p-3.5 sm:gap-4 sm:p-5">
              {weatherError && weather && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                  Gagal menyegarkan cuaca: {weatherError}
                </div>
              )}

              {weatherLoading && !weather ? (
                <div className="space-y-3 py-8 text-center text-xs text-slate-500">
                  <RefreshCw className="mx-auto h-5 w-5 animate-spin text-emerald-700" />
                  Memuat data cuaca aktual Kecamatan Mandalajati...
                </div>
              ) : weatherError && !weather ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  {weatherError}
                </div>
              ) : weather ? (
                <>
                  {/* Current Temperature Block */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="font-display text-3xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-4xl">
                          {weather.current.tempC.toFixed(1)}°C
                        </span>
                        <span className="text-[11px] font-medium text-slate-500 tabular-nums sm:text-xs">
                          Terasa {weather.current.feelsLikeC.toFixed(1)}°C
                        </span>
                      </div>
                      <p className="text-xs font-semibold break-words text-slate-800 sm:text-sm">
                        {weather.current.condition}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                        Diperbarui {formatWibDateTimeSeconds(weather.fetchedAt)}
                      </p>
                    </div>
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-emerald-700 shadow-xs sm:h-14 sm:w-14">
                      <WeatherConditionIcon
                        icon={weather.current.icon}
                        className="h-7 w-7 sm:h-8 sm:w-8"
                      />
                    </div>
                  </div>

                  {/* Hydrometeorological Advisory */}
                  <div className={`rounded-lg border p-3.5 ${advisoryBannerStyle}`}>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      {weather.advisory.level === 'Normal' ? (
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span>Status Cuaca: {weather.advisory.level}</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold">{weather.advisory.headline}</p>
                    <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                      {weather.advisory.recommendation}
                    </p>
                  </div>

                  {/* Key Meteorological Metrics */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
                    <div className="min-w-0 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Droplets className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span className="truncate">Peluang Hujan</span>
                      </div>
                      <p className="mt-0.5 break-words font-mono text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                        {weather.current.rainProb}%{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          ({weather.current.precipMm} mm)
                        </span>
                      </p>
                    </div>

                    <div className="min-w-0 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Wind className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        <span className="truncate">Kecepatan Angin</span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                        {weather.current.windKmh} km/j
                      </p>
                    </div>

                    <div className="min-w-0 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Thermometer className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span className="truncate">Kelembapan</span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                        {weather.current.humidity}%
                      </p>
                    </div>

                    <div className="min-w-0 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Gauge className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                        <span className="truncate">Tekanan · UV</span>
                      </div>
                      <p className="mt-0.5 break-words font-mono text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                        {weather.current.pressureHpa} hPa · UV {weather.current.uvIndex}
                      </p>
                    </div>
                  </div>

                  {/* 12-Hour Hourly Strip */}
                  {weather.hourly.length > 0 && (
                    <div className="min-w-0 max-w-full">
                      <h3 className="mb-2 text-xs font-bold text-slate-800">
                        Prakiraan Per Jam (12 Jam Ke Depan)
                      </h3>
                      <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
                        {weather.hourly.slice(0, 12).map((h, idx) => (
                          <div
                            key={`${h.time}-${idx}`}
                            className="flex min-w-[60px] shrink-0 flex-col items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 py-2 text-center"
                          >
                            <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                              {h.hourLabel || '--:--'}
                            </span>
                            <WeatherConditionIcon
                              icon={h.icon}
                              className="h-4 w-4 text-emerald-700"
                            />
                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {Math.round(h.tempC)}°
                            </span>
                            <span className="font-mono text-[10px] text-blue-700 tabular-nums">
                              {h.rainProb}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 5-Day Forecast */}
                  {weather.daily.length > 0 && (
                    <div className="min-w-0 max-w-full">
                      <h3 className="mb-2 text-xs font-bold text-slate-800">
                        Prakiraan 5 Hari Kecamatan Mandalajati
                      </h3>
                      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200/80">
                        {weather.daily.map((d) => (
                          <div
                            key={d.date}
                            className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-2 text-[11px] sm:px-3 sm:text-xs"
                          >
                            <span className="w-[68px] shrink-0 font-semibold text-slate-800 sm:w-24">
                              {formatDayShortIndo(d.date)}
                            </span>
                            <div className="flex min-w-0 flex-1 items-center gap-1.5 text-slate-600">
                              <WeatherConditionIcon
                                icon={d.icon}
                                className="h-4 w-4 shrink-0 text-emerald-700"
                              />
                              <span className="truncate text-[11px]">{d.condition}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-blue-700 tabular-nums">
                              {d.rainProb}%
                            </span>
                            <span className="w-[52px] shrink-0 text-right font-mono text-[11px] font-semibold text-slate-900 tabular-nums sm:w-16">
                              {Math.round(d.minTempC)}°/{Math.round(d.maxTempC)}°
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="mt-auto border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    Sumber Cuaca:{' '}
                    <span className="font-semibold text-slate-700">{weather.source}</span>
                  </p>
                </>
              ) : null}
            </div>
          </aside>
        </div>

        {/* Statistics Section: 4 Kelurahan Table/Cards + Hazard Category Breakdown */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
          {/* 4-Kelurahan Risk Statistics */}
          <section className="min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                  Statistik Kerawanan Bencana — 4 Kelurahan
                </h2>
                <p className="text-[11px] text-slate-500 sm:text-xs">
                  Pilih kelurahan untuk memfokuskan peta &amp; memuat prakiraan cuaca wilayahnya.
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-medium text-slate-500">
                Indeks 0–100
              </span>
            </div>

            {/* Mobile Stacked Cards (zero horizontal overflow on phones) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {(summary?.kelurahanStats || []).map((kel) => {
                const isSelected = selectedAreaId === kel.areaId;
                return (
                  <button
                    key={`mob-${kel.kelurahan}`}
                    type="button"
                    onClick={() => handleSelectArea(kel.areaId)}
                    className={`w-full cursor-pointer space-y-2.5 px-3.5 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'bg-white active:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">Kel. {kel.kelurahan}</p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {kel.areaKm2} km² · {kel.rwCount} RW · {kel.elevationMeters} mdpl
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${getRiskBadgeClass(kel.riskLevel)}`}
                      >
                        {kel.riskLevel} ({kel.riskScore})
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-800">
                      {kel.dominantHazards.join(' · ')}
                    </p>

                    <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200/70 bg-slate-50/70 p-2 text-center font-mono text-[10px] tabular-nums">
                      <div>
                        <span className="block text-slate-500">Longsor</span>
                        <strong className="text-slate-900">{kel.hazardBreakdown.longsor}</strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Banjir</span>
                        <strong className="text-slate-900">{kel.hazardBreakdown.banjir}</strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Angin</span>
                        <strong className="text-slate-900">{kel.hazardBreakdown.angin}</strong>
                      </div>
                      <div>
                        <span className="block text-slate-500">Api</span>
                        <strong className="text-slate-900">{kel.hazardBreakdown.kebakaran}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {kel.mappedZoneCount}
                        </strong>{' '}
                        titik rawan ·{' '}
                        <strong className="font-mono text-slate-900 tabular-nums">
                          {kel.liveReportCount}
                        </strong>{' '}
                        laporan
                      </span>
                      <span className="font-semibold text-emerald-700">{kel.poskoName}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop & Tablet Comparative Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600 uppercase">
                    <th className="px-4 py-3">Kelurahan</th>
                    <th className="px-3 py-3">Tingkat &amp; Skor</th>
                    <th className="px-3 py-3">Ancaman Dominan</th>
                    <th className="px-3 py-3 text-right">Titik Rawan</th>
                    <th className="px-3 py-3 text-right">Laporan</th>
                    <th className="px-4 py-3">Posko &amp; KSB</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(summary?.kelurahanStats || []).map((kel) => {
                    const isSelected = selectedAreaId === kel.areaId;
                    return (
                      <tr
                        key={kel.kelurahan}
                        onClick={() => handleSelectArea(kel.areaId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-bold text-slate-900">{kel.kelurahan}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            {kel.areaKm2} km² · {kel.rwCount} RW · {kel.elevationMeters} mdpl
                          </p>
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${getRiskBadgeClass(kel.riskLevel)}`}
                          >
                            {kel.riskLevel}
                          </span>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${
                                  kel.riskScore >= 80
                                    ? 'bg-red-600'
                                    : kel.riskScore >= 70
                                      ? 'bg-amber-600'
                                      : 'bg-emerald-600'
                                }`}
                                style={{ width: `${kel.riskScore}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums">
                              {kel.riskScore}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <p className="font-medium text-slate-800">
                            {kel.dominantHazards.join(', ')}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5 font-mono text-[10px] text-slate-500 tabular-nums">
                            <span>Longsor: {kel.hazardBreakdown.longsor}</span>
                            <span>· Banjir: {kel.hazardBreakdown.banjir}</span>
                            <span>· Angin: {kel.hazardBreakdown.angin}</span>
                            <span>· Api: {kel.hazardBreakdown.kebakaran}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right align-top font-mono font-bold text-slate-900 tabular-nums">
                          {kel.mappedZoneCount} titik
                        </td>
                        <td className="px-3 py-3.5 text-right align-top">
                          <p className="font-mono font-bold text-slate-900 tabular-nums">
                            {kel.liveReportCount} total
                          </p>
                          <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                            {kel.activeHandlingCount} proses · {kel.resolvedCount} selesai
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-slate-800">{kel.poskoName}</p>
                          <p className="text-[11px] text-emerald-700">{kel.ksbStatus}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Hazard Distribution + Attribution Card */}
          <section className="flex min-w-0 max-w-full flex-col gap-5 lg:col-span-4 lg:gap-6">
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-700" />
                <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                  Distribusi Indeks Ancaman
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Rata-rata tingkat kerentanan Kecamatan Mandalajati berdasarkan kategori bahaya.
              </p>

              <div className="mt-4 space-y-3.5">
                {(summary?.categoryDistribution || []).map((cat) => {
                  const icon = cat.category.includes('Longsor') ? (
                    <Mountain className="h-3.5 w-3.5 text-red-600" />
                  ) : cat.category.includes('Banjir') ? (
                    <Droplets className="h-3.5 w-3.5 text-blue-600" />
                  ) : cat.category.includes('Kebakaran') ? (
                    <Flame className="h-3.5 w-3.5 text-orange-600" />
                  ) : (
                    <Compass className="h-3.5 w-3.5 text-amber-600" />
                  );
                  const barColor = cat.category.includes('Longsor')
                    ? 'bg-red-600'
                    : cat.category.includes('Banjir')
                      ? 'bg-blue-600'
                      : cat.category.includes('Kebakaran')
                        ? 'bg-orange-600'
                        : 'bg-amber-600';

                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                          {icon}
                          {cat.category}
                        </span>
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {cat.avgIndex}/100
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${cat.avgIndex}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Fokus: {cat.primaryKelurahan}</span>
                        <span className="font-mono tabular-nums">{cat.zoneCount} titik</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Reference Attribution Card */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Sumber Data &amp; Rujukan Pemetaan
              </h3>
              <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
                {(summary?.dataSources || []).map((src) => (
                  <li key={src} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-700" />
                    <span>{src}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">
                  Melihat retakan tanah, kirmir miring, pohon rawan tumbang, atau genangan meluap?
                </p>
                <Link
                  to="/buat-laporan"
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-ink-950 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-900"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-mint-400" />
                  Kirim Laporan Kejadian Sekarang
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* Mapped Hazard Points Directory */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                Daftar Titik Rawan Terpetakan ({filteredHazardZones.length} Lokasi)
              </h2>
              <p className="text-xs text-slate-500">
                Pilih lokasi di bawah ini untuk memusatkan peta langsung ke koordinat titik rawan.
              </p>
            </div>
          </div>

          {filteredHazardZones.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-xs text-slate-600">
              Tidak ada titik rawan untuk filter <strong>{selectedHazardType}</strong> di wilayah{' '}
              <strong>{activeTab.label}</strong>.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredHazardZones.map((zone) => {
                const style = getHazardStyle(zone.hazardType, zone.riskLevel);
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => {
                      handleSelectHazardZone(zone);
                      mapSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className="flex min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-lg border border-slate-200/90 bg-slate-50/50 p-3.5 text-left transition-colors hover:border-emerald-400 hover:bg-white"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${style.badgeClass}`}
                        >
                          {zone.hazardType}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${getRiskBadgeClass(zone.riskLevel)}`}
                        >
                          Risiko {zone.riskLevel}
                        </span>
                      </div>
                      <h3 className="text-xs font-bold leading-snug text-slate-900">{zone.name}</h3>
                      <p className="text-[11px] leading-relaxed text-slate-600">
                        {zone.elevationNote}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/70 pt-2 text-[11px]">
                      <span className="font-semibold text-emerald-800">Kel. {zone.kelurahan}</span>
                      <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {zone.lat.toFixed(4)}, {zone.lng.toFixed(4)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
