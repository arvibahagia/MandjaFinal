export interface EmergencyContactItem {
  id: string;
  name: string;
  subtitle: string;
  logoUrl: string;
  primaryNumber: string;
  primaryTelHref: string;
  secondaryNumber?: string;
  secondaryTelHref?: string;
  whatsappDisplay?: string;
  whatsappHref?: string;
  whatsappTelHref?: string;
  category: 'pemkot' | 'polisi' | 'damkar' | 'medis' | 'sar' | 'listrik' | 'sosial';
}

export const EMERGENCY_CONTACTS: EmergencyContactItem[] = [
  {
    id: 'bandung-siaga',
    name: 'Bandung Siaga',
    subtitle: 'Layanan Darurat Terpadu Pemerintah Kota Bandung 24 Jam',
    logoUrl: '/assets/emergency/bandung-siaga-112.webp',
    primaryNumber: '112',
    primaryTelHref: 'tel:112',
    category: 'pemkot',
  },
  {
    id: 'kepolisian',
    name: 'Kepolisian',
    subtitle: 'Call Center Polri / Gangguan Kamtibmas & Tindak Kriminal',
    logoUrl: '/assets/emergency/kepolisian-110.webp',
    primaryNumber: '110',
    primaryTelHref: 'tel:110',
    category: 'polisi',
  },
  {
    id: 'damkar',
    name: 'Pemadam Kebakaran & Penyelamatan',
    subtitle: 'Diskar PB Kota Bandung: Kebakaran, Evakuasi & Penyelamatan',
    logoUrl: '/assets/emergency/damkar-113.webp',
    primaryNumber: '113',
    primaryTelHref: 'tel:113',
    secondaryNumber: '(022) 113',
    secondaryTelHref: 'tel:022113',
    whatsappDisplay: '0877-8280-0113',
    whatsappHref: 'https://wa.me/6287782800113',
    whatsappTelHref: 'tel:087782800113',
    category: 'damkar',
  },
  {
    id: 'psc-119',
    name: 'Ambulance & Kegawatdaruratan Medis PSC',
    subtitle: 'Public Safety Center (PSC 119) Penanganan Medis Darurat',
    logoUrl: '/assets/emergency/psc-119.webp',
    primaryNumber: '119',
    primaryTelHref: 'tel:119',
    category: 'medis',
  },
  {
    id: 'basarnas',
    name: 'Basarnas',
    subtitle: 'Badan Nasional Pencarian dan Pertolongan (SAR & Bencana)',
    logoUrl: '/assets/emergency/basarnas-115.webp',
    primaryNumber: '115',
    primaryTelHref: 'tel:115',
    category: 'sar',
  },
  {
    id: 'pln',
    name: 'PLN',
    subtitle: 'Gangguan Kelistrikan, Tiang/Kabel Putus & Bahaya Listrik',
    logoUrl: '/assets/emergency/pln-123.webp',
    primaryNumber: '123',
    primaryTelHref: 'tel:123',
    category: 'listrik',
  },
  {
    id: 'tagana',
    name: 'Tagana Dinas Sosial',
    subtitle: 'Taruna Siaga Bencana: Bantuan Sosial & Pengungsian',
    logoUrl: '/assets/emergency/tagana-dinsos.webp',
    primaryNumber: '0822-9835-5523',
    primaryTelHref: 'tel:082298355523',
    whatsappDisplay: '0822-9835-5523',
    whatsappHref: 'https://wa.me/6282298355523',
    whatsappTelHref: 'tel:082298355523',
    category: 'sosial',
  },
];
