import React, { useEffect, useState } from 'react';
import { Eye, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { THEME_BANNER_DISMISS_PREFIX, THEME_META, type ThemeId } from '../lib/themeEngine';

function ThemeOrnamentSvg({ theme }: { theme: ThemeId }) {
  switch (theme) {
    case 'ramadhan':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="h-5 w-5 shrink-0"
          fill="none"
        >
          <path
            d="M17.5 4.5a9.5 9.5 0 1 0 6 16.5A7.5 7.5 0 0 1 17.5 4.5Z"
            fill="currentColor"
            className="text-amber-300"
          />
          <circle cx="20.5" cy="9" r="1.4" fill="currentColor" className="text-amber-200" />
        </svg>
      );
    case 'idul-fitri':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="h-5 w-5 shrink-0"
          fill="none"
        >
          <path
            d="M14 4 L23 13 L14 22 L5 13 Z"
            stroke="currentColor"
            strokeWidth="1.8"
            className="text-amber-300"
          />
          <path
            d="M9.5 8.5 L18.5 17.5 M18.5 8.5 L9.5 17.5"
            stroke="currentColor"
            strokeWidth="1.3"
            className="text-emerald-200"
          />
          <path d="M12 22 L10 26 M16 22 L18 26" stroke="currentColor" strokeWidth="1.5" className="text-amber-300" />
        </svg>
      );
    case 'kemerdekaan':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 20"
          className="h-4 w-5 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-white/40"
        >
          <rect x="0" y="0" width="28" height="10" fill="#dc2626" />
          <rect x="0" y="10" width="28" height="10" fill="#f8fafc" />
        </svg>
      );
    case 'natal':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="h-5 w-5 shrink-0"
          fill="none"
        >
          <path
            d="M14 3 L16.2 10.2 L23.5 10.5 L17.6 14.8 L19.8 22 L14 17.6 L8.2 22 L10.4 14.8 L4.5 10.5 L11.8 10.2 Z"
            fill="currentColor"
            className="text-amber-300"
          />
        </svg>
      );
    case 'tahun-baru':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="h-5 w-5 shrink-0"
          fill="none"
        >
          <path
            d="M14 3v5M14 20v5M3 14h5M20 14h5M6.2 6.2l3.5 3.5M18.3 18.3l3.5 3.5M21.8 6.2l-3.5 3.5M9.7 18.3l-3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            className="text-amber-300"
          />
          <circle cx="14" cy="14" r="2.2" fill="currentColor" className="text-slate-100" />
        </svg>
      );
    case 'imlek':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 28"
          className="h-5 w-5 shrink-0"
          fill="none"
        >
          <line x1="14" y1="2" x2="14" y2="6" stroke="#fde047" strokeWidth="1.6" />
          <rect x="7" y="6" width="14" height="14" rx="6.5" fill="#dc2626" stroke="#fde047" strokeWidth="1.6" />
          <line x1="14" y1="20" x2="14" y2="25" stroke="#fde047" strokeWidth="1.6" />
          <line x1="11" y1="6" x2="11" y2="20" stroke="#fde047" strokeWidth="1" opacity="0.65" />
          <line x1="17" y1="6" x2="17" y2="20" stroke="#fde047" strokeWidth="1" opacity="0.65" />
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
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-amber-400/50 bg-amber-500 px-3 py-1.5 text-center text-[11px] font-bold text-slate-950">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" />
            Mode Pratinjau Lokal — Tema: {meta.shortName} (tidak terlihat oleh pengunjung lain)
          </span>
          <button
            type="button"
            onClick={clearPreview}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-slate-950/15 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 hover:bg-slate-950/25"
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
          <div className="container-shell flex min-h-9 items-center justify-between gap-2 py-1.5">
            <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-2.5">
              <ThemeOrnamentSvg theme={activeResolved.theme} />
              <span
                className="hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase sm:inline-flex"
                style={{
                  backgroundColor: 'var(--theme-banner-badge-bg)',
                  color: 'var(--theme-banner-badge-text)',
                }}
              >
                {meta.shortName}
              </span>
              <p className="truncate text-center text-[11px] font-semibold tracking-wide sm:text-xs">
                {activeResolved.greeting}
                <span
                  className="ml-2 hidden font-normal opacity-80 md:inline"
                  style={{ color: 'var(--theme-banner-subtext)' }}
                >
                  — Satgas Linmas Kecamatan Mandalajati
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Tutup banner ucapan"
              title="Tutup sementara"
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-75 transition hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
