export interface EditableTextField {
  key: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
  hint?: string;
}

export interface ToggleableSection {
  key: string;
  label: string;
  hint?: string;
}

export interface PageContentGroup {
  id: string;
  pageLabel: string;
  routeHint: string;
  texts: EditableTextField[];
  toggles: ToggleableSection[];
}

export const PAGE_CONTENT_GROUPS: PageContentGroup[] = [
  {
    id: 'home',
    pageLabel: 'Beranda',
    routeHint: '/',
    texts: [
      {
        key: 'home.badge',
        label: 'Teks Badge Atas Judul',
        placeholder: 'Satgas Linmas Kecamatan Mandalajati',
      },
      {
        key: 'home.heroTitle',
        label: 'Judul Utama Hero',
        placeholder: 'Laporkan kejadian di',
      },
      {
        key: 'home.heroAccent',
        label: 'Kata Sorotan Judul Hero',
        placeholder: 'Mandalajati.',
      },
      {
        key: 'home.heroDesc',
        label: 'Deskripsi Hero',
        placeholder:
          'Sampaikan laporan trantibum, kebencanaan, keamanan lingkungan, atau bantuan sosial langsung ke Satgas Linmas. Melayani warga Jatihandap, Pasir Impun, Sindangjaya, dan Karangpamulang.',
        multiline: true,
      },
      {
        key: 'home.ctaPrimary',
        label: 'Tombol Utama Hero',
        placeholder: 'Buat Laporan',
      },
      {
        key: 'home.ctaSecondary',
        label: 'Tombol Kedua Hero',
        placeholder: 'Lacak Laporan',
      },
      {
        key: 'home.tickerItems',
        label: 'Daftar Teks Berjalan (pisahkan dengan baris baru)',
        placeholder:
          'Pohon tumbang di jalan\nBanjir atau saluran air mampet\nGangguan keamanan lingkungan\nPatroli malam bersama warga',
        multiline: true,
        hint: 'Satu baris untuk satu kalimat di pita teks berjalan beranda.',
      },
    ],
    toggles: [
      {
        key: 'home.factsStrip',
        label: 'Tampilkan baris info operasional (Piket 24 Jam, 4 Kelurahan, dll.)',
      },
      {
        key: 'home.ticker',
        label: 'Tampilkan pita teks berjalan (marquee)',
      },
      {
        key: 'home.analytics',
        label: 'Tampilkan bagian Analitik Kinerja Wilayah (kartu KPI)',
      },
      {
        key: 'home.heatmap',
        label: 'Tampilkan Peta Heatmap & Sebaran Kejadian',
      },
      {
        key: 'home.workflow',
        label: 'Tampilkan bagian alur penanganan laporan',
      },
      {
        key: 'home.news',
        label: 'Tampilkan bagian berita & informasi publik',
      },
    ],
  },
  {
    id: 'footer',
    pageLabel: 'Footer Website',
    routeHint: 'Semua halaman publik',
    texts: [
      {
        key: 'footer.eyebrow',
        label: 'Label Kecil Footer CTA',
        placeholder: 'Kanal pengaduan resmi',
      },
      {
        key: 'footer.title',
        label: 'Judul Footer CTA',
        placeholder: 'Ada kejadian di lingkungan Anda?',
      },
      {
        key: 'footer.accent',
        label: 'Kata Sorotan Footer CTA',
        placeholder: 'Jangan diamkan.',
      },
      {
        key: 'footer.desc',
        label: 'Deskripsi Footer CTA',
        placeholder:
          'Satu laporan warga bisa mencegah gangguan yang lebih besar. Tim piket Satgas Linmas siap menerima dan menindaklanjuti aduan Anda.',
        multiline: true,
      },
    ],
    toggles: [
      {
        key: 'footer.cta',
        label: 'Tampilkan bagian ajakan melapor di atas footer',
      },
      {
        key: 'footer.operationalStatus',
        label: 'Tampilkan kartu Status Operasional di footer',
      },
      {
        key: 'footer.kelurahanChips',
        label: 'Tampilkan badge 4 kelurahan di footer',
      },
      {
        key: 'footer.officialCards',
        label: 'Tampilkan kartu WhatsApp Piket & Email Resmi di footer',
      },
      {
        key: 'footer.brandDesc',
        label: 'Tampilkan deskripsi Sistem Informasi di footer',
      },
      {
        key: 'footer.ctaWhatsapp',
        label: 'Tampilkan tombol WhatsApp Piket di banner atas footer',
      },
    ],
  },
  {
    id: 'about',
    pageLabel: 'Tentang',
    routeHint: '/tentang',
    texts: [
      {
        key: 'about.eyebrow',
        label: 'Label Kecil Hero',
        placeholder: 'Profil Layanan',
      },
      {
        key: 'about.title',
        label: 'Judul Hero',
        placeholder: 'LAPOR SiMandja: kanal resmi warga',
      },
      {
        key: 'about.accent',
        label: 'Kata Sorotan Judul',
        placeholder: 'Mandalajati.',
      },
      {
        key: 'about.desc',
        label: 'Deskripsi Hero',
        placeholder:
          'Sistem Informasi Pengaduan Masyarakat Satgas Linmas Kecamatan Mandalajati, Kota Bandung. Menghubungkan warga langsung dengan personel piket dan admin kelurahan.',
        multiline: true,
      },
    ],
    toggles: [],
  },
  {
    id: 'contact',
    pageLabel: 'Pusat Bantuan',
    routeHint: '/pusat-bantuan',
    texts: [
      {
        key: 'contact.eyebrow',
        label: 'Label Kecil Hero',
        placeholder: 'Pusat Bantuan',
      },
      {
        key: 'contact.title',
        label: 'Judul Hero',
        placeholder: 'Hubungi piket Mako',
      },
      {
        key: 'contact.accent',
        label: 'Kata Sorotan Judul',
        placeholder: 'Mandalajati.',
      },
      {
        key: 'contact.desc',
        label: 'Deskripsi Hero',
        placeholder:
          'Hubungi piket Mako Satgas Linmas Kecamatan Mandalajati melalui kanal resmi di bawah ini, atau mulai percakapan langsung dengan admin.',
        multiline: true,
      },
    ],
    toggles: [
      {
        key: 'contact.panicStrip',
        label: 'Tampilkan pita peringatan darurat 112',
      },
      {
        key: 'contact.emergencyList',
        label: 'Tampilkan daftar nomor layanan darurat',
      },
    ],
  },
  {
    id: 'track',
    pageLabel: 'Cek Status',
    routeHint: '/cek-status',
    texts: [
      {
        key: 'track.eyebrow',
        label: 'Label Kecil Hero',
        placeholder: 'Pelacakan Progres Laporan',
      },
      {
        key: 'track.title',
        label: 'Judul Hero',
        placeholder: 'Cek status laporan',
      },
      {
        key: 'track.accent',
        label: 'Kata Sorotan Judul',
        placeholder: 'Anda.',
      },
      {
        key: 'track.desc',
        label: 'Deskripsi Hero',
        placeholder:
          'Masukkan nomor resi/tiket pelaporan atau pindai QR Code yang tertera pada resi resmi Anda.',
        multiline: true,
      },
    ],
    toggles: [
      {
        key: 'track.guideCards',
        label: 'Tampilkan 3 kartu panduan pelacakan saat belum mencari',
      },
    ],
  },
  {
    id: 'stats',
    pageLabel: 'Statistik',
    routeHint: '/statistik',
    texts: [
      {
        key: 'stats.eyebrow',
        label: 'Label Kecil Hero',
        placeholder: 'Data Laporan Wilayah',
      },
      {
        key: 'stats.title',
        label: 'Judul Hero',
        placeholder: 'Statistik penanganan laporan',
      },
      {
        key: 'stats.accent',
        label: 'Kata Sorotan Judul',
        placeholder: 'masyarakat.',
      },
      {
        key: 'stats.desc',
        label: 'Deskripsi Hero',
        placeholder:
          'Ringkasan performa respons, rasio penyelesaian kasus, klasifikasi gangguan trantibum, dan peta daerah rawan di 4 kelurahan Kecamatan Mandalajati.',
        multiline: true,
      },
    ],
    toggles: [],
  },
  {
    id: 'legal',
    pageLabel: 'Privasi & Syarat',
    routeHint: '/privasi & /syarat-ketentuan',
    texts: [
      {
        key: 'legal.updatedDate',
        label: 'Teks Tanggal Pembaruan Terakhir',
        placeholder: 'Diperbarui terakhir: 29 Desember 2026',
      },
    ],
    toggles: [],
  },
];
