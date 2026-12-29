import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';

interface GoogleOAuthSettingsResponse {
  enabled: boolean;
  clientId: string;
  hasClientSecret: boolean;
  clientSecretLast4: string;
  redirectUri: string;
  defaultRedirectUri: string;
  source: 'dashboard' | 'env' | 'none';
  configured: boolean;
  activeForPublic: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export function GoogleOAuthSettingsCard() {
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [redirectUri, setRedirectUri] = useState('');
  const [copiedUri, setCopiedUri] = useState(false);
  const [meta, setMeta] = useState<
    Pick<
      GoogleOAuthSettingsResponse,
      | 'hasClientSecret'
      | 'clientSecretLast4'
      | 'defaultRedirectUri'
      | 'source'
      | 'configured'
      | 'activeForPublic'
      | 'updatedAt'
      | 'updatedBy'
    >
  >({
    hasClientSecret: false,
    clientSecretLast4: '',
    defaultRedirectUri: '',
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
        const res = await apiFetch<GoogleOAuthSettingsResponse>('/api/admin/google-oauth-settings');
        setEnabled(Boolean(res.enabled));
        setClientId(res.clientId || '');
        setRedirectUri(res.redirectUri || '');
        setMeta({
          hasClientSecret: res.hasClientSecret,
          clientSecretLast4: res.clientSecretLast4,
          defaultRedirectUri: res.defaultRedirectUri,
          source: res.source,
          configured: res.configured,
          activeForPublic: res.activeForPublic,
          updatedAt: res.updatedAt,
          updatedBy: res.updatedBy,
        });
      } catch (e) {
        setErr((e as Error).message || 'Gagal memuat pengaturan Google OAuth.');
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
      const res = await apiFetch<GoogleOAuthSettingsResponse>('/api/admin/google-oauth-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          clientId: clientId.trim(),
          redirectUri: redirectUri.trim(),
          ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
        }),
      });
      setClientSecret('');
      setMeta({
        hasClientSecret: res.hasClientSecret,
        clientSecretLast4: res.clientSecretLast4,
        defaultRedirectUri: res.defaultRedirectUri,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
        updatedAt: res.updatedAt,
        updatedBy: res.updatedBy,
      });
      setMsg(
        res.activeForPublic
          ? 'Google OAuth tersimpan & AKTIF pada halaman Masuk dan Daftar.'
          : 'Pengaturan Google OAuth tersimpan (nonaktif atau Client ID / Secret belum lengkap).'
      );
    } catch (e) {
      setErr((e as Error).message || 'Gagal menyimpan pengaturan Google OAuth.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async () => {
    const ok = await confirm({
      title: 'Hapus Client Secret Google?',
      message:
        'Apakah Anda yakin ingin menghapus Client Secret Google OAuth tersimpan dan menonaktifkan masuk/daftar dengan Google?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<GoogleOAuthSettingsResponse>('/api/admin/google-oauth-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: false,
          clientId: clientId.trim(),
          redirectUri: redirectUri.trim(),
          clearClientSecret: true,
        }),
      });
      setEnabled(false);
      setClientSecret('');
      setMeta({
        hasClientSecret: res.hasClientSecret,
        clientSecretLast4: res.clientSecretLast4,
        defaultRedirectUri: res.defaultRedirectUri,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
        updatedAt: res.updatedAt,
        updatedBy: res.updatedBy,
      });
      setMsg('Client Secret Google berhasil dihapus dan fitur dinonaktifkan.');
    } catch (e) {
      setErr((e as Error).message || 'Gagal menghapus Client Secret Google.');
    } finally {
      setSaving(false);
    }
  };

  const activeCallbackUrl = redirectUri.trim() || meta.defaultRedirectUri;

  const handleCopyRedirect = async () => {
    if (!activeCallbackUrl) return;
    try {
      await navigator.clipboard.writeText(activeCallbackUrl);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm">
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Masuk &amp; Daftar dengan Google (OAuth 2.0)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Izinkan warga mendaftar dan masuk memakai akun Google di halaman{' '}
              <strong>Daftar</strong> dan <strong>Masuk</strong> tanpa duplikasi akun.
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
          Memuat pengaturan Google OAuth...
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

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Aktifkan Masuk &amp; Daftar dengan Google
              </p>
              <p className="text-[11px] text-slate-500">
                Saat aktif &amp; kredensial lengkap, tombol <strong>Sign in with Google</strong> tampil di halaman Masuk dan Daftar.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-5 w-5 shrink-0 cursor-pointer rounded accent-emerald-700"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="go-client-id"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Google Client ID
              </label>
              <input
                id="go-client-id"
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="xxxxx.apps.googleusercontent.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="go-client-secret"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Google Client Secret{' '}
                {meta.hasClientSecret && (
                  <span className="font-normal text-emerald-700">
                    (tersimpan ·•••{meta.clientSecretLast4})
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  id="go-client-secret"
                  type={showSecret ? 'text' : 'password'}
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={
                    meta.hasClientSecret
                      ? 'Kosongkan jika tidak ingin mengubah'
                      : 'GOCSPX-...'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  aria-label={showSecret ? 'Sembunyikan Client Secret' : 'Tampilkan Client Secret'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 hover:text-slate-700"
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="go-redirect-uri"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Redirect URI Kustom <span className="font-normal text-slate-500">(Opsional)</span>
            </label>
            <input
              id="go-redirect-uri"
              type="url"
              value={redirectUri}
              onChange={(e) => setRedirectUri(e.target.value)}
              placeholder={meta.defaultRedirectUri || 'https://domain-anda.com/api/auth/google/callback'}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            {activeCallbackUrl && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <span className="min-w-0 truncate">
                  Authorized Redirect URI: <code className="font-mono font-semibold text-slate-900">{activeCallbackUrl}</code>
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyRedirect()}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Copy className="h-3 w-3" />
                  {copiedUri ? 'Disalin' : 'Salin URI'}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="text-[11px] text-slate-500">
              {meta.updatedAt && (
                <span>
                  Terakhir diperbarui: {new Date(meta.updatedAt).toLocaleString('id-ID')}
                  {meta.updatedBy ? ` oleh ${meta.updatedBy}` : ''}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {meta.hasClientSecret && meta.source === 'dashboard' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleClearSecret()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus Secret
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-ink-950 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-ink-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
