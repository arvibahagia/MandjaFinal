import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  AlertCircle,
  Check,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  THEME_IDS,
  THEME_META,
  formatScheduleDateRange,
  type ThemeDecorationLevel,
  type ThemeId,
  type ThemeMode,
} from '../lib/themeEngine';

const THEME_AMBIENT_LABELS: Record<ThemeId, string> = {
  default: 'Bersih & Profesional',
  ramadhan: 'Lentera & Debu Emas',
  'idul-fitri': 'Ketupat & Kilau Emas',
  kemerdekaan: 'Pita Merah Putih',
  natal: 'Salju 3-Lapis & Bauble',
  'tahun-baru': 'Kembang Api & Streak',
  imlek: 'Lampion & Kelopak Mei',
  'linmas-mendagri': 'Perisai & Kilau Perak',
};

function MiniAmbientLayer({ id }: { id: ThemeId }) {
  switch (id) {
    case 'ramadhan':
      return (
        <>
          <span className="mini-ambient-rise absolute left-[18%] h-1.5 w-1.5 rounded-full bg-amber-300/90 shadow-[0_0_6px_#fcd34d]" style={{ animationDelay: '-0.8s' }} />
          <span className="mini-ambient-rise absolute left-[52%] h-1 w-1 rounded-full bg-teal-300/90" style={{ animationDelay: '-2.6s' }} />
          <span className="mini-ambient-rise absolute left-[82%] h-1.5 w-1.5 rounded-full bg-amber-200/90 shadow-[0_0_6px_#fde68a]" style={{ animationDelay: '-3.9s' }} />
          <span className="absolute top-5 right-3 h-2 w-2 rounded-full border-r-2 border-b-2 border-amber-200 rotate-45 opacity-80" />
        </>
      );
    case 'idul-fitri':
      return (
        <>
          <span className="mini-ambient-fall absolute left-[22%] h-2 w-2 rounded-[1px] bg-amber-300/90" style={{ animationDelay: '-0.6s' }} />
          <span className="mini-ambient-fall absolute left-[64%] h-1.5 w-1.5 rounded-[1px] bg-emerald-300/90" style={{ animationDelay: '-2.2s' }} />
          <span className="mini-ambient-fall absolute left-[84%] h-2 w-2 rounded-[1px] border border-amber-200/90" style={{ animationDelay: '-3.5s' }} />
        </>
      );
    case 'kemerdekaan':
      return (
        <>
          <span className="mini-ambient-fall absolute left-[20%] h-2.5 w-1 rounded-[1px] bg-red-500/90" style={{ animationDelay: '-0.5s' }} />
          <span className="mini-ambient-fall absolute left-[56%] h-2.5 w-1 rounded-[1px] bg-white/95" style={{ animationDelay: '-1.9s' }} />
          <span className="mini-ambient-fall absolute left-[80%] h-2 w-1 rounded-[1px] bg-amber-300/90" style={{ animationDelay: '-3.2s' }} />
        </>
      );
    case 'natal':
      return (
        <>
          <span className="mini-ambient-fall absolute left-[16%] h-1.5 w-1.5 rounded-full bg-white/90" style={{ animationDelay: '-0.4s' }} />
          <span className="mini-ambient-fall absolute left-[44%] h-1 w-1 rounded-full bg-amber-200/90" style={{ animationDelay: '-1.7s' }} />
          <span className="mini-ambient-fall absolute left-[72%] h-1.5 w-1.5 rounded-full bg-sky-100/90" style={{ animationDelay: '-2.9s' }} />
          <span className="mini-ambient-fall absolute left-[88%] h-1 w-1 rounded-full bg-white/85" style={{ animationDelay: '-4.0s' }} />
        </>
      );
    case 'tahun-baru':
      return (
        <>
          <span
            className="mini-ambient-burst absolute top-5 right-3 h-7 w-7 rounded-full"
            style={{
              background: 'repeating-conic-gradient(from 0deg, rgba(253,224,71,0.95) 0deg 8deg, transparent 8deg 30deg)',
              WebkitMaskImage: 'radial-gradient(circle, transparent 0 30%, black 36% 72%, transparent 78%)',
              maskImage: 'radial-gradient(circle, transparent 0 30%, black 36% 72%, transparent 78%)',
            }}
          />
          <span className="mini-ambient-rise absolute left-[28%] h-1 w-1 rounded-full bg-yellow-200" style={{ animationDelay: '-1.1s' }} />
          <span className="mini-ambient-rise absolute left-[62%] h-1 w-1 rounded-full bg-sky-200" style={{ animationDelay: '-3.0s' }} />
        </>
      );
    case 'imlek':
      return (
        <>
          <span className="mini-ambient-fall absolute left-[24%] h-1.5 w-2 rounded-tl-full rounded-br-full bg-rose-400/90" style={{ animationDelay: '-0.6s' }} />
          <span className="mini-ambient-fall absolute left-[68%] h-1.5 w-2 rounded-tl-full rounded-br-full bg-red-500/90" style={{ animationDelay: '-2.4s' }} />
          <span className="mini-ambient-rise absolute left-[46%] h-1.5 w-1.5 rounded-full bg-yellow-300/90 shadow-[0_0_5px_#fde047]" style={{ animationDelay: '-1.8s' }} />
          <span className="absolute top-4 right-3 h-3 w-2.5 rounded-full border border-yellow-300 bg-red-600/90 shadow-[0_0_8px_rgba(250,204,21,0.5)]" />
        </>
      );
    case 'linmas-mendagri':
      return (
        <>
          <span className="mini-ambient-rise absolute left-[24%] h-1 w-1 rounded-full bg-slate-200/80" style={{ animationDelay: '-0.9s' }} />
          <span className="mini-ambient-rise absolute left-[60%] h-1 w-1 rounded-full bg-amber-300/90 shadow-[0_0_5px_#f5c43d]" style={{ animationDelay: '-2.1s' }} />
          <span className="absolute top-4 right-3 flex h-3.5 w-3 items-center justify-center rounded-b-full border border-amber-300/90 bg-red-800/90 shadow-[0_0_6px_rgba(245,196,61,0.35)]">
            <span className="h-1 w-1 rounded-full bg-amber-300" />
          </span>
        </>
      );
    default:
      return null;
  }
}

