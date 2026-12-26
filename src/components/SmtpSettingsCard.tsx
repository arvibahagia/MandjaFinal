import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Mail, Save, Send, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface SmtpSettingsResponse {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  from: string;
  hasPass: boolean;
  passLast4: string;
  source: 'dashboard' | 'env' | 'none';
  configured: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export function SmtpSettingsCard() {
  const [enabled, setEnabled] = useState(false);
  const [host, setHost] = useState('smtp.gmail.com');
  const [port, setPort] = useState(465);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [from, setFrom] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [meta, setMeta] = useState<Pick<SmtpSettingsResponse, 'hasPass' | 'passLast4' | 'source' | 'configured'>>({
    hasPass: false,
    passLast4: '',
    source: 'none',
    configured: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<SmtpSettingsResponse>('/api/admin/smtp-settings');
        setEnabled(Boolean(res.enabled));
        setHost(res.host || 'smtp.gmail.com');
        setPort(Number(res.port) || 465);
        setUser(res.user || '');
        setFrom(res.from || '');
        setTestEmail(res.user || '');
        setMeta({
          hasPass: res.hasPass,
          passLast4: res.passLast4,
          source: res.source,
          configured: res.configured,
        });
      } catch (e) {
        setErr((e as Error).message || 'Gagal memuat pengaturan SMTP.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<SmtpSettingsResponse>('/api/admin/smtp-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          host: host.trim(),
          port: Number(port) || 465,
          user: user.trim(),
          from: from.trim(),
          ...(pass.trim() ? { pass: pass.trim() } : {}),
        }),
      });
      setPass('');
      setMeta({
        hasPass: res.hasPass,
        passLast4: res.passLast4,
        source: res.source,
        configured: res.configured,
      });
      setMsg('Pengaturan SMTP Email berhasil disimpan terenkripsi (AES-256-GCM).');
    } catch (e) {
      setErr((e as Error).message || 'Gagal menyimpan pengaturan SMTP.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/smtp-settings/test', {
        method: 'POST',
        body: JSON.stringify({
          toEmail: (testEmail || user).trim(),
          host: host.trim(),
          port: Number(port) || 465,
          user: user.trim(),
          from: from.trim(),
          ...(pass.trim() ? { pass: pass.trim() } : {}),
        }),
      });
      setMsg(res.message || 'Email uji berhasil dikirim.');
    } catch (e) {
      setErr((e as Error).message || 'Gagal mengirim email uji.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-ink-900">
              Pengaturan Email SMTP (Gmail) — Reset Password OTP
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Gunakan <strong>Sandi Aplikasi Google (App Password 16 karakter)</strong>, bukan sandi login Gmail biasa. Disimpan terenkripsi AES-256-GCM di server.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
            meta.configured
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-slate-50 text-slate-600 border-slate-200'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          {meta.configured ? `Aktif (${meta.source === 'dashboard' ? 'Dashboard' : '.env'})` : 'Belum Aktif'}
        </span>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
          {err}
        </div>
      )}

      {loading ? (
        <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-ink-800 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-700 rounded cursor-pointer"
            />
            <span>Aktifkan pengiriman email OTP otomatis melalui SMTP</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 text-xs font-semibold text-ink-700 space-y-1">
              <span>Host SMTP</span>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="smtp.gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-ink-700 space-y-1">
              <span>Port</span>
              <input
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(Number(e.target.value) || 465)}
                placeholder="465"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-ink-700 space-y-1">
              <span>Email Pengirim (SMTP User)</span>
              <input
                type="email"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="nama@gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="text-xs font-semibold text-ink-700 space-y-1">
              <span>
                Sandi Aplikasi (App Password)
                {meta.hasPass && (
                  <span className="ml-1.5 text-[10px] font-bold text-emerald-700">
                    · Tersimpan (••••{meta.passLast4})
                  </span>
                )}
              </span>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  placeholder={meta.hasPass ? 'Kosongkan jika tidak diubah' : '16 karakter App Password'}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Tampilkan sandi"
                >
                  {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </label>
          </div>

          <label className="block text-xs font-semibold text-ink-700 space-y-1">
            <span>Nama Pengirim (From — opsional)</span>
            <input
              type="text"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              placeholder='LAPOR SiMandja <nama@gmail.com>'
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </label>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-1 flex-wrap items-end gap-2">
              <label className="flex-1 min-w-[200px] text-xs font-semibold text-ink-700 space-y-1">
                <span>Kirim Email Uji ke</span>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="tujuan@email.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </label>
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTest()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-900 cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {testing ? 'Mengirim...' : 'Tes Kirim Email'}
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-ink-900 hover:bg-ink-800 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan SMTP'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
