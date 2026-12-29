import React, { useEffect, useRef } from 'react';
import {
  Accessibility,
  Contrast,
  Eye,
  Focus,
  Link2,
  Moon,
  RotateCcw,
  Sun,
  Type,
  Waves,
  X,
  Space,
} from 'lucide-react';
import {
  useAccessibility,
  type CvdMode,
  type FontScaleMode,
} from '../context/AccessibilityContext';

const CVD_OPTIONS: Array<{ value: CvdMode; label: string; hint: string }> = [
  { value: 'none', label: 'Normal', hint: 'Warna standar' },
  { value: 'protanopia', label: 'Protanopia', hint: 'Lemah merah' },
  { value: 'deuteranopia', label: 'Deuteranopia', hint: 'Lemah hijau' },
  { value: 'tritanopia', label: 'Tritanopia', hint: 'Lemah biru' },
  { value: 'achromatopsia', label: 'Monokrom', hint: 'Hitam putih' },
];

const FONT_SCALE_OPTIONS: Array<{ value: FontScaleMode; label: string; pct: string }> = [
  { value: 'normal', label: 'Normal', pct: '100%' },
  { value: 'large', label: 'Besar', pct: '112%' },
  { value: 'xlarge', label: 'Sangat Besar', pct: '125%' },
];

export function AccessibilityWidget() {
  const {
    settings,
    isPanelOpen,
    setPanelOpen,
    setColorMode,
    updateSettings,
    resetAccessibility,
    activeA11yCount,
  } = useAccessibility();

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isPanelOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPanelOpen, setPanelOpen]);

  const closePanel = () => {
    setPanelOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <>
      {/* Hidden SVG color-matrix filters for color vision deficiency assistance */}
      <svg
        aria-hidden="true"
        focusable="false"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      >
        <defs>
          <filter id="cvd-protanopia">
            <feColorMatrix
              type="matrix"
              values="
                0.567 0.433 0     0 0
                0.558 0.442 0     0 0
                0     0.242 0.758 0 0
                0     0     0     1 0"
            />
          </filter>
          <filter id="cvd-deuteranopia">
            <feColorMatrix
              type="matrix"
              values="
                0.625 0.375 0   0 0
                0.700 0.300 0   0 0
                0     0.300 0.7 0 0
                0     0     0   1 0"
            />
          </filter>
          <filter id="cvd-tritanopia">
            <feColorMatrix
              type="matrix"
              values="
                0.95  0.05  0     0 0
                0     0.433 0.567 0 0
                0     0.475 0.525 0 0
                0     0     0     1 0"
            />
          </filter>
        </defs>
      </svg>

      {/* Floating Accessibility Trigger (bottom-left to avoid overlapping live chat) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setPanelOpen(!isPanelOpen)}
        aria-label="Buka pengaturan aksesibilitas dan mode tampilan"
        aria-expanded={isPanelOpen}
        aria-controls="a11y-panel-dialog"
        className="no-print fixed bottom-4 left-4 z-[90] inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-ink-950 px-3 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mint-400"
      >
        <Accessibility className="h-4 w-4 shrink-0 text-mint-300" aria-hidden="true" />
        <span className="hidden sm:inline">Aksesibilitas</span>
        {activeA11yCount > 0 && (
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-mint-400 px-1 font-mono text-[10px] font-extrabold text-ink-950 tabular-nums">
            {activeA11yCount}
          </span>
        )}
      </button>

      {isPanelOpen && (
        <div
          className="no-print fixed inset-0 z-[130] flex items-end justify-start bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center sm:justify-center sm:p-4"
          onClick={closePanel}
        >
          <div
            id="a11y-panel-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="a11y-panel-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                  <Accessibility className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="a11y-panel-title" className="font-display text-sm font-extrabold text-ink-950">
                    Aksesibilitas &amp; Tampilan
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Pengaturan tersimpan di browser Anda
                  </p>
                </div>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closePanel}
                aria-label="Tutup panel aksesibilitas"
                className="flex h-11 w-11 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto px-5 py-4">
              {/* Light / Dark Mode */}
              <section className="space-y-2.5">
                <p className="text-xs font-bold text-slate-800">Mode Tampilan</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={settings.colorMode === 'light'}
                    onClick={() => setColorMode('light')}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      settings.colorMode === 'light'
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Sun className="h-4 w-4" aria-hidden="true" />
                    Mode Terang
                  </button>
                  <button
                    type="button"
                    aria-pressed={settings.colorMode === 'dark'}
                    onClick={() => setColorMode('dark')}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      settings.colorMode === 'dark'
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Moon className="h-4 w-4" aria-hidden="true" />
                    Mode Gelap
                  </button>
                </div>
              </section>

              {/* Color Blindness / CVD Filter */}
              <section className="space-y-2.5 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-800">Mode Buta Warna</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CVD_OPTIONS.map((opt) => {
                    const active = settings.cvdMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSettings({ cvdMode: opt.value })}
                        className={`flex min-h-[48px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">{opt.label}</span>
                        <span className="text-[10px] text-slate-500">{opt.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Text Scale */}
              <section className="space-y-2.5 border-t border-slate-100 pt-4">
                <div className="flex items-center gap-2">
                  <Type className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-800">Ukuran Teks</p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {FONT_SCALE_OPTIONS.map((opt) => {
                    const active = settings.fontScale === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSettings({ fontScale: opt.value })}
                        className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-tight">{opt.label}</span>
                        <span className={`font-mono text-[10px] ${active ? 'text-mint-200' : 'text-slate-500'}`}>
                          {opt.pct}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Toggle Switches */}
              <section className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {[
                  {
                    key: 'highContrast' as const,
                    label: 'Kontras Tinggi',
                    desc: 'Pertegas batas dan keterbacaan teks.',
                    icon: Contrast,
                    checked: settings.highContrast,
                  },
                  {
                    key: 'readableSpacing' as const,
                    label: 'Jarak Teks Lega (Disleksia)',
                    desc: 'Tambahkan spasi antarhuruf dan baris.',
                    icon: Space,
                    checked: settings.readableSpacing,
                  },
                  {
                    key: 'underlineLinks' as const,
                    label: 'Garis Bawah Tautan',
                    desc: 'Tandai semua link dengan garis bawah.',
                    icon: Link2,
                    checked: settings.underlineLinks,
                  },
                  {
                    key: 'reduceMotion' as const,
                    label: 'Kurangi Animasi',
                    desc: 'Hentikan transisi dan efek gerak.',
                    icon: Waves,
                    checked: settings.reduceMotion,
                  },
                  {
                    key: 'focusHighlight' as const,
                    label: 'Sorot Fokus Keyboard',
                    desc: 'Tampilkan garis fokus tebal saat memakai Tab.',
                    icon: Focus,
                    checked: settings.focusHighlight,
                  },
                ].map(({ key, label, desc, icon: Icon, checked }) => (
                  <div key={key} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">{label}</p>
                        <p className="text-[11px] text-slate-500">{desc}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={label}
                      onClick={() => updateSettings({ [key]: !checked })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 sm:before:hidden ${
                        checked ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          checked ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </section>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={resetAccessibility}
                disabled={activeA11yCount === 0}
                className="inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Aksesibilitas
              </button>
              <button
                type="button"
                onClick={closePanel}
                className="inline-flex min-h-[44px] sm:min-h-[38px] cursor-pointer items-center justify-center rounded-xl bg-ink-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-ink-800"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
