import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  KeyRound,
  Lock,
  MessageCircle,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Siren,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';
import { TelegramBotSettingsCard } from './TelegramBotSettingsCard';
import { SmtpSettingsCard } from './SmtpSettingsCard';
import { WhatsappSettingsCard } from './WhatsappSettingsCard';
import { TurnstileSettingsCard } from './TurnstileSettingsCard';
import { GoogleOAuthSettingsCard } from './GoogleOAuthSettingsCard';
import { ThemeSettingsPanel } from './ThemeSettingsPanel';
import { PageTextsEditorPanel } from './PageTextsEditorPanel';
import {
  DEFAULT_SITE_CONFIG,
  notifySiteConfigUpdated,
  sanitizePublicHref,
} from '../lib/siteConfig';
import {
  JENIS_KEGIATAN_LIST,
  JENIS_LAPORAN_LIST,
  type ApiKeyEntryMeta,
  type CustomPageItem,
  type EmergencyPhoneCategory,
  type EmergencyPhoneItem,
  type OfficialChannelItem,
  type OperationalHourItem,
  type SiteConfig,
  type SocialLinkItem,
} from '../types';

type SubTab =
  | 'kontak'
  | 'darurat'
  | 'kategori'
  | 'halaman'
  | 'teks'
  | 'tema'
  | 'apikey'
  | 'google_oauth';

const SOCIAL_PLATFORMS = [
  'instagram',
  'facebook',
  'twitter',
  'youtube',
  'tiktok',
  'whatsapp',
  'telegram',
  'website',
];

const EMERGENCY_CATEGORIES: Array<{ value: EmergencyPhoneCategory; label: string }> = [
  { value: 'pemkot', label: 'Pemkot / Siaga' },
  { value: 'polisi', label: 'Kepolisian' },
  { value: 'damkar', label: 'Damkar' },
  { value: 'medis', label: 'Medis / PSC' },
  { value: 'sar', label: 'SAR / Bencana' },
  { value: 'listrik', label: 'Listrik / PLN' },
  { value: 'sosial', label: 'Sosial / Tagana' },
  { value: 'lainnya', label: 'Lainnya' },
];

