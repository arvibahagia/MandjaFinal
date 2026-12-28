import React from 'react';
import {
  CalendarCheck2,
  CalendarOff,
  Clock,
  Flag,
  MinusCircle,
  MoonStar,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
} from 'lucide-react';
import type { AnggotaDutyStatus } from '../types';

export type DutyBadgeVariant =
  | 'piket_pagi'
  | 'piket_malam'
  | 'non_shift'
  | 'disposisi'
  | 'acara_besar'
  | 'acara'
  | 'izin'
  | 'lepas_piket'
  | 'libur'
  | 'tidak_piket';

export interface DutyBadgeDescriptor {
  variant: DutyBadgeVariant;
  label: string;
  sublabel?: string;
  code: string;
  title: string;
  isLive: boolean;
}

interface VariantVisualConfig {
  icon: React.ComponentType<{ className?: string }>;
  defaultCode: string;
  defaultSublabel: string;
  isLive: boolean;
  dark: {
    container: string;
    topGlow: string;
    iconBox: string;
    label: string;
    sublabel: string;
    codeTag: string;
    dot: string;
    ping: string;
  };
  light: {
    container: string;
    iconBox: string;
    label: string;
    sublabel: string;
    codeTag: string;
    dot: string;
    ping: string;
  };
}

const VARIANT_CONFIG: Record<DutyBadgeVariant, VariantVisualConfig> = {
  piket_pagi: {
    icon: Sun,
    defaultCode: 'SHIFT P',
    defaultSublabel: '07:00–19:00 WIB',
    isLive: true,
    dark: {
      container:
        'border-emerald-400/35 bg-gradient-to-r from-emerald-500/22 via-teal-500/14 to-emerald-950/50 shadow-[0_8px_24px_-12px_rgba(16,185,129,0.75),inset_0_1px_0_rgba(167,243,208,0.22)]',
      topGlow: 'from-transparent via-emerald-300/70 to-transparent',
      iconBox:
        'border-emerald-300/35 bg-emerald-400/20 text-emerald-200 shadow-[0_0_14px_-3px_rgba(52,211,153,0.7)]',
      label: 'text-emerald-100',
      sublabel: 'text-emerald-200/80',
      codeTag: 'border-emerald-300/30 bg-emerald-400/15 text-emerald-200',
      dot: 'bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.95)]',
      ping: 'bg-emerald-300',
    },
    light: {
      container:
        'border-emerald-300/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white shadow-[0_4px_14px_-8px_rgba(5,150,105,0.4)]',
      iconBox: 'border-emerald-200 bg-emerald-500/15 text-emerald-700',
      label: 'text-emerald-950',
      sublabel: 'text-emerald-700/85',
      codeTag: 'border-emerald-200 bg-emerald-100/90 text-emerald-800',
      dot: 'bg-emerald-500',
      ping: 'bg-emerald-400',
    },
  },
  piket_malam: {
    icon: MoonStar,
    defaultCode: 'SHIFT M',
    defaultSublabel: '19:00–07:00 WIB',
    isLive: true,
    dark: {
      container:
        'border-indigo-400/40 bg-gradient-to-r from-indigo-500/26 via-sky-500/14 to-slate-950/65 shadow-[0_8px_24px_-12px_rgba(99,102,241,0.8),inset_0_1px_0_rgba(165,180,252,0.25)]',
      topGlow: 'from-transparent via-indigo-300/75 to-transparent',
      iconBox:
        'border-indigo-300/35 bg-indigo-400/20 text-indigo-200 shadow-[0_0_14px_-3px_rgba(129,140,248,0.75)]',
      label: 'text-indigo-100',
      sublabel: 'text-sky-200/80',
      codeTag: 'border-indigo-300/30 bg-indigo-400/15 text-indigo-200',
      dot: 'bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.95)]',
      ping: 'bg-indigo-300',
    },
    light: {
      container:
        'border-indigo-300/80 bg-gradient-to-r from-indigo-50 via-sky-50/70 to-white shadow-[0_4px_14px_-8px_rgba(79,70,229,0.35)]',
      iconBox: 'border-indigo-200 bg-indigo-500/15 text-indigo-700',
      label: 'text-indigo-950',
      sublabel: 'text-indigo-700/85',
      codeTag: 'border-indigo-200 bg-indigo-100/90 text-indigo-800',
      dot: 'bg-indigo-500',
      ping: 'bg-indigo-400',
    },
  },
  non_shift: {
    icon: Clock,
    defaultCode: 'NON SHIFT',
    defaultSublabel: '08:00–16:00 WIB',
    isLive: true,
    dark: {
      container:
        'border-cyan-400/35 bg-gradient-to-r from-cyan-500/22 via-sky-500/12 to-slate-950/55 shadow-[0_8px_24px_-12px_rgba(6,182,212,0.7),inset_0_1px_0_rgba(165,243,252,0.22)]',
      topGlow: 'from-transparent via-cyan-300/70 to-transparent',
      iconBox:
        'border-cyan-300/35 bg-cyan-400/20 text-cyan-200 shadow-[0_0_14px_-3px_rgba(34,211,238,0.65)]',
      label: 'text-cyan-100',
      sublabel: 'text-cyan-200/80',
      codeTag: 'border-cyan-300/30 bg-cyan-400/15 text-cyan-200',
      dot: 'bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.95)]',
      ping: 'bg-cyan-300',
    },
    light: {
      container:
        'border-cyan-300/80 bg-gradient-to-r from-cyan-50 via-sky-50/60 to-white shadow-[0_4px_14px_-8px_rgba(8,145,178,0.35)]',
      iconBox: 'border-cyan-200 bg-cyan-500/15 text-cyan-700',
      label: 'text-cyan-950',
      sublabel: 'text-cyan-700/85',
      codeTag: 'border-cyan-200 bg-cyan-100/90 text-cyan-800',
      dot: 'bg-cyan-500',
      ping: 'bg-cyan-400',
    },
  },
  disposisi: {
    icon: ShieldCheck,
    defaultCode: 'TUGAS',
    defaultSublabel: 'Disposisi Aktif',
    isLive: true,
    dark: {
      container:
        'border-lime-400/35 bg-gradient-to-r from-emerald-500/24 via-lime-400/12 to-emerald-950/55 shadow-[0_8px_24px_-12px_rgba(132,204,22,0.65),inset_0_1px_0_rgba(217,249,157,0.24)]',
      topGlow: 'from-transparent via-lime-300/70 to-transparent',
      iconBox:
        'border-lime-300/35 bg-lime-400/20 text-lime-200 shadow-[0_0_14px_-3px_rgba(163,230,53,0.65)]',
      label: 'text-lime-100',
      sublabel: 'text-emerald-200/80',
      codeTag: 'border-lime-300/30 bg-lime-400/15 text-lime-200',
      dot: 'bg-lime-300 shadow-[0_0_8px_rgba(190,242,100,0.95)]',
      ping: 'bg-lime-300',
    },
    light: {
      container:
        'border-lime-400/70 bg-gradient-to-r from-lime-50 via-emerald-50/70 to-white shadow-[0_4px_14px_-8px_rgba(101,163,13,0.35)]',
      iconBox: 'border-lime-300/80 bg-lime-500/15 text-emerald-800',
      label: 'text-emerald-950',
      sublabel: 'text-emerald-700/85',
      codeTag: 'border-lime-300 bg-lime-100 text-emerald-900',
      dot: 'bg-emerald-500',
      ping: 'bg-lime-400',
    },
  },
  acara_besar: {
    icon: Sparkles,
    defaultCode: 'ACARA BESAR',
    defaultSublabel: 'Penugasan Acara Besar',
    isLive: true,
    dark: {
      container:
        'border-rose-400/45 bg-gradient-to-r from-rose-500/28 via-fuchsia-500/18 to-amber-500/15 shadow-[0_8px_24px_-12px_rgba(244,63,94,0.85),inset_0_1px_0_rgba(253,164,175,0.28)]',
      topGlow: 'from-transparent via-rose-300/80 to-transparent',
      iconBox:
        'border-rose-300/40 bg-rose-400/20 text-rose-100 shadow-[0_0_14px_-3px_rgba(251,113,133,0.8)]',
      label: 'text-rose-100',
      sublabel: 'text-amber-200/90',
      codeTag: 'border-rose-300/35 bg-rose-400/20 text-rose-100',
      dot: 'bg-rose-300 shadow-[0_0_8px_rgba(253,164,175,0.95)]',
      ping: 'bg-rose-300',
    },
    light: {
      container:
        'border-rose-300/90 bg-gradient-to-r from-rose-50 via-fuchsia-50/60 to-amber-50/50 shadow-[0_4px_14px_-8px_rgba(225,29,72,0.38)]',
      iconBox: 'border-rose-200 bg-rose-500/15 text-rose-700',
      label: 'text-rose-950',
      sublabel: 'text-rose-700/90',
      codeTag: 'border-rose-200 bg-rose-100 text-rose-800',
      dot: 'bg-rose-500',
      ping: 'bg-rose-400',
    },
  },
  acara: {
    icon: Flag,
    defaultCode: 'ACARA',
    defaultSublabel: 'Penugasan Acara Khusus',
    isLive: true,
    dark: {
      container:
        'border-sky-400/45 bg-gradient-to-r from-sky-500/26 via-blue-500/16 to-indigo-950/60 shadow-[0_8px_24px_-12px_rgba(14,165,233,0.8),inset_0_1px_0_rgba(186,230,253,0.26)]',
      topGlow: 'from-transparent via-sky-300/80 to-transparent',
      iconBox:
        'border-sky-300/40 bg-sky-400/20 text-sky-100 shadow-[0_0_14px_-3px_rgba(56,189,248,0.8)]',
      label: 'text-sky-100',
      sublabel: 'text-sky-200/85',
      codeTag: 'border-sky-300/35 bg-sky-400/20 text-sky-100',
      dot: 'bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.95)]',
      ping: 'bg-sky-300',
    },
    light: {
      container:
        'border-sky-300/90 bg-gradient-to-r from-sky-50 via-blue-50/60 to-white shadow-[0_4px_14px_-8px_rgba(2,132,199,0.35)]',
      iconBox: 'border-sky-200 bg-sky-500/15 text-sky-700',
      label: 'text-sky-950',
      sublabel: 'text-sky-700/90',
      codeTag: 'border-sky-200 bg-sky-100 text-sky-800',
      dot: 'bg-sky-500',
      ping: 'bg-sky-400',
    },
  },
  izin: {
    icon: CalendarOff,
    defaultCode: 'IZIN',
    defaultSublabel: 'Disetujui Admin',
    isLive: false,
    dark: {
      container:
        'border-violet-400/40 bg-gradient-to-r from-violet-500/26 via-fuchsia-500/14 to-slate-950/60 shadow-[0_8px_24px_-12px_rgba(168,85,247,0.75),inset_0_1px_0_rgba(221,214,254,0.24)]',
      topGlow: 'from-transparent via-violet-300/75 to-transparent',
      iconBox:
        'border-violet-300/35 bg-violet-400/20 text-violet-200 shadow-[0_0_14px_-3px_rgba(192,132,252,0.7)]',
      label: 'text-violet-100',
      sublabel: 'text-violet-200/85',
      codeTag: 'border-violet-300/35 bg-violet-400/20 text-violet-100',
      dot: 'bg-violet-300 shadow-[0_0_8px_rgba(196,181,253,0.9)]',
      ping: 'bg-violet-300',
    },
    light: {
      container:
        'border-violet-300/90 bg-gradient-to-r from-violet-50 via-fuchsia-50/60 to-white shadow-[0_4px_14px_-8px_rgba(139,92,246,0.38)]',
      iconBox: 'border-violet-200 bg-violet-500/15 text-violet-700',
      label: 'text-violet-950',
      sublabel: 'text-violet-700/85',
      codeTag: 'border-violet-200 bg-violet-100 text-violet-800',
      dot: 'bg-violet-500',
      ping: 'bg-violet-400',
    },
  },
  lepas_piket: {
    icon: Sunrise,
    defaultCode: 'LP',
    defaultSublabel: 'Selesai Piket Malam',
    isLive: false,
    dark: {
      container:
        'border-amber-400/40 bg-gradient-to-r from-amber-500/24 via-orange-400/12 to-slate-950/60 shadow-[0_8px_24px_-12px_rgba(245,158,11,0.7),inset_0_1px_0_rgba(253,230,138,0.24)]',
      topGlow: 'from-transparent via-amber-300/70 to-transparent',
      iconBox:
        'border-amber-300/35 bg-amber-400/20 text-amber-200 shadow-[0_0_14px_-3px_rgba(251,191,36,0.65)]',
      label: 'text-amber-100',
      sublabel: 'text-amber-200/80',
      codeTag: 'border-amber-300/30 bg-amber-400/15 text-amber-200',
      dot: 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]',
      ping: 'bg-amber-300',
    },
    light: {
      container:
        'border-amber-300/85 bg-gradient-to-r from-amber-50 via-orange-50/55 to-white shadow-[0_4px_14px_-8px_rgba(217,119,6,0.35)]',
      iconBox: 'border-amber-200 bg-amber-500/15 text-amber-700',
      label: 'text-amber-950',
      sublabel: 'text-amber-800/85',
      codeTag: 'border-amber-200 bg-amber-100 text-amber-900',
      dot: 'bg-amber-500',
      ping: 'bg-amber-400',
    },
  },
  libur: {
    icon: CalendarCheck2,
    defaultCode: 'LIBUR',
    defaultSublabel: 'Sesuai Jadwal Piket',
    isLive: false,
    dark: {
      container:
        'border-slate-400/30 bg-gradient-to-r from-slate-400/18 via-slate-500/10 to-slate-950/60 shadow-[0_8px_22px_-14px_rgba(148,163,184,0.6),inset_0_1px_0_rgba(226,232,240,0.18)]',
      topGlow: 'from-transparent via-slate-300/50 to-transparent',
      iconBox: 'border-slate-300/25 bg-slate-300/12 text-slate-200',
      label: 'text-slate-100',
      sublabel: 'text-slate-300/80',
      codeTag: 'border-slate-300/25 bg-slate-300/12 text-slate-200',
      dot: 'bg-slate-300',
      ping: 'bg-slate-300',
    },
    light: {
      container:
        'border-slate-300/85 bg-gradient-to-r from-slate-100/90 via-slate-50 to-white shadow-[0_4px_12px_-8px_rgba(71,85,105,0.28)]',
      iconBox: 'border-slate-200 bg-slate-200/70 text-slate-600',
      label: 'text-slate-800',
      sublabel: 'text-slate-500',
      codeTag: 'border-slate-200 bg-slate-200/70 text-slate-700',
      dot: 'bg-slate-400',
      ping: 'bg-slate-400',
    },
  },
  tidak_piket: {
    icon: MinusCircle,
    defaultCode: 'OFF',
    defaultSublabel: 'Tidak Terjadwal Hari Ini',
    isLive: false,
    dark: {
      container:
        'border-white/15 bg-gradient-to-r from-slate-500/16 via-slate-700/12 to-slate-950/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
      topGlow: 'from-transparent via-slate-400/40 to-transparent',
      iconBox: 'border-white/15 bg-white/[0.07] text-slate-300',
      label: 'text-slate-200',
      sublabel: 'text-slate-400',
      codeTag: 'border-white/15 bg-white/[0.06] text-slate-300',
      dot: 'bg-slate-400',
      ping: 'bg-slate-400',
    },
    light: {
      container:
        'border-slate-200 bg-gradient-to-r from-slate-50 to-white',
      iconBox: 'border-slate-200 bg-slate-100 text-slate-500',
      label: 'text-slate-700',
      sublabel: 'text-slate-500',
      codeTag: 'border-slate-200 bg-slate-100 text-slate-600',
      dot: 'bg-slate-400',
      ping: 'bg-slate-400',
    },
  },
};

