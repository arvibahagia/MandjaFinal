import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';
import type { TelegramNotificationSettings } from '../types';

export function TelegramBotSettingsCard() {
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [sendingRecap, setSendingRecap] = useState(false);
  const [settingWebhook, setSettingWebhook] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [chatId, setChatId] = useState('');
  const [botTokenInput, setBotTokenInput] = useState('');
  const [hasBotToken, setHasBotToken] = useState(false);
  const [tokenLast4, setTokenLast4] = useState('');
  const [source, setSource] = useState<'vault' | 'env' | 'none'>('none');
  const [notifyAllReports, setNotifyAllReports] = useState(false);
  const [notifyDisposisi, setNotifyDisposisi] = useState(true);
  const [notifySlaEscalation, setNotifySlaEscalation] = useState(true);
  const [notifyAttendance, setNotifyAttendance] = useState(false);
  const [notifyReviews, setNotifyReviews] = useState(true);
  const [notifyDailyRecap, setNotifyDailyRecap] = useState(true);
  const [webhookEnabled, setWebhookEnabled] = useState(false);

  const applySettings = (s: TelegramNotificationSettings) => {
    setEnabled(Boolean(s.enabled));
    setChatId(s.chatId || '');
    setHasBotToken(Boolean(s.hasBotToken));
    setTokenLast4(s.tokenLast4 || '');
    setSource(s.source || 'none');
    setNotifyAllReports(Boolean(s.notifyAllReports));
    setNotifyDisposisi(s.notifyDisposisi !== false);
    setNotifySlaEscalation(s.notifySlaEscalation !== false);
    setNotifyAttendance(Boolean(s.notifyAttendance));
    setNotifyReviews(s.notifyReviews !== false);
    setNotifyDailyRecap(s.notifyDailyRecap !== false);
    setWebhookEnabled(Boolean(s.webhookEnabled));
  };

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ settings: TelegramNotificationSettings }>(
        '/api/admin/telegram-settings'
      );
      applySettings(res.settings);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat pengaturan Telegram.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleSave = async () => {
    const ok = await confirm({
      title: 'Simpan Pengaturan Telegram Bot',
      message:
        'Apakah Anda yakin ingin menyimpan pengaturan notifikasi Telegram Bot ini? Token bot akan disimpan terenkripsi AES-256-GCM di server.',
      confirmLabel: 'Ya, Simpan',
      variant: 'primary',
    });
    if (!ok) return;

    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ settings: TelegramNotificationSettings }>(
        '/api/admin/telegram-settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            enabled,
            chatId: chatId.trim(),
            botToken: botTokenInput.trim() || undefined,
            notifyAllReports,
            notifyDisposisi,
            notifySlaEscalation,
            notifyAttendance,
            notifyReviews,
            notifyDailyRecap,
          }),
        }
      );
      applySettings(res.settings);
      setBotTokenInput('');
      setNotice({ kind: 'ok', text: 'Pengaturan Telegram Bot berhasil disimpan!' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan Telegram.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleClearToken = async () => {
    const ok = await confirm({
      title: 'Hapus Bot Token Tersimpan',
      message: 'Token Telegram Bot di vault server akan dihapus. Lanjutkan?',
      confirmLabel: 'Ya, Hapus',
      variant: 'danger',
    });
    if (!ok) return;

    setSaving(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ settings: TelegramNotificationSettings }>(
        '/api/admin/telegram-settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            enabled: false,
            chatId: chatId.trim(),
            clearBotToken: true,
            notifyAllReports,
            notifyDisposisi,
            notifySlaEscalation,
            notifyAttendance,
            notifyReviews,
            notifyDailyRecap,
          }),
        }
      );
      applySettings(res.settings);
      setNotice({ kind: 'ok', text: 'Bot Token berhasil dihapus dari vault server.' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus Bot Token.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/admin/telegram-test', {
        method: 'POST',
        body: JSON.stringify({
          botToken: botTokenInput.trim() || undefined,
          chatId: chatId.trim() || undefined,
        }),
      });
      setNotice({ kind: 'ok', text: res.message || 'Pesan tes berhasil dikirim!' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim pesan tes Telegram.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSendRecapNow = async () => {
    setSendingRecap(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/admin/telegram-recap-now',
        { method: 'POST' }
      );
      setNotice({ kind: 'ok', text: res.message || 'Rekap posko berhasil dikirim!' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengirim rekap ke Telegram.',
      });
    } finally {
      setSendingRecap(false);
    }
  };

  const handleSetupWebhook = async () => {
    const ok = await confirm({
      title: 'Aktifkan Perintah Bot 2 Arah',
      message:
        'Bot akan didaftarkan menerima perintah (/rekap, /darurat, /status, /piket, /absen) khusus dari Chat ID grup yang tersimpan. Pastikan APP_URL hosting menggunakan HTTPS. Lanjutkan?',
      confirmLabel: 'Ya, Aktifkan',
      variant: 'primary',
    });
    if (!ok) return;

    setSettingWebhook(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/admin/telegram-webhook/setup',
        { method: 'POST' }
      );
      setWebhookEnabled(true);
      setNotice({ kind: 'ok', text: res.message || 'Webhook bot aktif!' });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengaktifkan perintah bot.',
      });
    } finally {
      setSettingWebhook(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-600 text-white">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Notifikasi &amp; Bot Telegram (100% Gratis)
            </h3>
            <p className="text-[11px] text-slate-500">
              Foto bukti, tombol Maps/Tiket, alert absensi, rating warga, eskalasi SLA, rekap harian
              otomatis, &amp; perintah interaktif 2 arah.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {webhookEnabled && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800">
              <Bot className="h-3 w-3" />
              Webhook Aktif
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
              enabled && hasBotToken && chatId
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            {enabled && hasBotToken && chatId ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat pengaturan Telegram...
        </div>
      ) : (
        <div className="space-y-4">
          {notice && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                notice.kind === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              {notice.kind === 'ok' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-600"
            />
            <span>Aktifkan Notifikasi Otomatis ke Grup Telegram</span>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bot Token (dari @BotFather)
              </label>
              <input
                type="password"
                value={botTokenInput}
                onChange={(e) => setBotTokenInput(e.target.value)}
                placeholder={
                  hasBotToken
                    ? `Tersimpan (••••${tokenLast4 || '****'} · ${source === 'env' ? '.env' : 'vault'}) — kosongkan jika tidak diubah`
                    : 'Contoh: 123456789:AAH...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chat ID Grup / Channel Telegram
              </label>
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="Contoh: -1001234567890"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifyAllReports}
                onChange={(e) => setNotifyAllReports(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Semua laporan (+ foto &amp; tombol)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifyDisposisi}
                onChange={(e) => setNotifyDisposisi(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Alert disposisi petugas</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifySlaEscalation}
                onChange={(e) => setNotifySlaEscalation(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Alert eskalasi SLA otomatis</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifyAttendance}
                onChange={(e) => setNotifyAttendance(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Absen masuk/pulang/acara</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifyReviews}
                onChange={(e) => setNotifyReviews(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Rating &amp; ulasan warga</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={notifyDailyRecap}
                onChange={(e) => setNotifyDailyRecap(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-sky-600"
              />
              <span>Rekap harian (08:00 &amp; 19:00 WIB)</span>
            </label>
          </div>

          <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2.5 text-[11px] text-sky-900">
            <p className="font-bold">Perintah Bot 2 Arah (Setelah Webhook Aktif):</p>
            <p className="mt-0.5 font-mono text-[10.5px] text-sky-800">
              /rekap · /darurat · /status &lt;TIKET&gt; · /piket · /absen · /help
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-sky-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Simpan Pengaturan</span>
            </button>

            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100 disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Kirim Tes Pesan</span>
            </button>

            <button
              type="button"
              disabled={sendingRecap}
              onClick={handleSendRecapNow}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-50"
            >
              {sendingRecap ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BarChart3 className="h-3.5 w-3.5" />
              )}
              <span>Kirim Rekap Sekarang</span>
            </button>

            <button
              type="button"
              disabled={settingWebhook}
              onClick={handleSetupWebhook}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-900 transition-colors hover:bg-indigo-100 disabled:opacity-50"
            >
              {settingWebhook ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
              <span>{webhookEnabled ? 'Perbarui Webhook Bot' : 'Aktifkan Perintah Bot'}</span>
            </button>

            {source === 'vault' && hasBotToken && (
              <button
                type="button"
                disabled={saving}
                onClick={handleClearToken}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus Token</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
