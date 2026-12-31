import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getDashboardRouteForRole } from '../lib/api';
import { getClientDeviceLabel, getOrCreateClientDeviceId } from '../lib/deviceId';
import { PublicUser } from '../types';
import { AuthShell } from '../components/ui/AuthShell';
import ForgotPasswordModal from '../components/ForgotPasswordModal';
import { CloudflareTurnstileWidget } from '../components/CloudflareTurnstileWidget';
import { GoogleSignInButton } from '../components/GoogleSignInButton';

interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  theme?: 'auto' | 'light' | 'dark';
}

const REMEMBER_ME_KEY = 'simandja_remember_me';
const REMEMBERED_LOGIN_KEY = 'simandja_remembered_login';

export function LoginPage() {
  const { user, maintenance, setSession, showAuthToast, subscribeWsEvent } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locState =
    (location.state as {
      from?: string;
      registerSuccess?: string;
      prefillIdentifier?: string;
    } | null) || null;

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
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(true);
  const [forgotOpen, setForgotOpen] = useState(false);
  const submitInFlightRef = useRef(false);
  const googleInFlightRef = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ enabled?: boolean; explicitlyDisabled?: boolean }>(
          '/api/auth/google/config',
          { cache: 'no-store' }
        );
        if (active) setGoogleOAuthEnabled(!res?.explicitlyDisabled);
      } catch {
        // Keep button visible on transient error; /start handles not_configured cleanly
        if (active) setGoogleOAuthEnabled(true);
      }
    })();
    const unsub = subscribeWsEvent((evt) => {
      if (evt.type === 'google_oauth:updated') {
        const p = evt.payload as { explicitlyDisabled?: boolean } | undefined;
        if (active) setGoogleOAuthEnabled(!p?.explicitlyDisabled);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [subscribeWsEvent]);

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

  // Handle Google OAuth callback notices & clean query string
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const gErr = params.get('googleError');
      if (!gErr) return;
      const gEmail = params.get('googleEmail') || '';
      const gStatus = params.get('status') || '';

      if (gEmail && !identifier) {
        setIdentifier(gEmail);
      }
      if (gErr === 'not_registered') {
        setNotRegisteredError(true);
        const msg = gEmail
          ? `Akun Google (${gEmail}) belum terdaftar. Silakan daftar terlebih dahulu.`
          : 'Akun Google Anda belum terdaftar. Silakan daftar terlebih dahulu.';
        setError(msg);
        showAuthToast({ type: 'error', title: 'Akun Belum Terdaftar', message: msg });
      } else if (gErr === 'account_inactive') {
        const msg = `Akun Anda saat ini berstatus "${gStatus || 'Nonaktif'}". Hubungi Super Admin Kecamatan Mandalajati.`;
        setError(msg);
        showAuthToast({ type: 'error', title: 'Akses Akun Dibatasi', message: msg });
      } else if (gErr === 'maintenance') {
        const msg =
          'Portal sedang dalam pemeliharaan (Mode Maintenance). Saat ini hanya Super Admin yang dapat masuk.';
        setError(msg);
        showAuthToast({ type: 'error', title: 'Mode Maintenance Aktif', message: msg });
      } else if (gErr === 'not_configured') {
        setInfoNotice(
          'Masuk dengan Google belum dikonfigurasi di server. Silakan masuk menggunakan username/email dan kata sandi.'
        );
      } else if (gErr === 'cancelled') {
        setInfoNotice('Proses masuk dengan Google dibatalkan.');
      } else if (gErr === 'duplicate_attempt') {
        setInfoNotice('Permintaan masuk sebelumnya sudah diproses. Silakan coba lagi.');
      } else if (gErr === 'email_unverified') {
        setError('Email pada akun Google Anda belum terverifikasi.');
      } else {
        setError('Gagal masuk menggunakan akun Google. Silakan coba lagi.');
      }

      params.delete('googleError');
      params.delete('googleEmail');
      params.delete('status');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      );
    } catch {
      // ignore URL parsing error
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
    navigate(getDashboardRouteForRole(loggedUser.role), { replace: true });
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

  const handleGoogleSignIn = () => {
    if (submitInFlightRef.current || googleInFlightRef.current || submitting || googleBusy) {
      return;
    }
    googleInFlightRef.current = true;
    setGoogleBusy(true);
    setError('');
    setInfoNotice('');
    setNotRegisteredError(false);
    try {
      localStorage.setItem(REMEMBER_ME_KEY, rememberMe ? '1' : '0');
    } catch {
      // ignore storage failure
    }
    window.location.assign(
      `/api/auth/google/start?mode=login&remember=${rememberMe ? '1' : '0'}`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || googleInFlightRef.current || submitting || googleBusy) {
      return;
    }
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
      setTurnstileError('Harap centang captcha terlebih dahulu');
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password,
          rememberMe,
          deviceId: getOrCreateClientDeviceId(),
          deviceLabel: getClientDeviceLabel(),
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
        const tsMsg = eObj.message || 'Verifikasi keamanan gagal. Silakan coba lagi.';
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
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      kicker="Masuk Akun Warga"
      title={
        <>
          Masuk ke{' '}
          <span className="text-gradient-ink">LAPOR SiMandja.</span>
        </>
      }
      subtitle={
        turnstileCfg.enabled
          ? 'Masuk ke akun Anda dengan verifikasi keamanan.'
          : 'Masuk langsung ke akun Anda dengan aman.'
      }
      sideTitle={
        <>
          Masuk untuk memantau{' '}
          <span className="text-mint-300">laporan Anda.</span>
        </>
      }
      sideDescription="Laporkan kejadian di sekitar Anda, sertakan foto dan lokasi, lalu pantau proses penanganannya."
      features={[
        'Buat laporan kejadian lengkap beserta titik patokan lokasi',
        'Pelacakan status laporan & resi digital QR Code',
        'Identitas pelapor dilindungi sesuai UU PDP',
      ]}
    >
      <div className="space-y-4">
        {maintenance.enabled && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-semibold text-amber-950">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span className="break-words">
              Mode Maintenance sedang aktif. Saat ini hanya akun <strong>Super Admin</strong> yang dapat masuk.
            </span>
          </div>
        )}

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
                placeholder="Username atau email"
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

          {(turnstileCfgLoading || (turnstileCfg.enabled && turnstileCfg.siteKey)) && (
            <div className="space-y-1.5">
              {turnstileCfgLoading ? (
                <div className="flex min-h-[58px] w-full items-center justify-center text-xs font-medium text-slate-500">
                  Memeriksa verifikasi keamanan...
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
                    setTurnstileError('Verifikasi keamanan kedaluwarsa. Silakan ulangi.');
                  }}
                  onError={() => {
                    setTurnstileToken('');
                    setTurnstileError('');
                  }}
                />
              )}

              {turnstileError && (
                <p className="flex items-start justify-center gap-1.5 text-xs font-semibold text-red-700">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-words">{turnstileError}</span>
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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

          <button
            type="submit"
            disabled={submitting || googleBusy}
            className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink-950 px-5 py-3.5 text-sm font-bold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Memeriksa Akun...' : 'Masuk ke Akun'}
            <ArrowRight className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-1" />
          </button>
        </form>

        {googleOAuthEnabled && (
          <>
            <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400">atau</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              disabled={submitting}
              loading={googleBusy}
              label={googleBusy ? 'Mengalihkan ke Google...' : 'Masuk dengan Akun Google'}
            />
          </>
        )}

        <p className="pt-1 text-center text-sm text-slate-600">
          <button
            type="button"
            onClick={() => setForgotOpen(true)}
            className="font-semibold text-amber-700 hover:underline cursor-pointer"
          >
            Lupa kata sandi?
          </button>
          {!maintenance.enabled && (
            <>
              <span className="mx-2 text-slate-300">·</span>
              Belum punya akun?{' '}
              <Link to="/daftar" className="font-bold text-emerald-800 hover:underline">
                Daftar sekarang
              </Link>
            </>
          )}
        </p>
      </div>
      <ForgotPasswordModal
        open={forgotOpen}
        initialEmail={identifier}
        onClose={() => setForgotOpen(false)}
      />
    </AuthShell>
  );
}