export function SiteConfigManagerPanel({
  initialSubTab = 'kontak',
}: {
  initialSubTab?: SubTab;
} = {}) {
  const confirmAction = useConfirm();
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Site Config state
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [newJenisKegiatan, setNewJenisKegiatan] = useState('');
  const [newJenisLaporan, setNewJenisLaporan] = useState('');

  // Custom Pages state
  const [pages, setPages] = useState<CustomPageItem[]>([]);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pageForm, setPageForm] = useState({
    title: '',
    slug: '',
    category: 'Informasi',
    summary: '',
    content: '',
    showInFooter: true,
    showInNav: false,
    isPublished: true,
  });
  const [savingPage, setSavingPage] = useState(false);
  const [confirmDeletePageId, setConfirmDeletePageId] = useState<string | null>(null);

  // API Key Vault state
  const [apiKeys, setApiKeys] = useState<ApiKeyEntryMeta[]>([]);
  const [masterKeyConfigured, setMasterKeyConfigured] = useState(false);
  const [editingKeyName, setEditingKeyName] = useState<string | null>(null);
  const [editingKeyValue, setEditingKeyValue] = useState('');
  const [newKeyForm, setNewKeyForm] = useState({
    name: '',
    label: '',
    description: '',
    value: '',
  });
  const [savingKey, setSavingKey] = useState(false);
  const [confirmDeleteKeyName, setConfirmDeleteKeyName] = useState<string | null>(null);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfgRes, pagesRes, keysRes] = await Promise.all([
        apiFetch<{ siteConfig: SiteConfig }>('/api/site-config'),
        apiFetch<{ pages: CustomPageItem[] }>('/api/admin/custom-pages'),
        apiFetch<{ keys: ApiKeyEntryMeta[]; masterKeyConfigured: boolean }>('/api/admin/api-keys'),
      ]);
      if (cfgRes?.siteConfig) {
        setConfig({ ...DEFAULT_SITE_CONFIG, ...cfgRes.siteConfig });
      }
      if (Array.isArray(pagesRes?.pages)) {
        setPages(pagesRes.pages);
      }
      if (Array.isArray(keysRes?.keys)) {
        setApiKeys(keysRes.keys);
        setMasterKeyConfigured(Boolean(keysRes.masterKeyConfigured));
      }
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal memuat pengaturan situs dari server.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveSiteConfig = async () => {
    const confirmed = await confirmAction({
      title: 'Konfirmasi Simpan Konfigurasi',
      message: 'Apakah Anda yakin perubahan pengaturan website & jam layanan ini sudah benar?',
      confirmLabel: 'Ya, Simpan',
      variant: 'primary',
    });
    if (!confirmed) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ siteConfig: SiteConfig }>('/api/admin/site-config', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      if (res?.siteConfig) {
        setConfig(res.siteConfig);
        notifySiteConfigUpdated(res.siteConfig);
      } else {
        notifySiteConfigUpdated();
      }
      showNotice('ok', 'Pengaturan situs berhasil disimpan dan langsung aktif di website.');
    } catch (err) {
      showNotice(
        'err',
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan situs.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Channel helpers
  const addChannel = () => {
    const next: OfficialChannelItem = {
      id: `ch-${Date.now()}`,
      label: '',
      value: '',
      url: '',
      active: true,
    };
    setConfig((prev) => ({ ...prev, officialChannels: [...prev.officialChannels, next] }));
  };

  const updateChannel = (id: string, patch: Partial<OfficialChannelItem>) => {
    setConfig((prev) => ({
      ...prev,
      officialChannels: prev.officialChannels.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeChannel = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      officialChannels: prev.officialChannels.filter((c) => c.id !== id),
    }));
  };

  // Social helpers
  const addSocial = () => {
    const next: SocialLinkItem = {
      id: `soc-${Date.now()}`,
      platform: 'youtube',
      label: '',
      url: '',
      active: true,
    };
    setConfig((prev) => ({ ...prev, socialLinks: [...prev.socialLinks, next] }));
  };

  const updateSocial = (id: string, patch: Partial<SocialLinkItem>) => {
    setConfig((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const removeSocial = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      socialLinks: prev.socialLinks.filter((s) => s.id !== id),
    }));
  };

  // Emergency Phone helpers
  const addEmergencyPhone = () => {
    const next: EmergencyPhoneItem = {
      id: `em-${Date.now()}`,
      name: '',
      subtitle: '',
      primaryNumber: '',
      secondaryNumber: '',
      whatsappNumber: '',
      category: 'lainnya',
      active: true,
    };
    setConfig((prev) => ({ ...prev, emergencyPhones: [...prev.emergencyPhones, next] }));
  };

  const updateEmergencyPhone = (id: string, patch: Partial<EmergencyPhoneItem>) => {
    setConfig((prev) => ({
      ...prev,
      emergencyPhones: prev.emergencyPhones.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  };

  const removeEmergencyPhone = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      emergencyPhones: prev.emergencyPhones.filter((e) => e.id !== id),
    }));
  };

  // Operational Hours helpers
  const addOperationalHour = () => {
    const next: OperationalHourItem = {
      id: `op-${Date.now()}`,
      label: '',
      hours: '',
      note: '',
    };
    setConfig((prev) => ({ ...prev, operationalHours: [...prev.operationalHours, next] }));
  };

  const updateOperationalHour = (id: string, patch: Partial<OperationalHourItem>) => {
    setConfig((prev) => ({
      ...prev,
      operationalHours: prev.operationalHours.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    }));
  };

  const removeOperationalHour = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      operationalHours: prev.operationalHours.filter((o) => o.id !== id),
    }));
  };

  // Custom Pages handlers
  const resetPageForm = () => {
    setEditingPageId(null);
    setPageForm({
      title: '',
      slug: '',
      category: 'Informasi',
      summary: '',
      content: '',
      showInFooter: true,
      showInNav: false,
      isPublished: true,
    });
  };

  const handleEditPage = (p: CustomPageItem) => {
    setEditingPageId(p.id);
    setPageForm({
      title: p.title,
      slug: p.slug,
      category: p.category,
      summary: p.summary,
      content: p.content,
      showInFooter: p.showInFooter,
      showInNav: p.showInNav,
      isPublished: p.isPublished,
    });
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageForm.title.trim() || !pageForm.content.trim()) {
      showNotice('err', 'Judul dan isi halaman wajib diisi.');
      return;
    }
    setSavingPage(true);
    try {
      if (editingPageId) {
        const res = await apiFetch<{ page: CustomPageItem }>(
          `/api/admin/custom-pages/${encodeURIComponent(editingPageId)}`,
          { method: 'PUT', body: JSON.stringify(pageForm) }
        );
        setPages((prev) => prev.map((p) => (p.id === editingPageId ? res.page : p)));
        showNotice('ok', `Halaman "${res.page.title}" berhasil diperbarui.`);
      } else {
        const res = await apiFetch<{ page: CustomPageItem }>('/api/admin/custom-pages', {
          method: 'POST',
          body: JSON.stringify(pageForm),
        });
        setPages((prev) => [res.page, ...prev]);
        showNotice('ok', `Halaman baru "/halaman/${res.page.slug}" berhasil dibuat.`);
      }
      resetPageForm();
      notifySiteConfigUpdated();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan halaman.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleDeletePage = async (page: CustomPageItem) => {
    const confirmed = await confirmAction({
      title: 'Konfirmasi Hapus Halaman',
      message: `Apakah Anda yakin ingin menghapus halaman "${page.title}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;
    try {
      await apiFetch(`/api/admin/custom-pages/${encodeURIComponent(page.id)}`, {
        method: 'DELETE',
      });
      setPages((prev) => prev.filter((p) => p.id !== page.id));
      if (editingPageId === page.id) resetPageForm();
      notifySiteConfigUpdated();
      showNotice('ok', `Halaman "${page.title}" dihapus.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus halaman.');
    }
  };

  // API Key Vault handlers
  const refreshApiKeys = async () => {
    const keysRes = await apiFetch<{ keys: ApiKeyEntryMeta[]; masterKeyConfigured: boolean }>(
      '/api/admin/api-keys'
    );
    if (Array.isArray(keysRes?.keys)) {
      setApiKeys(keysRes.keys);
      setMasterKeyConfigured(Boolean(keysRes.masterKeyConfigured));
    }
  };

  const handleSaveExistingKey = async (name: string) => {
    const val = editingKeyValue.trim();
    if (val.length < 4) {
      showNotice('err', 'Nilai API Key minimal 4 karakter.');
      return;
    }
    setSavingKey(true);
    try {
      await apiFetch(`/api/admin/api-keys/${encodeURIComponent(name)}`, {
        method: 'PUT',
        body: JSON.stringify({ value: val }),
      });
      setEditingKeyName(null);
      setEditingKeyValue('');
      await refreshApiKeys();
      showNotice('ok', `API Key "${name}" disimpan terenkripsi di server.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menyimpan API Key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleAddCustomKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newKeyForm.name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]+/g, '_');
    if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(cleanName)) {
      showNotice('err', 'Nama key harus diawali huruf, huruf kapital/angka/underscore (min 3 karakter).');
      return;
    }
    if (newKeyForm.value.trim().length < 4) {
      showNotice('err', 'Nilai API Key minimal 4 karakter.');
      return;
    }
    setSavingKey(true);
    try {
      await apiFetch(`/api/admin/api-keys/${encodeURIComponent(cleanName)}`, {
        method: 'PUT',
        body: JSON.stringify({
          label: newKeyForm.label.trim() || cleanName,
          description: newKeyForm.description.trim(),
          value: newKeyForm.value.trim(),
        }),
      });
      setNewKeyForm({ name: '', label: '', description: '', value: '' });
      await refreshApiKeys();
      showNotice('ok', `API Key "${cleanName}" berhasil ditambahkan & dienkripsi.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menambahkan API Key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleDeleteKey = async (name: string) => {
    const confirmed = await confirmAction({
      title: 'Konfirmasi Hapus API Key',
      message: `Apakah Anda yakin ingin menghapus konfigurasi "${name}"?`,
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!confirmed) return;
    setSavingKey(true);
    try {
      await apiFetch(`/api/admin/api-keys/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      });
      await refreshApiKeys();
      showNotice('ok', `API Key "${name}" dihapus dari penyimpanan dashboard.`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Gagal menghapus API Key.');
    } finally {
      setSavingKey(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-xs font-semibold text-slate-600">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin text-emerald-700" />
        Memuat pengaturan situs, halaman, dan API key...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-tabs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              Pengaturan Situs, Halaman &amp; API Key
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Ubah WhatsApp, kanal resmi, sosmed, nomor darurat, jam operasional, halaman publik, dan API key server dari satu panel.
            </p>
          </div>
          {(subTab === 'kontak' ||
            subTab === 'darurat' ||
            subTab === 'kategori' ||
            subTab === 'teks' ||
            subTab === 'tema') && (
            <button
              type="button"
              onClick={handleSaveSiteConfig}
              disabled={saving}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {[
            { id: 'kontak' as const, label: 'Kontak & Sosmed', icon: Share2 },
            { id: 'darurat' as const, label: 'Darurat & Jam', icon: Siren },
            { id: 'kategori' as const, label: 'Jenis Laporan', icon: FileText },
            { id: 'halaman' as const, label: `Halaman (${pages.length})`, icon: FileText },
            { id: 'teks' as const, label: 'Teks & Elemen', icon: FileText },
            { id: 'tema' as const, label: 'Tema Website', icon: Palette },
            { id: 'google_oauth' as const, label: 'Login Google', icon: Globe },
            { id: 'apikey' as const, label: 'API Key Server', icon: KeyRound },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                subTab === id
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {feedback && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Tab edit teks & visibilitas elemen halaman (khusus superadmin) */}
      {subTab === 'teks' && <PageTextsEditorPanel config={config} setConfig={setConfig} />}

      {/* Tab tema website (khusus superadmin) */}
      {subTab === 'tema' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Tampilan Hero Beranda
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Tampilkan atau sembunyikan badge identitas Satgas Linmas di atas judul utama
                  halaman beranda. Klik <strong>Simpan Pengaturan</strong> di atas untuk menerapkan
                  perubahan.
                </p>
                {config.showHeroLiveBadge !== false && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-700/60 bg-ink-950 px-3 py-1.5">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-mint-400" aria-hidden="true" />
                    <span className="text-[11px] font-semibold tracking-wide text-slate-200">
                      Satgas Linmas Kecamatan Mandalajati
                    </span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <span className="text-xs font-semibold text-slate-700">
                  {config.showHeroLiveBadge !== false ? 'Ditampilkan' : 'Disembunyikan'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label="Tampilkan badge status di atas judul beranda"
                  aria-checked={config.showHeroLiveBadge !== false}
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      showHeroLiveBadge: prev.showHeroLiveBadge === false,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 sm:before:hidden ${
                    config.showHeroLiveBadge !== false ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      config.showHeroLiveBadge !== false ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <ThemeSettingsPanel />
        </div>
      )}

      {/* Tab 1: WhatsApp, kanal resmi, dan media sosial */}
      {subTab === 'kontak' && (
        <div className="space-y-5">
          {/* WhatsApp, Email, Alamat */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-emerald-700" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                WhatsApp Utama, Email &amp; Alamat Mako
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Nomor WhatsApp (Format 628...)
                </label>
                <input
                  type="text"
                  value={config.whatsappNumber}
                  onChange={(e) => setConfig((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  placeholder="62811131025"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Tampilan Nomor WA
                </label>
                <input
                  type="text"
                  value={config.whatsappDisplay}
                  onChange={(e) => setConfig((p) => ({ ...p, whatsappDisplay: e.target.value }))}
                  placeholder="0811 131 025"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Label Tombol WA
                </label>
                <input
                  type="text"
                  value={config.whatsappLabel}
                  onChange={(e) => setConfig((p) => ({ ...p, whatsappLabel: e.target.value }))}
                  placeholder="WhatsApp Piket"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Email Resmi
                </label>
                <input
                  type="email"
                  value={config.officialEmail}
                  onChange={(e) => setConfig((p) => ({ ...p, officialEmail: e.target.value }))}
                  placeholder="laporsimandja@gmail.com"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Alamat Markas Komando (Mako)
                </label>
                <input
                  type="text"
                  value={config.officialAddress}
                  onChange={(e) => setConfig((p) => ({ ...p, officialAddress: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Kanal Resmi */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-700" />
                <h3 className="font-display text-sm font-bold text-slate-900">Kanal Resmi</h3>
              </div>
              <button
                type="button"
                onClick={addChannel}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Kanal
              </button>
            </div>
            <div className="space-y-3">
              {config.officialChannels.map((ch) => (
                <div
                  key={ch.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-center"
                >
                  <input
                    type="text"
                    value={ch.label}
                    onChange={(e) => updateChannel(ch.id, { label: e.target.value })}
                    placeholder="Label (mis. Website Kecamatan)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={ch.value}
                    onChange={(e) => updateChannel(ch.id, { value: e.target.value })}
                    placeholder="Nilai tampil (mis. 0811... / @akun)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={ch.url}
                    onChange={(e) => updateChannel(ch.id, { url: e.target.value })}
                    placeholder="Link (https://..., mailto:, tel:)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-4"
                  />
                  <div className="flex items-center justify-end gap-2 sm:col-span-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={ch.active}
                        onChange={(e) => updateChannel(ch.id, { active: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      Aktif
                    </label>
                    <button
                      type="button"
                      onClick={() => removeChannel(ch.id)}
                      className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      aria-label="Hapus kanal"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Link Media Sosial */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-emerald-700" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Link Media Sosial
                </h3>
              </div>
              <button
                type="button"
                onClick={addSocial}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Sosmed
              </button>
            </div>
            <div className="space-y-3">
              {config.socialLinks.map((soc) => (
                <div
                  key={soc.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-center"
                >
                  <select
                    value={soc.platform}
                    onChange={(e) => updateSocial(soc.id, { platform: e.target.value })}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs capitalize sm:col-span-2"
                  >
                    {SOCIAL_PLATFORMS.map((plat) => (
                      <option key={plat} value={plat}>
                        {plat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={soc.label}
                    onChange={(e) => updateSocial(soc.id, { label: e.target.value })}
                    placeholder="Nama Sosmed (mis. YouTube)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="url"
                    value={soc.url}
                    onChange={(e) => updateSocial(soc.id, { url: e.target.value })}
                    placeholder="https://..."
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-5"
                  />
                  <div className="flex items-center justify-end gap-2 sm:col-span-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={soc.active}
                        onChange={(e) => updateSocial(soc.id, { active: e.target.checked })}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      Aktif
                    </label>
                    <button
                      type="button"
                      onClick={() => removeSocial(soc.id)}
                      className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      aria-label="Hapus sosmed"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Nomor darurat dan jam operasional */}
      {subTab === 'darurat' && (
        <div className="space-y-5">
          {/* Aturan Jam Piket Sistem (Absensi & Pengingat Otomatis) */}
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 p-4 shadow-xs sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-emerald-700" />
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Aturan Jam Piket Sistem (Absensi &amp; Pengingat Otomatis)
                  </h3>
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Perubahan di sini langsung memengaruhi jam buka/tutup absensi masuk &amp; pulang
                  serta waktu pengingat otomatis sebelum piket dimulai (format WIB).
                </p>
              </div>
            </div>

            {(() => {
              const sh = {
                pagiStart: '07:00',
                pagiEnd: '19:00',
                malamStart: '19:00',
                malamEnd: '07:00',
                nonShiftStart: '08:00',
                nonShiftEnd: '16:00',
                earlyClockInMinutes: 60,
                reminderBeforeMinutes: 60,
                ...(config.shiftHours || {}),
              };
              const setSh = (patch: Partial<typeof sh>) =>
                setConfig((prev) => ({
                  ...prev,
                  shiftHours: { ...sh, ...patch },
                }));

              return (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] font-bold text-emerald-900">Piket Pagi (P)</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-semibold text-slate-500">
                        Mulai
                        <input
                          type="time"
                          value={sh.pagiStart}
                          onChange={(e) => setSh({ pagiStart: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                      <label className="text-[10px] font-semibold text-slate-500">
                        Pulang
                        <input
                          type="time"
                          value={sh.pagiEnd}
                          onChange={(e) => setSh({ pagiEnd: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] font-bold text-rose-900">Piket Malam (M)</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-semibold text-slate-500">
                        Mulai
                        <input
                          type="time"
                          value={sh.malamStart}
                          onChange={(e) => setSh({ malamStart: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                      <label className="text-[10px] font-semibold text-slate-500">
                        Pulang
                        <input
                          type="time"
                          value={sh.malamEnd}
                          onChange={(e) => setSh({ malamEnd: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] font-bold text-sky-900">Non Shift (N)</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-semibold text-slate-500">
                        Mulai
                        <input
                          type="time"
                          value={sh.nonShiftStart}
                          onChange={(e) => setSh({ nonShiftStart: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                      <label className="text-[10px] font-semibold text-slate-500">
                        Pulang
                        <input
                          type="time"
                          value={sh.nonShiftEnd}
                          onChange={(e) => setSh({ nonShiftEnd: e.target.value })}
                          className="mt-0.5 w-full min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-sm text-slate-800 sm:text-xs"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-[11px] font-bold text-amber-900">Toleransi &amp; Pengingat</p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[10px] font-semibold text-slate-500">
                        Buka Awal (mnt)
                        <input
                          type="number"
                          min={0}
                          max={180}
                          value={sh.earlyClockInMinutes}
                          onChange={(e) =>
                            setSh({ earlyClockInMinutes: Math.max(0, Math.min(180, Number(e.target.value) || 0)) })
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-800"
                        />
                      </label>
                      <label className="text-[10px] font-semibold text-slate-500">
                        Pengingat (mnt)
                        <input
                          type="number"
                          min={15}
                          max={180}
                          value={sh.reminderBeforeMinutes}
                          onChange={(e) =>
                            setSh({ reminderBeforeMinutes: Math.max(15, Math.min(180, Number(e.target.value) || 60)) })
                          }
                          className="mt-0.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-xs text-slate-800"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Jam Operasional */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">Jam Operasional</h3>
              </div>
              <button
                type="button"
                onClick={addOperationalHour}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Jadwal
              </button>
            </div>
            <div className="space-y-3">
              {config.operationalHours.map((op) => (
                <div
                  key={op.id}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-center"
                >
                  <input
                    type="text"
                    value={op.label}
                    onChange={(e) => updateOperationalHour(op.id, { label: e.target.value })}
                    placeholder="Label (mis. Piket Siaga 24 Jam)"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={op.hours}
                    onChange={(e) => updateOperationalHour(op.id, { hours: e.target.value })}
                    placeholder="Shift / Jam Layanan"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-4"
                  />
                  <input
                    type="text"
                    value={op.note || ''}
                    onChange={(e) => updateOperationalHour(op.id, { note: e.target.value })}
                    placeholder="Catatan singkat"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-4"
                  />
                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeOperationalHour(op.id)}
                      className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                      aria-label="Hapus jam operasional"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Nomor Telepon Darurat */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Siren className="h-4 w-4 text-red-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Nomor Telepon Darurat
                </h3>
              </div>
              <button
                type="button"
                onClick={addEmergencyPhone}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Nomor Darurat
              </button>
            </div>
            <div className="space-y-3">
              {config.emergencyPhones.map((em) => (
                <div
                  key={em.id}
                  className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={em.name}
                      onChange={(e) => updateEmergencyPhone(em.id, { name: e.target.value })}
                      placeholder="Nama Instansi"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-4"
                    />
                    <select
                      value={em.category}
                      onChange={(e) =>
                        updateEmergencyPhone(em.id, {
                          category: e.target.value as EmergencyPhoneCategory,
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                    >
                      {EMERGENCY_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={em.primaryNumber}
                      onChange={(e) =>
                        updateEmergencyPhone(em.id, { primaryNumber: e.target.value })
                      }
                      placeholder="Nomor Utama (mis. 112)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                    />
                    <div className="flex items-center justify-end gap-2 sm:col-span-2">
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={em.active}
                          onChange={(e) => updateEmergencyPhone(em.id, { active: e.target.checked })}
                          className="rounded border-slate-300 text-emerald-700"
                        />
                        Aktif
                      </label>
                      <button
                        type="button"
                        onClick={() => removeEmergencyPhone(em.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                        aria-label="Hapus nomor darurat"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={em.subtitle}
                      onChange={(e) => updateEmergencyPhone(em.id, { subtitle: e.target.value })}
                      placeholder="Keterangan layanan"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-6"
                    />
                    <input
                      type="text"
                      value={em.secondaryNumber || ''}
                      onChange={(e) =>
                        updateEmergencyPhone(em.id, { secondaryNumber: e.target.value })
                      }
                      placeholder="No. Alternatif (opsional)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={em.whatsappNumber || ''}
                      onChange={(e) =>
                        updateEmergencyPhone(em.id, { whatsappNumber: e.target.value })
                      }
                      placeholder="WhatsApp (opsional)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs sm:col-span-3"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Kelola halaman */}
      {subTab === 'halaman' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleSavePage}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {editingPageId ? 'Edit Halaman' : 'Buat Halaman Baru'}
              </h3>
              {editingPageId && (
                <button
                  type="button"
                  onClick={resetPageForm}
                  className="cursor-pointer text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  Batal Edit
                </button>
              )}
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Judul Halaman
              </label>
              <input
                type="text"
                required
                value={pageForm.title}
                onChange={(e) => setPageForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Mis. Standar Operasional Prosedur (SOP)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Slug URL (opsional)
                </label>
                <input
                  type="text"
                  value={pageForm.slug}
                  onChange={(e) => setPageForm((p) => ({ ...p, slug: e.target.value }))}
                  placeholder="otomatis-dari-judul"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Kategori / Label
                </label>
                <input
                  type="text"
                  value={pageForm.category}
                  onChange={(e) => setPageForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Informasi"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Ringkasan Singkat
              </label>
              <input
                type="text"
                value={pageForm.summary}
                onChange={(e) => setPageForm((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Penjelasan singkat di bagian atas halaman..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Isi Halaman
              </label>
              <p className="mb-1.5 text-[10px] text-slate-500">
                Awali baris dengan &quot;## &quot; untuk subjudul atau &quot;- &quot; untuk daftar poin.
              </p>
              <textarea
                required
                rows={8}
                value={pageForm.content}
                onChange={(e) => setPageForm((p) => ({ ...p, content: e.target.value }))}
                placeholder={'## Tentang Layanan\nTulis informasi lengkap di sini...\n\n- Poin pertama\n- Poin kedua'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={pageForm.isPublished}
                  onChange={(e) => setPageForm((p) => ({ ...p, isPublished: e.target.checked }))}
                  className="rounded border-slate-300 text-emerald-700"
                />
                Publikasikan
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={pageForm.showInFooter}
                  onChange={(e) => setPageForm((p) => ({ ...p, showInFooter: e.target.checked }))}
                  className="rounded border-slate-300 text-emerald-700"
                />
                Tampil di Footer
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                <input
                  type="checkbox"
                  checked={pageForm.showInNav}
                  onChange={(e) => setPageForm((p) => ({ ...p, showInNav: e.target.checked }))}
                  className="rounded border-slate-300 text-emerald-700"
                />
                Tampil di Menu Atas
              </label>
            </div>
            <button
              type="submit"
              disabled={savingPage}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingPage
                ? 'Menyimpan...'
                : editingPageId
                  ? 'Perbarui Halaman'
                  : 'Terbitkan Halaman Baru'}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:col-span-6">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Daftar Halaman Kustom ({pages.length})
            </h3>
            {pages.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Belum ada halaman kustom. Gunakan formulir di samping untuk membuat halaman baru seperti SOP, Visi Misi, atau Panduan Warga.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pages.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">{p.title}</p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-emerald-700">
                          /halaman/{p.slug}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.isPublished
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {p.isPublished ? 'Publik' : 'Draf'}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEditPage(p)}
                        className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        Edit
                      </button>
                      {p.isPublished && (
                        <a
                          href={sanitizePublicHref(`/halaman/${p.slug}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Buka
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {confirmDeletePageId === p.id ? (
                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeletePageId(null);
                              void handleDeletePage(p);
                            }}
                            className="cursor-pointer rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                          >
                            Yakin Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePageId(null)}
                            className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePageId(p.id)}
                          className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DEDICATED TAB: GOOGLE OAUTH 2.0 LOGIN & REGISTER */}
      {subTab === 'google_oauth' && (
        <div className="space-y-5">
          <GoogleOAuthSettingsCard />
        </div>
      )}

      {/* TAB 4: ENCRYPTED SERVER API KEY VAULT */}
      {subTab === 'apikey' && (
        <div className="space-y-5">
          <GoogleOAuthSettingsCard />
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div className="space-y-1">
              <p className="font-bold">Penyimpanan API Key Terenkripsi (Sisi Server)</p>
              <p className="leading-relaxed text-emerald-900/90">
                Semua API Key yang dimasukkan di sini disimpan terenkripsi di database server dan{' '}
                <strong>tidak pernah dikirim kembali ke browser</strong>. Anda hanya melihat 4 karakter terakhir sebagai penanda.
                {!masterKeyConfigured && (
                  <>
                    {' '}
                    Untuk pengamanan tambahan saat produksi, Anda juga dapat mengisi{' '}
                    <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[10px]">
                      CONFIG_ENCRYPTION_KEY
                    </code>{' '}
                    pada environment hosting.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <h3 className="mb-3 font-display text-sm font-bold text-slate-900">
              Daftar API Key Sistem &amp; Kustom
            </h3>
            <div className="space-y-3">
              {apiKeys.map((k) => {
                const isEditing = editingKeyName === k.name;
                return (
                  <div
                    key={k.name}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-extrabold text-slate-900">
                            {k.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              k.source === 'dashboard'
                                ? 'bg-emerald-100 text-emerald-800'
                                : k.source === 'env'
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {k.source === 'dashboard'
                              ? 'Aktif (Dashboard)'
                              : k.source === 'env'
                                ? 'Aktif (Env Server)'
                                : 'Belum Diisi'}
                          </span>
                          {k.maskedPreview && (
                            <span className="font-mono text-[11px] font-semibold text-slate-600">
                              {k.maskedPreview}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-700">{k.label}</p>
                        <p className="text-[11px] text-slate-500">{k.description}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKeyName(isEditing ? null : k.name);
                            setEditingKeyValue('');
                          }}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:border-emerald-300 hover:text-emerald-800"
                        >
                          {isEditing ? 'Batal' : k.hasValue ? 'Ganti Key' : 'Isi Key'}
                        </button>
                        {k.source === 'dashboard' &&
                          (confirmDeleteKeyName === k.name ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteKeyName(null);
                                  void handleDeleteKey(k.name);
                                }}
                                disabled={savingKey}
                                className="cursor-pointer rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 disabled:opacity-60"
                              >
                                Yakin
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKeyName(null)}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKeyName(k.name)}
                              disabled={savingKey}
                              className="cursor-pointer rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                              aria-label={`Hapus ${k.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ))}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="password"
                          autoComplete="new-password"
                          value={editingKeyValue}
                          onChange={(e) => setEditingKeyValue(e.target.value)}
                          placeholder={`Masukkan nilai baru untuk ${k.name}`}
                          className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 font-mono text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveExistingKey(k.name)}
                          disabled={savingKey}
                          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Simpan Aman
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleAddCustomKey}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
          >
            <h3 className="font-display text-sm font-bold text-slate-900">
              Tambah API Key Baru
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Nama Variabel (Huruf Kapital)
                </label>
                <input
                  type="text"
                  required
                  value={newKeyForm.name}
                  onChange={(e) => setNewKeyForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="CONTOH: WABLAS_API_KEY"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700">
                  Label / Nama Layanan
                </label>
                <input
                  type="text"
                  value={newKeyForm.label}
                  onChange={(e) => setNewKeyForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder="Mis. Gateway Notifikasi WA"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Keterangan (opsional)
              </label>
              <input
                type="text"
                value={newKeyForm.description}
                onChange={(e) => setNewKeyForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Digunakan untuk layanan apa..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                Nilai API Key / Token
              </label>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={newKeyForm.value}
                onChange={(e) => setNewKeyForm((p) => ({ ...p, value: e.target.value }))}
                placeholder="Tempelkan API Key di sini..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingKey}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {savingKey ? 'Menyimpan...' : 'Tambahkan API Key'}
            </button>
          </form>

          <TelegramBotSettingsCard />
          <SmtpSettingsCard />
          <WhatsappSettingsCard />
          <TurnstileSettingsCard />
        </div>
      )}

      {subTab === 'kategori' && (() => {
        const kegiatanItems: string[] =
          Array.isArray(config.jenisKegiatanList) && config.jenisKegiatanList.length > 0
            ? config.jenisKegiatanList
            : [...JENIS_KEGIATAN_LIST];
        const laporanItems: string[] =
          Array.isArray(config.jenisLaporanList) && config.jenisLaporanList.length > 0
            ? config.jenisLaporanList
            : [...JENIS_LAPORAN_LIST];

        const addItem = (
          field: 'jenisKegiatanList' | 'jenisLaporanList',
          current: string[],
          rawValue: string,
          requiredLast: string,
          clearInput: () => void
        ) => {
          const clean = rawValue.trim().replace(/\s+/g, ' ').slice(0, 100);
          if (clean.length < 2) {
            showNotice('err', 'Nama jenis minimal 2 karakter.');
            return;
          }
          if (current.some((x) => x.toLowerCase() === clean.toLowerCase())) {
            showNotice('err', `"${clean}" sudah ada dalam daftar.`);
            return;
          }
          const withoutLast = current.filter((x) => x.toLowerCase() !== requiredLast.toLowerCase());
          const next = [...withoutLast, clean, requiredLast];
          setConfig((prev) => ({ ...prev, [field]: next }));
          clearInput();
        };

        const removeItem = (
          field: 'jenisKegiatanList' | 'jenisLaporanList',
          current: string[],
          target: string,
          requiredLast: string
        ) => {
          if (target.toLowerCase() === requiredLast.toLowerCase()) return;
          const next = current.filter((x) => x !== target);
          setConfig((prev) => ({ ...prev, [field]: next }));
        };

        return (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Jenis Laporan Kegiatan Anggota */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Jenis Laporan Kegiatan Anggota ({kegiatanItems.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Muncul pada form laporan kegiatan anggota, filter admin, dan rekap cetak. Klik{' '}
                  <strong>Simpan Pengaturan</strong> di atas agar perubahan aktif.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newJenisKegiatan}
                  onChange={(e) => setNewJenisKegiatan(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addItem('jenisKegiatanList', kegiatanItems, newJenisKegiatan, 'Lainnya', () =>
                        setNewJenisKegiatan('')
                      );
                    }
                  }}
                  placeholder="Contoh: Patroli Malam Gabungan"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addItem('jenisKegiatanList', kegiatanItems, newJenisKegiatan, 'Lainnya', () =>
                      setNewJenisKegiatan('')
                    )
                  }
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </div>
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {kegiatanItems.map((item) => {
                  const locked = item.toLowerCase() === 'lainnya';
                  return (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 truncate font-semibold text-slate-800">{item}</span>
                      {locked ? (
                        <span className="shrink-0 rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Wajib
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            removeItem('jenisKegiatanList', kegiatanItems, item, 'Lainnya')
                          }
                          className="shrink-0 cursor-pointer rounded-lg p-1 text-red-600 hover:bg-red-50 hover:text-red-800"
                          title={`Hapus "${item}"`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Jenis Laporan Masyarakat */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div>
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  Jenis Laporan Masyarakat ({laporanItems.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Muncul pada form pengaduan warga (`/buat-laporan`) dan statistik laporan. Klik{' '}
                  <strong>Simpan Pengaturan</strong> di atas agar perubahan aktif.
                </p>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newJenisLaporan}
                  onChange={(e) => setNewJenisLaporan(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addItem(
                        'jenisLaporanList',
                        laporanItems,
                        newJenisLaporan,
                        'Lainnya (Sebutkan)',
                        () => setNewJenisLaporan('')
                      );
                    }
                  }}
                  placeholder="Contoh: Gangguan Parkir Liar"
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addItem(
                      'jenisLaporanList',
                      laporanItems,
                      newJenisLaporan,
                      'Lainnya (Sebutkan)',
                      () => setNewJenisLaporan('')
                    )
                  }
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </div>
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                {laporanItems.map((item) => {
                  const locked = item.toLowerCase() === 'lainnya (sebutkan)';
                  return (
                    <div
                      key={item}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 truncate font-semibold text-slate-800">{item}</span>
                      {locked ? (
                        <span className="shrink-0 rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          Wajib
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            removeItem(
                              'jenisLaporanList',
                              laporanItems,
                              item,
                              'Lainnya (Sebutkan)'
                            )
                          }
                          className="shrink-0 cursor-pointer rounded-lg p-1 text-red-600 hover:bg-red-50 hover:text-red-800"
                          title={`Hapus "${item}"`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
