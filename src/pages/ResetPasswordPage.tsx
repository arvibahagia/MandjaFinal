import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AuthShell } from '../components/ui/AuthShell';

interface VerifyTokenResponse {
  ok: boolean;
  valid: boolean;
  username?: string;
  maskedEmail?: string;
  error?: string;
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = (searchParams.get('token') || '').trim();

  const [checking, setChecking] = useState(true);
  const [validToken, setValidToken] = useState(false);
  const [accountInfo, setAccountInfo] = useState<{ username?: string; maskedEmail?: string }>({});
  const [tokenError, setTokenError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (!token) {
      setChecking(false);
      setValidToken(false);
      setTokenError('Tautan reset kata sandi tidak lengkap atau tidak ditemukan.');
      return;
    }
    setChecking(true);
    setTokenError('');
    (async () => {
      try {
        const res = await apiFetch<VerifyTokenResponse>(
          `/api/auth/reset-password/verify?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' }
        );
        if (!active) return;
        if (res.valid) {
          setValidToken(true);
          setAccountInfo({ username: res.username, maskedEmail: res.maskedEmail });
        } else {
          setValidToken(false);
          setTokenError(res.error || 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.');
        }
      } catch (e) {
        if (!active) return;
        setValidToken(false);
        setTokenError(
          (e as Error).message || 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.'
        );
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (newPassword.length < 8) {
      setSubmitError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setSubmitError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setSuccessMsg(
        res.message || 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.'
      );
      setNewPassword('');
      setConfirmPassword('');
      window.setTimeout(() => {
        navigate('/masuk', { replace: true });
      }, 2200);
    } catch (e) {
      setSubmitError((e as Error).message || 'Gagal memperbarui kata sandi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      kicker="Keamanan Akun"
      title={
        <>
          Buat <span className="text-gradient-ink">Kata Sandi Baru.</span>
        </>
      }
      subtitle="Atur ulang kata sandi akun LAPOR SiMandja Anda dengan aman."
      sideTitle={
        <>
          Lindungi akun Anda dengan{' '}
          <span className="text-gradient-mint">kata sandi yang kuat.</span>
        </>
      }
      sideDescription="Tautan pemulihan ini hanya berlaku satu kali selama 30 menit dan otomatis mencabut seluruh sesi lama setelah kata sandi diubah."
      features={[
        'Tautan terenkripsi sekali pakai dari email resmi',
        'Sesi perangkat lama otomatis keluar demi keamanan',
        'Kata sandi baru langsung aktif untuk masuk kembali',
      ]}
    >
      <div className="space-y-4">
        {checking ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm font-medium text-slate-600">
            Memeriksa tautan reset kata sandi...
          </div>
        ) : successMsg ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-6 text-center">
              <CheckCircle2 className="h-9 w-9 text-emerald-600" />
              <p className="text-base font-extrabold text-emerald-950">Kata Sandi Diperbarui</p>
              <p className="text-xs leading-relaxed text-emerald-900/80">{successMsg}</p>
            </div>
            <Link
              to="/masuk"
              className="btn-shine group flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-18px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-ink-800"
            >
              Masuk Sekarang
              <ArrowRight className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
        ) : !validToken ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="space-y-1">
                <p className="font-bold">Tautan Tidak Valid atau Kedaluwarsa</p>
                <p className="text-xs leading-relaxed text-red-700">{tokenError}</p>
              </div>
            </div>
            <Link
              to="/masuk"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-3 text-sm font-bold text-white hover:bg-ink-800"
            >
              Kembali ke Halaman Masuk
            </Link>
          </div>
        ) : (
          <>
            {(accountInfo.username || accountInfo.maskedEmail) && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                <div className="min-w-0 truncate">
                  Akun:{' '}
                  <strong className="font-bold">
                    {accountInfo.username ? `@${accountInfo.username}` : ''}
                  </strong>
                  {accountInfo.username && accountInfo.maskedEmail ? ' · ' : ''}
                  <span>{accountInfo.maskedEmail || ''}</span>
                </div>
              </div>
            )}

            {submitError && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="break-words font-medium">{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="reset-new-pass" className="field-label">
                  Kata Sandi Baru (min. 8 karakter)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="reset-new-pass"
                    type={showNewPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Masukkan kata sandi baru"
                    className="auth-input pr-11 pl-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-slate-400 hover:text-ink-900"
                    aria-label={showNewPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  >
                    {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm-pass" className="field-label">
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="reset-confirm-pass"
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="auth-input pr-11 pl-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass((v) => !v)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-slate-400 hover:text-ink-900"
                    aria-label={showConfirmPass ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  >
                    {showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-shine group flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-ink-950 px-5 py-3.5 text-sm font-bold text-white shadow-[0_18px_40px_-18px_rgba(4,11,9,0.85)] transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Menyimpan Sandi...' : 'Simpan Kata Sandi Baru'}
                <ArrowRight className="h-4 w-4 text-mint-300 transition-transform group-hover:translate-x-1" />
              </button>
            </form>

            <p className="pt-1 text-center text-sm text-slate-600">
              <Link to="/masuk" className="font-semibold text-emerald-800 hover:underline">
                Kembali ke halaman Masuk
              </Link>
            </p>
          </>
        )}
      </div>
    </AuthShell>
  );
}
