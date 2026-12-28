import React, { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { THEME_BANNER_DISMISS_PREFIX, THEME_META, type ThemeId } from '../lib/themeEngine';

function ThemeOrnamentSvg({ theme }: { theme: ThemeId }) {
  switch (theme) {
    case 'ramadhan':
      return (
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-4.5 w-4.5 shrink-0" fill="none">
          <path
            d="M17.5 4.5a9.5 9.5 0 1 0 6 16.5A7.5 7.5 0 0 1 17.5 4.5Z"
            fill="#fde68a"
          />
          <path
            d="M21 7.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5Z"
            fill="#fef9c3"
          />
        </svg>
      );
    case 'idul-fitri':
      return (
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-4.5 w-4.5 shrink-0" fill="none">
          <path
            d="M14 3.5 L23 12.5 L14 21.5 L5 12.5 Z"
            fill="rgba(232,193,90,0.22)"
            stroke="#fde68a"
            strokeWidth="1.7"
          />
          <path
            d="M9.5 8 L18.5 17 M18.5 8 L9.5 17"
            stroke="#a7f3d0"
            strokeWidth="1.2"
          />
          <path
            d="M12 21.5 L9.5 25.5 M16 21.5 L18.5 25.5"
            stroke="#fde68a"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'kemerdekaan':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 18"
          className="h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] shadow-xs ring-1 ring-white/50"
        >
          <rect x="0" y="0" width="28" height="9" fill="#dc2626" />
          <rect x="0" y="9" width="28" height="9" fill="#ffffff" />
        </svg>
      );
    case 'natal':
      return (
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-4.5 w-4.5 shrink-0" fill="none">
          <path
            d="M14 2.8 L16.5 10.1 L24 10.3 L18 14.9 L20.2 22.3 L14 17.8 L7.8 22.3 L10 14.9 L4 10.3 L11.5 10.1 Z"
            fill="#fde68a"
            stroke="#fef9c3"
            strokeWidth="0.6"
          />
        </svg>
      );
    case 'tahun-baru':
      return (
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-4.5 w-4.5 shrink-0" fill="none">
          <path
            d="M14 2.5v5M14 20.5v5M2.5 14h5M20.5 14h5M5.8 5.8l3.5 3.5M18.7 18.7l3.5 3.5M22.2 5.8l-3.5 3.5M9.3 18.7l-3.5 3.5"
            stroke="#fde047"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="14" cy="14" r="2.4" fill="#ffffff" />
        </svg>
      );
    case 'imlek':
      return (
        <svg aria-hidden="true" viewBox="0 0 28 28" className="h-4.5 w-4.5 shrink-0" fill="none">
          <line x1="14" y1="2" x2="14" y2="6" stroke="#fde047" strokeWidth="1.6" />
          <rect
            x="6.5"
            y="6"
            width="15"
            height="14"
            rx="7"
            fill="#dc2626"
            stroke="#fde047"
            strokeWidth="1.6"
          />
          <line x1="14" y1="20" x2="14" y2="25.5" stroke="#fde047" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="11" y1="6.3" x2="11" y2="19.7" stroke="#fde047" strokeWidth="1" opacity="0.65" />
          <line x1="17" y1="6.3" x2="17" y2="19.7" stroke="#fde047" strokeWidth="1" opacity="0.65" />
        </svg>
      );
    default:
      return null;
  }
}

export function ThemeBanner() {
  const { activeResolved, isPreviewActive, clearPreview } = useTheme();
  const dismissKey = `${THEME_BANNER_DISMISS_PREFIX}${activeResolved.theme}_${activeResolved.wibDate}`;
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isPreviewActive) {
      setDismissed(false);
      return;
    }
    try {
      setDismissed(window.sessionStorage.getItem(dismissKey) === '1');
    } catch {
      setDismissed(false);
    }
  }, [dismissKey, isPreviewActive]);

  const handleDismiss = () => {
    setDismissed(true);
    if (!isPreviewActive) {
      try {
        window.sessionStorage.setItem(dismissKey, '1');
      } catch {
        // ignore storage error
      }
    }
  };

  const shouldShowGreeting =
    activeResolved.showBanner &&
    activeResolved.theme !== 'default' &&
    Boolean(activeResolved.greeting) &&
    !dismissed;

  if (!shouldShowGreeting && !isPreviewActive) return null;

  const meta = THEME_META[activeResolved.theme];

  return (
    <div className="no-print w-full">
      {isPreviewActive && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-400/60 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3 py-1.5 text-center text-[11px] font-bold text-slate-950 shadow-xs">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Mode Pratinjau Lokal — Tema: {meta.shortName} (tidak terlihat oleh pengunjung lain)
          </span>
          <button
            type="button"
            onClick={clearPreview}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-slate-950/15 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 transition hover:bg-slate-950/25"
          >
            Tutup Preview
          </button>
        </div>
      )}

      {shouldShowGreeting && (
        <div
          role="region"
          aria-label="Ucapan Hari Besar"
          className="theme-greeting-banner relative w-full overflow-hidden"
        >
          {/* Decorative motif overlay & layered radial edge glows */}
          <div aria-hidden="true" className="theme-motif-overlay pointer-events-none absolute inset-0 opacity-[0.26]" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-44 bg-gradient-to-r from-white/15 via-white/5 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-44 bg-gradient-to-l from-white/15 via-white/5 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          <div className="container-shell relative z-10 flex min-h-10.5 items-center justify-between gap-2 py-1.5">
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/30 bg-white/12 shadow-[0_0_16px_-4px_rgba(255,255,255,0.55)] ring-1 ring-white/15 backdrop-blur-xs">
                <ThemeOrnamentSvg theme={activeResolved.theme} />
              </span>
              <span
                className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/25 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] uppercase shadow-xs backdrop-blur-xs sm:inline-flex"
                style={{
                  backgroundColor: 'var(--theme-banner-badge-bg)',
                  color: 'var(--theme-banner-badge-text)',
                }}
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />
                {meta.shortName}
              </span>
              <p className="truncate text-center text-[11px] font-bold tracking-[0.02em] drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)] sm:text-xs">
                {activeResolved.greeting}
                <span
                  className="ml-2 hidden font-medium opacity-90 md:inline"
                  style={{ color: 'var(--theme-banner-subtext)' }}
                >
                  · Satgas Linmas Kecamatan Mandalajati
                </span>
              </p>
              <span className="hidden h-1 w-1 rounded-full bg-white/45 lg:inline-block" aria-hidden="true" />
              <span
                className="hidden text-[11px] font-semibold opacity-85 lg:inline"
                style={{ color: 'var(--theme-banner-subtext)' }}
              >
                Siaga 24/7
              </span>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Tutup banner ucapan"
              title="Tutup sementara"
              className="relative inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/8 opacity-85 transition duration-200 before:absolute before:-inset-2.5 sm:before:hidden hover:scale-105 hover:bg-white/20 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
