import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Megaphone,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch, formatDateIndo } from '../lib/api';
import type { HomePopupAnnouncement, HomePopupTheme } from '../types';
import { ModalPortal } from './ModalPortal';
import { EASE_OUT } from './ui/motion';

const THEME_STYLES: Record<
  HomePopupTheme,
  {
    headerBg: string;
    accentBar: string;
    badgeBg: string;
    badgeText: string;
    ctaBg: string;
    ctaHover: string;
    dotActive: string;
    iconWrap: string;
    border: string;
  }
> = {
  emerald: {
    headerBg: 'bg-gradient-to-br from-[#06231a] via-[#0a3c2d] to-[#0f5e45]',
    accentBar: 'from-emerald-400 via-mint-300 to-emerald-500',
    badgeBg: 'bg-mint-400/20 border-mint-300/35',
    badgeText: 'text-mint-200',
    ctaBg: 'bg-emerald-800 text-white shadow-emerald-900/20',
    ctaHover: 'hover:bg-emerald-900',
    dotActive: 'bg-emerald-700',
    iconWrap: 'bg-mint-400/20 border-mint-300/30 text-mint-200',
    border: 'border-emerald-200/80',
  },
  amber: {
    headerBg: 'bg-gradient-to-br from-[#3b2104] via-[#6b3a07] to-[#8f500b]',
    accentBar: 'from-amber-300 via-yellow-300 to-amber-500',
    badgeBg: 'bg-amber-300/20 border-amber-200/40',
    badgeText: 'text-amber-100',
    ctaBg: 'bg-amber-500 text-ink-950 shadow-amber-500/25',
    ctaHover: 'hover:bg-amber-400',
    dotActive: 'bg-amber-600',
    iconWrap: 'bg-amber-300/20 border-amber-200/35 text-amber-100',
    border: 'border-amber-200/90',
  },
  rose: {
    headerBg: 'bg-gradient-to-br from-[#3b0912] via-[#751526] to-[#991b1b]',
    accentBar: 'from-rose-400 via-red-400 to-rose-500',
    badgeBg: 'bg-rose-300/20 border-rose-200/40',
    badgeText: 'text-rose-100',
    ctaBg: 'bg-red-700 text-white shadow-red-900/25',
    ctaHover: 'hover:bg-red-800',
    dotActive: 'bg-red-600',
    iconWrap: 'bg-rose-300/20 border-rose-200/35 text-rose-100',
    border: 'border-rose-200/90',
  },
  slate: {
    headerBg: 'bg-gradient-to-br from-[#060f0d] via-[#11211d] to-[#1e312c]',
    accentBar: 'from-slate-300 via-mint-300 to-slate-400',
    badgeBg: 'bg-white/15 border-white/25',
    badgeText: 'text-slate-100',
    ctaBg: 'bg-ink-950 text-white shadow-ink-950/20',
    ctaHover: 'hover:bg-slate-800',
    dotActive: 'bg-ink-950',
    iconWrap: 'bg-white/15 border-white/25 text-mint-200',
    border: 'border-slate-200',
  },
};

