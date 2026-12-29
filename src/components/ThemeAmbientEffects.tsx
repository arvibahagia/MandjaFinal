import React, { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import type { ThemeId } from '../lib/themeEngine';

interface SnowflakeSpec {
  id: number;
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  blur: number;
  tint: 'white' | 'gold' | 'ice';
  layer: 'bg' | 'mid' | 'fg';
  mobileVisible: boolean;
}

interface FloatingParticleSpec {
  id: number;
  left: string;
  top?: string;
  size: number;
  height?: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  rotate: string;
  variant: 'primary' | 'secondary' | 'accent';
  mobileVisible: boolean;
}

interface StarburstSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  tint: 'gold' | 'silver' | 'blue';
  mobileVisible: boolean;
}

interface StaticSparkSpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  variant: 'gold' | 'emerald' | 'silver';
  mobileVisible: boolean;
}

interface StreakSpec {
  id: number;
  left: string;
  height: number;
  duration: string;
  delay: string;
  tint: 'gold' | 'silver' | 'blue';
  mobileVisible: boolean;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Untaian lampu / bintang halus di sepanjang tepi bawah header khusus tema perayaan.
 * Dipasang di dalam <header> (sticky top-0) sehingga ikut menempel rapi saat scroll.
 */
function HeaderFairyStrand({ theme }: { theme: ThemeId }) {
  const palette: Record<string, string[]> = {
    natal: ['#fef08a', '#f8fafc', '#fb7185', '#fde047', '#86efac'],
    ramadhan: ['#fde68a', '#ecc358', '#5eeab4', '#fef3c7'],
    'idul-fitri': ['#fef08a', '#e8c15a', '#86efac', '#ffffff'],
    kemerdekaan: ['#ef4444', '#ffffff', '#dc2626', '#fef08a'],
    'tahun-baru': ['#fde047', '#e2e8f0', '#60a5fa', '#fef9c3'],
    imlek: ['#facc15', '#ef4444', '#fde047', '#fbbf24'],
  };

  const colors = palette[theme];
  if (!colors) return null;

  const bulbCount = 18;
  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer ambient-fairy-strand pointer-events-none absolute inset-x-0 top-full hidden h-4 items-start justify-between px-6 md:flex lg:px-14"
    >
      {Array.from({ length: bulbCount }, (_, i) => {
        const color = colors[i % colors.length];
        const drop = i % 2 === 0 ? 4 : 8;
        const delay = `${(-i * 0.42).toFixed(2)}s`;
        const duration = `${(2.4 + (i % 4) * 0.65).toFixed(2)}s`;
        return (
          <span
            key={i}
            className="ambient-fairy-drop"
            style={{ height: `${drop + 4}px` }}
          >
            <span
              className="ambient-fairy-bulb"
              style={
                {
                  backgroundColor: color,
                  boxShadow: `0 0 8px 1px ${color}`,
                  animationDuration: duration,
                  animationDelay: delay,
                } as React.CSSProperties
              }
            />
          </span>
        );
      })}
    </div>
  );
}

/**
 * Ornamen gantung sudut kiri & kanan yang menempel tepat di bawah header.
 * Berbasis inline SVG super ringan dengan animasi ayunan pendulum CSS murni.
 */
