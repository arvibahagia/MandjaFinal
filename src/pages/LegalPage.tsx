import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileText, ArrowLeft, Lock, Eye, Database, CheckCircle2 } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';

export function LegalPage({ mode }: { mode: 'privasi' | 'syarat' }) {
  const isPrivasi = mode === 'privasi';

  return (
    <div className="min-h-screen theme-page-bg pb-16">
      <PageHero
        eyebrow={isPrivasi ? 'Perlindungan Data & Privasi' : 'Ketentuan Layanan Resmi'}
        title={
          isPrivasi ? (
            <>
              Kebijakan <span className="text-mint-300">Privasi</span>
            </>
          ) : (
            <>
              Syarat &amp; <span className="text-mint-300">Ketentuan</span>
            </>
          )
        }
        description={
          isPrivasi
            ? 'Komitmen Pemerintah Kecamatan Mandalajati dan Satgas Linmas dalam melindungi data pribadi pelapor serta personel pada platform LAPOR SiMandja.'
            : 'Panduan hak, kewajiban, dan etika penggunaan layanan pengaduan masyarakat LAPOR SiMandja Kecamatan Mandalajati.'
        }
        icon={isPrivasi ? ShieldCheck : FileText}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={isPrivasi ? '/syarat-ketentuan' : '/privasi'}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              {isPrivasi ? 'Baca Syarat & Ketentuan' : 'Baca Kebijakan Privasi'}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Beranda
            </Link>
          </div>
        }
      />

      <div className="mx-auto -mt-8 max-w-4xl px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-sm space-y-8 text-slate-700 leading-relaxed">
          {isPrivasi ? (
            <>
              <section className="space-y-2">
                <div className="flex items-center gap-2 text-emerald-900">
                  <Database className="h-5 w-5" />
                  <h2 className="text-lg font-extrabold">1. Data yang Dikumpulkan</h2>
                </div>
                <p className="text-sm">
                  Untuk memproses laporan masyarakat dan mendukung operasional Satgas Linmas Kecamatan Mandalajati,
                  sistem dapat mengumpulkan data berikut:
                </p>
                <ul className="list-disc pl-5 text-sm space-y-1">
                  <li>Identitas akun: nama lengkap, alamat email (terverifikasi OTP), kelurahan domisili, dan nomor WhatsApp (jika diisi untuk notifikasi resi).</li>
                  <li>Data laporan: judul, kategori, uraian kejadian, foto lampiran, alamat lokasi, serta titik koordinat GPS (opsional).</li>
                  <li>Data operasional personel (khusus anggota): riwayat absensi, lokasi check-in patroli QR, serta verifikasi wajah bila diaktifkan pimpinan.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <div className="flex items-center gap-2 text-emerald-900">
                  <Eye className="h-5 w-5" />
                  <h2 className="text-lg font-extrabold">2. Pelaporan Anonim &amp; Visibilitas Data</h2>
                </div>
                <p className="text-sm">
                  Pelapor dapat memilih opsi <strong>Lapor Anonim</strong>. Nama pelapor tidak ditampilkan pada halaman
                  pelacakan publik, peta rawan bencana, maupun kepada pihak luar. Data internal seperti nomor tiket,
                  status disposisi, dan catatan penolakan anggota hanya dapat diakses petugas berwenang sesuai wilayah
                  kerja (RBAC).
                </p>
              </section>

              <section className="space-y-2">
                <div className="flex items-center gap-2 text-emerald-900">
                  <Lock className="h-5 w-5" />
                  <h2 className="text-lg font-extrabold">3. Keamanan &amp; Penyimpanan</h2>
                </div>
                <ul className="list-disc pl-5 text-sm space-y-1">
                  <li>Kata sandi disimpan menggunakan hashing aman dan tidak pernah ditampilkan dalam bentuk teks biasa.</li>
                  <li>Kredensial integrasi (SMTP, WhatsApp Gateway, API Key) dienkripsi di server.</li>
                  <li>Akses dibatasi berdasarkan peran (Pelapor, Anggota, Admin Kelurahan per wilayah, dan Super Admin Kecamatan).</li>
                  <li>Sistem melakukan pencadangan (backup) berkala dan pembatasan laju permintaan (rate limit) untuk mencegah penyalahgunaan.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <div className="flex items-center gap-2 text-emerald-900">
                  <CheckCircle2 className="h-5 w-5" />
                  <h2 className="text-lg font-extrabold">4. Hak Pengguna &amp; Kontak</h2>
                </div>
                <p className="text-sm">
                  Anda dapat memperbarui profil atau menghubungi pengelola layanan melalui halaman{' '}
                  <Link to="/pusat-bantuan" className="font-semibold text-emerald-800 underline">
                    Pusat Bantuan
                  </Link>{' '}
                  apabila memerlukan koreksi data atau penghapusan akun pelapor sesuai ketentuan administrasi yang berlaku.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-emerald-900">1. Ketentuan Umum</h2>
                <p className="text-sm">
                  Dengan menggunakan platform <strong>LAPOR SiMandja</strong> Kecamatan Mandalajati, pengguna setuju
                  untuk memberikan informasi yang benar, jujur, dan dapat dipertanggungjawabkan demi percepatan pelayanan
                  ketertiban umum, ketenteraman masyarakat, dan kebencanaan.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-emerald-900">2. Larangan Penyalahgunaan</h2>
                <ul className="list-disc pl-5 text-sm space-y-1">
                  <li>Dilarang mengirim laporan palsu, fitnah, ujaran kebencian, promosi komersial, judi online, atau spam.</li>
                  <li>Dilarang mengunggah konten bermuatan pornografi, kekerasan berlebihan, atau melanggar hak cipta pihak lain.</li>
                  <li>Dilarang mencoba mengakses data atau dashboard milik akun/wilayah lain tanpa kewenangan.</li>
                  <li>Laporan yang terindikasi spam dapat ditandai, ditolak, atau ditangguhkan akses akunnya oleh administrator.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-emerald-900">3. Penanganan Laporan &amp; Keadaan Darurat</h2>
                <p className="text-sm">
                  Laporan diproses sesuai tingkat urgensi dan ketersediaan personel lapangan. Untuk kejadian yang
                  mengancam nyawa secara langsung (kebakaran besar, kecelakaan berat, tindak kekerasan aktif), segera
                  hubungi layanan darurat melalui halaman{' '}
                  <Link to="/darurat" className="font-semibold text-emerald-800 underline">
                    Nomor Darurat Cepat
                  </Link>{' '}
                  (112 / 110 / 113 / 119).
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-emerald-900">4. Perubahan Ketentuan</h2>
                <p className="text-sm">
                  Pengelola Kecamatan Mandalajati dapat memperbarui syarat dan ketentuan ini sewaktu-waktu menyesuaikan
                  kebijakan layanan publik dan peraturan perundang-undangan yang berlaku.
                </p>
              </section>
            </>
          )}

          <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
            Pembaruan terakhir: 27 Desember 2026 • Pemerintah Kecamatan Mandalajati, Kota Bandung.
          </p>
        </div>
      </div>
    </div>
  );
}