function ThemeMiniPreview({ id }: { id: ThemeId }) {
  const meta = THEME_META[id];
  const [darkBg, midAccent, brightAccent] = meta.swatches;

  return (
    <div
      className="relative mb-3 overflow-hidden rounded-xl border border-black/15 shadow-inner transition-transform duration-300 group-hover:scale-[1.015]"
      style={{
        background: `linear-gradient(135deg, ${darkBg} 0%, ${midAccent}88 100%)`,
      }}
    >
      {/* Animated miniature ambient layer */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <MiniAmbientLayer id={id} />
      </div>

      {/* Top ribbon line */}
      <div
        className="relative h-1 w-full"
        style={{
          background:
            id === 'default'
              ? brightAccent
              : `linear-gradient(90deg, ${midAccent} 0%, ${brightAccent} 50%, ${midAccent} 100%)`,
        }}
      />
      {/* Mini header bar */}
      <div className="relative flex items-center justify-between border-b border-white/10 bg-black/20 px-2.5 py-1.5 backdrop-blur-[1px]">
        <div className="flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full shadow-xs"
            style={{ backgroundColor: brightAccent }}
          />
          <span className="h-1.5 w-9 rounded-full bg-white/80" />
        </div>
        <div className="flex items-center gap-1">
          <span
            className="h-2 w-5 rounded-full"
            style={{ backgroundColor: brightAccent }}
          />
          <span className="h-1.5 w-3.5 rounded-full bg-white/30" />
          <span className="h-1.5 w-3.5 rounded-full bg-white/30" />
        </div>
      </div>
      {/* Mini hero area */}
      <div className="relative px-2.5 pt-2 pb-2.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-20 rounded-full opacity-50 blur-lg"
          style={{ backgroundColor: brightAccent }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-3 h-10 w-14 rounded-full opacity-40 blur-lg"
          style={{ backgroundColor: midAccent }}
        />
        <div className="relative space-y-1.5">
          <div className="h-1.5 w-20 rounded-full bg-white/90" />
          <div
            className="h-1.5 w-14 rounded-full"
            style={{ backgroundColor: brightAccent }}
          />
          <div className="flex items-center justify-between gap-1 pt-1">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-10 rounded-full shadow-xs"
                style={{ backgroundColor: brightAccent }}
              />
              <span className="inline-block h-2.5 w-6 rounded-full border border-white/25 bg-white/10" />
            </div>
            <span className="rounded-full border border-white/20 bg-black/30 px-1.5 py-0.5 text-[8px] font-bold tracking-wide text-white/90 backdrop-blur-[2px]">
              {THEME_AMBIENT_LABELS[id]}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemeSettingsPanel() {
  const {
    settings,
    serverResolved,
    schedule,
    loading,
    isPreviewActive,
    startPreview,
    clearPreview,
    saveThemeSettings,
  } = useTheme();

  const [draftMode, setDraftMode] = useState<ThemeMode>(settings.theme_mode);
  const [draftManualTheme, setDraftManualTheme] = useState<ThemeId>(settings.active_manual_theme);
  const [draftShowBanner, setDraftShowBanner] = useState<boolean>(settings.show_theme_banner);
  const [draftDecorationLevel, setDraftDecorationLevel] = useState<ThemeDecorationLevel>(
    settings.theme_decoration_level ?? 'full'
  );
  const [draftGreetings, setDraftGreetings] = useState<
    Partial<Record<Exclude<ThemeId, 'default'>, string>>
  >(settings.theme_greetings ?? {});
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraftMode(settings.theme_mode);
    setDraftManualTheme(settings.active_manual_theme);
    setDraftShowBanner(settings.show_theme_banner);
    setDraftDecorationLevel(settings.theme_decoration_level ?? 'full');
    setDraftGreetings(settings.theme_greetings ?? {});
  }, [
    settings.theme_mode,
    settings.active_manual_theme,
    settings.show_theme_banner,
    settings.theme_decoration_level,
    settings.theme_greetings,
  ]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const greetingsChanged =
    JSON.stringify(draftGreetings ?? {}) !== JSON.stringify(settings.theme_greetings ?? {});

  const hasChanges =
    draftMode !== settings.theme_mode ||
    draftManualTheme !== settings.active_manual_theme ||
    draftShowBanner !== settings.show_theme_banner ||
    draftDecorationLevel !== (settings.theme_decoration_level ?? 'full') ||
    greetingsChanged;

  const handlePreview = (overrideTheme?: ThemeId) => {
    const nextMode: ThemeMode = overrideTheme ? 'manual' : draftMode;
    const nextTheme: ThemeId = overrideTheme ?? draftManualTheme;
    if (overrideTheme) {
      setDraftMode('manual');
      setDraftManualTheme(overrideTheme);
    }
    startPreview({
      theme_mode: nextMode,
      active_manual_theme: nextTheme,
      show_theme_banner: draftShowBanner,
      theme_decoration_level: draftDecorationLevel,
      theme_greetings: draftGreetings,
    });
    showNotice(
      'ok',
      `Preview lokal "${THEME_META[nextTheme].shortName}" aktif di layar Anda saja. Belum berubah untuk pengunjung lain sebelum disimpan.`
    );
  };

  const handleClearPreview = () => {
    clearPreview();
    showNotice('ok', 'Preview lokal ditutup. Tampilan kembali ke tema publik saat ini.');
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await saveThemeSettings({
        theme_mode: draftMode,
        active_manual_theme: draftManualTheme,
        show_theme_banner: draftShowBanner,
        theme_decoration_level: draftDecorationLevel,
        theme_greetings: draftGreetings,
      });
      const liveMeta = THEME_META[res.resolved.theme];
      showNotice(
        'ok',
        `Pengaturan tema berhasil disimpan! Tema aktif publik saat ini: ${liveMeta.shortName} (${res.settings.theme_mode === 'auto' ? 'Otomatis' : 'Manual'}).`
      );
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan tema website.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetToAuto = async () => {
    setResetting(true);
    setNotice(null);
    try {
      const res = await saveThemeSettings({
        theme_mode: 'auto',
        active_manual_theme: 'default',
        show_theme_banner: true,
        theme_decoration_level: 'full',
      });
      const liveMeta = THEME_META[res.resolved.theme];
      showNotice(
        'ok',
        `Tema dikembalikan ke mode Otomatis sesuai tanggal WIB. Tema tayang: ${liveMeta.shortName}.`
      );
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal mereset tema ke mode otomatis.'
      );
    } finally {
      setResetting(false);
    }
  };

  const liveMeta = THEME_META[serverResolved.theme];
  const nextEntry = serverResolved.nextScheduleEntry;
  const nextMeta = nextEntry ? THEME_META[nextEntry.theme] : null;

  return (
    <div className="space-y-5">
      {/* Status Tema Aktif Saat Ini */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              <Palette className="h-3.5 w-3.5" />
              Khusus Superadmin
            </div>
            <h3 className="mt-2 font-display text-base font-extrabold text-slate-900 sm:text-lg">
              Pengaturan Tema Website (Global)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Mengubah nuansa seluruh website (header, hero, tombol utama, banner shimmer, ornamen sudut, lampu hias &amp; efek ambient CSS murni) untuk semua pengunjung.
            </p>
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Sinkronisasi...
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Tema Tayang Publik
            </div>
            <div className="mt-2 flex items-center gap-2.5">
              <div className="flex -space-x-1">
                {liveMeta.swatches.map((hex, i) => (
                  <span
                    key={i}
                    className="h-5 w-5 rounded-full ring-2 ring-white"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-slate-900">
                  {liveMeta.shortName}
                </div>
                <div className="truncate text-[11px] text-slate-500">
                  {serverResolved.greeting || 'Tampilan resmi standar'}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Mode Aktif &amp; Waktu WIB
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  settings.theme_mode === 'auto'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {settings.theme_mode === 'auto' ? 'Otomatis (Tanggal)' : 'Manual'}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-700">
                {serverResolved.wibDate} WIB
              </span>
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              {settings.updated_by
                ? `Diperbarui oleh ${settings.updated_by}`
                : 'Menggunakan konfigurasi bawaan'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <CalendarClock className="h-3.5 w-3.5" />
              Hari Besar Berikutnya
            </div>
            {nextEntry && nextMeta ? (
              <div className="mt-2">
                <div className="text-sm font-extrabold text-slate-900">
                  {nextMeta.shortName}
                </div>
                <div className="text-[11px] text-slate-600">
                  {formatScheduleDateRange(nextEntry.start, nextEntry.end)}
                </div>
              </div>
            ) : (
              <div className="mt-2 text-xs text-slate-500">
                Belum ada jadwal berikutnya di daftar.
              </div>
            )}
          </div>
        </div>

        {notice && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {notice.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </div>

      {/* Pilihan Mode & Tema */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="text-sm font-extrabold text-slate-900">1. Pilih Mode Tema</div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setDraftMode('auto')}
            className={`cursor-pointer rounded-xl border p-4 text-left transition ${
              draftMode === 'auto'
                ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/30'
                : 'border-slate-200 bg-slate-50/40 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <Palette
                className={`h-4 w-4 ${
                  draftMode === 'auto' ? 'text-emerald-700' : 'text-slate-500'
                }`}
              />
              <span className="text-sm font-bold text-slate-900">
                Otomatis (Sesuai Tanggal Hari Besar)
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Sistem otomatis mengganti tema berdasarkan zona waktu WIB (`Asia/Jakarta`) dan prioritas hari besar di <code>themeSchedule.json</code>.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setDraftMode('manual')}
            className={`cursor-pointer rounded-xl border p-4 text-left transition ${
              draftMode === 'manual'
                ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/30'
                : 'border-slate-200 bg-slate-50/40 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <Palette
                className={`h-4 w-4 ${
                  draftMode === 'manual' ? 'text-emerald-700' : 'text-slate-500'
                }`}
              />
              <span className="text-sm font-bold text-slate-900">Manual</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Pilih dan kunci salah satu tema secara langsung untuk seluruh pengunjung hingga Anda mengembalikannya ke mode Otomatis.
            </p>
          </button>
        </div>

        {/* Manual theme selector with mini UI previews */}
        <div className="mt-5">
          <div className="text-sm font-extrabold text-slate-900">
            2. Galeri Tema {draftMode === 'auto' ? '(Klik kartu untuk mencoba mode Manual)' : ''}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {THEME_IDS.map((id) => {
              const meta = THEME_META[id];
              const isSelected = draftManualTheme === id && draftMode === 'manual';
              const isLive = serverResolved.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setDraftManualTheme(id);
                    if (draftMode !== 'manual') setDraftMode('manual');
                  }}
                  className={`group cursor-pointer rounded-xl border p-3 text-left transition hover:shadow-md ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/25'
                      : 'border-slate-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <ThemeMiniPreview id={id} />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {meta.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-full border border-slate-300/70"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      {isLive && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-extrabold text-white uppercase">
                          Tayang
                        </span>
                      )}
                      {isSelected && (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {meta.badgeText}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-xs font-extrabold text-slate-900">
                      {meta.name}
                    </div>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePreview(id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          handlePreview(id);
                        }
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-900"
                    >
                      <Eye className="h-3 w-3" />
                      Preview
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    {meta.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Intensitas dekorasi & efek ambient */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-extrabold text-slate-900 sm:text-sm">
            3. Tingkat Dekorasi &amp; Efek Tema
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 sm:text-xs">
            Berlaku untuk seluruh halaman web (tidak pernah memengaruhi print, PDF, atau gambar).
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(
              [
                {
                  id: 'full' as ThemeDecorationLevel,
                  label: 'Penuh',
                  desc: 'Warna, banner, ornamen gantung & efek ambient.',
                },
                {
                  id: 'minimal' as ThemeDecorationLevel,
                  label: 'Minimalis',
                  desc: 'Warna, banner & motif halus tanpa partikel bergerak.',
                },
                {
                  id: 'colors' as ThemeDecorationLevel,
                  label: 'Warna Saja',
                  desc: 'Hanya palet warna tema tanpa banner & ornamen.',
                },
              ]
            ).map((opt) => {
              const active = draftDecorationLevel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftDecorationLevel(opt.id)}
                  className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600/30'
                      : 'border-slate-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle banner ucapan */}
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900 sm:text-sm">
              Tampilkan Banner Ucapan Hari Besar (Global)
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 sm:text-xs">
              Menampilkan pita ucapan tipis di bagian atas halaman. Pengunjung tetap dapat menutupnya sementara.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draftShowBanner}
            onClick={() => setDraftShowBanner((v) => !v)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              draftShowBanner ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                draftShowBanner ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Edit Teks Ucapan per Tema */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="text-xs font-extrabold text-slate-900 sm:text-sm">
            4. Edit Ucapan Banner Hari Besar (Custom)
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 sm:text-xs">
            Kosongkan kotak bila ingin kembali memakai ucapan bawaan dari jadwal. Maksimal 140 karakter.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {THEME_IDS.filter((id): id is Exclude<ThemeId, 'default'> => id !== 'default').map(
              (id) => {
                const meta = THEME_META[id];
                const val = draftGreetings[id] ?? '';
                return (
                  <div key={id} className="rounded-xl border border-slate-200 bg-white p-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor={`theme-greeting-${id}`}
                        className="inline-flex items-center gap-2 text-xs font-bold text-slate-900"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.swatches[1] }}
                        />
                        {meta.shortName}
                      </label>
                      {val.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftGreetings((prev) => {
                              const next = { ...prev };
                              delete next[id];
                              return next;
                            })
                          }
                          className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-red-700"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <input
                      id={`theme-greeting-${id}`}
                      type="text"
                      maxLength={140}
                      value={val}
                      onChange={(e) =>
                        setDraftGreetings((prev) => ({
                          ...prev,
                          [id]: e.target.value,
                        }))
                      }
                      placeholder={meta.defaultGreeting}
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                );
              }
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || resetting}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>

          <button
            type="button"
            onClick={() => handlePreview()}
            disabled={saving || resetting}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
          >
            <Eye className="h-4 w-4" />
            Preview Lokal
          </button>

          {isPreviewActive && (
            <button
              type="button"
              onClick={handleClearPreview}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <EyeOff className="h-4 w-4" />
              Tutup Preview
            </button>
          )}

          <button
            type="button"
            onClick={handleResetToAuto}
            disabled={saving || resetting}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:text-emerald-800 disabled:opacity-60 sm:ml-auto"
          >
            {resetting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="h-4 w-4" />
            )}
            Reset ke Otomatis
          </button>
        </div>
        {hasChanges && (
          <p className="mt-2.5 text-[11px] font-semibold text-amber-700">
            Ada perubahan belum disimpan. Gunakan Preview Lokal untuk memeriksa atau klik Simpan Pengaturan untuk menerapkan secara global.
          </p>
        )}
      </div>

      {/* Daftar Jadwal Hari Besar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900">
              Jadwal Tema Otomatis (WIB / Asia/Jakarta)
            </h4>
            <p className="mt-0.5 text-xs text-slate-500">
              Sumber: <code>src/data/themeSchedule.json</code>. Jika dua rentang bertumpuk, nilai <strong>priority</strong> lebih tinggi akan diprioritaskan.
            </p>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                <th className="px-3 py-2.5">Tema</th>
                <th className="px-3 py-2.5">Rentang Tanggal (WIB)</th>
                <th className="px-3 py-2.5">Prioritas</th>
                <th className="px-3 py-2.5">Ucapan Banner</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schedule.map((entry, idx) => {
                const isActive =
                  serverResolved.activeScheduleEntry?.start === entry.start &&
                  serverResolved.activeScheduleEntry?.theme === entry.theme;
                const meta = THEME_META[entry.theme];
                return (
                  <tr
                    key={`${entry.theme}-${entry.start}-${idx}`}
                    className={isActive ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'}
                  >
                    <td className="px-3 py-2 font-bold whitespace-nowrap text-slate-900">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.swatches[1] }}
                        />
                        {meta.shortName}
                        {isActive && (
                          <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white uppercase">
                            Hari Ini
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap text-slate-600">
                      {formatScheduleDateRange(entry.start, entry.end)}
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-slate-700">
                      {entry.priority}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{entry.greeting}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
