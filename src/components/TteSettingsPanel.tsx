import React, { useEffect, useState } from 'react';
import { BadgeCheck, Building2, CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo } from '../lib/api';
import { KELURAHAN_LIST, Kelurahan, PublicUser, TteSettings, TteSignatory } from '../types';

interface TteSettingsPanelProps {
  user: PublicUser;
}

interface SignatoryCardProps {
  badgeLabel: string;
  heading: string;
  description: string;
  value: TteSignatory;
  defaultTitle: string;
  fallbackName?: string;
  saving: boolean;
  accent?: 'emerald' | 'slate';
  onSave: (next: { title: string; name: string; nip: string; enabled: boolean }) => Promise<void>;
}

function SignatoryEditorCard({
  badgeLabel,
  heading,
  description,
  value,
  defaultTitle,
  fallbackName = '',
  saving,
  accent = 'slate',
  onSave,
}: SignatoryCardProps) {
  const [title, setTitle] = useState(value.title || defaultTitle);
  const [name, setName] = useState(value.name || fallbackName);
  const [nip, setNip] = useState(value.nip || '');
  const [enabled, setEnabled] = useState(value.enabled !== false);

  useEffect(() => {
    setTitle(value.title || defaultTitle);
    setName(value.name || fallbackName);
    setNip(value.nip || '');
    setEnabled(value.enabled !== false);
  }, [value.title, value.name, value.nip, value.enabled, value.updatedAt, defaultTitle, fallbackName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      title: title.trim(),
      name: name.trim(),
      nip: nip.trim(),
      enabled,
    });
  };

  const isPrimary = accent === 'emerald';

  return (
    <form
      onSubmit={handleSubmit}
      className={`min-w-0 rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isPrimary
          ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white shadow-sm'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <span
            className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
              isPrimary
                ? 'bg-emerald-900 text-mint-200'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {isPrimary ? (
              <ShieldCheck className="h-3 w-3 shrink-0" />
            ) : (
              <Building2 className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate">{badgeLabel}</span>
          </span>
          <h3 className="font-display break-words text-sm sm:text-base font-extrabold text-slate-900">
            {heading}
          </h3>
          <p className="break-words text-xs leading-relaxed text-slate-600">{description}</p>
        </div>

        <label className="flex shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded accent-emerald-800"
          />
          <span className="whitespace-nowrap text-[11px] font-bold text-slate-800">
            {enabled ? 'TTE Aktif' : 'TTE Nonaktif'}
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 sm:col-span-2">
          <label className="mb-1 block text-[11px] font-bold text-slate-700">
            Jabatan Penandatangan <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={defaultTitle}
            className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-[11px] font-bold text-slate-700">
            Nama Lengkap &amp; Gelar <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: H. AHMAD FAUZI, S.Sos"
            className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>

        <div className="min-w-0">
          <label className="mb-1 block text-[11px] font-bold text-slate-700">
            NIP Pejabat
          </label>
          <input
            type="text"
            maxLength={80}
            value={nip}
            onChange={(e) => setNip(e.target.value)}
            placeholder="Contoh: NIP. 19750101 200003 1 001"
            className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>
      </div>

      {/* Live Preview Box */}
      <div className="min-w-0 rounded-xl border border-dashed border-emerald-200 bg-slate-50/90 p-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
              Pratinjau Tanda Tangan Dokumen &amp; KTA
            </p>
            <p className="break-words text-xs font-semibold text-slate-700">
              {title.trim() || defaultTitle}
            </p>
            <p className="font-display break-words text-sm font-extrabold text-slate-950">
              {name.trim() || '(Belum diisi)'}
            </p>
            <p className="break-all font-mono text-[11px] text-slate-600">
              {nip.trim() || 'NIP belum dicantumkan'}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-start sm:items-end gap-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                enabled
                  ? 'border-emerald-200 bg-emerald-100 text-emerald-900'
                  : 'border-slate-300 bg-slate-200 text-slate-700'
              }`}
            >
              <BadgeCheck className="h-3 w-3 shrink-0" />
              {enabled ? 'TTE Elektronik Aktif' : 'TTE Dinonaktifkan'}
            </span>
            {value.updatedAt && (
              <span className="break-words text-[10px] text-slate-500 sm:text-right">
                Diperbarui {formatDateIndo(value.updatedAt)}
                {value.updatedBy ? ` · ${value.updatedBy}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span className="break-words">
            Otomatis sinkron ke Jadwal Piket, KTA, dan Rekap PDF sesuai wilayah.
          </span>
        </span>
        <button
          type="submit"
          disabled={saving}
          className={`inline-flex w-full sm:w-auto shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
            isPrimary
              ? 'bg-emerald-900 hover:bg-emerald-950'
              : 'bg-ink-950 hover:bg-ink-800'
          }`}
        >
          <Save className="h-3.5 w-3.5 shrink-0" />
          {saving ? 'Menyimpan...' : 'Simpan Data & TTE'}
        </button>
      </div>
    </form>
  );
}

export function TteSettingsPanel({ user }: TteSettingsPanelProps) {
  const { tteSettings, refreshTteSettings, showAuthToast } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const ownKelurahan = user.kelurahan;

  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    void refreshTteSettings();
  }, [refreshTteSettings]);

  const handleSaveKecamatan = async (payload: {
    title: string;
    name: string;
    nip: string;
    enabled: boolean;
  }) => {
    if (!payload.title || !payload.name) {
      showAuthToast({
        type: 'error',
        title: 'Data Belum Lengkap',
        message: 'Jabatan dan Nama Lengkap Kasi Trantib wajib diisi.',
      });
      return;
    }
    setSavingKey('kecamatan');
    try {
      await apiFetch<{ tteSettings: TteSettings }>('/api/tte-settings/kecamatan', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await refreshTteSettings();
      showAuthToast({
        type: 'success',
        title: 'Data Kasi Trantib & TTE Tersimpan',
        message:
          'Perubahan Kasi Trantib berhasil disimpan dan otomatis diterapkan pada KTA & jadwal Kecamatan.',
      });
    } catch (err) {
      showAuthToast({
        type: 'error',
        title: 'Gagal Menyimpan Data',
        message: (err as Error).message || 'Tidak dapat menyimpan data Kasi Trantib.',
      });
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveKelurahan = async (
    kel: Kelurahan,
    payload: { title: string; name: string; nip: string; enabled: boolean }
  ) => {
    if (!payload.title || !payload.name) {
      showAuthToast({
        type: 'error',
        title: 'Data Belum Lengkap',
        message: `Jabatan dan Nama Lengkap Kasi Pemerintahan Kel. ${kel} wajib diisi.`,
      });
      return;
    }
    setSavingKey(kel);
    try {
      await apiFetch<{ tteSettings: TteSettings }>(
        `/api/tte-settings/kelurahan/${encodeURIComponent(kel)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      );
      await refreshTteSettings();
      showAuthToast({
        type: 'success',
        title: `Data Kasi Pemerintahan Kel. ${kel} Tersimpan`,
        message: `TTE elektronik jadwal piket & KTA Kelurahan ${kel} telah diperbarui secara otomatis.`,
      });
    } catch (err) {
      showAuthToast({
        type: 'error',
        title: 'Gagal Menyimpan Data',
        message:
          (err as Error).message || `Tidak dapat menyimpan data Kasi Pemerintahan Kel. ${kel}.`,
      });
    } finally {
      setSavingKey(null);
    }
  };

  if (isSuperAdmin) {
    return (
      <div className="min-w-0 space-y-5">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-1.5">
          <h2 className="font-display break-words text-base sm:text-lg font-extrabold text-slate-900">
            Pengaturan Data Kasi Trantib &amp; TTE Elektronik
          </h2>
          <p className="break-words text-xs leading-relaxed text-slate-600">
            Perubahan di sini langsung berlaku pada <strong>TTE Elektronik Jadwal Piket</strong>,{' '}
            <strong>KTA Anggota</strong>, dan <strong>Rekap Laporan PDF</strong>. Jadwal &amp; KTA
            tingkat Kecamatan memakai TTE Kasi Trantib Kecamatan, sedangkan Jadwal &amp; KTA tiap
            Kelurahan memakai TTE Kasi Pemerintahan kelurahan masing-masing.
          </p>
        </div>

        <SignatoryEditorCard
          badgeLabel="Tingkat Kecamatan"
          heading="Kasi Trantib Kecamatan Mandalajati"
          description="Digunakan sebagai penandatangan resmi & TTE Elektronik untuk KTA Satgas Linmas Kecamatan serta Jadwal Piket Kecamatan."
          value={tteSettings.kecamatan}
          defaultTitle="Kasi. Trantib Kec. Mandalajati"
          saving={savingKey === 'kecamatan'}
          accent="emerald"
          onSave={handleSaveKecamatan}
        />

        <div className="min-w-0 space-y-3">
          <div className="px-0.5">
            <h3 className="font-display break-words text-sm sm:text-base font-extrabold text-slate-900">
              Data Kasi Pemerintahan &amp; TTE Tiap Kelurahan
            </h3>
            <p className="break-words text-xs text-slate-600">
              Admin masing-masing kelurahan juga dapat memperbarui data Kasi Pemerintahan mereka
              sendiri melalui dashboard kelurahan.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {KELURAHAN_LIST.map((kel) => (
              <SignatoryEditorCard
                key={kel}
                badgeLabel={`Kelurahan ${kel}`}
                heading={`Kasi Pemerintahan Kel. ${kel}`}
                description={`TTE Elektronik otomatis untuk Jadwal Piket & KTA Satlinmas / Linmas RW Kelurahan ${kel}.`}
                value={tteSettings.kelurahan[kel]}
                defaultTitle={`Kasi. Pemerintahan Kel. ${kel}`}
                saving={savingKey === kel}
                accent="slate"
                onSave={(payload) => handleSaveKelurahan(kel, payload)}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!ownKelurahan) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs font-semibold text-amber-900">
        Akun Admin Kelurahan ini belum memiliki wilayah kelurahan yang terdaftar. Hubungi Super
        Admin Kecamatan untuk melengkapi data wilayah.
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-1.5">
        <h2 className="font-display break-words text-base sm:text-lg font-extrabold text-slate-900">
          Data Kasi Pemerintahan &amp; TTE Elektronik — Kel. {ownKelurahan}
        </h2>
        <p className="break-words text-xs leading-relaxed text-slate-600">
          Perbarui nama, jabatan, dan NIP Kasi Pemerintahan Kelurahan {ownKelurahan}. Data ini
          otomatis digunakan sebagai <strong>TTE Elektronik</strong> pada seluruh{' '}
          <strong>Jadwal Piket Kelurahan {ownKelurahan}</strong>,{' '}
          <strong>KTA Satlinmas / Linmas RW Kelurahan {ownKelurahan}</strong>, serta{' '}
          <strong>Rekap PDF Kelurahan</strong>.
        </p>
      </div>

      <SignatoryEditorCard
        badgeLabel={`Admin Wilayah · Kel. ${ownKelurahan}`}
        heading={`Kasi Pemerintahan Kel. ${ownKelurahan}`}
        description={`Dashboard admin Kelurahan ${ownKelurahan} terhubung langsung ke penandatangan TTE elektronik kelurahan Anda.`}
        value={tteSettings.kelurahan[ownKelurahan]}
        defaultTitle={`Kasi. Pemerintahan Kel. ${ownKelurahan}`}
        fallbackName={user.namaLengkap || ''}
        saving={savingKey === ownKelurahan}
        accent="emerald"
        onSave={(payload) => handleSaveKelurahan(ownKelurahan, payload)}
      />
    </div>
  );
}
