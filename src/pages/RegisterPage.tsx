import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Radio,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getDashboardRouteForRole } from '../lib/api';
import { HorizontalLogo } from '../components/LinmasLogo';
import { CloudflareTurnstileWidget, preloadTurnstileScript } from '../components/CloudflareTurnstileWidget';
import { ModalPortal } from '../components/ModalPortal';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { EASE_OUT } from '../components/ui/motion';
import { PrivasiContent, SyaratContent } from './LegalPage';
import { KELURAHAN_LIST, type Kelurahan, type PublicUser } from '../types';

interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  theme?: 'auto' | 'light' | 'dark';
}

const REGISTER_FEATURES = [
  'Verifikasi keamanan anti-bot saat daftar',
  'Opsi laporan anonim tersedia',
  'Riwayat laporan tersimpan permanen',
];

export function RegisterPage() {
  const { user, setSession, showAuthToast, subscribeWsEvent } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [email, setEmail] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan | ''>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Cloudflare Turnstile verification (registration)
  const [turnstileCfg, setTurnstileCfg] = useState<TurnstileConfig>({
    enabled: false,
    siteKey: '',
    theme: 'auto',
  });
  const [turnstileCfgLoading, setTurnstileCfgLoading] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileError, setTurnstileError] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  const [error, setError] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [googleDuplicateEmail, setGoogleDuplicateEmail] = useState('');
  const [usernameWarning, setUsernameWarning] = useState('');
  const [emailWarning, setEmailWarning] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [termsError, setTermsError] = useState('');
  const [legalPreview, setLegalPreview] = useState<'privasi' | 'syarat' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(true);
  const submitInFlightRef = useRef(false);
  const googleInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);
  const resendInFlightRef = useRef(false);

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

  // Email OTP Verification Step (required for new pelapor accounts)
  const initialVerifyEmail = (() => {
    try {
      return new URLSearchParams(window.location.search).get('verify') || '';
    } catch {
      return '';
    }
  })();
  const [verifyStep, setVerifyStep] = useState(Boolean(initialVerifyEmail));
  const [verifyEmail, setVerifyEmail] = useState(initialVerifyEmail);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [resendBusy, setResendBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Google OAuth post-callback completion step (name, kelurahan, terms)
  const [googleCompleteToken, setGoogleCompleteToken] = useState('');
  const [googlePendingLoading, setGooglePendingLoading] = useState(false);
  const [googlePendingEmail, setGooglePendingEmail] = useState('');
  const [googlePendingAvatar, setGooglePendingAvatar] = useState('');

  // Handle Google OAuth callback results & clean query string
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const gComplete = params.get('googleComplete');
      if (gComplete) {
        setGoogleCompleteToken(gComplete);
        setGooglePendingLoading(true);
        setError('');
        setAgreedTerms(false);
        setTermsError('');
        params.delete('googleComplete');
        const nextSearch = params.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
        );
        (async () => {
          try {
            const info = await apiFetch<{
              email: string;
              namaLengkap?: string;
              kelurahan?: string;
              avatarUrl?: string;
            }>(`/api/auth/google/pending-info?token=${encodeURIComponent(gComplete)}`, {
              cache: 'no-store',
            });
            setGooglePendingEmail(info.email || '');
            setGooglePendingAvatar(info.avatarUrl || '');
            if (info.namaLengkap) setNamaLengkap(info.namaLengkap);
            if (info.kelurahan && KELURAHAN_LIST.includes(info.kelurahan as Kelurahan)) {
              setKelurahan(info.kelurahan as Kelurahan);
            }
          } catch (err) {
            const eObj = err as Error & { status?: number; data?: { alreadyRegistered?: boolean; email?: string } };
            setGoogleCompleteToken('');
            if (eObj.status === 409 || eObj.data?.alreadyRegistered) {
              const dupMsg = eObj.message || 'Kamu sudah punya akun, silakan login.';
              setAlreadyRegistered(true);
              setGoogleDuplicateEmail(eObj.data?.email || '');
              setError(dupMsg);
              showAuthToast({ type: 'error', title: 'Akun Sudah Terdaftar', message: dupMsg });
            } else {
              const msg =
                eObj.message ||
                'Sesi pendaftaran Google tidak valid atau sudah kedaluwarsa. Silakan ulangi daftar dengan Google.';
              setError(msg);
              showAuthToast({ type: 'error', title: 'Sesi Google Kedaluwarsa', message: msg });
            }
          } finally {
            setGooglePendingLoading(false);
          }
        })();
        return;
      }

      const gErr = params.get('googleError');
      if (!gErr) return;
      const gEmail = params.get('googleEmail') || '';

      if (gErr === 'already_registered') {
        const msg = 'Kamu sudah punya akun, silakan login.';
        setAlreadyRegistered(true);
        setGoogleDuplicateEmail(gEmail);
        setEmailWarning(msg);
        if (gEmail && !email) {
          setEmail(gEmail);
        }
        setError(msg);
        showAuthToast({
          type: 'error',
          title: 'Akun Sudah Terdaftar',
          message: msg,
        });
      } else if (gErr === 'not_configured') {
        setError(
          'Pendaftaran dengan Google belum dikonfigurasi di server. Silakan daftar menggunakan formulir di bawah.'
        );
      } else if (gErr === 'cancelled') {
        setError('Proses pendaftaran dengan Google dibatalkan.');
      } else if (gErr === 'duplicate_attempt') {
        setError('Permintaan pendaftaran sebelumnya sudah diproses. Silakan coba lagi.');
      } else if (gErr === 'email_unverified') {
        setError('Email pada akun Google Anda belum terverifikasi.');
      } else {
        setError('Gagal mendaftar menggunakan akun Google. Silakan coba lagi.');
      }

      params.delete('googleError');
      params.delete('googleEmail');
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
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        preloadTurnstileScript();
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

  useEffect(() => {
    if (user) {
      navigate(getDashboardRouteForRole(user.role), { replace: true });
    }
  }, [user, navigate]);

  const usernameValid = /^[a-z0-9_]{4,24}$/.test(username.trim().toLowerCase());
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim().toLowerCase());
  const cleanNamePreview = namaLengkap.trim().replace(/\s+/g, ' ');
  const nameValid =
    cleanNamePreview.length >= 3 &&
    cleanNamePreview.length <= 100 &&
    !/[<>{}]/.test(cleanNamePreview);
  const passwordWithinLimit = new TextEncoder().encode(password).length <= 72;

  useEffect(() => {
    const cleanU = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{4,24}$/.test(cleanU)) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ usernameTaken: boolean }>(
          `/api/auth/check-availability?username=${encodeURIComponent(cleanU)}`
        );
        if (!cancelled) {
          if (res.usernameTaken) {
            setAlreadyRegistered(true);
            setUsernameWarning('Username sudah terdaftar. Gunakan username lain atau silakan login.');
          } else {
            setUsernameWarning('');
          }
        }
      } catch {
        // ignore background availability check failure
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  useEffect(() => {
    const cleanE = email.trim().toLowerCase();
    if (!emailValid) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ emailTaken: boolean }>(
          `/api/auth/check-availability?email=${encodeURIComponent(cleanE)}`
        );
        if (!cancelled) {
          if (res.emailTaken) {
            setAlreadyRegistered(true);
            setEmailWarning('Kamu sudah punya akun, silakan login.');
          } else {
            setEmailWarning('');
          }
        }
      } catch {
        // ignore background availability check failure
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [email, emailValid]);

  const hasDuplicateWarning = Boolean(alreadyRegistered || usernameWarning || emailWarning);

  const passChecks = {
    minLen: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };
  const passwordStrong =
    passChecks.minLen &&
    passChecks.upper &&
    passChecks.lower &&
    passChecks.digit &&
    passwordWithinLimit;
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const strengthScore = Object.values(passChecks).filter(Boolean).length;

  const handleGoogleRegister = () => {
    if (submitInFlightRef.current || googleInFlightRef.current || submitting || googleBusy) {
      return;
    }
    googleInFlightRef.current = true;
    setGoogleBusy(true);
    setError('');
    const params = new URLSearchParams({ mode: 'register', remember: '1' });
    if (kelurahan && KELURAHAN_LIST.includes(kelurahan)) {
      params.set('kelurahan', kelurahan);
    }
    window.location.assign(`/api/auth/google/start?${params.toString()}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current || googleInFlightRef.current || submitting || googleBusy) {
      return;
    }
    setError('');
    setTurnstileError('');
    setTermsError('');
    setAlreadyRegistered(false);
    setUsernameWarning('');
    setEmailWarning('');

    if (!usernameValid) {
      setError('Username harus 4–24 karakter (hanya huruf kecil a-z, angka 0-9, atau _).');
      return;
    }
    if (!nameValid) {
      setError(
        'Nama Lengkap sesuai KTP wajib diisi 3–100 karakter dan tidak boleh mengandung karakter khusus HTML (< > { }).'
      );
      return;
    }
    if (!emailValid || email.trim().length > 254) {
      setError('Pastikan email yang Anda masukkan benar');
      return;
    }
    if (!kelurahan || !KELURAHAN_LIST.includes(kelurahan)) {
      setError('Kelurahan wajib dipilih untuk memetakan wilayah laporan Anda.');
      return;
    }
    if (!passwordWithinLimit) {
      setError('Kata sandi maksimal 72 karakter agar seluruh sandi terenkripsi penuh.');
      return;
    }
    if (!passwordStrong) {
      setError(
        'Kata sandi belum memenuhi syarat keamanan (min. 8 karakter, huruf besar, huruf kecil, dan angka).'
      );
      return;
    }
    if (!passwordsMatch) {
      setError('Kata Sandi dan Ulangi Kata Sandi harus sama.');
      return;
    }
    if (!agreedTerms) {
      setTermsError(
        'Harap centang persetujuan Kebijakan Privasi dan Syarat & Ketentuan terlebih dahulu.'
      );
      return;
    }
    if (turnstileCfg.enabled && !turnstileToken) {
      setTurnstileError('Harap centang captcha terlebih dahulu');
      return;
    }

    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      const cleanUsername = username.trim().toLowerCase();
      const cleanEmail = email.trim().toLowerCase();
      const res = await apiFetch<{
        message: string;
        email: string;
        username?: string;
        verified?: boolean;
        requiresEmailVerification?: boolean;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: cleanUsername,
          namaLengkap: cleanNamePreview,
          email: cleanEmail,
          kelurahan,
          password,
          confirmPassword,
          ...(turnstileCfg.enabled ? { turnstileToken } : {}),
        }),
      });

      if (res.requiresEmailVerification) {
        setVerifyEmail(res.email || cleanEmail);
        setVerifyCode('');
        setVerifyMsg(res.message);
        setError('');
        setVerifyStep(true);
        setResendCooldown(60);
        showAuthToast({
          type: 'success',
          title: 'Verifikasi Email Diperlukan',
          message: res.message,
        });
        return;
      }

      const successText =
        res.message ||
        'Selamat akun Anda berhasil didaftarkan! Silakan masuk menggunakan username atau email Anda.';
      showAuthToast({
        type: 'success',
        title: 'Pendaftaran Akun Berhasil',
        message: successText,
      });
      navigate('/masuk', {
        replace: true,
        state: {
          registerSuccess: successText,
          prefillIdentifier: res.username || cleanUsername || cleanEmail,
        },
      });
    } catch (err) {
      const errObj = err as Error & {
        status?: number;
        data?: {
          alreadyRegistered?: boolean;
          usernameTaken?: boolean;
          emailTaken?: boolean;
          turnstileError?: boolean;
        };
      };
      if (errObj.status === 409 || errObj.data?.alreadyRegistered) {
        setAlreadyRegistered(true);
        const uTaken = Boolean(errObj.data?.usernameTaken);
        const eTaken = Boolean(errObj.data?.emailTaken);
        if (uTaken) {
          setUsernameWarning('Username sudah terdaftar. Gunakan username lain atau silakan login.');
        }
        if (eTaken) {
          setEmailWarning('Kamu sudah punya akun, silakan login.');
        }
        const dupMsg = errObj.message || 'Kamu sudah punya akun, silakan login.';
        setError(dupMsg);
        showAuthToast({
          type: 'error',
          title: 'Akun Sudah Terdaftar',
          message: dupMsg,
        });
      } else if (errObj.data?.turnstileError) {
        const msg = errObj.message || 'Verifikasi keamanan gagal. Silakan coba lagi.';
        setTurnstileError(msg);
        setTurnstileResetSignal((s) => s + 1);
      } else {
        const fallbackErr = errObj.message || 'Gagal memproses pendaftaran. Silakan coba lagi.';
        setError(fallbackErr);
        if (turnstileCfg.enabled) {
          setTurnstileResetSignal((s) => s + 1);
        }
        showAuthToast({
          type: 'error',
          title: errObj.status === 429 ? 'Batas Pendaftaran Tercapai' : 'Pendaftaran Gagal',
          message: fallbackErr,
        });
      }
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="page-canvas">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      </div>

      <div className="relative container-shell py-6 sm:py-8 lg:py-12">
        <div className="mx-auto grid w-full max-w-[440px] overflow-hidden rounded-[20px] border border-slate-200/80 bg-white shadow-[0_40px_100px_-50px_rgba(4,35,27,0.42)] sm:max-w-md sm:rounded-[24px] lg:max-w-5xl lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] xl:max-w-6xl">
          {/* Brand panel (desktop) */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-6 text-white lg:flex xl:p-7">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            </div>

            <div className="relative">
              <Link
                to="/"
                className="inline-flex rounded-xl transition-transform duration-300 hover:scale-[1.02]"
                aria-label="Kembali ke beranda LAPOR SiMandja"
              >
                <HorizontalLogo light />
              </Link>

              <div className="mt-5 space-y-2.5 xl:mt-6">
                <p className="eyebrow text-[10px] text-mint-300">
                  <UserPlus className="h-3 w-3" />
                  Pendaftaran Akun Warga
                </p>
                <h2 className="font-display text-xl leading-[1.2] font-extrabold tracking-tight text-balance xl:text-[1.35rem]">
                  Daftar untuk melapor{' '}
                  <span className="text-mint-300">lebih mudah.</span>
                </h2>
                <p className="text-[13px] leading-relaxed text-slate-400">
                  Simpan riwayat laporan Anda, terima pembaruan status, dan unduh resi QR dari
                  satu akun.
                </p>
              </div>

              <ul className="mt-5 space-y-2">
                {REGISTER_FEATURES.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-400" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-6 space-y-2.5">
              <div className="glass-dark rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[11px] font-semibold text-white">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
                    </span>
                    Piket Siaga Mako
                  </span>
                  <span className="font-mono text-[10px] font-bold tracking-wider text-mint-300">
                    24 / 7
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Radio className="h-3.5 w-3.5 shrink-0 text-mint-400" />
                  <p className="text-[11px] text-slate-400">
                    Laporan Anda langsung diteruskan ke personel piket.
                  </p>
                </div>
              </div>
              <p className="flex items-center gap-2 px-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                Satgas Linmas Kecamatan Mandalajati
              </p>
            </div>
          </aside>

          {/* Form panel */}
          <div className="relative min-w-0 p-6 sm:p-8 lg:p-10">
            <div className="mb-7 flex min-w-0 items-center justify-between gap-3 lg:hidden">
              <Link to="/" className="inline-flex min-w-0 max-w-[calc(100%-44px)] overflow-hidden">
                <HorizontalLogo />
              </Link>
              <Link
                to="/"
                aria-label="Kembali ke beranda"
                className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-ink-950"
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
                Registrasi Pelapor Resmi
              </p>
              <h1 className="font-display mt-2.5 text-2xl leading-tight font-extrabold tracking-tight text-ink-950 sm:text-[1.75rem]">
                Buat akun, mulai{' '}
                <span className="text-gradient-ink">berkontribusi.</span>
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                Lengkapi data akun Anda dan selesaikan verifikasi keamanan singkat.
                Akun langsung aktif dan siap digunakan untuk melapor.
              </p>
            </motion.div>

            <div className="mt-7 space-y-5">
              {error && (
                <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 sm:text-[13px]">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 break-words font-semibold">{error}</span>
                  </div>
                  {hasDuplicateWarning && (
                    <Link
                      to="/masuk"
                      state={{ prefillIdentifier: googleDuplicateEmail || email.trim() || username.trim() }}
                      className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-ink-950 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-ink-800"
                    >
                      Masuk Sekarang
                      <ArrowRight className="h-3.5 w-3.5 text-mint-300" />
                    </Link>
                  )}
                </div>
              )}

              {googleCompleteToken ? (
                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-extrabold text-ink-950">
                      Lengkapi Pendaftaran Google
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Satu langkah lagi sebelum akun aktif. Pastikan nama lengkap, kelurahan, dan
                      persetujuan ketentuan sudah terisi.
                    </p>
                  </div>

                  {googlePendingLoading ? (
                    <div className="py-6 text-center text-xs font-medium text-slate-500">
                      Memuat data akun Google...
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (submitInFlightRef.current || submitting) return;
                        setError('');
                        setTermsError('');

                        const cleanName = namaLengkap.trim().replace(/\s+/g, ' ');
                        if (cleanName.length < 3 || cleanName.length > 100 || /[<>{}]/.test(cleanName)) {
                          setError(
                            'Nama Lengkap wajib diisi 3–100 karakter dan tidak boleh mengandung karakter khusus HTML (< > { }).'
                          );
                          return;
                        }
                        if (!kelurahan || !KELURAHAN_LIST.includes(kelurahan)) {
                          setError('Kelurahan wajib dipilih untuk memetakan wilayah laporan Anda.');
                          return;
                        }
                        if (!agreedTerms) {
                          setTermsError(
                            'Harap centang persetujuan Syarat & Ketentuan serta Kebijakan Privasi terlebih dahulu.'
                          );
                          return;
                        }

                        submitInFlightRef.current = true;
                        setSubmitting(true);
                        try {
                          const res = await apiFetch<{
                            token: string;
                            user: PublicUser;
                            rememberMe?: boolean;
                            message?: string;
                          }>('/api/auth/google/complete-registration', {
                            method: 'POST',
                            body: JSON.stringify({
                              googleToken: googleCompleteToken,
                              namaLengkap: cleanName,
                              kelurahan,
                              agreedTerms: true,
                            }),
                          });
                          showAuthToast({
                            type: 'success',
                            title: 'Pendaftaran Google Berhasil',
                            message:
                              res.message ||
                              `Selamat datang, ${res.user.namaLengkap}! Akun Anda berhasil didaftarkan.`,
                          });
                          setSession(res.token, res.user, res.rememberMe !== false);
                          navigate(getDashboardRouteForRole(res.user.role), { replace: true });
                        } catch (err) {
                          const eObj = err as Error & {
                            status?: number;
                            data?: { alreadyRegistered?: boolean };
                          };
                          if (eObj.status === 409 && eObj.data?.alreadyRegistered) {
                            setAlreadyRegistered(true);
                            setGoogleDuplicateEmail(googlePendingEmail);
                          }
                          const msg =
                            eObj.message || 'Gagal menyelesaikan pendaftaran akun Google.';
                          setError(msg);
                          showAuthToast({
                            type: 'error',
                            title: 'Pendaftaran Belum Selesai',
                            message: msg,
                          });
                        } finally {
                          submitInFlightRef.current = false;
                          setSubmitting(false);
                        }
                      }}
                      className="space-y-4"
                    >
                      {googlePendingEmail && (
                        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                          {googlePendingAvatar ? (
                            <img
                              src={googlePendingAvatar}
                              alt={googlePendingEmail}
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 shrink-0 rounded-full object-cover"
                            />
                          ) : (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-semibold text-emerald-700">
                              Akun Google Terverifikasi
                            </p>
                            <p className="truncate text-xs font-bold text-ink-950">
                              {googlePendingEmail}
                            </p>
                          </div>
                        </div>
                      )}

                      <div>
                        <label htmlFor="google-reg-name" className="field-label">
                          Nama Lengkap <span className="text-red-600">*</span>
                        </label>
                        <input
                          id="google-reg-name"
                          type="text"
                          required
                          minLength={3}
                          maxLength={100}
                          autoComplete="name"
                          value={namaLengkap}
                          onChange={(e) => setNamaLengkap(e.target.value)}
                          placeholder="Masukkan nama lengkap Anda"
                          className="auth-input"
                        />
                      </div>

                      <div>
                        <label htmlFor="google-reg-kelurahan" className="field-label">
                          Kelurahan Domisili <span className="text-red-600">*</span>
                        </label>
                        <select
                          id="google-reg-kelurahan"
                          required
                          value={kelurahan}
                          onChange={(e) => setKelurahan(e.target.value as Kelurahan | '')}
                          className="auth-input"
                        >
                          <option value="">-- Pilih Kelurahan --</option>
                          {KELURAHAN_LIST.map((kel) => (
                            <option key={kel} value={kel}>
                              {kel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="google-reg-terms"
                          className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-700 select-none"
                        >
                          <input
                            id="google-reg-terms"
                            type="checkbox"
                            checked={agreedTerms}
                            onChange={(e) => {
                              setAgreedTerms(e.target.checked);
                              if (e.target.checked) setTermsError('');
                            }}
                            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-emerald-700 accent-emerald-700"
                          />
                          <span>
                            Saya telah membaca dan menyetujui{' '}
                            <button
                              type="button"
                              onClick={() => setLegalPreview('syarat')}
                              className="cursor-pointer font-bold text-emerald-800 underline hover:text-emerald-950"
                            >
                              Syarat &amp; Ketentuan
                            </button>{' '}
                            serta{' '}
                            <button
                              type="button"
                              onClick={() => setLegalPreview('privasi')}
                              className="cursor-pointer font-bold text-emerald-800 underline hover:text-emerald-950"
                            >
                              Kebijakan Privasi
                            </button>
                            .
                          </span>
                        </label>
                        {termsError && (
                          <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700">
                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{termsError}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink-950 px-5 py-3.5 text-sm font-bold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting ? 'Menyimpan Akun...' : 'Selesaikan Pendaftaran'}
                        <ArrowRight className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-1" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setGoogleCompleteToken('');
                          setGooglePendingEmail('');
                          setGooglePendingAvatar('');
                          setError('');
                          setTermsError('');
                        }}
                        className="w-full cursor-pointer py-1 text-center text-xs font-semibold text-slate-500 hover:text-ink-950"
                      >
                        Batalkan &amp; kembali ke halaman daftar
                      </button>
                    </form>
                  )}
                </div>
              ) : verifyStep ? (
                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5">
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-extrabold text-ink-950">
                      Verifikasi Email Anda
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Masukkan kode OTP 6 digit yang dikirim ke{' '}
                      <strong className="text-emerald-900">{verifyEmail}</strong> untuk mengaktifkan akun Pelapor Anda.
                    </p>
                  </div>

                  {verifyMsg && (
                    <div className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-800">
                      {verifyMsg}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (verifyInFlightRef.current || verifyBusy) return;
                      verifyInFlightRef.current = true;
                      setError('');
                      setVerifyBusy(true);
                      try {
                        const res = await apiFetch<{
                          message: string;
                          username?: string;
                          email?: string;
                        }>('/api/auth/verify-email', {
                          method: 'POST',
                          body: JSON.stringify({
                            email: verifyEmail.trim().toLowerCase(),
                            code: verifyCode.trim(),
                          }),
                        });
                        showAuthToast({
                          type: 'success',
                          title: 'Email Terverifikasi',
                          message: res.message,
                        });
                        navigate('/masuk', {
                          replace: true,
                          state: {
                            registerSuccess: res.message,
                            prefillIdentifier: res.username || res.email || verifyEmail,
                          },
                        });
                      } catch (err) {
                        setError((err as Error).message || 'Kode verifikasi tidak valid.');
                      } finally {
                        verifyInFlightRef.current = false;
                        setVerifyBusy(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <label className="block space-y-1 text-xs font-semibold text-ink-700">
                      <span>Kode Verifikasi OTP (6 digit)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={6}
                        pattern="\d{6}"
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="123456"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.4em] text-ink-950 focus:border-emerald-700 focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={verifyBusy || verifyCode.length !== 6}
                      className="flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      <CheckCircle2 className="h-4 w-4 text-mint-300" />
                      {verifyBusy ? 'Memverifikasi...' : 'Verifikasi & Aktifkan Akun'}
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      disabled={resendBusy || resendCooldown > 0}
                      onClick={async () => {
                        if (resendInFlightRef.current || resendBusy || resendCooldown > 0) return;
                        resendInFlightRef.current = true;
                        setError('');
                        setResendBusy(true);
                        try {
                          const res = await apiFetch<{ message: string }>(
                            '/api/auth/resend-verification',
                            {
                              method: 'POST',
                              body: JSON.stringify({ email: verifyEmail.trim().toLowerCase() }),
                            }
                          );
                          setVerifyMsg(res.message);
                          setResendCooldown(60);
                        } catch (err) {
                          setError((err as Error).message || 'Gagal mengirim ulang kode OTP.');
                        } finally {
                          resendInFlightRef.current = false;
                          setResendBusy(false);
                        }
                      }}
                      className="cursor-pointer font-bold text-emerald-800 hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
                    >
                      {resendBusy
                        ? 'Mengirim ulang...'
                        : resendCooldown > 0
                          ? `Kirim ulang (${resendCooldown}d)`
                          : 'Kirim Ulang Kode OTP'}
                    </button>
                    <Link to="/masuk" className="font-semibold text-slate-600 hover:underline">
                      Kembali ke Masuk
                    </Link>
                  </div>
                </div>
              ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-2.5 sm:space-y-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  <div className="min-w-0">
                    <label htmlFor="reg-username" className="field-label mb-1 text-[11px]">
                      Username (4–24 karakter)
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      maxLength={24}
                      autoComplete="username"
                      aria-invalid={Boolean(usernameWarning)}
                      value={username}
                      onChange={(e) => {
                        setUsernameWarning('');
                        if (!emailWarning) setAlreadyRegistered(false);
                        setUsername(
                          e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
                        );
                      }}
                      placeholder="Contoh: ahmad_123"
                      className={`auth-input min-h-[44px] py-2 font-mono text-sm ${
                        usernameWarning ? 'border-red-400 bg-red-50/40' : ''
                      }`}
                    />
                    {usernameWarning ? (
                      <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug font-semibold text-red-700">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words">{usernameWarning}</span>
                      </p>
                    ) : (
                      <p
                        className={`mt-1 text-[11px] leading-snug ${
                          username.length === 0
                            ? 'text-slate-500'
                            : usernameValid
                              ? 'font-medium text-emerald-700'
                              : 'font-medium text-amber-700'
                        }`}
                      >
                        Huruf kecil (a-z), angka (0-9), atau (_). Min. 4, maks. 24 karakter.
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="reg-name" className="field-label mb-1 text-[11px]">
                      Nama Lengkap (Sesuai KTP)
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      minLength={3}
                      maxLength={100}
                      autoComplete="name"
                      value={namaLengkap}
                      onChange={(e) => setNamaLengkap(e.target.value)}
                      placeholder="Nama lengkap (KTP)"
                      className="auth-input min-h-[44px] py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  <div className="min-w-0">
                    <label htmlFor="reg-email" className="field-label mb-1 text-[11px]">
                      Email Aktif (Untuk Identitas Akun)
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="email"
                      aria-invalid={Boolean(emailWarning)}
                      value={email}
                      onChange={(e) => {
                        setEmailWarning('');
                        if (!usernameWarning) setAlreadyRegistered(false);
                        setEmail(e.target.value);
                      }}
                      placeholder="nama@email.com"
                      className={`auth-input min-h-[44px] py-2 text-sm ${
                        emailWarning ? 'border-red-400 bg-red-50/40' : ''
                      }`}
                    />
                    {emailWarning && (
                      <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug font-semibold text-red-700">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words">{emailWarning}</span>
                      </p>
                    )}
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="reg-kelurahan" className="field-label mb-1 text-[11px]">
                      Kelurahan Domisili <span className="text-red-600">*</span>
                    </label>
                    <select
                      id="reg-kelurahan"
                      required
                      value={kelurahan}
                      onChange={(e) => setKelurahan(e.target.value as Kelurahan | '')}
                      className="auth-input min-h-[44px] bg-white py-2 text-sm"
                    >
                      <option value="">-- Pilih Kelurahan --</option>
                      {KELURAHAN_LIST.map((k) => (
                        <option key={k} value={k}>
                          Kelurahan {k}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">
                      Wajib dipilih untuk memetakan wilayah laporan Anda.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                  <div className="min-w-0">
                    <label htmlFor="reg-pass" className="field-label mb-1 text-[11px]">
                      Kata Sandi Kuat
                    </label>
                    <div className="relative">
                      <input
                        id="reg-pass"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={72}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 8 karakter"
                        className="auth-input min-h-[44px] py-2 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label="Lihat atau sembunyikan kata sandi"
                        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-slate-400 transition-colors hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="reg-confirm" className="field-label mb-1 text-[11px]">
                      Ulangi Kata Sandi
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi"
                      className={`auth-input min-h-[44px] py-2 text-sm ${
                        confirmPassword.length === 0
                          ? ''
                          : passwordsMatch
                            ? 'border-emerald-400 bg-emerald-50/40'
                            : 'border-red-400 bg-red-50/40'
                      }`}
                    />
                    {confirmPassword.length > 0 && (
                      <p
                        className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${
                          passwordsMatch ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {passwordsMatch ? (
                          <>
                            <CheckCircle2 className="h-3 w-3 shrink-0" /> Kata sandi cocok
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3 w-3 shrink-0" /> Kata sandi tidak cocok
                          </>
                        )}
                      </p>
                    )}
                  </div>
                </div>

                {/* Password strength */}
                <div
                  className={`space-y-1.5 rounded-xl border p-2.5 transition-colors sm:p-3 ${
                    password.length === 0
                      ? 'border-slate-200 bg-slate-50'
                      : passwordStrong
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="flex min-w-0 items-center gap-1.5 text-slate-800">
                      <ShieldCheck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          passwordStrong ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      />
                      <span className="leading-snug">Standar Keamanan Kata Sandi</span>
                    </span>
                    {password.length > 0 && (
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold ${
                          passwordStrong ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {strengthScore}/4
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={`h-1 rounded-full transition-colors ${
                          i < strengthScore
                            ? strengthScore === 4
                              ? 'bg-emerald-500'
                              : 'bg-amber-400'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-x-3 gap-y-1 text-[11px] min-[390px]:grid-cols-2">
                    {[
                      { ok: passChecks.minLen, label: 'Minimal 8 karakter' },
                      { ok: passChecks.upper, label: 'Huruf besar (A–Z)' },
                      { ok: passChecks.lower, label: 'Huruf kecil (a–z)' },
                      { ok: passChecks.digit, label: 'Angka (0–9)' },
                    ].map((rule) => (
                      <span
                        key={rule.label}
                        className={`flex min-w-0 items-center gap-1.5 font-semibold ${
                          password.length === 0
                            ? 'font-normal text-slate-500'
                            : rule.ok
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {password.length > 0 && !rule.ok ? (
                          <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              rule.ok ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        )}
                        <span className="leading-snug">{rule.label}</span>
                      </span>
                    ))}
                  </div>
                  {password.length > 0 && !passwordWithinLimit && (
                    <p className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-red-700">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span>Kata sandi maksimal 72 byte (kurangi karakter panjang atau emoji).</span>
                    </p>
                  )}
                </div>

                {/* Verifikasi keamanan Cloudflare Turnstile tanpa kotak pembungkus */}
                <div className="space-y-1.5">
                  {turnstileCfgLoading ? (
                    <div className="flex min-h-[58px] w-full items-center justify-center text-xs font-medium text-slate-500">
                      Memeriksa verifikasi keamanan...
                    </div>
                  ) : turnstileCfg.enabled && turnstileCfg.siteKey ? (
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
                  ) : null}

                  {turnstileError && (
                    <p className="flex items-start justify-center gap-1.5 text-xs font-semibold text-red-700">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">{turnstileError}</span>
                    </p>
                  )}
                </div>

                {/* Persetujuan Kebijakan Privasi & Syarat Ketentuan */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="register-agree-terms"
                    className={`flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs leading-relaxed transition-colors ${
                      termsError
                        ? 'border-red-300 bg-red-50/70 text-red-900'
                        : agreedTerms
                          ? 'border-emerald-300 bg-emerald-50/50 text-slate-800'
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-emerald-300'
                    }`}
                  >
                    <input
                      id="register-agree-terms"
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => {
                        setAgreedTerms(e.target.checked);
                        if (e.target.checked) setTermsError('');
                      }}
                      aria-invalid={Boolean(termsError)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-emerald-700"
                    />
                    <span className="min-w-0">
                      Saya telah membaca dan menyetujui{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalPreview('privasi');
                        }}
                        className="inline cursor-pointer font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                      >
                        Kebijakan Privasi
                      </button>{' '}
                      serta{' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setLegalPreview('syarat');
                        }}
                        className="inline cursor-pointer font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                      >
                        Syarat &amp; Ketentuan
                      </button>{' '}
                      penggunaan LAPOR SiMandja.
                    </span>
                  </label>

                  {termsError && (
                    <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">{termsError}</span>
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleBusy}
                  className="group flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink-950 px-4 py-2.5 text-[13px] font-bold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none sm:text-sm"
                >
                  <UserPlus className="h-4 w-4 shrink-0 text-mint-300" />
                  {submitting ? 'Memproses Pendaftaran...' : 'Daftar Akun Baru'}
                </button>

                {googleOAuthEnabled && (
                  <>
                    <div className="flex items-center gap-3 py-0.5" aria-hidden="true">
                      <span className="h-px flex-1 bg-slate-200" />
                      <span className="text-xs font-medium text-slate-400">atau</span>
                      <span className="h-px flex-1 bg-slate-200" />
                    </div>

                    <GoogleSignInButton
                      onClick={handleGoogleRegister}
                      disabled={submitting}
                      loading={googleBusy}
                      label={googleBusy ? 'Mengalihkan ke Google...' : 'Daftar dengan Akun Google'}
                    />
                  </>
                )}
              </form>
              )}

              <p className="text-center text-xs text-slate-600 sm:text-[13px]">
                Sudah punya akun?{' '}
                <Link to="/masuk" className="font-bold text-emerald-800 hover:underline">
                  Masuk di sini
                </Link>
              </p>
            </div>
          </div>
        </div>

        <p className="mt-3.5 text-center text-[10px] leading-relaxed text-slate-500 sm:text-[11px]">
          Data pribadi Anda dikelola sesuai{' '}
          <button
            type="button"
            onClick={() => setLegalPreview('privasi')}
            className="cursor-pointer font-medium text-emerald-800 underline underline-offset-2"
          >
            Kebijakan Privasi
          </button>{' '}
          dan{' '}
          <button
            type="button"
            onClick={() => setLegalPreview('syarat')}
            className="cursor-pointer font-medium text-emerald-800 underline underline-offset-2"
          >
            Syarat &amp; Ketentuan
          </button>{' '}
          LAPOR SiMandja.
        </p>
      </div>

      {legalPreview && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6"
            onClick={() => setLegalPreview(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="register-legal-modal-title"
              className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLegalPreview('privasi')}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      legalPreview === 'privasi'
                        ? 'bg-emerald-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Kebijakan Privasi
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalPreview('syarat')}
                    className={`min-h-[38px] cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      legalPreview === 'syarat'
                        ? 'bg-emerald-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Syarat &amp; Ketentuan
                  </button>
                </div>
                <h2 id="register-legal-modal-title" className="sr-only">
                  {legalPreview === 'privasi' ? 'Kebijakan Privasi' : 'Syarat & Ketentuan'}
                </h2>
                <button
                  type="button"
                  onClick={() => setLegalPreview(null)}
                  aria-label="Tutup"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-5 text-sm leading-relaxed text-slate-700 sm:px-6">
                {legalPreview === 'privasi' ? <PrivasiContent /> : <SyaratContent />}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6">
                <button
                  type="button"
                  onClick={() => setLegalPreview(null)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAgreedTerms(true);
                    setTermsError('');
                    setLegalPreview(null);
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-900"
                >
                  Saya Setuju &amp; Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
