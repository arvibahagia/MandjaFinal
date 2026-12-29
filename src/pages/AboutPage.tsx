import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Clock,
  Info,
  LockKeyhole,
  MapPin,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { JENIS_LAPORAN_LIST, KELURAHAN_LIST } from '../types';
import { getPageText, usePublicSiteConfig } from '../lib/siteConfig';
import { PageHero } from '../components/ui/PageHero';
import { Reveal } from '../components/ui/motion';

export function AboutPage() {
  const { siteConfig } = usePublicSiteConfig();
  return (
    <div className="theme-page-bg">
      <PageHero
        eyebrow={getPageText(siteConfig, 'about.eyebrow', 'Profil Sistem Pengaduan Resmi')}
        title={
          <>
            {getPageText(siteConfig, 'about.title', 'LAPOR SiMandja: kanal resmi warga')}{' '}
            <span className="text-mint-300">
              {getPageText(siteConfig, 'about.accent', 'Mandalajati.')}
            </span>
          </>
        }
        description={getPageText(
          siteConfig,
          'about.desc',
          'Sistem Informasi Pengaduan Masyarakat Satgas Linmas Kecamatan Mandalajati, Kota Bandung. Menghubungkan warga langsung dengan personel piket dan admin kelurahan.'
        )}
        icon={ShieldCheck}
        meta={
          <div className="flex flex-wrap gap-2">
            {KELURAHAN_LIST.map((k) => (
              <span
                key={k}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300"
              >
                <MapPin className="h-3 w-3 text-mint-400" />
                {k}
              </span>
            ))}
          </div>
        }
        actions={
          <Link
            to="/buat-laporan"
            className="group inline-flex items-center gap-2 rounded-xl bg-mint-400 px-5 py-3 text-sm font-bold whitespace-nowrap text-ink-950 transition-transform"
          >
            Buat Laporan
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:rotate-45" />
          </Link>
        }
      />

      <div className="container-shell space-y-6 py-10 sm:py-12">
        {/* Overview */}
        <Reveal>
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100">
                <Info className="h-5 w-5" />
              </span>
              <div>
                <p className="eyebrow text-emerald-700">Gambaran Umum</p>
                <h2 className="font-display text-xl font-bold text-ink-950">Tentang layanan ini</h2>
              </div>
            </div>
            <div className="mt-5 space-y-3 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              <p>
                <strong className="font-semibold text-ink-950">LAPOR SiMandja</strong> adalah
                layanan pengaduan dan pelaporan masyarakat berbasis web yang menghubungkan warga
                Kecamatan Mandalajati secara langsung dengan Satuan Tugas Perlindungan Masyarakat
                (Satgas Linmas) Kecamatan Mandalajati dan 4 Admin Kelurahan.
              </p>
              <p>
                Sistem ini dibangun untuk mempercepat respons penanganan gangguan ketenteraman dan
                ketertiban umum (Trantibum), deteksi dini kebencanaan, keamanan lingkungan, serta
                bantuan sosial kemasyarakatan. Warga bisa memantau prosesnya sendiri dari awal
                sampai selesai, sementara data pribadi tetap dilindungi sesuai UU Pelindungan Data
                Pribadi.
              </p>
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  <MapPin className="h-3 w-3 text-emerald-700" />
                  Alamat Mako Kecamatan
                </p>
                <p className="mt-1.5 text-sm leading-snug font-semibold text-ink-950">
                  Jl. Pasir Impun No.33, Karang Pamulang, Kec. Mandalajati, Kota Bandung 40194
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  <Clock className="h-3 w-3 text-emerald-700" />
                  Operasional Piket Siaga
                </p>
                <p className="mt-1.5 text-sm leading-snug font-semibold text-ink-950">
                  24 Jam · Shift Pagi (07:00–19:00) &amp; Shift Malam (19:00–07:00)
                </p>
              </div>
            </div>
          </section>
        </Reveal>

        {/* Categories */}
        <Reveal delay={0.05}>
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow text-emerald-700">Kategori Pengaduan</p>
                <h2 className="font-display mt-1.5 text-xl font-bold text-ink-950">
                  10 kategori laporan utama
                </h2>
                <p className="mt-1 max-w-xl text-sm text-slate-500">
                  Seluruh kategori berikut tersedia pada formulir Buat Laporan, termasuk isian
                  khusus untuk kategori lainnya.
                </p>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-[10px] font-bold text-slate-500">
                10 KATEGORI
              </span>
            </div>

            <ol className="mt-6 grid grid-cols-1 gap-x-8 gap-y-2.5 md:grid-cols-2 lg:grid-cols-3">
              {JENIS_LAPORAN_LIST.map((kategori, idx) => (
                <li
                  key={kategori}
                  className="flex items-start gap-3 border-b border-slate-100 py-3 transition-colors hover:text-ink-950"
                >
                  <span className="w-7 shrink-0 font-mono text-[11px] font-bold text-emerald-700 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-sm leading-snug font-semibold text-slate-700">
                    {kategori}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </Reveal>

        {/* Flow */}
        <Reveal delay={0.1}>
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <div>
              <p className="eyebrow text-emerald-700">Alur &amp; Keamanan</p>
              <h2 className="font-display mt-1.5 text-xl font-bold text-ink-950">
                Bagaimana laporan Anda diproses
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Dari pengiriman laporan hingga selesai ditindaklanjuti, setiap langkah tercatat.
              </p>
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {[
                {
                  icon: LockKeyhole,
                  title: 'Opsi Anonim & Verifikasi',
                  desc: 'Pelapor dapat menyembunyikan identitas pada halaman status publik dan resi. Pengiriman dilindungi verifikasi ringan WhatsApp serta batas maksimal 5 laporan per hari (WIB).',
                  tone: 'bg-emerald-50 text-emerald-800',
                },
                {
                  icon: BellRing,
                  title: 'Notifikasi ke Piket',
                  desc: 'Begitu laporan dikirim, sistem mengirim notifikasi pesan dan bunyi peringatan ke piket Mako serta Admin Kelurahan terkait.',
                  tone: 'bg-amber-50 text-amber-700',
                },
                {
                  icon: QrCode,
                  title: 'Resi QR & Pelacakan 5 Tahap',
                  desc: 'Pelapor menerima nomor tiket resmi dan dapat mengunduh resi ber-QR Code untuk memantau lima tahap penanganan secara terbuka.',
                  tone: 'bg-slate-100 text-slate-700',
                },
              ].map(({ icon: Icon, title, desc, tone }) => (
                <div
                  key={title}
                  className="flex items-start gap-4 py-4 first:pt-1 last:pb-1"
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm leading-snug font-bold text-ink-950">
                      {title}
                    </h3>
                    <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl bg-ink-950 p-5 text-white sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint-400/15 text-mint-300">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-display text-sm font-bold">
                    Cek Status Laporan Anda
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Masukkan nomor tiket atau pindai QR pada resi laporan untuk memantau tindak lanjut petugas.
                  </p>
                </div>
              </div>
              <Link
                to="/cek-status"
                className="group inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-mint-400 px-4 py-2.5 text-xs font-bold whitespace-nowrap text-ink-950 transition-transform"
              >
                Cek Status Tiket
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