export function ThemeHeaderDecorations() {
  const { activeResolved } = useTheme();
  const theme = activeResolved.theme;

  if (theme === 'default' || activeResolved.decorationLevel !== 'full') return null;

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient-particles pointer-events-none absolute inset-x-0 top-full z-30 overflow-visible"
    >
      <div className="hidden lg:block">
        {theme === 'ramadhan' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-4">
              <svg width="48" height="118" viewBox="0 0 48 118" fill="none">
                <line x1="24" y1="0" x2="24" y2="30" stroke="#e5b95c" strokeWidth="1.2" strokeOpacity="0.85" />
                <circle cx="24" cy="30" r="2.2" fill="#fde68a" />
                <path d="M16 38 L24 30 L32 38 Z" fill="#b4831f" stroke="#fde68a" strokeWidth="0.9" />
                <rect x="13" y="38" width="22" height="32" rx="8" fill="#06281d" stroke="#ecc358" strokeWidth="1.4" />
                <path d="M19 38 C16 54 16 54 19 70 M29 38 C32 54 32 54 29 70" stroke="#ecc358" strokeWidth="0.85" opacity="0.7" />
                <circle cx="24" cy="54" r="6" fill="#fde68a" opacity="0.9" />
                <circle cx="24" cy="54" r="10" fill="#fde68a" opacity="0.18" />
                <path d="M17 70 L31 70 L28 76 L20 76 Z" fill="#b4831f" stroke="#fde68a" strokeWidth="0.8" />
                <line x1="24" y1="76" x2="24" y2="94" stroke="#ecc358" strokeWidth="1.1" />
                <path d="M24 94 L20 108 M24 94 L24 111 M24 94 L28 108" stroke="#fde68a" strokeWidth="1" strokeLinecap="round" opacity="0.8" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-5">
              <svg width="50" height="106" viewBox="0 0 50 106" fill="none">
                <line x1="25" y1="0" x2="25" y2="26" stroke="#e5b95c" strokeWidth="1.2" strokeOpacity="0.85" />
                <path
                  d="M29 28a16 16 0 1 0 10 28A13 13 0 0 1 29 28Z"
                  fill="#ecc358"
                  stroke="#fef3c7"
                  strokeWidth="0.8"
                />
                <path
                  d="M35 34l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4 1.4-3.4Z"
                  fill="#fef9c3"
                />
                <line x1="22" y1="62" x2="22" y2="82" stroke="#ecc358" strokeWidth="0.9" opacity="0.7" />
                <circle cx="22" cy="84" r="2.2" fill="#5eeab4" />
              </svg>
            </div>
          </>
        )}

        {theme === 'idul-fitri' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-4">
              <svg width="52" height="114" viewBox="0 0 52 114" fill="none">
                <line x1="26" y1="0" x2="26" y2="24" stroke="#e8c15a" strokeWidth="1.2" />
                <path d="M26 24 L45 48 L26 72 L7 48 Z" fill="#0d4a32" stroke="#f7df8f" strokeWidth="1.5" />
                <path d="M16.5 36 L35.5 60 M35.5 36 L16.5 60 M26 24 L26 72 M7 48 L45 48" stroke="#86efac" strokeWidth="0.85" opacity="0.72" />
                <circle cx="26" cy="48" r="4" fill="#fde68a" opacity="0.9" />
                <path d="M22 72 L16 96 M30 72 L36 96" stroke="#e8c15a" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M16 96 L12 106 M16 96 L18 107 M36 96 L34 107 M36 96 L40 106" stroke="#fde68a" strokeWidth="1.1" strokeLinecap="round" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-4">
              <svg width="52" height="108" viewBox="0 0 52 108" fill="none">
                <line x1="26" y1="0" x2="26" y2="22" stroke="#e8c15a" strokeWidth="1.2" />
                <g transform="translate(26 46)">
                  <rect x="-13" y="-13" width="26" height="26" fill="#0d4a32" stroke="#f7df8f" strokeWidth="1.4" />
                  <rect x="-13" y="-13" width="26" height="26" transform="rotate(45)" fill="rgba(232,193,90,0.22)" stroke="#f7df8f" strokeWidth="1.4" />
                  <circle cx="0" cy="0" r="4.5" fill="#fef08a" />
                </g>
                <line x1="26" y1="65" x2="26" y2="86" stroke="#e8c15a" strokeWidth="1.1" />
                <path d="M26 86 L22 98 M26 86 L26 101 M26 86 L30 98" stroke="#fde68a" strokeWidth="1" strokeLinecap="round" />
              </svg>
            </div>
          </>
        )}

        {theme === 'kemerdekaan' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-3">
              <svg width="52" height="118" viewBox="0 0 52 118" fill="none">
                <path d="M12 0 C12 28 24 44 20 84 L12 76 L4 84 C6 44 0 28 0 0 Z" fill="#dc2626" opacity="0.92" />
                <path d="M26 0 C26 32 36 46 32 94 L25 86 L18 94 C20 46 14 32 14 0 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" opacity="0.95" />
                <path d="M38 0 C38 22 46 34 44 62 L38 56 L32 62 C34 34 28 22 28 0 Z" fill="#b91c1c" opacity="0.88" />
                <path
                  d="M25 18 L26.9 23 L32 23.2 L28 26.5 L29.3 31.6 L25 28.6 L20.7 31.6 L22 26.5 L18 23.2 L23.1 23 Z"
                  fill="#fde047"
                  opacity="0.95"
                />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-3">
              <svg width="52" height="118" viewBox="0 0 52 118" fill="none" style={{ transform: 'scaleX(-1)' }}>
                <path d="M12 0 C12 28 24 44 20 84 L12 76 L4 84 C6 44 0 28 0 0 Z" fill="#dc2626" opacity="0.92" />
                <path d="M26 0 C26 32 36 46 32 94 L25 86 L18 94 C20 46 14 32 14 0 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" opacity="0.95" />
                <path d="M38 0 C38 22 46 34 44 62 L38 56 L32 62 C34 34 28 22 28 0 Z" fill="#b91c1c" opacity="0.88" />
                <path
                  d="M25 18 L26.9 23 L32 23.2 L28 26.5 L29.3 31.6 L25 28.6 L20.7 31.6 L22 26.5 L18 23.2 L23.1 23 Z"
                  fill="#fde047"
                  opacity="0.95"
                />
              </svg>
            </div>
          </>
        )}

        {theme === 'natal' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-4">
              <svg width="46" height="106" viewBox="0 0 46 106" fill="none">
                <line x1="23" y1="0" x2="23" y2="32" stroke="#e5be6a" strokeWidth="1.2" />
                <rect x="18" y="30" width="10" height="6" rx="1.5" fill="#d9a734" stroke="#fef3c7" strokeWidth="0.7" />
                <circle cx="23" cy="52" r="17" fill="#8b1e2d" stroke="#f3d794" strokeWidth="1.3" />
                <path d="M10 46 Q23 56 36 46 M10 58 Q23 68 36 58" stroke="#f3d794" strokeWidth="1" opacity="0.75" />
                <circle cx="17" cy="44" r="3.2" fill="#ffffff" opacity="0.28" />
                <path
                  d="M23 47 L24.6 51.2 L29 51.4 L25.5 54 L26.7 58.2 L23 55.8 L19.3 58.2 L20.5 54 L17 51.4 L21.4 51.2 Z"
                  fill="#fef08a"
                />
                <circle cx="23" cy="76" r="2.1" fill="#e5be6a" opacity="0.85" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-4">
              <svg width="46" height="96" viewBox="0 0 46 96" fill="none">
                <line x1="23" y1="0" x2="23" y2="24" stroke="#e5be6a" strokeWidth="1.2" />
                <path
                  d="M23 24 L27.6 36.2 L40.5 36.6 L30.2 44.6 L33.8 57.2 L23 49.8 L12.2 57.2 L15.8 44.6 L5.5 36.6 L18.4 36.2 Z"
                  fill="#e5be6a"
                  stroke="#fef9c3"
                  strokeWidth="1"
                />
                <circle cx="23" cy="42" r="4" fill="#fef9c3" opacity="0.8" />
                <line x1="23" y1="53" x2="23" y2="74" stroke="#f3d794" strokeWidth="0.9" opacity="0.75" />
                <circle cx="23" cy="76" r="2.4" fill="#ffffff" opacity="0.85" />
              </svg>
            </div>
          </>
        )}

        {theme === 'tahun-baru' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-5">
              <svg width="48" height="102" viewBox="0 0 48 102" fill="none">
                <line x1="24" y1="0" x2="24" y2="28" stroke="#f0c351" strokeWidth="1.1" strokeDasharray="3 3" />
                <g transform="translate(24 44)">
                  <path d="M0 -15 V15 M-15 0 H15 M-10.5 -10.5 L10.5 10.5 M10.5 -10.5 L-10.5 10.5" stroke="#fde047" strokeWidth="1.6" strokeLinecap="round" />
                  <circle cx="0" cy="0" r="4.5" fill="#ffffff" />
                  <circle cx="0" cy="0" r="9" stroke="#f0c351" strokeWidth="0.7" opacity="0.55" />
                </g>
                <line x1="24" y1="62" x2="24" y2="80" stroke="#93c5fd" strokeWidth="0.9" opacity="0.7" />
                <circle cx="24" cy="83" r="2.2" fill="#e2e8f0" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-5">
              <svg width="48" height="108" viewBox="0 0 48 108" fill="none">
                <line x1="24" y1="0" x2="24" y2="34" stroke="#93c5fd" strokeWidth="1.1" strokeDasharray="3 3" />
                <g transform="translate(24 52)">
                  <path d="M0 -14 L3.6 -3.6 L14 0 L3.6 3.6 L0 14 L-3.6 3.6 L-14 0 L-3.6 -3.6 Z" fill="#f0c351" stroke="#fef9c3" strokeWidth="0.8" />
                  <circle cx="0" cy="0" r="3" fill="#ffffff" />
                </g>
                <circle cx="10" cy="36" r="1.8" fill="#fef08a" opacity="0.9" />
                <circle cx="37" cy="68" r="1.6" fill="#93c5fd" opacity="0.85" />
              </svg>
            </div>
          </>
        )}

        {theme === 'imlek' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-4">
              <svg width="54" height="122" viewBox="0 0 54 122" fill="none">
                <line x1="27" y1="0" x2="27" y2="24" stroke="#facc15" strokeWidth="1.4" />
                <rect x="18" y="24" width="18" height="5" rx="1.5" fill="#d97706" stroke="#fef08a" strokeWidth="0.8" />
                <rect x="8" y="29" width="38" height="36" rx="18" fill="#b91c1c" stroke="#facc15" strokeWidth="1.6" />
                <ellipse cx="27" cy="47" rx="11" ry="18" stroke="#facc15" strokeWidth="0.9" opacity="0.72" />
                <line x1="27" y1="29" x2="27" y2="65" stroke="#facc15" strokeWidth="0.85" opacity="0.7" />
                <rect x="18" y="65" width="18" height="5" rx="1.5" fill="#d97706" stroke="#fef08a" strokeWidth="0.8" />
                <circle cx="27" cy="47" r="7.5" fill="#facc15" opacity="0.22" />
                <path d="M27 70 V90" stroke="#facc15" strokeWidth="1.5" />
                <circle cx="27" cy="76" r="2.6" fill="#facc15" />
                <path d="M27 90 L21 112 M27 90 L25 115 M27 90 L29 115 M27 90 L33 112" stroke="#dc2626" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M27 90 L24 111 M27 90 L30 111" stroke="#facc15" strokeWidth="0.9" strokeLinecap="round" opacity="0.85" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-4">
              <svg width="54" height="114" viewBox="0 0 54 114" fill="none">
                <line x1="27" y1="0" x2="27" y2="18" stroke="#facc15" strokeWidth="1.4" />
                <rect x="18" y="18" width="18" height="5" rx="1.5" fill="#d97706" stroke="#fef08a" strokeWidth="0.8" />
                <rect x="8" y="23" width="38" height="36" rx="18" fill="#991b1b" stroke="#facc15" strokeWidth="1.6" />
                <ellipse cx="27" cy="41" rx="11" ry="18" stroke="#facc15" strokeWidth="0.9" opacity="0.72" />
                <line x1="27" y1="23" x2="27" y2="59" stroke="#facc15" strokeWidth="0.85" opacity="0.7" />
                <rect x="18" y="59" width="18" height="5" rx="1.5" fill="#d97706" stroke="#fef08a" strokeWidth="0.8" />
                <circle cx="27" cy="41" r="7.5" fill="#facc15" opacity="0.24" />
                <path d="M27 64 V84" stroke="#facc15" strokeWidth="1.5" />
                <circle cx="27" cy="70" r="2.6" fill="#facc15" />
                <path d="M27 84 L21 105 M27 84 L25 108 M27 84 L29 108 M27 84 L33 105" stroke="#dc2626" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M27 84 L24 104 M27 84 L30 104" stroke="#facc15" strokeWidth="0.9" strokeLinecap="round" opacity="0.85" />
              </svg>
            </div>
          </>
        )}

        {theme === 'linmas-mendagri' && (
          <>
            <div className="ambient-pendant ambient-pendant--left left-4">
              <svg width="46" height="92" viewBox="0 0 46 92" fill="none">
                <line x1="23" y1="0" x2="23" y2="20" stroke="#f5c43d" strokeWidth="1.2" strokeOpacity="0.8" />
                <path
                  d="M23 20 L38 26 V40 C38 51 31 59 23 63 C15 59 8 51 8 40 V26 Z"
                  fill="#3c424a"
                  stroke="#f5c43d"
                  strokeWidth="1.5"
                />
                <path
                  d="M23 25 L34 29.5 V39.5 C34 48 28.8 54.4 23 57.6 C17.2 54.4 12 48 12 39.5 V29.5 Z"
                  fill="#991b1b"
                  stroke="#fde68a"
                  strokeWidth="0.7"
                />
                <path
                  d="M23 32 L25 37.5 L30.8 37.8 L26.2 41.3 L27.8 46.8 L23 43.6 L18.2 46.8 L19.8 41.3 L15.2 37.8 L21 37.5 Z"
                  fill="#fde047"
                />
                <line x1="23" y1="63" x2="23" y2="78" stroke="#f5c43d" strokeWidth="1.1" strokeOpacity="0.75" />
                <circle cx="23" cy="80" r="2.2" fill="#e2e8f0" />
              </svg>
            </div>
            <div className="ambient-pendant ambient-pendant--right right-4">
              <svg width="46" height="92" viewBox="0 0 46 92" fill="none">
                <line x1="23" y1="0" x2="23" y2="20" stroke="#f5c43d" strokeWidth="1.2" strokeOpacity="0.8" />
                <path
                  d="M23 20 L38 26 V40 C38 51 31 59 23 63 C15 59 8 51 8 40 V26 Z"
                  fill="#3c424a"
                  stroke="#f5c43d"
                  strokeWidth="1.5"
                />
                <path
                  d="M23 25 L34 29.5 V39.5 C34 48 28.8 54.4 23 57.6 C17.2 54.4 12 48 12 39.5 V29.5 Z"
                  fill="#262b32"
                  stroke="#e2e8f0"
                  strokeWidth="0.7"
                />
                <path d="M16 37 L23 31 L30 37" stroke="#f5c43d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 44 L23 38 L30 44" stroke="#f5c43d" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 51 L23 45 L30 51" stroke="#e2e8f0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="23" y1="63" x2="23" y2="78" stroke="#f5c43d" strokeWidth="1.1" strokeOpacity="0.75" />
                <circle cx="23" cy="80" r="2.2" fill="#f5c43d" />
              </svg>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Natal — salju 3-lapis (latar mikro, tengah tajam, depan bokeh emas/salju)
 * 100% GPU-composited menggunakan transform3d tanpa animasi margin-left.
 */
function NatalAmbient() {
  const flakes = useMemo<SnowflakeSpec[]>(() => {
    const rand = seededRandom(25122026);
    return Array.from({ length: 38 }, (_, idx) => {
      const layer: SnowflakeSpec['layer'] = idx < 14 ? 'bg' : idx < 30 ? 'mid' : 'fg';
      const size =
        layer === 'bg'
          ? 2 + rand() * 1.4
          : layer === 'mid'
            ? 3.2 + rand() * 2.2
            : 5.5 + rand() * 2.8;
      const tint: SnowflakeSpec['tint'] =
        idx % 7 === 0 ? 'gold' : idx % 5 === 0 ? 'ice' : 'white';
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number(
          (layer === 'bg'
            ? 0.24 + rand() * 0.2
            : layer === 'mid'
              ? 0.44 + rand() * 0.3
              : 0.38 + rand() * 0.26
          ).toFixed(2)
        ),
        duration: `${(layer === 'bg' ? 17 + rand() * 10 : layer === 'mid' ? 11 + rand() * 8 : 8.5 + rand() * 6).toFixed(2)}s`,
        delay: `${(-rand() * 24).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * (layer === 'fg' ? 76 : 48)).toFixed(1)}px`,
        blur: layer === 'fg' ? 1.2 : 0,
        tint,
        layer,
        mobileVisible: idx % 2 === 0,
      };
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer natal-snowfall pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="natal-aurora-glow natal-aurora-glow--left" />
      <span className="natal-aurora-glow natal-aurora-glow--right" />
      {flakes.map((f) => (
        <span
          key={f.id}
          className={`natal-snowflake ${
            f.tint === 'gold' ? 'is-gold' : f.tint === 'ice' ? 'is-ice' : ''
          } ${f.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: f.left,
              width: `${f.size}px`,
              height: `${f.size}px`,
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
              animationDuration: f.duration,
              animationDelay: f.delay,
              '--snow-drift': f.drift,
              '--ambient-peak': f.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Ramadhan — bara lentera emas lembut yang naik perlahan + bintang 4-sudut berkelip tipis.
 */
function RamadhanAmbient() {
  const { motes, stars } = useMemo(() => {
    const rand = seededRandom(14470901);
    const moteList: FloatingParticleSpec[] = Array.from({ length: 24 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((idx % 4 === 0 ? 6 + rand() * 3.2 : 2.8 + rand() * 2.2).toFixed(1)),
      opacity: Number((0.28 + rand() * 0.34).toFixed(2)),
      duration: `${(12 + rand() * 12).toFixed(2)}s`,
      delay: `${(-rand() * 24).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 46).toFixed(1)}px`,
      rotate: '0deg',
      variant: idx % 4 === 0 ? 'secondary' : idx % 7 === 0 ? 'accent' : 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    const starCoords: Array<[number, number]> = [
      [5, 18],
      [12, 36],
      [89, 20],
      [94, 40],
      [7, 64],
      [92, 68],
      [18, 14],
      [82, 15],
      [15, 78],
      [85, 80],
    ];
    const starList: StaticSparkSpec[] = starCoords.map(([lx, ty], idx) => ({
      id: idx,
      left: `${lx}%`,
      top: `${ty}%`,
      size: Number((7.5 + rand() * 5.5).toFixed(1)),
      duration: `${(3.2 + rand() * 3.4).toFixed(2)}s`,
      delay: `${(-rand() * 5).toFixed(2)}s`,
      opacity: Number((0.36 + rand() * 0.3).toFixed(2)),
      variant: idx % 3 === 0 ? 'emerald' : 'gold',
      mobileVisible: idx < 4,
    }));

    return { motes: moteList, stars: starList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--ramadhan pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="ramadhan-lantern-glow ramadhan-lantern-glow--left" />
      <span className="ramadhan-lantern-glow ramadhan-lantern-glow--right" />

      {stars.map((s) => (
        <span
          key={`star-${s.id}`}
          className={`ambient-twinkle-star ${s.variant === 'emerald' ? 'is-emerald' : 'is-gold'} ${
            s.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDuration: s.duration,
              animationDelay: s.delay,
              '--ambient-peak': s.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {motes.map((m) => (
        <span
          key={`mote-${m.id}`}
          className={`ramadhan-mote ${
            m.variant === 'secondary' ? 'is-teal' : m.variant === 'accent' ? 'is-ring' : ''
          } ${m.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: m.left,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDuration: m.duration,
              animationDelay: m.delay,
              '--ambient-drift': m.drift,
              '--ambient-peak': m.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Idul Fitri — kilau geometris ketupat emas & hijau zamrud melayang perlahan + aura hangat.
 */
function IdulFitriAmbient() {
  const { diamonds, glints } = useMemo(() => {
    const rand = seededRandom(14471001);
    const diamondList: FloatingParticleSpec[] = Array.from({ length: 22 }, (_, idx) => {
      const size = idx % 3 === 0 ? 8.5 + rand() * 4.5 : 5 + rand() * 3.2;
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number((0.28 + rand() * 0.28).toFixed(2)),
        duration: `${(13 + rand() * 12).toFixed(2)}s`,
        delay: `${(-rand() * 24).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * 50).toFixed(1)}px`,
        rotate: `${Math.round(rand() > 0.5 ? 210 : -210)}deg`,
        variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
        mobileVisible: idx % 2 === 0,
      };
    });

    const glintCoords: Array<[number, number]> = [
      [6, 22],
      [93, 20],
      [11, 56],
      [88, 52],
      [17, 14],
      [84, 15],
      [9, 78],
      [91, 76],
    ];
    const glintList: StaticSparkSpec[] = glintCoords.map(([lx, ty], idx) => ({
      id: idx,
      left: `${lx}%`,
      top: `${ty}%`,
      size: Number((8 + rand() * 5).toFixed(1)),
      duration: `${(3.6 + rand() * 3.2).toFixed(2)}s`,
      delay: `${(-rand() * 5).toFixed(2)}s`,
      opacity: Number((0.36 + rand() * 0.28).toFixed(2)),
      variant: idx % 2 === 0 ? 'gold' : 'emerald',
      mobileVisible: idx < 4,
    }));

    return { diamonds: diamondList, glints: glintList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--idul-fitri pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="fitri-halo-glow fitri-halo-glow--left" />
      <span className="fitri-halo-glow fitri-halo-glow--right" />

      {glints.map((g) => (
        <span
          key={`glint-${g.id}`}
          className={`ambient-twinkle-star ${g.variant === 'emerald' ? 'is-emerald' : 'is-gold'} ${
            g.mobileVisible ? '' : 'hidden sm:block'
          }`}
          style={
            {
              left: g.left,
              top: g.top,
              width: `${g.size}px`,
              height: `${g.size}px`,
              animationDuration: g.duration,
              animationDelay: g.delay,
              '--ambient-peak': g.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {diamonds.map((d) => (
        <span
          key={`diamond-${d.id}`}
          className={`fitri-ketupat ${
            d.variant === 'secondary'
              ? 'is-emerald'
              : d.variant === 'accent'
                ? 'is-outline'
                : 'is-gold'
          } ${d.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: d.left,
              width: `${d.size}px`,
              height: `${d.size}px`,
              animationDuration: d.duration,
              animationDelay: d.delay,
              '--ambient-drift': d.drift,
              '--ambient-rotate': d.rotate,
              '--ambient-peak': d.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Kemerdekaan RI — pita konfeti merah, putih mutiara & aksen emas dengan tumble halus.
 */
function KemerdekaanAmbient() {
  const ribbons = useMemo<FloatingParticleSpec[]>(() => {
    const rand = seededRandom(17081945);
    return Array.from({ length: 28 }, (_, idx) => {
      const isShort = idx % 4 === 0;
      const w = isShort ? 5.5 + rand() * 2 : 3.5 + rand() * 2;
      const h = isShort ? 5.5 + rand() * 2 : 11 + rand() * 7;
      const variant: FloatingParticleSpec['variant'] =
        idx % 7 === 0 ? 'accent' : idx % 2 === 0 ? 'primary' : 'secondary';
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(w.toFixed(1)),
        height: Number(h.toFixed(1)),
        opacity: Number(
          (variant === 'secondary' ? 0.56 + rand() * 0.24 : 0.36 + rand() * 0.28).toFixed(2)
        ),
        duration: `${(9.5 + rand() * 10).toFixed(2)}s`,
        delay: `${(-rand() * 18).toFixed(2)}s`,
        drift: `${((rand() - 0.5) * 68).toFixed(1)}px`,
        rotate: `${Math.round((rand() > 0.5 ? 1 : -1) * (240 + rand() * 200))}deg`,
        variant,
        mobileVisible: idx % 2 === 0,
      };
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--kemerdekaan pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="merdeka-aurora-glow merdeka-aurora-glow--left" />
      <span className="merdeka-aurora-glow merdeka-aurora-glow--right" />

      {ribbons.map((r) => (
        <span
          key={r.id}
          className={`merdeka-ribbon ${
            r.variant === 'primary'
              ? 'is-red'
              : r.variant === 'secondary'
                ? 'is-white'
                : 'is-gold'
          } ${r.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: r.left,
              width: `${r.size}px`,
              height: `${r.height}px`,
              animationDuration: r.duration,
              animationDelay: r.delay,
              '--ambient-drift': r.drift,
              '--ambient-rotate': r.rotate,
              '--ambient-peak': r.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Tahun Baru — kembang api berlapis (cincin + inti kilau) di tepi layar
 * ditambah jejak meteor sampanye vertikal & percikan emas/perak/biru.
 */
function TahunBaruAmbient() {
  const { bursts, sparks, streaks } = useMemo(() => {
    const rand = seededRandom(1012027);
    const burstDefs: Array<{ left: string; top: string; size: number; tint: StarburstSpec['tint'] }> = [
      { left: '8%', top: '22%', size: 74, tint: 'gold' },
      { left: '91%', top: '20%', size: 80, tint: 'gold' },
      { left: '6%', top: '58%', size: 58, tint: 'silver' },
      { left: '93%', top: '54%', size: 64, tint: 'blue' },
      { left: '16%', top: '38%', size: 52, tint: 'silver' },
      { left: '83%', top: '40%', size: 54, tint: 'gold' },
    ];
    const burstList: StarburstSpec[] = burstDefs.map((b, idx) => ({
      id: idx,
      left: b.left,
      top: b.top,
      size: b.size,
      duration: `${(6.8 + rand() * 3.8).toFixed(2)}s`,
      delay: `${(-idx * 1.75 - rand()).toFixed(2)}s`,
      tint: b.tint,
      mobileVisible: idx < 2,
    }));

    const streakList: StreakSpec[] = [
      { id: 0, left: '10%', height: 64, duration: '7.4s', delay: '-1.2s', tint: 'gold', mobileVisible: true },
      { id: 1, left: '88%', height: 72, duration: '8.2s', delay: '-4.1s', tint: 'silver', mobileVisible: true },
      { id: 2, left: '22%', height: 52, duration: '9.1s', delay: '-6.3s', tint: 'blue', mobileVisible: false },
      { id: 3, left: '78%', height: 58, duration: '7.9s', delay: '-2.7s', tint: 'gold', mobileVisible: false },
    ];

    const sparkList: FloatingParticleSpec[] = Array.from({ length: 20 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((idx % 3 === 0 ? 4.4 + rand() * 2.2 : 2.5 + rand() * 1.8).toFixed(1)),
      opacity: Number((0.34 + rand() * 0.36).toFixed(2)),
      duration: `${(10 + rand() * 10).toFixed(2)}s`,
      delay: `${(-rand() * 19).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 40).toFixed(1)}px`,
      rotate: '0deg',
      variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    return { bursts: burstList, sparks: sparkList, streaks: streakList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--tahun-baru pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="newyear-aurora-glow newyear-aurora-glow--left" />
      <span className="newyear-aurora-glow newyear-aurora-glow--right" />

      {streaks.map((st) => (
        <span
          key={`streak-${st.id}`}
          className={`newyear-streak is-${st.tint} ${st.mobileVisible ? '' : 'hidden sm:block'}`}
          style={{
            left: st.left,
            height: `${st.height}px`,
            animationDuration: st.duration,
            animationDelay: st.delay,
          }}
        />
      ))}

      {bursts.map((b) => (
        <span
          key={`burst-${b.id}`}
          className={`newyear-firework-wrap ${b.mobileVisible ? '' : 'hidden sm:block'}`}
          style={{
            left: b.left,
            top: b.top,
            width: `${b.size}px`,
            height: `${b.size}px`,
          }}
        >
          <span
            className={`newyear-firework is-${b.tint}`}
            style={{
              animationDuration: b.duration,
              animationDelay: b.delay,
            }}
          />
          <span
            className={`newyear-firework-core is-${b.tint}`}
            style={{
              animationDuration: b.duration,
              animationDelay: b.delay,
            }}
          />
        </span>
      ))}

      {sparks.map((s) => (
        <span
          key={`spark-${s.id}`}
          className={`newyear-spark ${
            s.variant === 'secondary'
              ? 'is-silver'
              : s.variant === 'accent'
                ? 'is-blue'
                : 'is-gold'
          } ${s.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: s.left,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDuration: s.duration,
              animationDelay: s.delay,
              '--ambient-drift': s.drift,
              '--ambient-peak': s.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Imlek — kelopak bunga mei (plum blossom) merah-emas melayang lembut + bara emas pembawa hoki.
 */
function ImlekAmbient() {
  const { petals, embers } = useMemo(() => {
    const rand = seededRandom(17022026);
    const petalList: FloatingParticleSpec[] = Array.from({ length: 18 }, (_, idx) => {
      const size = 6.5 + rand() * 5;
      return {
        id: idx,
        left: `${(rand() * 100).toFixed(2)}%`,
        size: Number(size.toFixed(1)),
        opacity: Number((0.32 + rand() * 0.28).toFixed(2)),
        duration: `${(11.5 + rand() * 11).toFixed(2)}s`,
        delay: `${(-rand() * 22).toFixed(2)}s`,
        drift: `${(26 + rand() * 48).toFixed(1)}px`,
        rotate: `${Math.round(180 + rand() * 240)}deg`,
        variant: idx % 3 === 0 ? 'secondary' : idx % 5 === 0 ? 'accent' : 'primary',
        mobileVisible: idx % 2 === 0,
      };
    });

    const emberList: FloatingParticleSpec[] = Array.from({ length: 14 }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      size: Number((3 + rand() * 2.8).toFixed(1)),
      opacity: Number((0.32 + rand() * 0.3).toFixed(2)),
      duration: `${(11 + rand() * 10).toFixed(2)}s`,
      delay: `${(-rand() * 20).toFixed(2)}s`,
      drift: `${((rand() - 0.5) * 38).toFixed(1)}px`,
      rotate: '0deg',
      variant: 'primary',
      mobileVisible: idx % 2 === 0,
    }));

    return { petals: petalList, embers: emberList };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="no-print theme-ambient-layer theme-ambient--imlek pointer-events-none fixed inset-0 z-40 overflow-hidden"
    >
      <span className="imlek-lantern-glow imlek-lantern-glow--left" />
      <span className="imlek-lantern-glow imlek-lantern-glow--right" />

      {petals.map((p) => (
        <span
          key={`petal-${p.id}`}
          className={`imlek-petal ${
            p.variant === 'secondary'
              ? 'is-rose'
              : p.variant === 'accent'
                ? 'is-gold'
                : 'is-crimson'
          } ${p.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: p.left,
              width: `${p.size}px`,
              height: `${(p.size * 0.68).toFixed(1)}px`,
              animationDuration: p.duration,
              animationDelay: p.delay,
              '--ambient-drift': p.drift,
              '--ambient-rotate': p.rotate,
              '--ambient-peak': p.opacity,
            } as React.CSSProperties
          }
        />
      ))}

      {embers.map((e) => (
        <span
          key={`ember-${e.id}`}
          className={`imlek-ember ${e.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: e.left,
              width: `${e.size}px`,
              height: `${e.size}px`,
              animationDuration: e.duration,
              animationDelay: e.delay,
              '--ambient-drift': e.drift,
              '--ambient-peak': e.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function LinmasAmbient() {
  const sparks = useMemo<StaticSparkSpec[]>(() => {
    const rand = seededRandom(112023);
    return Array.from({ length: 14 }, (_, i) => ({
      id: i,
      left: `${6 + rand() * 88}%`,
      top: `${12 + rand() * 76}%`,
      size: 2.5 + rand() * 3,
      duration: `${(4.2 + rand() * 3.8).toFixed(2)}s`,
      delay: `${(-rand() * 5).toFixed(2)}s`,
      opacity: Number((0.28 + rand() * 0.34).toFixed(2)),
      variant: i % 3 === 0 ? 'gold' : 'silver',
      mobileVisible: i < 6,
    }));
  }, []);

  return (
    <div aria-hidden="true" className="no-print theme-ambient-layer pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {sparks.map((s) => (
        <span
          key={s.id}
          className={`ramadhan-spark ${s.variant === 'gold' ? 'is-gold' : ''} ${s.mobileVisible ? '' : 'hidden sm:block'}`}
          style={
            {
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              background:
                s.variant === 'gold'
                  ? 'radial-gradient(circle, #fde047 0%, rgba(245,196,61,0.35) 55%, transparent 100%)'
                  : 'radial-gradient(circle, #f1f5f9 0%, rgba(148,163,184,0.3) 55%, transparent 100%)',
              animationDuration: s.duration,
              animationDelay: s.delay,
              '--ambient-peak': s.opacity,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const AMBIENT_MAP: Partial<Record<ThemeId, React.ComponentType>> = {
  ramadhan: RamadhanAmbient,
  'idul-fitri': IdulFitriAmbient,
  kemerdekaan: KemerdekaanAmbient,
  natal: NatalAmbient,
  'tahun-baru': TahunBaruAmbient,
  imlek: ImlekAmbient,
  'linmas-mendagri': LinmasAmbient,
};

/**
 * Efek ambient tematik ringan berbasis CSS murni untuk setiap tema hari besar.
 * - GPU-accelerated (transform & opacity), tanpa canvas/loop JS
 * - Non-interaktif (pointer-events: none) sehingga tidak mengganggu klik
 * - Otomatis nonaktif saat print (@media print) dan prefers-reduced-motion
 */
export function ThemeAmbientEffects() {
  const { activeResolved } = useTheme();
  const AmbientComponent = AMBIENT_MAP[activeResolved.theme];

  if (!AmbientComponent || activeResolved.decorationLevel !== 'full') return null;
  return (
    <div className="theme-ambient-particles">
      <AmbientComponent />
    </div>
  );
}