function getTodayWibKey(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getSeenKey(popup: HomePopupAnnouncement): string {
  const version = popup.updatedAt || popup.createdAt || 'v1';
  return `simandja_home_popup_${popup.id}_${version}`;
}

function shouldShowPopup(popup: HomePopupAnnouncement): boolean {
  if (popup.frequency === 'always') return true;
  const key = getSeenKey(popup);
  try {
    if (popup.frequency === 'once_day') {
      return localStorage.getItem(key) !== getTodayWibKey();
    }
    return sessionStorage.getItem(key) !== '1';
  } catch {
    return true;
  }
}

function markPopupSeen(popup: HomePopupAnnouncement): void {
  if (popup.frequency === 'always') return;
  const key = getSeenKey(popup);
  try {
    if (popup.frequency === 'once_day') {
      localStorage.setItem(key, getTodayWibKey());
    } else {
      sessionStorage.setItem(key, '1');
    }
  } catch {
    // ignore storage restrictions
  }
}

function isSafeLink(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface HomePopupModalProps {
  /** Preview mode used in Super Admin panel (bypasses fetch and storage) */
  previewPopups?: HomePopupAnnouncement[];
  onClosePreview?: () => void;
}

export function HomePopupModal({ previewPopups, onClosePreview }: HomePopupModalProps) {
  const isPreview = Boolean(previewPopups);
  const [popups, setPopups] = useState<HomePopupAnnouncement[]>([]);
  const [open, setOpen] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);

  const visiblePopups = useMemo(() => {
    if (isPreview) return previewPopups || [];
    return popups;
  }, [isPreview, previewPopups, popups]);

  useEffect(() => {
    if (isPreview) {
      setCurrentIdx(0);
      setOpen((previewPopups?.length || 0) > 0);
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    apiFetch<{ popups: HomePopupAnnouncement[] }>('/api/home-popups/active', {
      cache: 'no-store',
    })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.popups) ? res.popups : [];
        const eligible = list.filter(shouldShowPopup);
        if (eligible.length > 0) {
          setPopups(eligible);
          setCurrentIdx(0);
          timer = window.setTimeout(() => {
            if (!cancelled) setOpen(true);
          }, 420);
        }
      })
      .catch(() => null);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [isPreview, previewPopups]);

  const handleClose = () => {
    if (isPreview) {
      setOpen(false);
      onClosePreview?.();
      return;
    }
    for (const item of visiblePopups) {
      markPopupSeen(item);
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight' && visiblePopups.length > 1) {
        setCurrentIdx((prev) => (prev + 1) % visiblePopups.length);
      }
      if (e.key === 'ArrowLeft' && visiblePopups.length > 1) {
        setCurrentIdx((prev) => (prev - 1 + visiblePopups.length) % visiblePopups.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const active = visiblePopups[currentIdx] || visiblePopups[0];
  if (!active) return null;

  const theme = THEME_STYLES[active.theme] || THEME_STYLES.emerald;
  const hasCta = Boolean(active.buttonLabel && active.buttonUrl && isSafeLink(active.buttonUrl));
  const isInternalLink = hasCta && active.buttonUrl!.startsWith('/');

  return (
    <AnimatePresence>
      {open && (
        <ModalPortal>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={handleClose}
            className="no-print fixed inset-0 z-[130] flex items-center justify-center bg-ink-950/65 p-4 backdrop-blur-[4px] sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="simandja-home-popup-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className={`relative flex max-h-[82dvh] w-full max-w-[345px] flex-col overflow-hidden rounded-[22px] border ${theme.border} bg-white shadow-[0_32px_80px_-24px_rgba(4,11,9,0.72)] sm:max-w-[420px] md:max-w-[450px]`}
            >
              {/* Top Accent Bar */}
              <div className={`h-1 w-full shrink-0 bg-gradient-to-r ${theme.accentBar}`} />

              {/* Header with optional image banner */}
              {active.imageUrl ? (
                <div className="relative shrink-0 overflow-hidden bg-ink-950">
                  <div className="aspect-[16/9] w-full overflow-hidden">
                    <img
                      src={active.imageUrl}
                      alt={active.title}
                      width={640}
                      height={360}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950/75 via-transparent to-ink-950/35" />

                  <span
                    className={`absolute bottom-2.5 left-3 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md ${theme.badgeBg} ${theme.badgeText}`}
                  >
                    <Megaphone className="h-3 w-3" />
                    {active.badge || 'Pengumuman'}
                  </span>

                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Tutup pengumuman"
                    className="absolute top-2.5 right-2.5 flex h-11 w-11 sm:h-8 sm:w-8 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-ink-950/60 text-white backdrop-blur-md transition-colors hover:bg-ink-950/85"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className={`relative shrink-0 overflow-hidden px-4 py-3.5 sm:px-5 sm:py-4 ${theme.headerBg} text-white`}>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full bg-white/10 blur-2xl"
                  />
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${theme.iconWrap}`}
                      >
                        <Megaphone className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${theme.badgeBg} ${theme.badgeText}`}
                        >
                          {active.badge || 'Pengumuman'}
                        </span>
                        <p className="mt-0.5 truncate text-[10px] font-medium text-white/70">
                          Satgas Linmas Kec. Mandalajati
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Tutup pengumuman"
                      className="flex h-11 w-11 sm:h-7 sm:w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Body */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-4">
                {isPreview && (
                  <p className="mb-2 inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                    Mode Pratinjau Super Admin
                  </p>
                )}

                <h2
                  id="simandja-home-popup-title"
                  className="font-display text-[15px] font-extrabold leading-snug tracking-tight text-ink-950 sm:text-[17px]"
                >
                  {active.title}
                </h2>

                <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                  {active.content}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[10px] text-slate-400">
                  <span>{formatDateIndo(active.updatedAt || active.createdAt)}</span>
                  {active.endDate && (
                    <span className="font-medium text-slate-500">
                      Berlaku s.d. {active.endDate}
                    </span>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="flex shrink-0 flex-col gap-2.5 border-t border-slate-100 bg-slate-50/85 px-4 py-3 sm:px-5">
                {visiblePopups.length > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIdx(
                          (prev) => (prev - 1 + visiblePopups.length) % visiblePopups.length
                        )
                      }
                      aria-label="Pengumuman sebelumnya"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-ink-950"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-1.5">
                      {visiblePopups.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCurrentIdx(idx)}
                          aria-label={`Lihat pengumuman ${idx + 1}`}
                          className={`h-1.5 cursor-pointer rounded-full transition-all ${
                            idx === currentIdx
                              ? `w-5 ${theme.dotActive}`
                              : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                          }`}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIdx((prev) => (prev + 1) % visiblePopups.length)
                      }
                      aria-label="Pengumuman berikutnya"
                      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:text-ink-950"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleClose}
                    className={`cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                      hasCta
                        ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        : `${theme.ctaBg} ${theme.ctaHover} shadow-md`
                    }`}
                  >
                    Tutup
                  </button>

                  {hasCta &&
                    (isInternalLink ? (
                      <Link
                        to={active.buttonUrl!}
                        onClick={handleClose}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-md transition-colors ${theme.ctaBg} ${theme.ctaHover}`}
                      >
                        {active.buttonLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <a
                        href={active.buttonUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={handleClose}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-md transition-colors ${theme.ctaBg} ${theme.ctaHover}`}
                      >
                        {active.buttonLabel}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        </ModalPortal>
      )}
    </AnimatePresence>
  );
}
