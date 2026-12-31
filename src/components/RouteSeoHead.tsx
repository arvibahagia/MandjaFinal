import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface SeoMeta {
  title: string;
  description: string;
  noindex?: boolean;
}

const DEFAULT_META: SeoMeta = {
  title: 'LAPOR SiMandja - Satgas Linmas Kecamatan Mandalajati',
  description:
    'Sistem Informasi Pengaduan Masyarakat Satgas Linmas Kecamatan Mandalajati, Kota Bandung. Melayani pengaduan Trantibum, kebencanaan, keamanan lingkungan, dan bantuan sosial di Kelurahan Jatihandap, Pasir Impun, Sindangjaya, dan Karangpamulang.',
};

const ROUTE_META: Array<{ match: (p: string) => boolean; meta: SeoMeta }> = [
  { match: (p) => p === '/', meta: DEFAULT_META },
  {
    match: (p) => p === '/buat-laporan' || p === '/lapor',
    meta: {
      title: 'Buat Laporan Pengaduan - LAPOR SiMandja',
      description:
        'Kirim pengaduan masyarakat disertai foto bukti dan titik lokasi GPS ke Satgas Linmas Kecamatan Mandalajati, Kota Bandung.',
    },
  },
  {
    match: (p) => p.startsWith('/cek-status') || p.startsWith('/lacak'),
    meta: {
      title: 'Lacak Status Laporan - LAPOR SiMandja',
      description:
        'Pantau progres penanganan pengaduan masyarakat secara transparan berdasarkan nomor tiket resmi LAPOR SiMandja.',
    },
  },
  {
    match: (p) => p === '/statistik',
    meta: {
      title: 'Statistik Publik Pengaduan - LAPOR SiMandja',
      description:
        'Rekapitulasi dan data kinerja penanganan laporan masyarakat per kelurahan di Kecamatan Mandalajati, Kota Bandung.',
    },
  },
  {
    match: (p) => p === '/peta-rawan-bencana',
    meta: {
      title: 'Peta Rawan Bencana - LAPOR SiMandja',
      description:
        'Pemantauan cuaca dan sebaran titik rawan bencana wilayah Kecamatan Mandalajati (Jatihandap, Pasir Impun, Sindangjaya, Karangpamulang).',
    },
  },
  {
    match: (p) => p === '/informasi-publik' || p === '/informasi',
    meta: {
      title: 'Informasi Publik & Berita - LAPOR SiMandja',
      description:
        'Pengumuman resmi, edukasi kesiapsiagaan bencana, dan berita kegiatan Satgas Linmas Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) => p === '/panduan',
    meta: {
      title: 'Panduan Layanan - LAPOR SiMandja',
      description:
        'Panduan lengkap cara membuat laporan, melacak status tiket, dan menggunakan layanan darurat LAPOR SiMandja.',
    },
  },
  {
    match: (p) => p === '/darurat' || p === '/pusat-bantuan',
    meta: {
      title: 'Kontak Darurat & Pusat Bantuan - LAPOR SiMandja',
      description:
        'Daftar nomor penting dan kontak layanan darurat 24 jam (112, 110, 113, 115, 119, Tagana, PLN) untuk warga Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) => p === '/layanan-pengaduan-langsung' || p === '/live-agent',
    meta: {
      title: 'Live Chat Posko Siaga - LAPOR SiMandja',
      description:
        'Hubungi petugas piket Satgas Linmas Kecamatan Mandalajati secara langsung untuk bantuan informasi dan pengaduan cepat.',
    },
  },
  {
    match: (p) => p === '/tentang',
    meta: {
      title: 'Tentang Satgas Linmas - LAPOR SiMandja',
      description:
        'Profil, tugas pokok, dan struktur layanan Satgas Linmas Kecamatan Mandalajati, Kota Bandung.',
    },
  },
  {
    match: (p) => p === '/kontak',
    meta: {
      title: 'Kontak Layanan - LAPOR SiMandja',
      description:
        'Alamat kantor, jam operasional, dan kanal komunikasi resmi Satgas Linmas Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) => p.startsWith('/verifikasi'),
    meta: {
      title: 'Verifikasi Dokumen Resmi - LAPOR SiMandja',
      description:
        'Periksa keaslian tanda tangan elektronik (TTE) dan dokumen resmi LAPOR SiMandja Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) => p === '/privasi',
    meta: {
      title: 'Kebijakan Privasi - LAPOR SiMandja',
      description:
        'Kebijakan perlindungan data pribadi dan privasi pelapor pada layanan LAPOR SiMandja Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) => p === '/syarat-ketentuan',
    meta: {
      title: 'Syarat & Ketentuan - LAPOR SiMandja',
      description:
        'Ketentuan penggunaan layanan pengaduan masyarakat LAPOR SiMandja Kecamatan Mandalajati.',
    },
  },
  {
    match: (p) =>
      p.startsWith('/admin') ||
      p.startsWith('/anggota') ||
      p.startsWith('/dashboard') ||
      p.startsWith('/pengaturan') ||
      p.startsWith('/cs') ||
      p === '/masuk' ||
      p === '/daftar' ||
      p === '/reset-sandi',
    meta: {
      title: 'Portal Akun - LAPOR SiMandja',
      description: 'Portal akun dan operasional internal LAPOR SiMandja Kecamatan Mandalajati.',
      noindex: true,
    },
  },
];

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function RouteSeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const matched = ROUTE_META.find((r) => r.match(pathname))?.meta ?? DEFAULT_META;
    // PublicInfoPage manages its own article-specific title/description when a slug is present
    const isArticleDetail = /^\/informasi(-publik)?\/[^/]+/.test(pathname);
    const canonicalUrl = `${window.location.origin}${pathname}`;

    upsertCanonical(canonicalUrl);
    upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
    upsertMeta('meta[name="robots"]', {
      name: 'robots',
      content: matched.noindex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    });

    if (!isArticleDetail) {
      document.title = matched.title;
      upsertMeta('meta[name="description"]', { name: 'description', content: matched.description });
      upsertMeta('meta[property="og:title"]', { property: 'og:title', content: matched.title });
      upsertMeta('meta[property="og:description"]', {
        property: 'og:description',
        content: matched.description,
      });
      upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: matched.title });
      upsertMeta('meta[name="twitter:description"]', {
        name: 'twitter:description',
        content: matched.description,
      });
    }
  }, [pathname]);

  return null;
}
