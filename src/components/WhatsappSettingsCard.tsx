import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MessageCircle,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';

type WhatsappProvider = 'fonnte' | 'wablas' | 'meta' | 'custom';

const KELURAHAN_NAMES = [
  'Pasir Impun',
  'Karangpamulang',
  'Jatihandap',
  'Sindangjaya',
] as const;

interface WhatsappGroupIds {
  semuanya?: string;
  kecamatan?: string;
  kelurahan?: Record<string, string>;
}

interface WhatsappSettingsResponse {
  enabled: boolean;
  provider: WhatsappProvider;
  apiUrl: string;
  phoneNumberId: string;
  hasApiKey: boolean;
  apiKeyLast4: string;
  source: 'dashboard' | 'env' | 'none';
  configured: boolean;
  activeForPublic: boolean;
  groupForwardEnabled?: boolean;
  groupIds?: WhatsappGroupIds;
  updatedAt?: string;
  updatedBy?: string;
}

const DEFAULT_URLS: Record<WhatsappProvider, string> = {
  fonnte: 'https://api.fonnte.com/send',
  wablas: 'https://jogja.wablas.com/api/send-message',
  meta: 'https://graph.facebook.com/v20.0',
  custom: '',
};

export function WhatsappSettingsCard() {
  const confirm = useConfirm();
  const [enabled, setEnabled] = useState(false);
  const [provider, setProvider] = useState<WhatsappProvider>('fonnte');
  const [apiUrl, setApiUrl] = useState(DEFAULT_URLS.fonnte);
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [groupForwardEnabled, setGroupForwardEnabled] = useState(false);
  const [groupSemuanya, setGroupSemuanya] = useState('');
  const [groupKecamatan, setGroupKecamatan] = useState('');
  const [groupKelurahan, setGroupKelurahan] = useState<Record<string, string>>({});
  const [testPhone, setTestPhone] = useState('');
  const [meta, setMeta] = useState<
    Pick<WhatsappSettingsResponse, 'hasApiKey' | 'apiKeyLast4' | 'source' | 'configured' | 'activeForPublic'>
  >({
    hasApiKey: false,
    apiKeyLast4: '',
    source: 'none',
    configured: false,
    activeForPublic: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<WhatsappSettingsResponse>('/api/admin/whatsapp-settings');
        setEnabled(Boolean(res.enabled));
        setProvider(res.provider || 'fonnte');
        setApiUrl(res.apiUrl || DEFAULT_URLS[res.provider || 'fonnte'] || '');
        setPhoneNumberId(res.phoneNumberId || '');
        setGroupForwardEnabled(Boolean(res.groupForwardEnabled));
        setGroupSemuanya(res.groupIds?.semuanya || '');
        setGroupKecamatan(res.groupIds?.kecamatan || '');
        setGroupKelurahan(res.groupIds?.kelurahan || {});
        setMeta({
          hasApiKey: res.hasApiKey,
          apiKeyLast4: res.apiKeyLast4,
          source: res.source,
          configured: res.configured,
          activeForPublic: res.activeForPublic,
        });
      } catch (e) {
        setErr((e as Error).message || 'Gagal memuat pengaturan WhatsApp API.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleProviderChange = (next: WhatsappProvider) => {
    setProvider(next);
    if (!apiUrl || Object.values(DEFAULT_URLS).includes(apiUrl)) {
      setApiUrl(DEFAULT_URLS[next]);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<WhatsappSettingsResponse>('/api/admin/whatsapp-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled,
          provider,
          apiUrl: apiUrl.trim(),
          phoneNumberId: phoneNumberId.trim(),
          groupForwardEnabled,
          groupIds: {
            semuanya: groupSemuanya.trim(),
            kecamatan: groupKecamatan.trim(),
            kelurahan: groupKelurahan,
          },
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      setApiKey('');
      setGroupForwardEnabled(Boolean(res.groupForwardEnabled));
      setGroupSemuanya(res.groupIds?.semuanya || '');
      setGroupKecamatan(res.groupIds?.kecamatan || '');
      setGroupKelurahan(res.groupIds?.kelurahan || {});
      setMeta({
        hasApiKey: res.hasApiKey,
        apiKeyLast4: res.apiKeyLast4,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
      });
      setMsg(
        res.activeForPublic
          ? 'Pengaturan WhatsApp API tersimpan & AKTIF. Update resi dan penerusan grup WA (jika dicentang) siap berjalan.'
          : 'Pengaturan WhatsApp & ID Grup tersimpan. Pengiriman otomatis akan aktif segera setelah API Key diisi dan diaktifkan.'
      );
    } catch (e) {
      setErr((e as Error).message || 'Gagal menyimpan pengaturan WhatsApp API.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    const ok = await confirm({
      title: 'Hapus API Key WhatsApp?',
      message:
        'Apakah Anda yakin ingin menghapus API Key WhatsApp tersimpan dan menonaktifkan fitur update resi WA?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<WhatsappSettingsResponse>('/api/admin/whatsapp-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: false,
          provider,
          apiUrl: apiUrl.trim(),
          phoneNumberId: phoneNumberId.trim(),
          clearApiKey: true,
        }),
      });
      setEnabled(false);
      setApiKey('');
      setMeta({
        hasApiKey: res.hasApiKey,
        apiKeyLast4: res.apiKeyLast4,
        source: res.source,
        configured: res.configured,
        activeForPublic: res.activeForPublic,
      });
      setMsg('API Key dihapus. Kolom No. WhatsApp otomatis disembunyikan dari form laporan masyarakat.');
    } catch (e) {
      setErr((e as Error).message || 'Gagal menghapus API Key.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!testPhone.trim()) {
      setErr('Masukkan nomor WhatsApp tujuan pengujian (contoh: 081234567890).');
      return;
    }
    setTesting(true);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch<{ message: string }>('/api/admin/whatsapp-settings/test', {
        method: 'POST',
        body: JSON.stringify({
          toPhone: testPhone.trim(),
          provider,
          apiUrl: apiUrl.trim(),
          phoneNumberId: phoneNumberId.trim(),
          ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        }),
      });
      setMsg(res.message || 'Pesan uji WhatsApp berhasil dikirim.');
    } catch (e) {
      setErr((e as Error).message || 'Pengujian pengiriman WhatsApp gagal.');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
        Memuat pengaturan WhatsApp API...
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-ink-900">
              Pengaturan WhatsApp API (Update Resi Otomatis)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Jika diaktifkan dan API Key terisi, kolom <strong>No. WhatsApp</strong> otomatis muncul di form laporan masyarakat dan pelapor menerima update resi/status langsung via WhatsApp.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
            meta.activeForPublic
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}
        >
          {meta.activeForPublic ? 'Aktif di Form Publik' : 'Nonaktif / Tersembunyi'}
        </span>
      </div>

      {msg && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
          {err}
        </div>
      )}

      <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
        <div>
          <p className="text-xs font-bold text-ink-900">Aktifkan Fitur Update Resi via WhatsApp</p>
          <p className="text-[11px] text-slate-500">
            Matikan untuk menyembunyikan kolom No. WhatsApp di form laporan masyarakat.
          </p>
        </div>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-4 w-4 accent-emerald-700"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-[11px] font-bold text-slate-600">Provider WhatsApp Gateway</span>
          <select
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as WhatsappProvider)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="fonnte">Fonnte (Ada Kuota Gratis / Trial)</option>
            <option value="wablas">Wablas (Ada Trial Gratis)</option>
            <option value="meta">Meta WhatsApp Cloud API (Gratis 1.000 percakapan/bln)</option>
            <option value="custom">Custom HTTP Webhook</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] font-bold text-slate-600">
            API URL Endpoint {provider === 'meta' ? '(opsional)' : ''}
          </span>
          <input
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder={DEFAULT_URLS[provider] || 'https://gateway-anda.com/api/send'}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </label>

        {provider === 'meta' && (
          <label className="block space-y-1 sm:col-span-2">
            <span className="text-[11px] font-bold text-slate-600">Phone Number ID (Meta Cloud API)</span>
            <input
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="Contoh: 123456789012345"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
            />
          </label>
        )}

        <label className="block space-y-1 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600">
              API Key / Token {meta.hasApiKey ? `(tersimpan: ••••${meta.apiKeyLast4})` : '(belum diisi)'}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
              <ShieldCheck className="h-3 w-3" /> Terenkripsi AES-256-GCM
            </span>
          </div>
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                meta.hasApiKey
                  ? 'Kosongkan jika tidak ingin mengubah API Key'
                  : 'Tempel API Key resmi dari provider pilihan Anda'
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-10 text-xs font-mono"
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title={showKey ? 'Sembunyikan' : 'Tampilkan'}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <label className="flex items-start justify-between gap-3 cursor-pointer">
          <div>
            <p className="text-xs font-bold text-ink-900">
              Penerusan Otomatis ke Grup WhatsApp
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Laporan kegiatan &amp; temuan kejadian anggota otomatis diteruskan ke Grup WA yang sesuai:
              Satgas Linmas ke <strong>Semuanya &amp; Kecamatan</strong>, anggota kelurahan ke{' '}
              <strong>Grup Kelurahan &amp; Semuanya</strong>.
            </p>
          </div>
          <input
            type="checkbox"
            checked={groupForwardEnabled}
            onChange={(e) => setGroupForwardEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700"
          />
        </label>

        {provider === 'meta' && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
            Meta WhatsApp Cloud API tidak mendukung pengiriman ke grup WA biasa. Pilih{' '}
            <strong>Fonnte</strong>, <strong>Wablas</strong>, atau <strong>Custom</strong> untuk fitur grup WA.
          </div>
        )}

        {!meta.configured && (
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
            API Key belum diisi. Anda tetap bisa mengisi &amp; menyimpan ID Grup WA sekarang; pengiriman otomatis akan langsung jalan begitu API Key diisi nanti.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600">
              ID Grup WA Semuanya (Gabungan)
            </span>
            <input
              value={groupSemuanya}
              onChange={(e) => setGroupSemuanya(e.target.value)}
              placeholder="120363xxxxxxxxx@g.us"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-bold text-slate-600">
              ID Grup WA Satgas Linmas (Kecamatan)
            </span>
            <input
              value={groupKecamatan}
              onChange={(e) => setGroupKecamatan(e.target.value)}
              placeholder="120363xxxxxxxxx@g.us"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
            />
          </label>
          {KELURAHAN_NAMES.map((kel) => (
            <label key={kel} className="block space-y-1">
              <span className="text-[11px] font-bold text-slate-600">
                ID Grup WA Kel. {kel}
              </span>
              <input
                value={groupKelurahan[kel] || ''}
                onChange={(e) =>
                  setGroupKelurahan((prev) => ({ ...prev, [kel]: e.target.value }))
                }
                placeholder="120363xxxxxxxxx@g.us"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed">
        <strong>Opsi API Resmi &amp; Gratis (Legal):</strong> Gunakan paket gratis/trial resmi dari{' '}
        <strong>Meta WhatsApp Cloud API</strong> (developers.facebook.com: kuota uji &amp; free tier bulanan),{' '}
        <strong>Fonnte</strong> (fonnte.com), atau <strong>Wablas</strong> (wablas.com). Sistem hanya menerima API Key yang sah dan menolak URL internal/privat.
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan WA'}
        </button>
        {meta.hasApiKey && meta.source === 'dashboard' && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleClearKey()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-bold text-rose-700 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus API Key
          </button>
        )}
      </div>

      <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row gap-2 sm:items-center">
        <input
          value={testPhone}
          onChange={(e) => setTestPhone(e.target.value)}
          placeholder="No. WA atau ID Grup (0812... / 120363...@g.us)"
          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
        />
        <button
          type="button"
          disabled={testing}
          onClick={() => void handleTest()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 px-4 py-2 text-xs font-bold text-emerald-800 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          {testing ? 'Mengirim...' : 'Kirim Tes WA'}
        </button>
      </div>
    </form>
  );
}
