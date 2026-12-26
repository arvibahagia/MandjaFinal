import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, getDashboardRouteForRole } from '../lib/api';
import { HorizontalLogo } from '../components/LinmasLogo';
import { EASE_OUT } from '../components/ui/motion';
import { KELURAHAN_LIST, type Kelurahan } from '../types';

interface MathChallenge {
  challengeId: string;
  a: number;
  b: number;
  operator: '+';
}

const REGISTER_FEATURES = [
  'Verifikasi cepat dengan soal matematika pertambahan saat daftar',
  'Opsi laporan anonim tersedia',
  'Riwayat laporan tersimpan permanen',
];

export function RegisterPage() {
  const { user, showAuthToast } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('');
  const [email, setEmail] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan | ''>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Server-verified addition math verification (registration only)
  const [mathChallenge, setMathChallenge] = useState<MathChallenge | null>(null);
  const [mathLoading, setMathLoading] = useState(true);
  const [mathAnswer, setMathAnswer] = useState('');
  const [mathError, setMathError] = useState('');

  const [error, setError] = useState('');
  const [alreadyRegistered, setAlreadyRegistered] = useState(false);
  const [usernameWarning, setUsernameWarning] = useState('');
  const [emailWarning, setEmailWarning] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const mathReqSeqRef = useRef(0);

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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const loadMathChallenge = useCallback(async (clearInput = true) => {
    const reqId = ++mathReqSeqRef.current;
    setMathLoading(true);
    setMathError('');
    if (clearInput) setMathAnswer('');
    try {
      const res = await apiFetch<MathChallenge>(`/api/auth/math-challenge?_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (reqId !== mathReqSeqRef.current) return;
      setMathChallenge(res);
    } catch (err) {
      if (reqId !== mathReqSeqRef.current) return;
      setMathChallenge(null);
      setMathError(
        (err as Error).message || 'Gagal memuat soal verifikasi matematika. Silakan muat ulang.'
      );
    } finally {
      if (reqId === mathReqSeqRef.current) {
        setMathLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (user) {
      navigate(getDashboardRouteForRole(user.role), { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    void loadMathChallenge(true);
  }, [loadMathChallenge]);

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
            setEmailWarning('Email sudah terdaftar. Akun sudah ada, silakan login.');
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
  const mathAnswerFilled = /^\d{1,4}$/.test(mathAnswer.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMathError('');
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
      setError('Format email aktif tidak valid. Contoh: nama@email.com');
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
    if (!mathChallenge?.challengeId) {
      setMathError('Soal verifikasi belum siap. Klik "Soal Baru" untuk memuat soal pertambahan.');
      return;
    }
    if (!mathAnswerFilled) {
      setMathError('Masukkan hasil pertambahan dalam bentuk angka terlebih dahulu.');
      return;
    }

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
          mathChallengeId: mathChallenge.challengeId,
          mathAnswer: mathAnswer.trim(),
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
          mathError?: boolean;
          challengeExpired?: boolean;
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
          setEmailWarning('Email sudah terdaftar. Akun sudah ada, silakan login.');
        }
        const dupMsg =
          errObj.message || 'Username / email sudah terdaftar, silakan masuk ke akun Anda.';
        setError(dupMsg);
        showAuthToast({
          type: 'error',
          title: 'Username / Email Sudah Terdaftar',
          message: dupMsg,
        });
      } else if (errObj.data?.mathError) {
        const msg = errObj.message || 'Jawaban verifikasi matematika pertambahan belum tepat.';
        setMathError(msg);
        if (errObj.data.challengeExpired) {
          void loadMathChallenge(true);
        }
      } else {
        const fallbackErr = errObj.message || 'Gagal memproses pendaftaran. Silakan coba lagi.';
        setError(fallbackErr);
        showAuthToast({
          type: 'error',
          title: errObj.status === 429 ? 'Batas Pendaftaran Tercapai' : 'Pendaftaran Gagal',
          message: fallbackErr,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-canvas">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-10 left-[-6%] h-72 w-72 animate-aurora rounded-full bg-emerald-300/25 blur-[100px]" />
        <div className="absolute right-[-4%] bottom-0 h-72 w-72 animate-aurora-slow rounded-full bg-lime-glow/20 blur-[100px]" />
      </div>

      <div className="relative container-shell py-4 sm:py-6 lg:py-7">
        <div className="mx-auto grid w-full max-w-[440px] overflow-hidden rounded-[20px] border border-slate-200/80 bg-white shadow-[0_50px_120px_-60px_rgba(4,35,27,0.45)] sm:max-w-lg sm:rounded-[24px] lg:max-w-4xl lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
          {/* Brand panel (desktop) */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-6 text-white lg:flex xl:p-7">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="absolute -top-24 -left-16 h-64 w-64 animate-aurora rounded-full bg-emerald-500/25 blur-[90px]" />
              <div className="absolute right-[-20%] bottom-[-10%] h-72 w-72 animate-aurora-slow rounded-full bg-mint-400/15 blur-[100px]" />
              <div className="bg-grid-mint absolute inset-0 opacity-30" />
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
                  <Sparkles className="h-3 w-3" />
                  Akses Resmi Terproteksi
                </p>
                <h2 className="font-display text-xl leading-[1.2] font-extrabold tracking-tight text-balance xl:text-[1.35rem]">
                  Warga yang peduli adalah{' '}
                  <span className="text-gradient-mint">sensor pertama keamanan.</span>
                </h2>
                <p className="text-[13px] leading-relaxed text-slate-400">
                  Bergabunglah dengan warga Mandalajati yang aktif melaporkan gangguan di
                  lingkungannya secara aman dan terdokumentasi.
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
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint-400 opacity-70" />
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
          <div className="relative min-w-0 p-4 sm:p-5 lg:p-6 xl:p-7">
            <div className="mb-3.5 flex items-center justify-between gap-3 lg:hidden">
              <Link to="/" className="inline-flex min-w-0 max-w-full">
                <HorizontalLogo />
              </Link>
              <Link
                to="/"
                aria-label="Kembali ke beranda"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-ink-950"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="hidden lg:block">
              <Link
                to="/"
                className="group mb-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-ink-950"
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
              <p className="eyebrow text-[10px] text-emerald-700">
                <span aria-hidden="true" className="h-px w-4 bg-emerald-500/70" />
                Registrasi Pelapor Resmi
              </p>
              <h1 className="font-display mt-1.5 text-[1.2rem] leading-tight font-extrabold tracking-tight text-ink-950 sm:text-[1.35rem] lg:text-[1.45rem]">
                Buat akun, mulai{' '}
                <span className="text-gradient-ink">berkontribusi.</span>
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                Lengkapi data akun Anda dan selesaikan verifikasi matematika pertambahan singkat —
                akun langsung aktif siap digunakan untuk melapor.
              </p>
            </motion.div>

            <div className="mt-3.5 space-y-3 sm:mt-4">
              {error && (
                <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 sm:text-[13px]">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 break-words font-semibold">{error}</span>
                  </div>
                  {hasDuplicateWarning && (
                    <Link
                      to="/masuk"
                      className="inline-flex w-fit items-center gap-1.5 rounded-full bg-ink-950 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-ink-800"
                    >
                      Masuk Sekarang
                      <ArrowRight className="h-3.5 w-3.5 text-mint-300" />
                    </Link>
                  )}
                </div>
              )}

              {verifyStep ? (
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
                      className="btn-shine flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-sm font-bold text-white transition-all hover:bg-ink-800 disabled:cursor-not-allowed disabled:bg-slate-400"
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
                      placeholder="Contoh: ahmad_jatihandap"
                      className={`auth-input min-h-[40px] py-2 font-mono text-sm ${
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
                      placeholder="Nama lengkap sesuai KTP"
                      className="auth-input min-h-[40px] py-2 text-sm"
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
                      className={`auth-input min-h-[40px] py-2 text-sm ${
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
                      className="auth-input min-h-[40px] bg-white py-2 text-sm"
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
                        className="auth-input min-h-[40px] py-2 pr-10 text-sm"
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
                      className={`auth-input min-h-[40px] py-2 text-sm ${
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

                {/* Verifikasi Matematika Pertambahan — Responsif Mobile & Desktop */}
                <div
                  className={`space-y-2 rounded-xl border p-2.5 transition-colors sm:p-3 ${
                    mathError
                      ? 'border-red-300 bg-red-50/60'
                      : 'border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-xs sm:h-8 sm:w-8">
                        <Calculator className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] leading-snug font-extrabold text-ink-950 sm:text-xs">
                          Verifikasi jika kamu bukan robot
                        </p>
                        <p className="text-[10px] leading-snug text-slate-600 sm:text-[11px]">
                          Hitung hasil penjumlahan untuk menyelesaikan pendaftaran
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={mathLoading}
                      onClick={() => void loadMathChallenge(true)}
                      aria-label="Muat soal matematika baru"
                      className="inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-bold whitespace-nowrap text-emerald-900 shadow-2xs transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 sm:px-2.5"
                    >
                      <RefreshCw className={`h-3 w-3 shrink-0 ${mathLoading ? 'animate-spin' : ''}`} />
                      <span>Soal Baru</span>
                    </button>
                  </div>

                  <div
                    className={
                      mathChallenge && !mathLoading
                        ? 'grid grid-cols-[minmax(0,1fr)_96px] items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_124px]'
                        : 'flex flex-col gap-2 sm:flex-row sm:items-stretch'
                    }
                  >
                    {/* Equation Display */}
                    <div
                      aria-live="polite"
                      className="flex min-h-[40px] min-w-0 items-center justify-center rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 shadow-inner sm:flex-1 sm:px-3"
                    >
                      {mathLoading ? (
                        <span className="text-center text-xs font-semibold text-slate-400">
                          Menyiapkan soal pertambahan...
                        </span>
                      ) : mathChallenge ? (
                        <div className="flex items-center justify-center gap-2 font-mono text-base font-extrabold tracking-wider text-ink-950 select-none sm:gap-2.5 sm:text-xl">
                          <span>{mathChallenge.a}</span>
                          <span className="text-emerald-700">+</span>
                          <span>{mathChallenge.b}</span>
                          <span className="text-slate-400">=</span>
                          <span className="text-emerald-700">?</span>
                        </div>
                      ) : (
                        <span className="text-center text-xs font-semibold text-red-600">
                          Soal tidak tersedia — klik Soal Baru
                        </span>
                      )}
                    </div>

                    {/* Numeric Answer Input */}
                    <div
                      className={
                        mathChallenge && !mathLoading
                          ? 'min-w-0'
                          : 'w-full sm:w-[124px] sm:shrink-0'
                      }
                    >
                      <label htmlFor="reg-math-answer" className="sr-only">
                        Jawaban hasil pertambahan
                      </label>
                      <input
                        id="reg-math-answer"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={4}
                        autoComplete="off"
                        required
                        disabled={mathLoading || !mathChallenge}
                        aria-invalid={Boolean(mathError)}
                        value={mathAnswer}
                        onChange={(e) => {
                          setMathError('');
                          setMathAnswer(e.target.value.replace(/\D/g, '').slice(0, 4));
                        }}
                        placeholder="Hasil"
                        className={`h-full min-h-[40px] w-full rounded-lg border bg-white px-2.5 text-center font-mono text-base font-extrabold tracking-wider text-ink-950 outline-none transition-all placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:ring-2 ${
                          mathError
                            ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                            : mathAnswerFilled
                              ? 'border-emerald-400 focus:border-emerald-600 focus:ring-emerald-200'
                              : 'border-slate-300 focus:border-emerald-600 focus:ring-emerald-200'
                        }`}
                      />
                    </div>
                  </div>

                  {mathError ? (
                    <p className="flex items-start gap-1.5 text-xs font-semibold text-red-700">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">{mathError}</span>
                    </p>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      Verifikasi ini hanya diperlukan saat mendaftar akun baru. Saat masuk (login),
                      Anda tidak perlu mengisi verifikasi lagi.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-shine group flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_18px_40px_-18px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none sm:text-sm"
                >
                  <UserPlus className="h-4 w-4 shrink-0 text-mint-300" />
                  {submitting ? 'Memproses Pendaftaran...' : 'Daftar Akun Baru'}
                </button>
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
          Dengan melanjutkan, Anda menyetujui perlindungan data pribadi sesuai UU PDP dan ketentuan
          layanan LAPOR SiMandja.
        </p>
      </div>
    </div>
  );
}
