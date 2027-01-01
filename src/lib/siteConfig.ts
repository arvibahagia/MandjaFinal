import { useEffect, useState } from 'react';
import type { CustomPageItem, ShiftHoursConfig, SiteConfig } from '../types';
import { apiFetch, clearPublicApiCache } from './api';

export const DEFAULT_SHIFT_HOURS: ShiftHoursConfig = {
  pagiStart: '07:00',
  pagiEnd: '19:00',
  malamStart: '19:00',
  malamEnd: '07:00',
  nonShiftStart: '08:00',
  nonShiftEnd: '16:00',
  earlyClockInMinutes: 60,
  reminderBeforeMinutes: 60,
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  whatsappNumber: '62811131025',
  whatsappDisplay: '0811 131 025',
  whatsappLabel: 'WhatsApp Piket',
  officialEmail: 'laporsimandja@gmail.com',
  officialAddress:
    'Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung, Jawa Barat 40194',
  officialChannels: [
    {
      id: 'ch-wa',
      label: 'WhatsApp Resmi Mako',
      value: '0811 131 025',
      url: 'https://wa.me/62811131025',
      active: true,
    },
    {
      id: 'ch-ig',
      label: 'Instagram Resmi',
      value: '@satgaslinmas_kec_mandalajati',
      url: 'https://instagram.com/satgaslinmas_kec_mandalajati',
      active: true,
    },
    {
      id: 'ch-email',
      label: 'Email Resmi',
      value: 'laporsimandja@gmail.com',
      url: 'mailto:laporsimandja@gmail.com',
      active: true,
    },
  ],
  socialLinks: [
    {
      id: 'soc-ig',
      platform: 'instagram',
      label: 'Instagram',
      url: 'https://instagram.com/satgaslinmas_kec_mandalajati',
      active: true,
    },
    {
      id: 'soc-wa',
      platform: 'whatsapp',
      label: 'WhatsApp Piket',
      url: 'https://wa.me/62811131025',
      active: true,
    },
    {
      id: 'soc-email',
      platform: 'email',
      label: 'Email Resmi',
      url: 'mailto:laporsimandja@gmail.com',
      active: true,
    },
  ],
  emergencyPhones: [
    {
      id: 'bandung-siaga',
      name: 'Bandung Siaga',
      subtitle: 'Layanan Darurat Terpadu Pemerintah Kota Bandung 24 Jam',
      logoUrl: '/assets/emergency/bandung-siaga-112.png',
      primaryNumber: '112',
      category: 'pemkot',
      active: true,
    },
    {
      id: 'kepolisian',
      name: 'Kepolisian',
      subtitle: 'Call Center Polri / Gangguan Kamtibmas & Tindak Kriminal',
      logoUrl: '/assets/emergency/kepolisian-110.png',
      primaryNumber: '110',
      category: 'polisi',
      active: true,
    },
    {
      id: 'damkar',
      name: 'Pemadam Kebakaran & Penyelamatan',
      subtitle: 'Diskar PB Kota Bandung: Kebakaran, Evakuasi & Penyelamatan',
      logoUrl: '/assets/emergency/damkar-113.png',
      primaryNumber: '113',
      secondaryNumber: '(022) 113',
      whatsappNumber: '0877-8280-0113',
      category: 'damkar',
      active: true,
    },
    {
      id: 'psc-119',
      name: 'Ambulance & Kegawatdaruratan Medis PSC',
      subtitle: 'Public Safety Center (PSC 119) Penanganan Medis Darurat',
      logoUrl: '/assets/emergency/psc-119.png',
      primaryNumber: '119',
      category: 'medis',
      active: true,
    },
    {
      id: 'basarnas',
      name: 'Basarnas',
      subtitle: 'Badan Nasional Pencarian dan Pertolongan (SAR & Bencana)',
      logoUrl: '/assets/emergency/basarnas-115.png',
      primaryNumber: '115',
      category: 'sar',
      active: true,
    },
    {
      id: 'pln',
      name: 'PLN',
      subtitle: 'Gangguan Kelistrikan, Tiang/Kabel Putus & Bahaya Listrik',
      logoUrl: '/assets/emergency/pln-123.png',
      primaryNumber: '123',
      category: 'listrik',
      active: true,
    },
    {
      id: 'tagana',
      name: 'Tagana Dinas Sosial',
      subtitle: 'Taruna Siaga Bencana: Bantuan Sosial & Pengungsian',
      logoUrl: '/assets/emergency/tagana-dinsos.png',
      primaryNumber: '0822-9835-5523',
      whatsappNumber: '0822-9835-5523',
      category: 'sosial',
      active: true,
    },
  ],
  operationalHours: [
    {
      id: 'op-piket',
      label: 'Piket Siaga 24 Jam',
      hours: 'Shift Pagi 07:00–19:00 · Shift Malam 19:00–07:00',
      note: 'Laporan darurat diteruskan langsung ke personel piket.',
    },
  ],
  shiftHours: DEFAULT_SHIFT_HOURS,
  showHeroLiveBadge: true,
  pageTexts: {},
  hiddenSections: {},
};

