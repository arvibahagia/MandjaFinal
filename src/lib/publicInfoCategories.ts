import {
  CloudRain,
  Clock,
  LayoutGrid,
  Lock,
  MapPin,
  Megaphone,
  Radio,
  Shield,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface PublicCategoryMeta {
  icon: LucideIcon;
  subtitle: string;
  accentText: string;
  accentBg: string;
  accentDot: string;
}

export function getPublicCategoryMeta(tag: string): PublicCategoryMeta {
  const normalized = tag.trim().toLowerCase();

  if (normalized === 'semua') {
    return {
      icon: LayoutGrid,
      subtitle: 'Seluruh arsip publikasi resmi',
      accentText: 'text-emerald-700',
      accentBg: 'bg-emerald-500/12',
      accentDot: 'bg-emerald-500',
    };
  }
  if (normalized.includes('bencana') || normalized.includes('banjir') || normalized.includes('hujan')) {
    return {
      icon: CloudRain,
      subtitle: 'Mitigasi & kesiapsiagaan cuaca',
      accentText: 'text-sky-700',
      accentBg: 'bg-sky-500/12',
      accentDot: 'bg-sky-500',
    };
  }
  if (normalized.includes('siaga') || normalized.includes('24 jam') || normalized.includes('jadwal')) {
    return {
      icon: Clock,
      subtitle: 'Piket operasional & kesiagaan',
      accentText: 'text-amber-700',
      accentBg: 'bg-amber-500/12',
      accentDot: 'bg-amber-500',
    };
  }
  if (normalized.includes('patroli') || normalized.includes('lapangan')) {
    return {
      icon: Radio,
      subtitle: 'Giat patroli kewilayahan',
      accentText: 'text-teal-700',
      accentBg: 'bg-teal-500/12',
      accentDot: 'bg-teal-500',
    };
  }
  if (normalized.includes('anonim') || normalized.includes('privasi')) {
    return {
      icon: Lock,
      subtitle: 'Kerahasiaan & keamanan identitas',
      accentText: 'text-indigo-700',
      accentBg: 'bg-indigo-500/12',
      accentDot: 'bg-indigo-500',
    };
  }
  if (normalized.includes('perlindungan') || normalized.includes('data') || normalized.includes('keamanan')) {
    return {
      icon: ShieldCheck,
      subtitle: 'Perlindungan warga & lingkungan',
      accentText: 'text-emerald-700',
      accentBg: 'bg-emerald-500/12',
      accentDot: 'bg-emerald-500',
    };
  }
  if (normalized.includes('trantib')) {
    return {
      icon: Shield,
      subtitle: 'Ketenteraman & ketertiban umum',
      accentText: 'text-emerald-800',
      accentBg: 'bg-emerald-500/12',
      accentDot: 'bg-emerald-600',
    };
  }
  if (
    normalized.includes('mandalajati') ||
    normalized.includes('jatihandap') ||
    normalized.includes('pasir') ||
    normalized.includes('sindangjaya') ||
    normalized.includes('karangpamulang')
  ) {
    return {
      icon: MapPin,
      subtitle: 'Informasi wilayah kecamatan',
      accentText: 'text-cyan-700',
      accentBg: 'bg-cyan-500/12',
      accentDot: 'bg-cyan-500',
    };
  }
  if (normalized.includes('pengumuman') || normalized.includes('imbauan') || normalized.includes('sosialisasi')) {
    return {
      icon: Megaphone,
      subtitle: 'Imbauan & pengumuman resmi',
      accentText: 'text-violet-700',
      accentBg: 'bg-violet-500/12',
      accentDot: 'bg-violet-500',
    };
  }
  if (normalized.includes('layanan') || normalized.includes('inovasi')) {
    return {
      icon: Sparkles,
      subtitle: 'Pembaruan layanan masyarakat',
      accentText: 'text-emerald-700',
      accentBg: 'bg-emerald-500/12',
      accentDot: 'bg-emerald-500',
    };
  }

  return {
    icon: Tag,
    subtitle: 'Topik informasi publik',
    accentText: 'text-slate-700',
    accentBg: 'bg-slate-500/10',
    accentDot: 'bg-slate-500',
  };
}
