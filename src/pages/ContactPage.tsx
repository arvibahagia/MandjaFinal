import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Globe,
  Headphones,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';
import { Reveal } from '../components/ui/motion';
import { EMERGENCY_CONTACTS } from '../lib/emergencyContacts';
import {
  buildTelUrl,
  buildWaUrl,
  sanitizePublicHref,
  usePublicSiteConfig,
} from '../lib/siteConfig';

export function ContactPage() {
  const { siteConfig } = usePublicSiteConfig();

  const channels = siteConfig.officialChannels
    .filter((ch) => ch.active)
    .map((ch) => {
      const lower = ch.label.toLowerCase();
      const url = sanitizePublicHref(ch.url);
      const isWa = lower.includes('whatsapp') || url.includes('wa.me');
      const isIg = lower.includes('instagram') || url.includes('instagram.com');
      const isEmail = lower.includes('email') || url.startsWith('mailto:');
      return {
        id: ch.id,
        href: url,
        icon: isWa ? Phone : isIg ? Instagram : isEmail ? Mail : Globe,
        label: ch.label,
        value: ch.value,
        action: isWa
          ? 'Buka Chat WhatsApp'
          : isIg
            ? 'Kunjungi Profil'
            : isEmail
              ? 'Kirim Email'
              : 'Buka Kanal Resmi',
        tone: isWa
          ? 'bg-emerald-50 text-emerald-800 ring-emerald-100'
          : isIg
            ? 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-100'
            : isEmail
              ? 'bg-sky-50 text-sky-700 ring-sky-100'
              : 'bg-slate-100 text-slate-700 ring-slate-200',
        external: url.startsWith('http'),
      };
    });

  const emergencyItems = siteConfig.emergencyPhones
    .filter((e) => e.active)
    .map((e) => {
      const defaultMatch = EMERGENCY_CONTACTS.find((d) => d.id === e.id);
      return {
        id: e.id,
        name: e.name,
        subtitle: e.subtitle,
        logoUrl: e.logoUrl || defaultMatch?.logoUrl || '',
        primaryNumber: e.primaryNumber,
        primaryTelHref: buildTelUrl(e.primaryNumber),
        secondaryNumber: e.secondaryNumber,
        secondaryTelHref: e.secondaryNumber ? buildTelUrl(e.secondaryNumber) : undefined,
        whatsappDisplay: e.whatsappNumber,
        whatsappHref: e.whatsappNumber ? buildWaUrl(e.whatsappNumber) : undefined,
        category: e.category,
      };
    });

  const primaryEmergency =
    emergencyItems.find((e) => e.primaryNumber === '112') || emergencyItems[0];
  const emergencyNumber = primaryEmergency?.primaryNumber || '112';
  const emergencyTelHref = primaryEmergency?.primaryTelHref || buildTelUrl('112');

  return (
    <div className="theme-page-bg">
      <PageHero
        eyebrow="Kontak & Bantuan Resmi"
        title={
          <>
            Kami siap mendengar,{' '}
            <span className="text-gradient-mint">kapan pun Anda butuh.</span>
          </>
        }
        description="Hubungi piket Mako Satgas Linmas Kecamatan Mandalajati melalui kanal resmi di bawah ini, atau mulai percakapan langsung dengan admin."
        icon={Headphones}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href={emergencyTelHref}
              className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-rose-900/35 ring-1 ring-rose-300/40 transition-all hover:-translate-y-0.5 hover:bg-rose-700"
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/80 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" />
              </span>
              <PhoneCall className="h-4 w-4 shrink-0" />
              <span>Bantuan Darurat {emergencyNumber}</span>
            </a>
            <Link
              to="/darurat"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              Nomor Darurat Lainnya
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        }
      />

      <div className="container-shell max-w-5xl space-y-6 py-10 sm:py-12">
        {/* Compact Panic Button Strip */}
        <Reveal>
          <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
                <Siren className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-rose-950">
                  Kondisi Darurat atau Mengancam Jiwa?
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-rose-900/85">
                  Segera hubungi layanan <strong>Bandung Siaga {emergencyNumber}</strong> (24 jam) sebelum mengisi laporan tertulis.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <a
                href={emergencyTelHref}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-rose-700"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Panggil {emergencyNumber}
              </a>
              <Link
                to="/darurat"
                className="inline-flex items-center justify-center gap-1 rounded-full border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-800 transition-colors hover:bg-rose-100"
              >
                Lihat Semua
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {channels.map(({ href, icon: Icon, label, value, action, tone, external }, index) => (
            <Reveal key={`${label}-${href}-${index}`} delay={index * 0.07}>
              <a
                href={href}
                target={external ? '_blank' : undefined}
                rel={external ? 'noopener noreferrer' : undefined}
                className="card-lift group flex h-full flex-col justify-between gap-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm"
              >
                <div>
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <p className="mt-4 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    {label}
                  </p>
                  <p className="mt-1 text-sm font-bold break-all text-ink-950">{value}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                  {action}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:rotate-45" />
                </span>
              </a>
            </Reveal>
          ))}
        </div>

        {/* Emergency Contacts Directory */}
        <Reveal delay={0.1}>
          <section className="overflow-hidden rounded-3xl border border-red-200/80 bg-white p-6 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-white shadow-lg shadow-red-600/25">
                  <Siren className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-bold tracking-wider text-red-700 uppercase">
                    Kontak Darurat Terpadu · Klik Langsung Telepon / WhatsApp
                  </p>
                  <h2 className="font-display text-lg font-extrabold text-ink-950 sm:text-xl">
                    Nomor Layanan Darurat Kota Bandung &amp; Nasional
                  </h2>
                </div>
              </div>
              <span className="rounded-full border border-red-200 bg-red-50 px-3 py-1 font-mono text-[10px] font-bold text-red-800">
                SIAGA 24 JAM
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {emergencyItems.map((c) => {
                const accent =
                  c.category === 'damkar'
                    ? 'border-orange-200 bg-orange-50/70 text-orange-950'
                    : c.category === 'medis'
                      ? 'border-rose-200 bg-rose-50/70 text-rose-950'
                      : c.category === 'polisi'
                        ? 'border-indigo-200 bg-indigo-50/70 text-indigo-950'
                        : c.category === 'listrik'
                          ? 'border-amber-200 bg-amber-50/70 text-amber-950'
                          : 'border-red-200 bg-red-50/60 text-red-950';
                return (
                <div
                  key={c.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition-shadow hover:shadow-md ${accent}`}
                >
                  <div>
                    <div className="flex items-start gap-3">
                      {c.logoUrl ? (
                        <img
                          src={c.logoUrl}
                          alt={`Logo ${c.name}`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 shrink-0 object-contain drop-shadow-xs"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/80 text-red-700">
                          <PhoneCall className="h-5 w-5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-wide uppercase opacity-90">
                            {c.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px] font-extrabold text-ink-950">
                            {c.primaryNumber}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed opacity-90">{c.subtitle}</p>
                      </div>
                    </div>
                    {c.secondaryNumber && (
                      <p className="mt-2 font-mono text-[11px] font-semibold opacity-85">
                        Alternatif: {c.secondaryNumber}
                      </p>
                    )}
                    {c.whatsappDisplay && (
                      <p className="mt-0.5 font-mono text-[11px] font-semibold opacity-85">
                        WhatsApp: {c.whatsappDisplay}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {c.primaryTelHref && (
                      <a
                        href={c.primaryTelHref}
                        className="inline-flex items-center gap-1.5 rounded-full bg-ink-950 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-ink-800"
                      >
                        <PhoneCall className="h-3 w-3 text-mint-300" />
                        Telpon {c.primaryNumber}
                      </a>
                    )}
                    {c.secondaryTelHref && (
                      <a
                        href={c.secondaryTelHref}
                        className="inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-white px-3 py-1.5 text-[11px] font-bold text-ink-950 transition-colors hover:bg-slate-50"
                      >
                        <Phone className="h-3 w-3" />
                        {c.secondaryNumber}
                      </a>
                    )}
                    {c.whatsappHref && (
                      <a
                        href={c.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-emerald-800"
                      >
                        <MessageCircle className="h-3 w-3" />
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="relative overflow-hidden rounded-3xl bg-ink-950 p-6 text-white sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            >
              <div className="absolute -top-24 right-[-10%] h-64 w-64 animate-aurora rounded-full bg-emerald-500/25 blur-[90px]" />
              <div className="bg-grid-mint absolute inset-0 opacity-20" />
            </div>
            <div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl space-y-3">
                <div className="inline-flex items-center gap-2.5 text-[11px] font-semibold text-mint-300">
                  <MessageCircle className="h-4 w-4" />
                  Layanan Pengaduan Langsung
                  <span className="rounded-full border border-mint-400/25 bg-mint-400/10 px-2 py-0.5 font-mono text-[10px] tracking-wide">
                    LIVE CHAT
                  </span>
                </div>
                <h2 className="font-display text-2xl leading-tight font-bold text-balance">
                  Butuh konsultasi atau koordinasi cepat dengan admin?
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">
                  Gunakan layanan pengaduan langsung untuk berkomunikasi secara real-time dengan
                  Admin Mako Kecamatan Mandalajati.
                </p>
              </div>
              <Link
                to="/layanan-pengaduan-langsung"
                className="btn-shine group inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-mint-400 px-5 py-3.5 text-sm font-bold whitespace-nowrap text-ink-950 transition-transform hover:-translate-y-0.5"
              >
                Mulai Percakapan
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </Reveal>

        <div className="grid gap-4 md:grid-cols-2">
          <Reveal delay={0.2}>
            <div className="flex h-full items-start gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100">
                <MapPin className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-bold text-ink-950">
                  Markas Komando (Mako) Satgas Linmas
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {siteConfig.officialAddress}
                </p>
                <p className="mt-2 text-[11px] text-slate-500">
                  Melayani warga Kelurahan Jatihandap, Pasir Impun, Sindangjaya, dan Karangpamulang.
                </p>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.25}>
            <div className="flex h-full items-start gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-100">
                <Clock className="h-5 w-5" />
              </span>
              <div className="space-y-1.5">
                <h3 className="font-display text-sm font-bold text-ink-950">
                  Jam Operasional Piket
                </h3>
                {siteConfig.operationalHours.map((op) => (
                  <div key={op.id} className="text-sm leading-relaxed text-slate-600">
                    <span className="font-semibold text-ink-900">{op.label}:</span> {op.hours}
                    {op.note && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        {op.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
