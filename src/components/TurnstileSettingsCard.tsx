import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';
import { CloudflareTurnstileWidget } from './CloudflareTurnstileWidget';

type TurnstileTheme = 'auto' | 'light' | 'dark';

interface TurnstileSettingsResponse {
  enabled: boolean;
  siteKey: string;
  hasSecretKey: boolean;
  secretKeyLast4: string;
  theme: TurnstileTheme;
  source: 'dashboard' | 'env' | 'none';
  configured: boolean;
  activeForPublic: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export function TurnstileSettingsCard() {
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(false);
  const [siteKey, setSiteKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [theme, setTheme] = useState<TurnstileTheme>('auto');
  const [showPreview, setShowPreview] = useState(false);
  const [meta, setMeta] = useState<
    Pick<
      TurnstileSettingsResponse,
      'hasSecretKey' | 'secretKeyLast4' | 'source' | 'configured' | 'activeForPublic' | 'updatedAt' | 'updatedBy'
    >
  >({
    hasSecretKey: false,
    secretKeyLast4: '',
    source: 'none',
    configured: false,
    activeForPublic: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<TurnstileSettingsResponse>('/api/admin/turnstile-settings');
        setEnabled(Boolean(res.enabled));
        setSiteKey(res.siteKey || '');
        setTheme(res.theme || 'auto');
        setMeta({
          hasSecretKey: res.hasSecretKey,
          secretKeyLast4: res.secretKeyLast4,
          source: res.source,
          configured: res.configured,
          activeForPublic: res.activeForPublic,
          updatedAt: res.updatedAt,
          updatedBy: res.updatedBy,
        });
      } catch (e) {
        setErr((e as Error).message || 'Gagal memuat pengaturan Cloudflare Turnstile.');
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
      const res = await apiFetch<TurnstileSettingsResponse>('/api/admin/turnstile-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          siteKey: siteKey.trim(),
          theme,
          ...(secretKey.trim() ? { secretKey: secretKey.trim() } : {}),
        }),
      });
      setSecretKey('');
      setMeta({
        hasSecretKey: res.hasSecretKey,
        secretKeyLast4: res.secretKeyLast4,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
        updatedAt: res.updatedAt,
        updatedBy: res.updatedBy,
      });
      setMsg(
        res.activeForPublic
          ? 'Cloudflare Turnstile tersimpan & AKTIF pada halaman Daftar dan Lupa Password.'
          : 'Pengaturan Cloudflare Turnstile tersimpan (nonaktif / Site Key atau Secret Key belum lengkap).'
      );
    } catch (e) {
      setErr((e as Error).message || 'Gagal menyimpan pengaturan Cloudflare Turnstile.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async () => {
    const ok = await confirm({
      title: 'Hapus Secret Key Cloudflare?',
      message:
        'Apakah Anda yakin ingin menghapus Secret Key Cloudflare Turnstile tersimpan dan menonaktifkan verifikasi anti-bot?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<TurnstileSettingsResponse>('/api/admin/turnstile-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: false,
          siteKey: siteKey.trim(),
          theme,
          clearSecretKey: true,
        }),
      });
      setEnabled(false);
      setSecretKey('');
      setMeta({
        hasSecretKey: res.hasSecretKey,
        secretKeyLast4: res.secretKeyLast4,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
        updatedAt: res.updatedAt,
        updatedBy: res.updatedBy,
      });
      setMsg('Secret Key Cloudflare berhasil dihapus dan fitur dinonaktifkan.');
    } catch (e) {
      setErr((e as Error).message || 'Gagal menghapus Secret Key Cloudflare.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Cloudflare Turnstile (Verifikasi Anti-Bot)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Menggantikan verifikasi matematika di halaman <strong>Daftar</strong> dan melindungi
              halaman <strong>Masuk</strong> serta <strong>Lupa Password</strong>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {meta.source !== 'none' && (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              Sumber: {meta.source === 'dashboard' ? 'Dashboard' : 'Env'}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
              meta.activeForPublic
                ? 'bg-emerald-100 text-emerald-800'
                : meta.configured
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {meta.activeForPublic
              ? 'Aktif'
              : meta.configured
                ? 'Siap (Nonaktif)'
                : 'Belum Dikonfigurasi'}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Memuat pengaturan Cloudflare Turnstile...
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="mt-5 space-y-4">
          {msg && (
            <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}
          {err && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {err}
            </div>
          )}

          {/* Toggle Enable */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Aktifkan Verifikasi Cloudflare Turnstile
              </p>
              <p className="text-[11px] text-slate-500">
                Jika aktif & key lengkap, widget Cloudflare wajib diselesaikan saat Daftar dan Lupa Password.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 shrink-0 cursor-pointer rounded accent-orange-500"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Site Key (Publik)
              </label>
              <input
                type="text"
                value={siteKey}
                onChange={(e) => setSiteKey(e.target.value)}
                placeholder="Contoh: 0x4AAAAAAA..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Secret Key (Rahasia Server){' '}
                {meta.hasSecretKey && (
                  <span className="font-semibold text-emerald-700">
                    (Tersimpan ••••{meta.secretKeyLast4})
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showSecret ? 'text' : 'password'}
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder={
                    meta.hasSecretKey
                      ? 'Kosongkan jika tidak ingin mengubah Secret Key'
                      : 'Contoh: 0x4AAAAAAA...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  className="absolute inset-y-0 right-0 flex cursor-pointer items-center px-3 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan atau sembunyikan Secret Key"
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Tema Widget Turnstile
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as TurnstileTheme)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              >
                <option value="auto">Otomatis (mengikuti perangkat)</option>
                <option value="light">Terang (Light)</option>
                <option value="dark">Gelap (Dark)</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={!siteKey.trim()}
                onClick={() => setShowPreview((v) => !v)}
                className="w-full cursor-pointer rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-bold text-orange-800 transition-colors hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {showPreview ? 'Sembunyikan Pratinjau Widget' : 'Pratinjau Widget Cloudflare'}
              </button>
            </div>
          </div>

          {showPreview && siteKey.trim() && (
            <div className="rounded-2xl border border-dashed border-orange-300 bg-orange-50/40 p-4">
              <p className="mb-2 text-[11px] font-bold text-orange-900">
                Pratinjau Responsif (Mobile & Desktop)
              </p>
              <CloudflareTurnstileWidget
                siteKey={siteKey.trim()}
                theme={theme}
                onToken={() => {}}
              />
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-600">
            <p className="font-bold text-slate-800">Panduan singkat ambil key gratis:</p>
            <ol className="mt-1 list-inside list-decimal space-y-0.5">
              <li>
                Buka <strong>dash.cloudflare.com</strong> → menu <strong>Turnstile</strong> → klik{' '}
                <strong>Add widget</strong>.
              </li>
              <li>
                Masukkan domain website Anda (tambahkan juga <code>localhost</code> jika tes lokal),
                pilih mode <strong>Managed</strong>.
              </li>
              <li>
                Salin <strong>Site Key</strong> & <strong>Secret Key</strong> ke kolom di atas lalu
                klik <strong>Simpan Pengaturan</strong>.
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>

            {meta.hasSecretKey && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleClearSecret()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                Hapus Secret Key
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
