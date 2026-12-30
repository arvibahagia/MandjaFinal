# DESIGN.md — LAPOR SiMandja (Kecamatan Mandalajati)

Arah desain resmi untuk portal layanan pengaduan masyarakat dan operasional Satgas Linmas Kecamatan Mandalajati, Kota Bandung.

## Identitas & Karakter
- **Jenis produk:** Portal layanan publik pemerintahan & dasbor operasional internal.
- **Audiens:** Warga Kecamatan Mandalajati (pelapor), Anggota Satgas Linmas, CS, dan Super Admin.
- **Nada bahasa:** Bahasa Indonesia jelas, singkat, lugas, tanpa buzzword pemasaran dan tanpa em dash (`—`) di kalimat prose.

## Dials
- **ENERGY:** `1` (Calm) — tegas, tenang, terpercaya, bebas efek neon/glow/orbs.
- **RHYTHM:** `2` (Balanced) — variasi komposisi antar section di landing page; tabel/baris ringkas dan konsisten di dashboard.
- **MOTION:** `1` (Minimal) — transisi state halus dan hover. Loop animasi dekoratif dihapus kecuali:
  - Skeleton loading asli saat data sedang diambil (R-27).
  - Ikon darurat `Siren` saat status SIAGA 1 / Darurat aktif *(override pemilik)*.
  - Indikator sementara 3 titik saat lawan bicara sedang mengetik di chat *(override pemilik)*.

## Palet & Tema
- Semua 8 tema yang sudah terdaftar di `src/index.css` (`emerald`, `ramadhan`, `idul-fitri`, `kemerdekaan`, `natal`, `tahun-baru`, `imlek`, `linmas-mendagri`) tetap aktif dan dapat dipilih dari Super Admin.
- Aturan warna:
  - Gunakan warna solid kontras tinggi (WCAG AA ≥ 4.5:1 teks normal, ≥ 3:1 teks besar & batas kontrol) di **light mode** dan **dark mode**.
  - **Tanpa** gradasi dekoratif tengah kalimat (`bg-clip-text` = 0).
  - **Tanpa** glowing orbs (`blur-2xl` / `blur-3xl` = 0) dan tanpa background grid dekoratif (`.bg-grid-mint` dihapus).

## Permukaan & Elevasi
- **Glassmorphism (`backdrop-blur`):** dibatasi hanya pada elemen overlay utama (navbar sticky & backdrop modal). Kartu, toolbar, badge, dan panel dashboard memakai surface solid dengan border tipis yang jelas.
- **Shadow:** hanya untuk elemen yang benar-benar terangkat (modal, dropdown, sticky header), bukan default semua kartu.

## Aksesibilitas
- Fokus keyboard (`:focus-visible`) wajib jelas dan kontras tinggi di light maupun dark mode (R-32).
- `cursor: pointer` pada seluruh kontrol interaktif aktif dan `cursor: not-allowed` pada disabled (R-39).
- Hormati `prefers-reduced-motion: reduce`.
