import React from 'react';
import { Link } from 'react-router-dom';
import { PhoneCall, MessageCircle, AlertTriangle, MapPin, ShieldAlert, ArrowRight } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';
import { EMERGENCY_CONTACTS } from '../lib/emergencyContacts';

const KELURAHAN_POSKO = [
  { name: 'Posko Kecamatan Mandalajati', area: 'Jl. Pasir Impun No. 33, Kota Bandung', note: 'Koordinasi Lintas Kelurahan 24 Jam' },
  { name: 'Posko Kel. Jatihandap', area: 'Wilayah Kelurahan Jatihandap', note: 'Kasi Pemerintahan & Satlinmas Jatihandap' },
  { name: 'Posko Kel. Pasir Impun', area: 'Wilayah Kelurahan Pasir Impun', note: 'Kasi Pemerintahan & Satlinmas Pasir Impun' },
  { name: 'Posko Kel. Sindangjaya', area: 'Wilayah Kelurahan Sindangjaya', note: 'Kasi Pemerintahan & Satlinmas Sindangjaya' },
  { name: 'Posko Kel. Karangpamulang', area: 'Wilayah Kelurahan Karangpamulang', note: 'Kasi Pemerintahan & Satlinmas Karangpamulang' },
];

export function EmergencyPage() {
  return (
    <div className="min-h-screen theme-page-bg pb-16">
      <PageHero
        eyebrow="Siaga Darurat 24 Jam"
        title={
          <>
            Nomor <span className="text-mint-300">Darurat Cepat</span>
          </>
        }
        description="Akses panggilan cepat 1x sentuh ke layanan darurat Kota Bandung dan posko wilayah Kecamatan Mandalajati untuk kondisi mendesak."
        icon={ShieldAlert}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="tel:112"
              className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-lg transition-colors hover:bg-rose-700"
            >
              <PhoneCall className="h-4 w-4" />
              Panggil Bandung Siaga 112
            </a>
            <Link
              to="/buat-laporan"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              Buat Laporan Tertulis
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      <div className="mx-auto -mt-8 max-w-6xl px-4 sm:px-6 lg:px-8 relative z-10 space-y-8">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm text-amber-950 shadow-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            <strong>Prioritas Keselamatan:</strong> Bila kejadian mengancam keselamatan jiwa (kebakaran besar,
            bencana longsor/banjir parah, kecelakaan berat, atau tindak kriminal aktif), <strong>telepon 112</strong>{' '}
            terlebih dahulu sebelum mengisi formulir laporan daring.
          </p>
        </div>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EMERGENCY_CONTACTS.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-100 bg-slate-50 p-1.5">
                    <img
                      src={item.logoUrl}
                      alt={item.name}
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-ink-950 leading-snug">{item.name}</h2>
                    <p className="text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2 font-mono text-lg font-extrabold text-emerald-900">
                  {item.primaryNumber}
                  {item.secondaryNumber ? (
                    <span className="ml-2 text-xs font-semibold text-slate-500">
                      / {item.secondaryNumber}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={item.primaryTelHref}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
                >
                  <PhoneCall className="h-3.5 w-3.5" />
                  Telepon
                </a>
                {item.whatsappHref && (
                  <a
                    href={item.whatsappHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-extrabold text-ink-950">Posko Kewilayahan Kecamatan Mandalajati</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {KELURAHAN_POSKO.map((posko) => (
              <div key={posko.name} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
                <p className="text-xs font-extrabold text-emerald-950">{posko.name}</p>
                <p className="text-[11px] text-slate-600">{posko.area}</p>
                <p className="text-[11px] font-medium text-emerald-800">{posko.note}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Link
              to="/layanan-pengaduan-langsung"
              className="inline-flex items-center gap-1.5 rounded-full bg-ink-950 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Live Chat Posko SiMandja
            </Link>
            <Link
              to="/peta-rawan-bencana"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Lihat Peta Rawan Bencana
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
