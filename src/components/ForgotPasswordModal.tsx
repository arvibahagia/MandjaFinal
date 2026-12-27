import React, { useEffect, useState } from 'react';
import { KeyRound, MailCheck, X } from 'lucide-react';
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
  const [step, setStep] = useState<'request' | 'sent'>('request');
  const [identifier, setIdentifier] = useState(initialEmail);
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
    setStep('request');
    setIdentifier(initialEmail || '');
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
  }, [open, initialEmail]);

  if (!open) return null;

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const cleanId = identifier.trim();
    if (!cleanId) {
      setErr('Masukkan email atau username akun Anda.');
      return;
    }
    if (turnstileCfg.enabled && !turnstileToken) {
      setErr('Harap selesaikan verifikasi keamanan terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          ...(turnstileCfg.enabled ? { turnstileToken } : {}),
        }),
      });
      setMsg(res.message);
      setStep('sent');
    } catch (e) {
      setErr((e as Error).message || 'Gagal mengirim tautan reset kata sandi.');
      if (turnstileCfg.enabled) {
        setTurnstileResetSignal((s) => s + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    setStep('request');
    setErr('');
    setMsg('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-2 text-amber-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-ink-900">Lupa Kata Sandi</h2>
              <p className="text-[11px] text-slate-500">
                {step === 'request'
                  ? 'Masukkan email atau username untuk menerima tautan ubah sandi.'
                  : 'Tautan reset kata sandi telah dikirim ke email akun Anda.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-ink-900"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {err && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {err}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-3">
            <label className="block space-y-1 text-xs font-semibold text-ink-700">
              <span>Email atau Username</span>
              <input
                type="text"
                required
                maxLength={254}
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="nama@gmail.com atau username"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </label>

            {(turnstileCfgLoading || (turnstileCfg.enabled && turnstileCfg.siteKey)) && (
              <div className="pt-0.5">
                {turnstileCfgLoading ? (
                  <div className="flex min-h-[54px] w-full items-center justify-center text-[11px] text-slate-500">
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
                      setErr('Verifikasi keamanan kedaluwarsa. Silakan ulangi.');
                    }}
                    onError={() => {
                      setTurnstileToken('');
                      setErr('');
                    }}
                  />
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-ink-900"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || (turnstileCfg.enabled && !turnstileToken)}
                className="cursor-pointer rounded-xl bg-ink-900 px-4 py-2 text-xs font-bold text-white hover:bg-ink-800 disabled:opacity-60"
              >
                {busy ? 'Mengirim Tautan...' : 'Kirim Tautan ke Gmail'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-5 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <MailCheck className="h-5 w-5" />
              </div>
              <p className="text-sm font-bold text-emerald-950">Cek Gmail / Email Anda</p>
              <p className="text-xs leading-relaxed text-emerald-900/80">
                {msg ||
                  'Jika email atau username terdaftar, tautan untuk mengubah kata sandi telah dikirim. Klik tautan di dalam email untuk membuka halaman pembuatan sandi baru.'}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('request');
                  setMsg('');
                  setErr('');
                  setTurnstileToken('');
                  setTurnstileResetSignal((s) => s + 1);
                }}
                className="cursor-pointer text-xs font-semibold text-slate-500 hover:underline"
              >
                Kirim ulang
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
