import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Check, Menu, X } from 'lucide-react';

export interface DashboardMenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeTone?: 'default' | 'amber' | 'red' | 'emerald';
  variant?: 'default' | 'danger' | 'amber';
  onClick?: () => void;
  to?: string;
}

export interface DashboardMenuGroup {
  title: string;
  items: DashboardMenuItem[];
}

interface DashboardMenuDropdownProps {
  ariaLabel: string;
  caption?: string;
  activeId: string;
  groups: DashboardMenuGroup[];
  theme?: 'dark' | 'light';
  alertCount?: number;
  wide?: boolean;
}

interface PanelCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function DashboardMenuDropdown({
  ariaLabel,
  caption = 'Menu Navigasi',
  activeId,
  groups,
  theme = 'dark',
  alertCount = 0,
  wide = false,
}: DashboardMenuDropdownProps) {
  const [open, setOpen] = useState(false);
  const [panelCoords, setPanelCoords] = useState<PanelCoords | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const updatePanelCoords = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;

    const desiredWidth = wide
      ? vw >= 640
        ? Math.min(vw - margin * 2, 540)
        : Math.min(vw - margin * 2, 340)
      : Math.min(vw - margin * 2, 280);

    const width = Math.min(desiredWidth, vw - margin * 2);
    const triggerCenter = rect.left + rect.width / 2;
    const preferredLeft = triggerCenter > vw / 2 ? rect.right - width : rect.left;
    const left = Math.max(margin, Math.min(preferredLeft, vw - width - margin));

    const availableBelow = vh - rect.bottom - gap - margin;
    const top =
      availableBelow >= 200
        ? rect.bottom + gap
        : Math.max(margin, vh - Math.min(520, vh - margin * 2) - margin);
    const maxHeight = Math.max(180, vh - top - margin);

    setPanelCoords({ top, left, width, maxHeight });
  }, [wide]);

  useLayoutEffect(() => {
    if (!open) {
      setPanelCoords(null);
      return;
    }
    updatePanelCoords();
  }, [open, updatePanelCoords]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!panelRef.current || !panelRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onViewportChange = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
        return;
      }
      updatePanelCoords();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePanelCoords]);

  const allItems = groups.flatMap((g) => g.items);
  const activeItem = allItems.find((item) => item.id === activeId) || allItems[0];
  const ActiveIcon = activeItem?.icon;
  const isDark = theme === 'dark';

  const getBadgeClasses = (item: DashboardMenuItem, isActive: boolean) => {
    if (item.badgeTone === 'amber') {
      return 'bg-amber-400 text-ink-950 font-extrabold';
    }
    if (item.badgeTone === 'red') {
      return 'bg-red-500 text-white font-extrabold';
    }
    if (item.badgeTone === 'emerald') {
      return isDark
        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
        : 'bg-emerald-100 text-emerald-900 border border-emerald-200';
    }
    if (isActive) {
      return item.variant === 'danger'
        ? 'bg-white/20 text-white'
        : isDark
          ? 'bg-ink-950/15 text-ink-950'
          : 'bg-white/15 text-white';
    }
    return isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600';
  };

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0" aria-label={ariaLabel}>
      {/* Compact Circular Hamburger Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`${ariaLabel}${activeItem?.label ? ` (${activeItem.label})` : ''}`}
        title={`${caption}${activeItem?.label ? ` · ${activeItem.label}` : ''}`}
        className={`relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all ${
          isDark
            ? open
              ? 'border-mint-400/80 bg-mint-400/15 text-mint-200 ring-2 ring-mint-400/25'
              : 'border-white/15 bg-white/[0.06] text-slate-100 hover:border-mint-400/50 hover:bg-white/[0.12] hover:text-white'
            : open
              ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20'
              : 'border-slate-200 bg-white text-slate-800 shadow-xs hover:border-emerald-400 hover:bg-emerald-50/60'
        }`}
      >
        {open ? <X className="h-4.5 w-4.5" /> : <Menu className="h-5 w-5" />}
        {alertCount > 0 && !open && (
          <span
            className={`pointer-events-none absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 px-1 font-mono text-[10px] font-extrabold leading-none text-white tabular-nums shadow-sm ${
              isDark ? 'border-[#072018] bg-red-500' : 'border-white bg-red-500'
            }`}
          >
            {alertCount > 99 ? '99+' : alertCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel (Portaled with viewport-clamped height so bottom items are always reachable) */}
      {open &&
        panelCoords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            style={{
              top: `${panelCoords.top}px`,
              left: `${panelCoords.left}px`,
              width: `${panelCoords.width}px`,
              maxHeight: `${panelCoords.maxHeight}px`,
            }}
            className={`fixed z-[85] overflow-y-auto overscroll-contain rounded-2xl border p-2.5 pb-3.5 shadow-2xl ${
              isDark
                ? 'border-slate-700/90 bg-[#0b1714] shadow-black/75'
                : 'border-slate-200 bg-white shadow-emerald-950/20'
            }`}
          >
            {/* Compact Active Menu Summary Header */}
            <div
              className={`mb-2 flex items-center justify-between gap-2 border-b px-2 pb-2 ${
                isDark ? 'border-white/10' : 'border-slate-100'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {ActiveIcon && (
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                      isDark ? 'bg-mint-400/15 text-mint-300' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <ActiveIcon className="h-3.5 w-3.5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p
                    className={`truncate font-mono text-[9px] font-bold tracking-wider uppercase ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {caption}
                  </p>
                  <p
                    className={`truncate text-xs font-bold leading-tight ${
                      isDark ? 'text-white' : 'text-ink-950'
                    }`}
                  >
                    {activeItem?.label || 'Pilih Menu'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup menu"
                className={`flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isDark
                    ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className={wide && groups.length > 1 ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2' : 'space-y-2'}>
            {groups.map((group) => {
              if (group.items.length === 0) return null;
              return (
                <div key={group.title} className="space-y-1">
                  <p
                    className={`px-2.5 pt-1 font-mono text-[10px] font-semibold tracking-wider uppercase ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {group.title}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.id === activeId;
                    const itemClass = `flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                      isActive
                        ? item.variant === 'danger'
                          ? 'bg-red-500 text-white'
                          : isDark
                            ? 'bg-mint-400 text-ink-950'
                            : 'bg-ink-950 text-white'
                        : item.variant === 'amber'
                          ? isDark
                            ? 'text-amber-300 hover:bg-amber-500/15'
                            : 'text-amber-800 hover:bg-amber-50'
                          : item.variant === 'danger'
                            ? isDark
                              ? 'text-red-300 hover:bg-red-500/15'
                              : 'text-red-700 hover:bg-red-50'
                            : isDark
                              ? 'text-slate-200 hover:bg-white/[0.07] hover:text-white'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-ink-950'
                    }`;

                    const inner = (
                      <>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? item.variant === 'danger'
                                  ? 'text-white'
                                  : isDark
                                    ? 'text-ink-950'
                                    : 'text-mint-300'
                                : item.variant === 'danger'
                                  ? 'text-red-400'
                                  : item.variant === 'amber'
                                    ? 'text-amber-400'
                                    : isDark
                                      ? 'text-slate-400'
                                      : 'text-slate-500'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        <span className="flex shrink-0 items-center gap-1.5">
                          {item.badge !== undefined && item.badge !== '' && (
                            <span
                              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${getBadgeClasses(
                                item,
                                isActive
                              )}`}
                            >
                              {item.badge}
                            </span>
                          )}
                          {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </span>
                      </>
                    );

                    if (item.to) {
                      return (
                        <Link
                          key={item.id}
                          to={item.to}
                          role="menuitem"
                          onClick={() => setOpen(false)}
                          className={itemClass}
                        >
                          {inner}
                        </Link>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          item.onClick?.();
                          setOpen(false);
                        }}
                        className={itemClass}
                      >
                        {inner}
                      </button>
                    );
                  })}
                </div>
              );
            })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

interface DashboardSidebarMenuProps {
  ariaLabel: string;
  caption?: string;
  activeId: string;
  groups: DashboardMenuGroup[];
  theme?: 'dark' | 'light';
  headerSlot?: React.ReactNode;
}

export function DashboardSidebarMenu({
  ariaLabel,
  caption = 'Menu Navigasi',
  activeId,
  groups,
  theme = 'dark',
  headerSlot,
}: DashboardSidebarMenuProps) {
  const isDark = theme === 'dark';

  const getBadgeClasses = (item: DashboardMenuItem, isActive: boolean) => {
    if (item.badgeTone === 'amber') {
      return 'bg-amber-400 text-ink-950 font-extrabold';
    }
    if (item.badgeTone === 'red') {
      return 'bg-red-500 text-white font-extrabold';
    }
    if (item.badgeTone === 'emerald') {
      return isDark
        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
        : 'bg-emerald-100 text-emerald-900 border border-emerald-200';
    }
    if (isActive) {
      return item.variant === 'danger'
        ? 'bg-white/20 text-white'
        : isDark
          ? 'bg-ink-950/15 text-ink-950'
          : 'bg-white/15 text-white';
    }
    return isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600';
  };

  return (
    <nav
      aria-label={ariaLabel}
      className={`rounded-2xl border p-2.5 shadow-[0_18px_42px_-30px_rgba(4,11,9,0.75)] ${
        isDark
          ? 'border-white/10 bg-gradient-to-b from-ink-950 via-[#072018] to-ink-900 text-white'
          : 'border-slate-200 bg-white text-ink-950'
      }`}
    >
      {headerSlot && (
        <div
          className={`mb-2 border-b pb-2.5 ${
            isDark ? 'border-white/10' : 'border-slate-100'
          }`}
        >
          {headerSlot}
        </div>
      )}

      <div
        className={`mb-1.5 border-b px-2 pb-1.5 ${
          isDark ? 'border-white/10' : 'border-slate-100'
        }`}
      >
        <p
          className={`font-mono text-[9.5px] font-bold tracking-wider uppercase ${
            isDark ? 'text-mint-300' : 'text-emerald-700'
          }`}
        >
          {caption}
        </p>
      </div>

      <div className="space-y-2">
        {groups.map((group) => {
          if (group.items.length === 0) return null;
          return (
            <div key={group.title} className="space-y-0.5">
              <p
                className={`px-2 pt-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase ${
                  isDark ? 'text-slate-400/90' : 'text-slate-500'
                }`}
              >
                {group.title}
              </p>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeId;
                const itemClass = `flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11.5px] font-semibold leading-snug transition-colors ${
                  isActive
                    ? item.variant === 'danger'
                      ? 'bg-red-500 text-white'
                      : isDark
                        ? 'bg-mint-400 text-ink-950 font-bold'
                        : 'bg-ink-950 text-white'
                    : item.variant === 'amber'
                      ? isDark
                        ? 'text-amber-300 hover:bg-amber-500/15'
                        : 'text-amber-800 hover:bg-amber-50'
                      : item.variant === 'danger'
                        ? isDark
                          ? 'text-red-300 hover:bg-red-500/15'
                          : 'text-red-700 hover:bg-red-50'
                        : isDark
                          ? 'text-slate-200 hover:bg-white/[0.07] hover:text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-ink-950'
                }`;

                const inner = (
                  <>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? item.variant === 'danger'
                              ? 'text-white'
                              : isDark
                                ? 'text-ink-950'
                                : 'text-mint-300'
                            : item.variant === 'danger'
                              ? 'text-red-400'
                              : item.variant === 'amber'
                                ? 'text-amber-400'
                                : isDark
                                  ? 'text-slate-400'
                                  : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    <span className="flex shrink-0 items-center gap-1.5">
                      {item.badge !== undefined && item.badge !== '' && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${getBadgeClasses(
                            item,
                            isActive
                          )}`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </span>
                  </>
                );

                if (item.to) {
                  return (
                    <Link key={item.id} to={item.to} className={itemClass}>
                      {inner}
                    </Link>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => item.onClick?.()}
                    className={itemClass}
                  >
                    {inner}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
