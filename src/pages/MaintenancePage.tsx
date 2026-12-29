import { ArrowLeft, Clock, Mail, Phone, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { LinmasEmblem } from '../components/LinmasLogo';
import { useAuth } from '../context/AuthContext';
import { formatDateIndo } from '../lib/api';
import { EMERGENCY_CONTACTS } from '../lib/emergencyContacts';

export function MaintenancePage() {
  const { user, maintenance, serverDown, refreshMaintenance } = useAuth();
  const [checking, setChecking] = useState(false);
  const isSuperAdmin = user?.role === 'super_admin';

  const handleRecheck = async () => {
    setChecking(true);
    await refreshMaintenance();
    window.setTimeout(() => setChecking(false), 350);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ink-950 px-3.5 py-6 text-slate-100 sm:px-6 sm:py-10 lg:px-10 lg:py-12">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-ink-900/95 shadow-[0_40px_100px_-48px_rgba(0,0,0,0.95)] sm:max-w-2xl sm:rounded-3xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl"
      >
        {/* Top bar — compact on mobile, spacious on tablet/desktop */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-7 sm:py-5 lg:px-9">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
            <LinmasEmblem className="h-9 w-9 shrink-0 sm:h-11 sm:w-11 lg:h-12 lg:w-12" />
            <div className="min-w-0">
              <p className="truncate font-mono text-[10px] font-bold tracking-[0.16em] text-mint-400 uppercase sm:text-[11px]">
                LAPOR SiMandja · Mandalajati
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400 sm:text-xs">
                Satgas Linmas · Pemerintah Kota Bandung
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-[9.5px] font-bold tracking-wider uppercase sm:px-3.5 sm:py-1.5 sm:text-[10.5px] ${
              serverDown || maintenance.enabled
                ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                : 'border-mint-400/30 bg-mint-400/10 text-mint-300'
            }`}
          >
            {serverDown ? 'Server Gangguan' : maintenance.enabled ? 'Maintenance' : 'Pratinjau'}
          </span>
        </div>

        {/* Adaptive body: 1 col mobile, comfortable padded 1 col tablet, 2-column split desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Primary message column */}
          <div className="flex flex-col justify-between gap-5 p-5 sm:gap-6 sm:p-7 lg:col-span-7 lg:p-10">
            <div className="space-y-4 sm:space-y-5">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:gap-4">
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 text-amber-300 sm:h-13 sm:w-13 sm:rounded-2xl lg:h-14 lg:w-14">
                  <Wrench className="h-5 w-5 sm:h-6 sm:w-6 lg:h-7 lg:w-7" />
                </span>
                <div className="min-w-0 space-y-2">
                  <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-amber-300 uppercase sm:text-[11px]">
                    {serverDown ? 'Koneksi Server Terputus' : 'Pemeliharaan Sistem'}
                  </p>
                  <h1 className="font-display text-xl leading-snug font-extrabold tracking-tight text-balance text-white sm:text-2xl md:text-3xl lg:text-[2.15rem] lg:leading-[1.15]">
                    {serverDown
                      ? 'Server Sedang Dalam Pemeliharaan / Tidak Dapat Dijangkau'
                      : maintenance.title}
                  </h1>
                  <p className="text-[13px] leading-relaxed whitespace-pre-line text-slate-300 sm:text-sm lg:text-[15px]">
                    {serverDown
                      ? 'Koneksi ke server LAPOR SiMandja terputus sementara. Halaman ini akan mencoba terhubung kembali setiap 15 detik.'
                      : maintenance.message}
                  </p>
                </div>
              </div>

              {maintenance.estimatedEnd && (
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5 sm:gap-3.5 sm:rounded-2xl sm:p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint-400/10 text-mint-300 lg:h-10 lg:w-10">
                    <Clock className="h-4 w-4 lg:h-5 lg:w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase sm:text-[11px]">
                      Estimasi kembali normal
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs font-bold text-white sm:text-sm lg:text-base">
                      {maintenance.estimatedEnd}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between sm:pt-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
                <button
                  type="button"
                  onClick={handleRecheck}
                  disabled={checking}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-mint-400 px-4 py-2.5 text-xs font-bold text-ink-950 transition-all hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-5 sm:text-[13px]"
                >
                  <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
                  {checking ? 'Memeriksa...' : 'Muat Ulang Status'}
                </button>

                {isSuperAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.1] hover:text-white sm:w-auto sm:px-5 sm:text-[13px]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Kembali ke Dashboard
                  </Link>
                )}
              </div>

              {maintenance.updatedAt && (
                <p className="text-center font-mono text-[10px] text-slate-400 sm:text-right sm:text-[10.5px]">
                  Diperbarui: {formatDateIndo(maintenance.updatedAt, true)}
                </p>
              )}
            </div>
          </div>

          {/* Emergency contact column — stacked on mobile/tablet, side panel on desktop */}
          <aside className="border-t border-white/[0.08] bg-mint-400/[0.04] p-5 sm:p-7 lg:col-span-5 lg:border-t-0 lg:border-l lg:p-8">
            <div className="space-y-3.5 sm:space-y-4">
              <div className="space-y-1.5">
                <p className="flex items-center gap-2 text-[10.5px] font-bold tracking-wider text-mint-300 uppercase sm:text-[11px]">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Kanal darurat Mako tetap siaga
                </p>
                <p className="text-xs leading-relaxed text-slate-300">
                  Untuk kejadian mendesak (ketenteraman umum, kebakaran, bencana, atau keamanan
                  warga), hubungi posko piket secara langsung:
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                <a
                  href="https://wa.me/62811131025"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[48px] items-center gap-3 rounded-xl border border-white/10 bg-ink-950/75 px-3.5 py-2.5 transition-colors hover:border-mint-400/35 hover:bg-ink-950"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint-400/10 text-mint-300">
                    <Phone className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400">WhatsApp / Telepon Posko</p>
                    <p className="font-mono text-xs font-bold text-white sm:text-[13px]">
                      0811 131 025
                    </p>
                  </div>
                </a>
                <a
                  href="mailto:laporsimandja@gmail.com"
                  className="flex min-h-[48px] items-center gap-3 rounded-xl border border-white/10 bg-ink-950/75 px-3.5 py-2.5 transition-colors hover:border-mint-400/35 hover:bg-ink-950"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mint-400/10 text-mint-300">
                    <Mail className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400">Email Resmi</p>
                    <p className="truncate font-mono text-xs font-bold text-white sm:text-[13px]">
                      laporsimandja@gmail.com
                    </p>
                  </div>
                </a>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Nomor Darurat Kota Bandung
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2">
                  {EMERGENCY_CONTACTS.map((c) => (
                    <a
                      key={c.id}
                      href={c.primaryTelHref || c.whatsappHref}
                      target={!c.primaryTelHref && c.whatsappHref ? '_blank' : undefined}
                      rel={!c.primaryTelHref && c.whatsappHref ? 'noopener noreferrer' : undefined}
                      className="flex min-h-[38px] flex-col justify-center rounded-xl border border-white/10 bg-ink-950/80 px-2.5 py-1.5 transition-colors hover:border-mint-400/40 hover:text-white"
                    >
                      <span className="truncate text-[10px] font-medium text-slate-300">
                        {c.name}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-mint-300">
                        {c.primaryNumber}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </motion.div>
    </div>
  );
}
