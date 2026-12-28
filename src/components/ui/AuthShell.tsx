import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Radio, ShieldCheck, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { HorizontalLogo } from '../LinmasLogo';
import { EASE_OUT } from './motion';

export function AuthShell({
  kicker,
  title,
  subtitle,
  children,
  sideTitle,
  sideDescription,
  features,
}: {
  kicker: string;
  title: React.ReactNode;
  subtitle: string;
  children: React.ReactNode;
  sideTitle: React.ReactNode;
  sideDescription: string;
  features: string[];
}) {
  return (
    <div className="page-canvas">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="theme-glow-primary absolute top-10 left-[-6%] h-72 w-72 animate-aurora rounded-full blur-[100px]" />
        <div className="theme-glow-secondary absolute right-[-4%] bottom-0 h-72 w-72 animate-aurora-slow rounded-full blur-[100px]" />
      </div>

      <div className="relative container-shell py-8 sm:py-12 lg:py-14">
        <div className="mx-auto grid w-full min-w-0 max-w-md grid-cols-1 overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_40px_100px_-50px_rgba(4,35,27,0.42)] lg:max-w-[780px] lg:grid-cols-[0.88fr_1.12fr]">
          {/* Brand panel */}
          <aside className="theme-hero-panel relative hidden min-w-0 flex-col justify-between overflow-hidden p-7 text-white lg:flex">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="theme-glow-primary absolute -top-24 -left-16 h-72 w-72 animate-aurora rounded-full blur-[90px]" />
              <div className="theme-glow-secondary absolute right-[-20%] bottom-[-10%] h-80 w-80 animate-aurora-slow rounded-full blur-[100px]" />
              <div className="bg-grid-mint absolute inset-0 opacity-35" />
              <div className="theme-motif-overlay absolute inset-0" />
            </div>

            <div className="relative">
              <Link
                to="/"
                className="inline-flex rounded-xl transition-transform duration-300 hover:scale-[1.02]"
                aria-label="Kembali ke beranda LAPOR SiMandja"
              >
                <HorizontalLogo light />
              </Link>

              <div className="mt-10 space-y-4">
                <p className="eyebrow text-mint-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Akses Resmi Terproteksi
                </p>
                <h2 className="font-display text-2xl leading-[1.18] font-extrabold tracking-tight text-balance xl:text-[1.75rem]">
                  {sideTitle}
                </h2>
                <p className="text-sm leading-relaxed text-slate-400">{sideDescription}</p>
              </div>

              <ul className="mt-8 space-y-3">
                {features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-[13px] text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-400" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-10 space-y-3">
              <div className="glass-dark rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-semibold text-white">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
                    </span>
                    Piket Siaga Mako
                  </span>
                  <span className="font-mono text-[10px] font-bold tracking-wider text-mint-300">
                    24 / 7
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Radio className="h-3.5 w-3.5 text-mint-400" />
                  <p className="text-[11px] text-slate-400">
                    Laporan Anda langsung diteruskan ke personel piket.
                  </p>
                </div>
              </div>
              <p className="flex items-center gap-2 px-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                Satgas Linmas Kecamatan Mandalajati
              </p>
            </div>
          </aside>

          {/* Form panel */}
          <div className="relative w-full min-w-0 max-w-full p-6 sm:p-8 lg:p-7">
            <div className="mb-7 flex min-w-0 items-center justify-between gap-3 lg:hidden">
              <Link to="/" className="inline-flex min-w-0 max-w-[calc(100%-44px)] overflow-hidden">
                <HorizontalLogo />
              </Link>
              <Link
                to="/"
                aria-label="Kembali ke beranda"
                className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>

            <div className="hidden lg:block">
              <Link
                to="/"
                className="group mb-8 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-ink-950"
              >
                <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                Kembali ke beranda
              </Link>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            >
              <p className="eyebrow text-emerald-700">
                <span aria-hidden="true" className="h-px w-5 bg-emerald-500/70" />
                {kicker}
              </p>
              <h1 className="font-display mt-2.5 text-2xl leading-tight font-extrabold tracking-tight text-ink-950 sm:text-[1.75rem]">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">{subtitle}</p>
            </motion.div>

            <div className="mt-7 space-y-5">{children}</div>
          </div>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-500">
          Dengan melanjutkan, Anda menyetujui perlindungan data pribadi sesuai UU PDP dan ketentuan
          layanan LAPOR SiMandja.
        </p>
      </div>
    </div>
  );
}
