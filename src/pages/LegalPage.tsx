import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';

export function LegalPage({ mode }: { mode: 'privasi' | 'syarat' }) {
  const isPrivasi = mode === 'privasi';

  return (
    <div className="theme-page-bg min-h-screen pb-16">
      <PageHero
        eyebrow={isPrivasi ? 'Dokumen Layanan · Privasi' : 'Dokumen Layanan · Ketentuan'}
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
            ? 'Penjelasan singkat dan jelas tentang data apa yang dikumpulkan saat Anda memakai LAPOR SiMandja, untuk apa dipakai, dan bagaimana kami menjaganya.'
            : 'Aturan dasar bagi warga dan petugas dalam menggunakan layanan pengaduan masyarakat LAPOR SiMandja Kecamatan Mandalajati.'
        }
        actions={
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-mint-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Kembali ke Beranda
          </Link>
        }
        size="compact"
      />

      <div className="relative z-10 mx-auto max-w-3xl px-4 pt-8 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Link
            to="/privasi"
            className={`inline-flex min-h-[40px] items-center rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              isPrivasi
                ? 'border-emerald-800 bg-emerald-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-900'
            }`}
          >
            Kebijakan Privasi
          </Link>
          <Link
            to="/syarat-ketentuan"
            className={`inline-flex min-h-[40px] items-center rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              !isPrivasi
                ? 'border-emerald-800 bg-emerald-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-900'
            }`}
          >
            Syarat &amp; Ketentuan
          </Link>
        </div>

        <article className="rounded-2xl border border-slate-200 bg-white p-6 text-[15px] leading-relaxed text-slate-700 shadow-xs sm:p-9">
          {isPrivasi ? (
            <div className="space-y-8">
              <p className="text-slate-600">
                LAPOR SiMandja dikelola oleh Pemerintah Kecamatan Mandalajati melalui Satgas Linmas
                di Kota Bandung. Saat Anda mendaftar atau mengirim laporan, sebagian data pribadi
                diperlukan agar petugas bisa memverifikasi kejadian dan menghubungi Anda kembali
                bila dibutuhkan. Kami tidak menjual atau membagikan data warga ke pihak ketiga untuk
                keperluan komersial.
              </p>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  1. Data yang kami terima
                </h2>
                <ul className="list-disc space-y-2 pl-5 text-sm sm:text-[15px]">
                  <li>
                    <strong>Data akun:</strong> nama lengkap, username, alamat email yang aktif,
                    kelurahan domisili, serta nomor WhatsApp apabila Anda mengisinya untuk menerima
                    kabar perkembangan laporan.
                  </li>
                  <li>
                    <strong>Data laporan:</strong> judul, kategori, cerita kejadian, alamat atau
                    patokan lokasi, foto bukti, dan titik koordinat GPS jika Anda memilih
                    menyertakannya.
                  </li>
                  <li>
                    <strong>Data tugas petugas (khusus anggota):</strong> riwayat absensi, lokasi
                    pemindaian patroli QR, dan verifikasi wajah bila kebijakan pimpinan mengaktifkan
                    fitur tersebut.
                  </li>
                </ul>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  2. Untuk apa data tersebut dipakai
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Data yang masuk digunakan untuk meneruskan aduan ke kelurahan atau tim piket yang
                  tepat, mengirim nomor resi dan pembaruan status, mencegah laporan palsu atau spam,
                  serta menyusun rekap layanan masyarakat di Kecamatan Mandalajati.
                </p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  3. Lapor anonim dan siapa yang boleh melihat data
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Kalau Anda memilih opsi <strong>Lapor Anonim</strong>, nama Anda tidak akan tampil
                  di halaman cek status publik maupun di peta rawan bencana. Di dalam sistem, akses
                  dibatasi sesuai tugas masing-masing: warga hanya melihat laporannya sendiri, admin
                  kelurahan menangani wilayah kerjanya, dan petugas lapangan menerima informasi yang
                  memang diperlukan untuk tindak lanjut.
                </p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  4. Penyimpanan dan pengamanan
                </h2>
                <ul className="list-disc space-y-2 pl-5 text-sm sm:text-[15px]">
                  <li>Kata sandi diacak dengan teknik hashing dan tidak disimpan sebagai teks biasa.</li>
                  <li>
                    Kunci layanan penghubung (seperti email server dan WhatsApp gateway) disimpan
                    dalam keadaan terenkripsi.
                  </li>
                  <li>
                    Sistem membatasi frekuensi permintaan (rate limit) dan melakukan pencadangan data
                    secara berkala untuk mengurangi risiko kehilangan atau penyalahgunaan.
                  </li>
                </ul>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  5. Hak Anda atas data pribadi
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Anda bisa mengubah data profil kapan saja lewat menu pengaturan akun. Jika perlu
                  memperbaiki data yang keliru atau ingin menutup serta menghapus akun pelapor,
                  silakan hubungi pengelola melalui halaman{' '}
                  <Link
                    to="/pusat-bantuan"
                    className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                  >
                    Pusat Bantuan
                  </Link>
                  . Permintaan akan diproses sesuai ketentuan administrasi dan perlindungan data
                  pribadi yang berlaku di Indonesia.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-8">
              <p className="text-slate-600">
                Dengan membuat akun atau mengirim laporan di LAPOR SiMandja, Anda menyetujui aturan
                di bawah ini. Aturan ini dibuat agar laporan yang benar bisa cepat ditangani dan
                tidak tenggelam oleh pesan yang tidak relevan.
              </p>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  1. Penggunaan akun
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Gunakan data yang benar saat mendaftar dan jaga kerahasiaan kata sandi Anda.
                  Segala aktivitas yang dilakukan lewat akun tersebut menjadi tanggung jawab pemilik
                  akun. Jika merasa akun disalahgunakan, segera ganti kata sandi atau laporkan ke
                  pengelola.
                </p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  2. Isi laporan yang jujur dan wajar
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Sampaikan kejadian sesuai apa yang Anda lihat atau ketahui. Hindari menyertakan
                  hal-hal berikut:
                </p>
                <ul className="list-disc space-y-2 pl-5 text-sm sm:text-[15px]">
                  <li>Laporan palsu, rekayasa, fitnah, atau tuduhan tanpa dasar.</li>
                  <li>Ujaran kebencian, ancaman, promosi barang/jasa, tautan judi online, atau spam.</li>
                  <li>Foto atau materi yang memuat pornografi, kekerasan berlebihan, atau melanggar hak cipta.</li>
                  <li>Percobaan masuk ke akun, data, atau dashboard wilayah lain tanpa izin.</li>
                </ul>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  3. Penanganan laporan dan kondisi darurat
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Setiap laporan masuk diperiksa terlebih dahulu lalu ditindaklanjuti berdasarkan
                  tingkat urgensi dan ketersediaan personel di lapangan. Untuk kejadian yang
                  mengancam nyawa atau butuh bantuan detik itu juga (seperti kebakaran besar,
                  kecelakaan berat, atau tindak kekerasan yang sedang berlangsung), jangan hanya
                  menunggu balasan situs. Hubungi langsung layanan darurat di halaman{' '}
                  <Link
                    to="/darurat"
                    className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                  >
                    Nomor Darurat
                  </Link>{' '}
                  (112, 110, 113, atau 119).
                </p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  4. Penolakan laporan dan pembatasan akun
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Administrator berhak menandai, menolak, atau menghapus laporan yang jelas berisi
                  spam, hoaks, atau di luar kewenangan layanan. Akun yang berulang kali melanggar
                  aturan dapat dibatasi atau dinonaktifkan sementara maupun permanen.
                </p>
              </section>

              <section className="space-y-3 border-t border-slate-100 pt-6">
                <h2 className="font-display text-lg font-bold text-ink-950">
                  5. Perubahan ketentuan
                </h2>
                <p className="text-sm sm:text-[15px]">
                  Isi halaman ini dapat diperbarui sewaktu-waktu menyesuaikan kebutuhan layanan
                  publik dan peraturan yang berlaku. Tanggal pembaruan terakhir akan selalu dicantumkan
                  di bagian bawah halaman ini.
                </p>
              </section>
            </div>
          )}

          <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Diperbarui terakhir: 29 Desember 2026</span>
            <span>Pemerintah Kecamatan Mandalajati, Kota Bandung</span>
          </div>
        </article>
      </div>
    </div>
  );
}
