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
    <div className="relative flex min-h-[calc(100vh-2.5rem)] items-center justify-center overflow-hidden bg-ink-950 px-4 py-12 text-slate-100">
      {/* Ambient aurora + grid */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 left-[-6%] h-[420px] w-[420px] animate-aurora rounded-full bg-emerald-500/20 blur-[120px]" />
        <div className="absolute right-[-8%] bottom-[-10%] h-[380px] w-[380px] animate-aurora-slow rounded-full bg-amber-400/12 blur-[120px]" />
        <div className="bg-grid-mint absolute inset-0 opacity-25" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-white/10 bg-ink-900/80 shadow-[0_50px_120px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-6 py-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3.5">
            <LinmasEmblem className="h-11 w-11 shrink-0" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-mint-400 uppercase">
                LAPOR SiMandja · Mandalajati
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                Satgas Linmas · Kota Bandung
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full border px-3 py-1 font-mono text-[10px] font-bold tracking-wider uppercase ${
              serverDown || maintenance.enabled
                ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                : 'border-mint-400/30 bg-mint-400/10 text-mint-300'
            }`}
          >
            {serverDown ? 'Server Gangguan' : maintenance.enabled ? 'Maintenance' : 'Pratinjau'}
          </span>
        </div>

        <div className="space-y-6 p-6 sm:p-9">
          <div className="flex items-start gap-4">
            <span className="relative flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
              <Wrench className="h-6 w-6" />
              <span className="absolute inset-0 animate-pulse-ring rounded-2xl border border-amber-400/30" />
            </span>
            <div className="space-y-2">
              <p className="eyebrow text-amber-300">
                {serverDown ? 'Koneksi Server Terputus' : 'Pemeliharaan Sistem'}
              </p>
              <h1 className="font-display text-2xl leading-snug font-extrabold tracking-tight text-balance text-white sm:text-3xl">
                {serverDown
                  ? 'Server Sedang Dalam Pemeliharaan / Tidak Dapat Dijangkau'
                  : maintenance.title}
              </h1>
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-300 sm:text-[15px]">
                {serverDown
                  ? 'Koneksi ke server LAPOR SiMandja terputus sementara. Halaman ini akan mencoba menghubungkan ulang secara otomatis setiap 15 detik.'
                  : maintenance.message}
              </p>
            </div>
          </div>

          {maintenance.estimatedEnd && (
            <div className="flex items-center gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mint-400/10 text-mint-300">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Estimasi kembali normal
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-white">
                  {maintenance.estimatedEnd}
                </p>
              </div>
            </div>
          )}

          {/* Emergency contact */}
          <div className="space-y-3 rounded-2xl border border-mint-400/20 bg-mint-400/[0.06] p-5">
            <p className="flex items-center gap-2 text-[11px] font-bold tracking-wider text-mint-300 uppercase">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Kanal darurat Mako tetap siaga
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              Untuk kejadian mendesak (ketenteraman umum, kebakaran, bencana, atau keamanan warga),
              hubungi posko piket secara langsung:
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <a
                href="https://wa.me/62811131025"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-ink-950/70 p-3 transition-colors hover:border-mint-400/30 hover:bg-ink-950"
              >
                <Phone className="h-4 w-4 shrink-0 text-mint-400" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-500">WhatsApp / Telepon Posko</p>
                  <p className="font-mono text-xs font-bold text-white">0811 131 025</p>
                </div>
              </a>
              <a
                href="mailto:laporsimandja@gmail.com"
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-ink-950/70 p-3 transition-colors hover:border-mint-400/30 hover:bg-ink-950"
              >
                <Mail className="h-4 w-4 shrink-0 text-mint-400" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-500">Email Resmi</p>
                  <p className="truncate font-mono text-xs font-bold text-white">
                    laporsimandja@gmail.com
                  </p>
                </div>
              </a>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {EMERGENCY_CONTACTS.map((c) => (
                <a
                  key={c.id}
                  href={c.primaryTelHref || c.whatsappHref}
                  target={!c.primaryTelHref && c.whatsappHref ? '_blank' : undefined}
                  rel={!c.primaryTelHref && c.whatsappHref ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-ink-950/80 px-2.5 py-1 text-[10px] font-semibold text-slate-200 hover:border-mint-400/40 hover:text-white"
                >
                  <Phone className="h-2.5 w-2.5 text-mint-400" />
                  {c.name}: <span className="font-mono font-bold text-mint-300">{c.primaryNumber}</span>
                </a>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={checking}
                className="btn-shine inline-flex cursor-pointer items-center gap-2 rounded-full bg-mint-400 px-4 py-2.5 text-xs font-bold text-ink-950 transition-all hover:-translate-y-0.5 hover:bg-mint-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                {checking ? 'Memeriksa...' : 'Muat Ulang Status'}
              </button>

              {isSuperAdmin && (
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Kembali ke Dashboard
                </Link>
              )}
            </div>

            {maintenance.updatedAt && (
              <p className="font-mono text-[10px] text-slate-500">
                Diperbarui: {formatDateIndo(maintenance.updatedAt, true)}
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
