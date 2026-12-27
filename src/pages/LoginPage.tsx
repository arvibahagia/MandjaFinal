import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getDashboardRouteForRole } from '../lib/api';
import { PublicUser } from '../types';
import { AuthShell } from '../components/ui/AuthShell';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import { CloudflareTurnstileWidget } from '../components/CloudflareTurnstileWidget';

interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  theme?: 'auto' | 'light' | 'dark';
}

const REMEMBER_ME_KEY = 'simandja_remember_me';
const REMEMBERED_LOGIN_KEY = 'simandja_remembered_login';

function getSafeRedirectPath(rawPath: unknown, role: PublicUser['role']): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null;
  }
  if (/[\r\n\0]/.test(trimmed)) return null;
  const pathnameOnly = trimmed.split(/[?#]/)[0].toLowerCase();
  if (
    pathnameOnly === '/masuk' ||
    pathnameOnly === '/daftar' ||
    pathnameOnly === '/maintenance'
  ) {
    return null;
  }
  if (pathnameOnly.startsWith('/admin-kelurahan')) {
    return role === 'admin_kelurahan' || role === 'super_admin' ? trimmed : null;
  }
  if (pathnameOnly === '/admin' || pathnameOnly.startsWith('/admin/')) {
    return role === 'super_admin' ? trimmed : null;
  }
  if (pathnameOnly === '/anggota' || pathnameOnly.startsWith('/anggota/') || pathnameOnly === '/absensi') {
    return role === 'anggota' || role === 'admin_kelurahan' || role === 'super_admin'
      ? trimmed
      : null;
  }
  return trimmed;
}

export function LoginPage() {
  const { user, maintenance, setSession, showAuthToast } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locState =
    (location.state as {
      from?: string;
      registerSuccess?: string;
      prefillIdentifier?: string;
    } | null) || null;
  const redirectFrom = locState?.from;

  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return localStorage.getItem(REMEMBER_ME_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [identifier, setIdentifier] = useState(() => {
    if (locState?.prefillIdentifier) return locState.prefillIdentifier;
    try {
      return localStorage.getItem(REMEMBER_ME_KEY) !== '0'
        ? localStorage.getItem(REMEMBERED_LOGIN_KEY) || ''
        : '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notRegisteredError, setNotRegisteredError] = useState(false);

  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [registerNotice] = useState(() => locState?.registerSuccess || '');
  const [submitting, setSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  // Cloudflare Turnstile verification (login)
  const [turnstileCfg, setTurnstileCfg] = useState<TurnstileConfig>({
    enabled: false,
    siteKey: '',
    theme: 'auto',
  });
  const [turnstileCfgLoading, setTurnstileCfgLoading] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileError, setTurnstileError] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<TurnstileConfig>('/api/auth/turnstile-config', {
          cache: 'no-store',
        });
        if (!active) return;
        setTurnstileCfg({
          enabled: Boolean(res.enabled && res.siteKey),
          siteKey: res.siteKey || '',
          theme: res.theme || 'auto',
        });
      } catch {
        if (active) setTurnstileCfg({ enabled: false, siteKey: '', theme: 'auto' });
      } finally {
        if (active) setTurnstileCfgLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const routeAfterLogin = (loggedUser: PublicUser) => {
    const safeTarget = getSafeRedirectPath(redirectFrom, loggedUser.role);
    navigate(safeTarget || getDashboardRouteForRole(loggedUser.role), { replace: true });
  };

  useEffect(() => {
    if (user && (!maintenance.enabled || user.role === 'super_admin')) {
      routeAfterLogin(user);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, maintenance.enabled]);

  const applyRememberPreference = (idVal: string) => {
    try {
      localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? '1' : '0');
      if (rememberMe && idVal.trim()) {
        localStorage.setItem(REMEMBERED_LOGIN_KEY, idVal.trim());
      } else {
        localStorage.removeItem(REMEMBERED_LOGIN_KEY);
      }
    } catch {
      // ignore storage failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setTurnstileError('');
    setNotRegisteredError(false);
    setInfoNotice('');

    const cleanIdentifier = identifier.trim();
    if (!cleanIdentifier || !password) {
      setError('Username/Email dan Kata Sandi wajib diisi.');
      return;
    }
    if (turnstileCfg.enabled && !turnstileToken) {
      setTurnstileError('Harap selesaikan verifikasi keamanan Cloudflare terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password,
          rememberMe,
          ...(turnstileCfg.enabled ? { turnstileToken } : {}),
        }),
      });
      applyRememberPreference(cleanIdentifier);
      showAuthToast({
        type: 'success',
        title: 'Login Berhasil',
        message: `Login berhasil! Selamat datang, ${res.user.namaLengkap}.`,
      });
      setSession(res.token, res.user, rememberMe);
    } catch (err) {
      const eObj = err as Error & {
        status?: number;
        data?: {
          notRegistered?: boolean;
          maintenance?: boolean;
          turnstileError?: boolean;
        };
      };
      if (eObj.data?.turnstileError) {
        const tsMsg = eObj.message || 'Verifikasi keamanan Cloudflare gagal. Silakan coba lagi.';
        setTurnstileError(tsMsg);
        setTurnstileResetSignal((s) => s + 1);
      } else if (eObj.status === 503 || eObj.data?.maintenance) {
        const maintMsg =
          eObj.message ||
          'Portal sedang dalam pemeliharaan (Mode Maintenance). Saat ini hanya Super Admin yang dapat masuk.';
        setError(maintMsg);
        showAuthToast({
          type: 'error',
          title: 'Mode Maintenance Aktif',
          message: maintMsg,
        });
      } else if (eObj.status === 404 || eObj.data?.notRegistered) {
        const unregMsg =
          eObj.message || 'Email atau username belum terdaftar, silakan daftar terlebih dahulu.';
        setNotRegisteredError(true);
        setError(unregMsg);
        showAuthToast({
          type: 'error',
          title: 'Akun Belum Terdaftar',
          message: unregMsg,
        });
      } else if (eObj.status === 403) {
        const d = (eObj as { data?: { requiresEmailVerification?: boolean; email?: string } }).data;
        if (d?.requiresEmailVerification && d.email) {
          const msg =
            eObj.message || 'Email Anda belum diverifikasi. Silakan masukkan kode OTP 6 digit.';
          setError(msg);
          showAuthToast({
            type: 'error',
            title: 'Verifikasi Email Diperlukan',
            message: msg,
          });
          navigate(`/daftar?verify=${encodeURIComponent(d.email)}`);
          return;
        }
        const blockedMsg =
          eObj.message ||
          'Akun Anda tidak aktif atau ditangguhkan. Hubungi Super Admin Kecamatan Mandalajati.';
        setError(blockedMsg);
        showAuthToast({
          type: 'error',
          title: 'Akses Akun Dibatasi',
          message: blockedMsg,
        });
      } else if (eObj.status === 400 || eObj.status === 401 || eObj.status === 429) {
        const wrongCredMsg = eObj.message || 'Coba lagi, sandi atau username salah';
        setError(wrongCredMsg);
        if (turnstileCfg.enabled) {
          setTurnstileResetSignal((s) => s + 1);
        }
        showAuthToast({
          type: 'error',
          title: eObj.status === 429 ? 'Akses Dikunci Sementara' : 'Login Gagal',
          message: wrongCredMsg,
        });
      } else {
        setInfoNotice(eObj.message || 'Tidak dapat memproses permintaan masuk saat ini.');
        if (turnstileCfg.enabled) {
          setTurnstileResetSignal((s) => s + 1);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      kicker="Masuk Akun Warga"
      title={
        <>
          Selamat datang kembali di{' '}
          <span className="text-gradient-ink">LAPOR SiMandja.</span>
        </>
      }
      subtitle={
        turnstileCfg.enabled
          ? 'Masuk ke akun Anda dengan verifikasi keamanan Cloudflare.'
          : 'Masuk langsung ke akun Anda dengan aman.'
      }
      sideTitle={
        <>
          Satu akun warga untuk{' '}
          <span className="text-gradient-mint">lingkungan yang lebih aman.</span>
        </>
      }
      sideDescription="Laporkan kejadian di sekitar Anda dengan mudah, unggah foto bukti serta lokasi, dan pantau penanganannya secara terbuka."
      features={[
        'Buat laporan kejadian lengkap beserta titik patokan lokasi',
        'Pelacakan status laporan & resi digital QR Code',
        'Identitas pelapor dilindungi sesuai UU PDP',
      ]}
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words font-medium">{error}</p>
              {notRegisteredError && (
                <Link
                  to="/daftar"
                  className="inline-block text-xs font-bold text-emerald-800 underline hover:text-emerald-950"
                >
                  Daftar akun baru sekarang →
                </Link>
              )}
            </div>
          </div>
        )}

        {infoNotice && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-semibold text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span className="break-words">{infoNotice}</span>
          </div>
        )}

        {registerNotice && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span className="break-words">{registerNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-id" className="field-label">
              Username atau Email
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-id"
                type="text"
                required
                maxLength={254}
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Masukkan username atau email terdaftar"
                className="auth-input pl-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-pass" className="field-label">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="login-pass"
                type={showPassword ? 'text' : 'password'}
                required
                maxLength={128}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className="auth-input pr-11 pl-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <label
              htmlFor="login-remember"
              className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 select-none"
            >
              <input
                id="login-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-slate-300 text-emerald-700 accent-emerald-700"
              />
              <span>Ingat saya</span>
            </label>
            <span className="text-[11px] text-slate-500">
              {rememberMe ? 'Sesi aktif hingga 7 hari' : 'Hanya selama tab terbuka'}
            </span>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-[11px] text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p className="leading-relaxed">
              Akun dilindungi penguncian otomatis setelah 5× salah sandi dan sesi terenkripsi{' '}
              <strong>HttpOnly</strong>. Centang <strong>Ingat saya</strong> untuk menjaga sesi
              aktif hingga 7 hari.
            </p>
          </div>

          {(turnstileCfgLoading || (turnstileCfg.enabled && turnstileCfg.siteKey)) && (
            <div
              className={`space-y-2 rounded-xl border p-2.5 transition-colors sm:p-3 ${
                turnstileError
                  ? 'border-red-300 bg-red-50/60'
                  : 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-xs">
                  <Shield className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] leading-snug font-extrabold text-ink-950 sm:text-xs">
                    Verifikasi Keamanan Cloudflare
                  </p>
                  <p className="text-[10px] leading-snug text-slate-600 sm:text-[11px]">
                    Pastikan Anda bukan robot sebelum masuk ke akun
                  </p>
                </div>
              </div>

              {turnstileCfgLoading ? (
                <div className="flex min-h-[58px] w-full items-center justify-center rounded-lg border border-emerald-200/70 bg-white px-3 py-2.5 text-xs font-medium text-slate-500">
                  Memeriksa konfigurasi verifikasi keamanan...
                </div>
              ) : (
                <CloudflareTurnstileWidget
                  siteKey={turnstileCfg.siteKey}
                  theme={turnstileCfg.theme || 'auto'}
                  resetSignal={turnstileResetSignal}
                  onToken={(tok) => {
                    setTurnstileToken(tok);
                    if (tok) setTurnstileError('');
                  }}
                  onExpire={() => {
                    setTurnstileToken('');
                    setTurnstileError('Verifikasi Cloudflare kedaluwarsa. Silakan ulangi.');
                  }}
                  onError={(msg) => {
                    setTurnstileToken('');
                    setTurnstileError(msg);
                  }}
                />
              )}

              {turnstileError && (
                <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-words">{turnstileError}</span>
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (turnstileCfg.enabled && !turnstileToken)}
            className="btn-shine group flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-18px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Memeriksa Akun...' : 'Masuk ke Akun'}
            <ArrowRight className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-1" />
          </button>
        </form>

        <p className="pt-1 text-center text-sm text-slate-600">
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="font-semibold text-amber-700 hover:underline cursor-pointer"
          >
            Lupa kata sandi?
          </button>
          <span className="mx-2 text-slate-300">·</span>
          Belum punya akun?{' '}
          <Link to="/daftar" className="font-bold text-emerald-800 hover:underline">
            Daftar sekarang
          </Link>
        </p>
      </div>
      <ForgotPasswordModal
        open={forgotOpen}
        initialEmail={identifier.includes('@') ? identifier : ''}
        onClose={() => setForgotOpen(false)}
      />
    </AuthShell>
  );
}
