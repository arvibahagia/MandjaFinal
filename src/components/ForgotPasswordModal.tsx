import React, { useEffect, useState } from 'react';
import { KeyRound, Shield, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CloudflareTurnstileWidget } from './CloudflareTurnstileWidget';

interface Props {
  open: boolean;
  initialEmail?: string;
  onClose: () => void;
}

interface TurnstileConfig {
  enabled: boolean;
  siteKey: string;
  theme?: 'auto' | 'light' | 'dark';
}

export default function ForgotPasswordModal({ open, initialEmail = '', onClose }: Props) {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [turnstileCfg, setTurnstileCfg] = useState<TurnstileConfig>({
    enabled: false,
    siteKey: '',
    theme: 'auto',
  });
  const [turnstileCfgLoading, setTurnstileCfgLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetSignal, setTurnstileResetSignal] = useState(0);

  useEffect(() => {
    if (!open) return;
    setErr('');
    setMsg('');
    setTurnstileToken('');
    let active = true;
    setTurnstileCfgLoading(true);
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
  }, [open]);

  if (!open) return null;

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (turnstileCfg.enabled && !turnstileToken) {
      setErr('Harap selesaikan verifikasi keamanan Cloudflare terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          ...(turnstileCfg.enabled ? { turnstileToken } : {}),
        }),
      });
      setMsg(res.message);
      setStep('reset');
    } catch (e) {
      setErr((e as Error).message || 'Gagal meminta kode reset.');
      if (turnstileCfg.enabled) {
        setTurnstileResetSignal((s) => s + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      setMsg(res.message);
      setCode('');
      setNewPassword('');
      setTimeout(() => {
        setStep('request');
        onClose();
      }, 1500);
    } catch (e) {
      setErr((e as Error).message || 'Gagal memperbarui kata sandi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-ink-900">Reset Kata Sandi</h2>
              <p className="text-[11px] text-slate-500">
                {step === 'request'
                  ? 'Masukkan email terdaftar untuk meminta kode OTP 6 digit.'
                  : 'Masukkan kode OTP 6 digit dan kata sandi baru Anda.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-ink-900 hover:bg-slate-100 cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {msg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {err}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-3">
            <label className="block text-xs font-semibold text-ink-700 space-y-1">
              <span>Email Terdaftar</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </label>

            {(turnstileCfgLoading || (turnstileCfg.enabled && turnstileCfg.siteKey)) && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                  <Shield className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                  <span>Verifikasi Keamanan Cloudflare</span>
                </div>
                {turnstileCfgLoading ? (
                  <div className="flex min-h-[54px] w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-[11px] text-slate-500">
                    Memuat verifikasi keamanan...
                  </div>
                ) : (
                  <CloudflareTurnstileWidget
                    siteKey={turnstileCfg.siteKey}
                    theme={turnstileCfg.theme || 'auto'}
                    resetSignal={turnstileResetSignal}
                    onToken={(tok) => {
                      setTurnstileToken(tok);
                      if (tok) setErr('');
                    }}
                    onExpire={() => {
                      setTurnstileToken('');
                      setErr('Verifikasi Cloudflare kedaluwarsa. Silakan ulangi.');
                    }}
                    onError={(m) => {
                      setTurnstileToken('');
                      setErr(m);
                    }}
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('reset')}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Sudah punya kode OTP?
              </button>
              <button
                type="submit"
                disabled={busy || (turnstileCfg.enabled && !turnstileToken)}
                className="rounded-xl bg-ink-900 hover:bg-ink-800 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Mengirim...' : 'Minta Kode OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-3">
            <label className="block text-xs font-semibold text-ink-700 space-y-1">
              <span>Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-ink-700 space-y-1">
              <span>Kode OTP (6 digit)</span>
              <input
                type="text"
                required
                maxLength={6}
                pattern="\d{6}"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tracking-widest"
              />
            </label>
            <label className="block text-xs font-semibold text-ink-700 space-y-1">
              <span>Kata Sandi Baru (min. 8 karakter)</span>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep('request')}
                className="text-xs font-semibold text-slate-500 hover:underline cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Simpan Sandi Baru'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