export function getPageText(
  config: SiteConfig | undefined | null,
  key: string,
  fallback: string
): string {
  const custom = config?.pageTexts?.[key];
  return typeof custom === 'string' && custom.trim() ? custom.trim() : fallback;
}

export const DEFAULT_HIDDEN_SECTIONS: Record<string, boolean> = {
  'home.analytics': true,
  'home.heatmap': true,
  'home.news': true,
  'footer.operationalStatus': true,
  'footer.kelurahanChips': true,
  'footer.officialCards': true,
  'footer.brandDesc': true,
  'footer.ctaWhatsapp': true,
};

export function isSectionVisible(
  config: SiteConfig | undefined | null,
  key: string
): boolean {
  const explicit = config?.hiddenSections?.[key];
  if (typeof explicit === 'boolean') return !explicit;
  return DEFAULT_HIDDEN_SECTIONS[key] !== true;
}

export const SITE_CONFIG_UPDATED_EVENT = 'simandja:site-config-updated';

export function sanitizePublicHref(raw: string | undefined): string {
  const val = String(raw || '').trim();
  if (!val) return '#';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  if (/^(https?:|mailto:|tel:)/i.test(val)) return val;
  return '#';
}

export function normalizeWaDigits(raw: string | undefined): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return digits;
}

export function buildWaUrl(raw: string | undefined): string {
  const digits = normalizeWaDigits(raw);
  return digits ? `https://wa.me/${digits}` : '#';
}

export function buildTelUrl(raw: string | undefined): string {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '#';
}

export function notifySiteConfigUpdated(nextSiteConfig?: SiteConfig) {
  clearPublicApiCache();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ siteConfig?: SiteConfig }>(SITE_CONFIG_UPDATED_EVENT, {
        detail: nextSiteConfig ? { siteConfig: nextSiteConfig } : undefined,
      })
    );
  }
}

export function usePublicSiteConfig() {
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [customPages, setCustomPages] = useState<CustomPageItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const load = (bypassCache = false) => {
      if (bypassCache) {
        clearPublicApiCache();
      }
      const reqInit: RequestInit | undefined = bypassCache
        ? { cache: 'no-store', headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } }
        : undefined;
      Promise.all([
        apiFetch<{ siteConfig: SiteConfig }>('/api/site-config', reqInit).catch(() => null),
        apiFetch<{ pages: CustomPageItem[] }>('/api/custom-pages/public', reqInit).catch(() => null),
      ]).then(([cfgRes, pagesRes]) => {
        if (!active) return;
        if (cfgRes?.siteConfig) {
          setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...cfgRes.siteConfig });
        }
        if (Array.isArray(pagesRes?.pages)) {
          setCustomPages(pagesRes.pages);
        }
        setLoaded(true);
      });
    };

    const handleUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ siteConfig?: SiteConfig } | undefined>).detail;
      if (detail?.siteConfig && active) {
        setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...detail.siteConfig });
        setLoaded(true);
      }
      load(true);
    };

    load(false);
    window.addEventListener(SITE_CONFIG_UPDATED_EVENT, handleUpdated);
    return () => {
      active = false;
      window.removeEventListener(SITE_CONFIG_UPDATED_EVENT, handleUpdated);
    };
  }, []);

  return { siteConfig, customPages, loaded };
}