export function resolveDutyBadgeFromStatus(
  dutyStatus?: AnggotaDutyStatus | null
): DutyBadgeDescriptor {
  if (!dutyStatus) {
    return {
      variant: 'tidak_piket',
      label: 'Tidak Piket',
      sublabel: 'Status belum dimuat',
      code: 'OFF',
      title: 'Status piket belum dimuat',
      isLive: false,
    };
  }

  const lower = (dutyStatus.label || '').toLowerCase();

  if (dutyStatus.dutyType === 'Izin' || lower.startsWith('izin')) {
    const cleanKind = dutyStatus.label.split('(')[0]?.trim() || 'Izin';
    const detailMatch = dutyStatus.label.match(/\(([^)]+)\)/);
    return {
      variant: 'izin',
      label: cleanKind.length <= 20 ? cleanKind : 'Izin',
      sublabel: detailMatch ? detailMatch[1] : 'Disetujui Admin',
      code: 'IZIN',
      title: dutyStatus.label,
      isLive: false,
    };
  }

  if (dutyStatus.dutyType === 'Acara Besar') {
    return {
      variant: 'acara_besar',
      label: 'Acara Besar',
      sublabel: dutyStatus.eventTimeRange || dutyStatus.eventTitle || 'Penugasan Acara Besar',
      code: 'ACARA BESAR',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (dutyStatus.dutyType === 'Acara') {
    return {
      variant: 'acara',
      label: 'Acara',
      sublabel: dutyStatus.eventTimeRange || dutyStatus.eventTitle || 'Penugasan Acara',
      code: 'ACARA',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (dutyStatus.dutyType === 'Piket Pagi') {
    return {
      variant: 'piket_pagi',
      label: 'Piket Pagi',
      sublabel: '07:00–19:00 WIB',
      code: 'SHIFT P',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (dutyStatus.dutyType === 'Piket Malam') {
    return {
      variant: 'piket_malam',
      label: 'Piket Malam',
      sublabel: '19:00–07:00 WIB',
      code: 'SHIFT M',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (dutyStatus.isOnDuty && lower.includes('disposisi')) {
    return {
      variant: 'disposisi',
      label: 'Bertugas · Disposisi',
      sublabel: 'Penugasan Admin',
      code: 'TUGAS',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (dutyStatus.dutyType === 'Non Shift') {
    return {
      variant: 'non_shift',
      label: 'Non Shift',
      sublabel: '08:00–16:00 WIB',
      code: 'SHIFT N',
      title: dutyStatus.label,
      isLive: true,
    };
  }

  if (lower.includes('lepas piket')) {
    return {
      variant: 'lepas_piket',
      label: 'Lepas Piket',
      sublabel: 'Selesai Piket Malam',
      code: 'LP',
      title: dutyStatus.label,
      isLive: false,
    };
  }

  if (lower.includes('libur')) {
    const reasonMatch = (dutyStatus.label || '').split('—')[1]?.trim();
    return {
      variant: 'libur',
      label: 'Libur',
      sublabel: reasonMatch || 'Sesuai Jadwal Piket',
      code: 'LIBUR',
      title: dutyStatus.label,
      isLive: false,
    };
  }

  return {
    variant: 'tidak_piket',
    label: 'Tidak Piket',
    sublabel: 'Tidak Terjadwal Hari Ini',
    code: 'OFF',
    title: dutyStatus.label || 'Tidak sedang piket hari ini',
    isLive: false,
  };
}

interface DutyStatusBadgeProps {
  variant: DutyBadgeVariant;
  label: string;
  sublabel?: string;
  code?: string;
  title?: string;
  surface?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'card';
  className?: string;
}

export function DutyStatusBadge({
  variant,
  label,
  sublabel,
  code,
  title,
  surface = 'dark',
  size = 'md',
  className = '',
}: DutyStatusBadgeProps) {
  const cfg = VARIANT_CONFIG[variant];
  const Icon = cfg.icon;
  const palette = surface === 'dark' ? cfg.dark : cfg.light;
  const resolvedCode = code || cfg.defaultCode;
  const resolvedSublabel = sublabel || cfg.defaultSublabel;

  if (size === 'card') {
    return (
      <div
        title={title || `${label} · ${resolvedSublabel}`}
        className={`relative overflow-hidden rounded-xl border px-2.5 py-2 backdrop-blur-md transition-all ${palette.container} ${className}`}
      >
        {surface === 'dark' && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r ${cfg.dark.topGlow}`}
          />
        )}
        <div className="relative flex items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${palette.iconBox}`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="relative flex h-2 w-2 shrink-0">
                  {cfg.isLive && (
                    <span
                      className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 ${palette.ping}`}
                    />
                  )}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${palette.dot}`} />
                </span>
                <span className={`truncate text-xs font-extrabold tracking-tight ${palette.label}`}>
                  {label}
                </span>
              </div>
              <span
                className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wider uppercase ${palette.codeTag}`}
              >
                {resolvedCode}
              </span>
            </div>
            <p className={`mt-0.5 truncate font-mono text-[10px] font-medium tabular-nums ${palette.sublabel}`}>
              {resolvedSublabel}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (size === 'sm') {
    return (
      <span
        title={title || `${label} · ${resolvedSublabel}`}
        className={`inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold leading-tight backdrop-blur-sm ${palette.container} ${className}`}
      >
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {cfg.isLive && (
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${palette.ping}`}
            />
          )}
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${palette.dot}`} />
        </span>
        <Icon className={`h-2.5 w-2.5 shrink-0 ${surface === 'dark' ? palette.label : palette.sublabel}`} />
        <span className={`truncate whitespace-nowrap ${palette.label}`}>{label}</span>
      </span>
    );
  }

  return (
    <span
      title={title || `${label} · ${resolvedSublabel}`}
      className={`relative inline-flex max-w-full items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-1 text-xs font-bold leading-tight backdrop-blur-md ${palette.container} ${className}`}
    >
      {surface === 'dark' && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r ${cfg.dark.topGlow}`}
        />
      )}
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${palette.iconBox}`}
      >
        <Icon className="h-3 w-3" />
      </span>
      <span className={`truncate whitespace-nowrap ${palette.label}`}>{label}</span>
      <span
        className={`shrink-0 rounded border px-1 py-px font-mono text-[9px] font-bold uppercase ${palette.codeTag}`}
      >
        {resolvedCode}
      </span>
    </span>
  );
}
