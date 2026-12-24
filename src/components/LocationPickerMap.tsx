import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin } from 'lucide-react';
import type { Kelurahan } from '../types';

const KELURAHAN_CENTERS: Record<Kelurahan, [number, number]> = {
  Jatihandap: [-6.8985, 107.6655],
  'Pasir Impun': [-6.8935, 107.6745],
  Sindangjaya: [-6.8855, 107.6845],
  Karangpamulang: [-6.9035, 107.6742],
};

const DEFAULT_CENTER: [number, number] = [-6.8935, 107.6745];

interface LocationPickerMapProps {
  latitude?: number;
  longitude?: number;
  kelurahan?: Kelurahan;
  onSelect: (lat: number, lng: number) => void;
}

/**
 * Interactive map pin picker using Leaflet + free OpenStreetMap tiles.
 * Zero paid API keys or subscriptions required.
 */
export function LocationPickerMap({
  latitude,
  longitude,
  kelurahan,
  onSelect,
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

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
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: '',
      html: `<div style="width:26px;height:26px;border-radius:9999px;background:#047857;border:3px solid #ffffff;box-shadow:0 6px 18px rgba(4,11,9,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#d3f56b;"></div></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });

    const placeMarker = (lat: number, lng: number) => {
      const rLat = Number(lat.toFixed(6));
      const rLng = Number(lng.toFixed(6));
      if (!markerRef.current) {
        const marker = L.marker([rLat, rLng], { icon: pinIcon, draggable: true }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onSelectRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([rLat, rLng]);
      }
      onSelectRef.current(rLat, rLng);
    };

    if (typeof latitude === 'number' && typeof longitude === 'number') {
      placeMarker(latitude, longitude);
    }

    map.on('click', (evt: L.LeafletMouseEvent) => {
      placeMarker(evt.latlng.lat, evt.latlng.lng);
    });

    mapRef.current = map;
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

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
          <MapPin className="h-3.5 w-3.5 text-emerald-700" />
          Ketuk peta atau geser pin untuk menandai lokasi (Gratis · OpenStreetMap)
        </span>
        {kelurahan && (
          <button
            type="button"
            onClick={handleRecenterKelurahan}
            className="cursor-pointer rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10.5px] font-bold text-emerald-800 hover:bg-emerald-100"
          >
            Fokus Kel. {kelurahan}
          </button>
        )}
      </div>
      <div
        ref={containerRef}
        className="relative z-0 h-[240px] w-full overflow-hidden rounded-2xl border border-emerald-200 shadow-inner sm:h-[270px]"
        aria-label="Peta interaktif pilih titik lokasi kejadian"
      />
    </div>
  );
}
