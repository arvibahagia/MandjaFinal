import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import type { Kelurahan } from '../types';

import {
  MANDALAJATI_DISTRICT_CENTER,
  MANDALAJATI_GEOFENCE_AREAS,
  MANDALAJATI_MAP_BOUNDS,
  MANDALAJATI_MAP_MIN_ZOOM,
} from '../lib/geofence';

const KELURAHAN_CENTERS: Record<Kelurahan, [number, number]> = MANDALAJATI_GEOFENCE_AREAS.reduce(
  (acc, area) => {
    acc[area.kelurahan] = [area.lat, area.lng];
    return acc;
  },
  {} as Record<Kelurahan, [number, number]>
);

const DEFAULT_CENTER: [number, number] = [
  MANDALAJATI_DISTRICT_CENTER.lat,
  MANDALAJATI_DISTRICT_CENTER.lng,
];

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface LocationPickerMapProps {
  latitude?: number;
  longitude?: number;
  kelurahan?: Kelurahan;
  onSelect: (lat: number, lng: number) => void;
  onAddressSelect?: (address: string) => void;
}

/**
 * Interactive map pin picker using Leaflet + free OpenStreetMap tiles
 * and free OpenStreetMap Nominatim location search.
 * Zero paid API keys or subscriptions required.
 */
export function LocationPickerMap({
  latitude,
  longitude,
  kelurahan,
  onSelect,
  onAddressSelect,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const pinIconRef = useRef<L.DivIcon | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [results, setResults] = useState<NominatimResult[]>([]);

  const placeMarkerAt = (lat: number, lng: number, pan = false) => {
    const map = mapRef.current;
    if (!map) return;
    const rLat = Number(lat.toFixed(6));
    const rLng = Number(lng.toFixed(6));
    const icon =
      pinIconRef.current ||
      L.divIcon({
        className: '',
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:var(--color-emerald-700,#047857);border:3px solid #ffffff;box-shadow:0 6px 18px rgba(15,23,42,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:var(--color-lime-glow,#d3f56b);"></div></div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
    pinIconRef.current = icon;

    if (!markerRef.current) {
      const marker = L.marker([rLat, rLng], { icon, draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([rLat, rLng]);
    }
    if (pan) {
      map.setView([rLat, rLng], Math.max(map.getZoom(), 16), { animate: true });
    }
    onSelectRef.current(rLat, rLng);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter: [number, number] =
      typeof latitude === 'number' && typeof longitude === 'number'
        ? [latitude, longitude]
        : (kelurahan && KELURAHAN_CENTERS[kelurahan]) || DEFAULT_CENTER;

    const map = L.map(el, {
      center: initialCenter,
      zoom: 15,
      minZoom: MANDALAJATI_MAP_MIN_ZOOM,
      maxZoom: 19,
      maxBounds: MANDALAJATI_MAP_BOUNDS,
      maxBoundsViscosity: 1.0,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    mapRef.current = map;

    if (typeof latitude === 'number' && typeof longitude === 'number') {
      placeMarkerAt(latitude, longitude, false);
    }

    map.on('click', (evt: L.LeafletMouseEvent) => {
      placeMarkerAt(evt.latlng.lat, evt.latlng.lng, false);
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude]);
      }
      map.panTo([latitude, longitude], { animate: true });
    }
  }, [latitude, longitude]);

  const handleRecenterKelurahan = () => {
    const map = mapRef.current;
    if (!map) return;
    const center = (kelurahan && KELURAHAN_CENTERS[kelurahan]) || DEFAULT_CENTER;
    map.setView(center, 15, { animate: true });
  };

  const handleLocateCurrentPosition = () => {
    if (!navigator.geolocation) {
      setSearchError('Perangkat atau browser tidak mendukung layanan GPS.');
      return;
    }
    setLocating(true);
    setSearchError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        placeMarkerAt(pos.coords.latitude, pos.coords.longitude, true);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setSearchError('Izin akses lokasi GPS ditolak. Aktifkan izin lokasi di browser Anda.');
        } else {
          setSearchError('Gagal mengambil lokasi GPS saat ini. Pastikan GPS aktif.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  };

  const handleSearchLocation = async () => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchError('Ketik minimal 2 karakter nama jalan atau lokasi.');
      setResults([]);
      return;
    }
    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      const url = `/api/geocode/search?q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
        },
      });
      const payload = (await res.json().catch(() => ({}))) as {
        results?: NominatimResult[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          payload.error || 'Pencarian lokasi sedang sibuk. Silakan coba lagi atau ketuk peta langsung.'
        );
      }
      const data = Array.isArray(payload.results) ? payload.results : [];
      if (data.length === 0) {
        setSearchError(
          payload.error || 'Lokasi tidak ditemukan. Coba kata kunci lain atau ketuk langsung di peta.'
        );
        return;
      }
      setResults(data);
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Gagal mencari lokasi. Anda tetap dapat mengetuk peta secara langsung.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handlePickResult = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    placeMarkerAt(lat, lng, true);
    onAddressSelect?.(item.display_name.slice(0, 260));
    setResults([]);
    setSearchError('');
  };

  return (
    <div className="space-y-2.5">
      {/* Free OpenStreetMap Nominatim Search Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchLocation();
                }
              }}
              placeholder="Cari lokasi (mis. Jl. Pasir Impun, Jatihandap)..."
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white py-2 pr-8 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none sm:text-xs"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setSearchError('');
                }}
                aria-label="Hapus pencarian lokasi"
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={searching}
            onClick={() => void handleSearchLocation()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60"
          >
            {searching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            <span>Cari</span>
          </button>
        </div>

        {searchError && (
          <p className="text-[11px] font-medium text-amber-800">{searchError}</p>
        )}

        {results.length > 0 && (
          <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-emerald-200 bg-white shadow-md">
            {results.map((item) => (
              <li key={item.place_id}>
                <button
                  type="button"
                  onClick={() => handlePickResult(item)}
                  className="flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-950"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                  <span className="line-clamp-2 leading-snug">{item.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          Cari atau ketuk peta / geser pin (Gratis · OpenStreetMap)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={locating}
            onClick={handleLocateCurrentPosition}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-600 bg-emerald-700 px-2.5 py-1 text-[10.5px] font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <LocateFixed className="h-3 w-3" />
            )}
            <span>{locating ? 'Mencari GPS...' : 'Lokasi Saat Ini'}</span>
          </button>
          {kelurahan && (
            <button
              type="button"
              onClick={handleRecenterKelurahan}
              className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-800 hover:bg-emerald-100"
            >
              Fokus Kel. {kelurahan}
            </button>
          )}
        </div>
      </div>
      <div
        ref={containerRef}
        className="relative z-0 h-[240px] w-full overflow-hidden rounded-2xl border border-emerald-200 shadow-inner sm:h-[270px]"
        aria-label="Peta interaktif pilih titik lokasi kejadian"
      />
    </div>
  );
}
