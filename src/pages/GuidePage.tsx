import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FilePlus2, Search, Clock, ShieldCheck, PhoneCall, HelpCircle } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';

const STEPS = [
  {
    icon: FilePlus2,
    title: '1. Isi Formulir Laporan',
    desc: 'Pilih kelurahan, kategori kejadian, tingkat urgensi, lokasi (bisa pakai titik GPS), lalu lampirkan foto bukti agar petugas lebih cepat bergerak.',
  },
  {
    icon: ShieldCheck,
    title: '2. Terima Nomor Tiket / Resi',
    desc: 'Setelah terkirim, simpan Nomor Tiket (SMJ-...) atau unduh Resi PDF. Jika Anda mengisi nomor WhatsApp/email aktif, update dikirim otomatis.',
  },
  {
    icon: Clock,
    title: '3. Verifikasi & Disposisi Petugas',
    desc: 'Admin Kelurahan atau Super Admin Kecamatan memverifikasi laporan lalu menugaskan Satgas Linmas / Satlinmas setempat untuk tindak lanjut.',
  },
  {
    icon: Search,
    title: '4. Lacak Progres & Beri Ulasan',
    desc: 'Pantau status laporan secara real-time di halaman Cek Status. Setelah selesai, Anda dapat memberi penilaian dan ulasan pelayanan.',
  },
];

const SLA_ROWS = [
  { level: 'Darurat', target: '≤ 15 Menit', note: 'Ancaman keselamatan, kebakaran, longsor, konflik aktif' },
  { level: 'Tinggi', target: '≤ 2 Jam', note: 'Gangguan kamtibmas berat, fasilitas vital rusak' },
  { level: 'Sedang', target: '≤ 12 Jam', note: 'Ketertiban umum, sampah/drainase tersumbat, penerangan' },
  { level: 'Rendah', target: '≤ 24 Jam', note: 'Saran, aduan ringan, pemantauan lingkungan rutin' },
];

const FAQS = [
  {
    q: 'Apakah identitas saya bisa disembunyikan?',
    a: 'Ya. Saat mengisi formulir laporan, aktifkan opsi Lapor Anonim agar nama Anda tidak ditampilkan ke publik.',
  },
  {
    q: 'Bagaimana jika sinyal putus saat mengisi laporan?',
    a: 'Isian formulir tersimpan sementara di browser Anda, jadi tidak hilang saat halaman dimuat ulang.',
  },
  {
    q: 'Apakah saya bisa memverifikasi keaslian KTA petugas atau resi laporan?',
    a: 'Bisa melalui halaman Verifikasi Dokumen (/verifikasi) dengan mengetik nomor tiket/KTA atau memindai QR code.',
  },
  {
    q: 'Kapan saya harus menelepon 112?',
    a: 'Gunakan panggilan darurat 112 (atau 110/113/119) untuk kondisi yang mengancam jiwa secara langsung dan memerlukan penanganan segera.',
  },
];

export function GuidePage() {
  return (
    <div className="min-h-screen theme-page-bg pb-16">
      <PageHero
        eyebrow="Panduan Layanan Warga"
        title={
          <>
            Cara Menggunakan <span className="text-mint-300">LAPOR SiMandja</span>
          </>
        }
        description="Alur membuat laporan, target waktu tanggapan petugas, dan cara memantau statusnya."
        icon={BookOpen}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/buat-laporan"
              className="rounded-full bg-white px-4 py-2 text-xs font-bold text-ink-950 hover:bg-mint-100"
            >
              Buat Laporan Sekarang
            </Link>
            <Link
              to="/darurat"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Nomor Darurat
            </Link>
          </div>
        }
      />

      <div className="mx-auto -mt-8 max-w-5xl px-4 sm:px-6 lg:px-8 relative z-10 space-y-6">
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-7">
          <ol className="divide-y divide-slate-100">
            {STEPS.map((st) => {
              const Icon = st.icon;
              return (
                <li
                  key={st.title}
                  className="flex items-start gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-sm font-extrabold text-ink-950">{st.title}</h2>
                    <p className="max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                      {st.desc}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-ink-950">Standar Target Waktu Respon (SLA)</h2>
          <p className="text-[11px] text-slate-500 sm:hidden">
            Geser ke samping untuk melihat seluruh kolom.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Urgensi</th>
                  <th className="py-2 px-3">Target Respon Awal</th>
                  <th className="py-2 pl-3">Contoh Kejadian</th>
                </tr>
              </thead>
              <tbody>
                {SLA_ROWS.map((row) => (
                  <tr key={row.level} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 pr-3 font-extrabold text-emerald-900">{row.level}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{row.target}</td>
                    <td className="py-2.5 pl-3 text-slate-600">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 className="text-base font-extrabold text-ink-950">Pertanyaan Umum (FAQ)</h2>
          </div>
          <div className="grid grid-cols-1 gap-x-8 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0">
            {FAQS.map((f) => (
              <div
                key={f.q}
                className="space-y-1 py-3.5 sm:border-b sm:border-slate-100"
              >
                <p className="text-xs font-extrabold text-ink-950">{f.q}</p>
                <p className="text-xs leading-relaxed text-slate-600">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
