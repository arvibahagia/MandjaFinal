import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, CheckCircle2, Loader2, Lock, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { KELURAHAN_LIST, type ChatSessionSummary, type Kelurahan, type PublicUser } from '../types';

export type ChatTransferTargetRole = 'cs' | 'super_admin' | 'admin_kelurahan';

export interface CitizenChatSessionInfo {
  status?: 'menunggu' | 'aktif' | 'ditutup' | null;
  handlerRole?: 'cs' | 'super_admin' | 'admin_kelurahan';
  handlerName?: string;
  handlerKelurahan?: Kelurahan;
  acceptedBy?: string;
  targetType?: 'kecamatan' | 'kelurahan';
  targetKelurahan?: Kelurahan;
}

export function getCitizenConnectedUnitLabel(info: CitizenChatSessionInfo): string {
  if (info.handlerRole === 'cs') return 'Customer Service Lapor Simandja (CS)';
  if (info.handlerRole === 'super_admin') return 'Admin Kecamatan Mandalajati';
  if (info.handlerRole === 'admin_kelurahan') {
    return info.handlerKelurahan
      ? `Admin Kelurahan ${info.handlerKelurahan}`
      : 'Admin Kelurahan';
  }
  if (info.acceptedBy) return info.acceptedBy;
  if (info.targetType === 'kelurahan' && info.targetKelurahan) {
    return `Admin Kelurahan ${info.targetKelurahan}`;
  }
  return 'Petugas Posko Kecamatan Mandalajati';
}

export function CitizenChatConnectionBanner({
  info,
  hasMessages,
  compact = false,
}: {
  info: CitizenChatSessionInfo;
  hasMessages: boolean;
  compact?: boolean;
}) {
  if (info.status === 'ditutup') return null;

  if (info.status === 'aktif') {
    const unitLabel = getCitizenConnectedUnitLabel(info);
    return (
      <div
        className={`flex items-start gap-2 border-b border-emerald-200/90 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-emerald-50 text-emerald-950 ${
          compact ? 'px-3 py-2 text-[11px]' : 'px-4 py-2.5 text-xs sm:px-6'
        }`}
      >
        <CheckCircle2
          className={`mt-0.5 shrink-0 text-emerald-700 ${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
        />
        <p className="min-w-0 leading-relaxed">
          Kamu terhubung dengan <strong>{unitLabel}</strong>. Silakan sampaikan laporan atau
          aspirasi kamu.
        </p>
      </div>
    );
  }

  if (info.status === 'menunggu' || hasMessages) {
    return (
      <div
        className={`flex items-center gap-2 border-b border-amber-200/90 bg-amber-50/95 text-amber-950 ${
          compact ? 'px-3 py-2 text-[11px]' : 'px-4 py-2.5 text-xs sm:px-6'
        }`}
      >
        <Loader2
          className={`shrink-0 animate-spin text-amber-700 ${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}`}
        />
        <p className="min-w-0 font-semibold">
          Menghubungkan ke petugas, silakan tunggu...
        </p>
      </div>
    );
  }

  return null;
}

export function getChatHandlerBadgeLabel(session: ChatSessionSummary): string | null {
  if (!session.handlerRole) return null;
  if (session.handlerRole === 'cs') return 'CS Layanan Pengaduan';
  if (session.handlerRole === 'super_admin') return 'Admin Kecamatan';
  return session.handlerKelurahan
    ? `Admin Kel. ${session.handlerKelurahan}`
    : 'Admin Kelurahan';
}

export function isChatSessionLockedForUser(
  session: ChatSessionSummary | null | undefined,
  user: Pick<PublicUser, 'role' | 'kelurahan'> | null | undefined
): boolean {
  if (!session || !user || !session.handlerRole) return false;
  if (user.role !== session.handlerRole) return true;
  if (user.role === 'admin_kelurahan') {
    return Boolean(
      session.handlerKelurahan && user.kelurahan !== session.handlerKelurahan
    );
  }
  return false;
}

export function ChatLockBanner({ session }: { session: ChatSessionSummary }) {
  const label = getChatHandlerBadgeLabel(session) || session.handlerName || 'petugas lain';
  return (
    <div className="flex shrink-0 items-start gap-2.5 border-t border-amber-200/90 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-900">
        <Lock className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 leading-relaxed">
        <p className="font-extrabold text-amber-950">
          Percakapan sedang ditangani oleh {label}
          {session.handlerName && session.handlerName !== label ? ` (${session.handlerName})` : ''}
        </p>
        <p className="text-[11px] text-amber-900/90">
          Anda tidak dapat membalas, menerima, atau menutup percakapan ini kecuali dialihkan kepada
          unit Anda oleh pemegang chat saat ini.
        </p>
      </div>
    </div>
  );
}

interface ChatTransferModalProps {
  open: boolean;
  session: ChatSessionSummary | null;
  currentUser: Pick<PublicUser, 'role' | 'kelurahan'> | null;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    targetRole: ChatTransferTargetRole;
    targetKelurahan?: Kelurahan;
    note?: string;
  }) => Promise<void> | void;
}

export function ChatTransferModal({
  open,
  session,
  currentUser,
  busy = false,
  onClose,
  onSubmit,
}: ChatTransferModalProps) {
  const defaultRole: ChatTransferTargetRole =
    currentUser?.role === 'cs' ? 'super_admin' : 'cs';
  const [targetRole, setTargetRole] = useState<ChatTransferTargetRole>(defaultRole);
  const [targetKelurahan, setTargetKelurahan] = useState<Kelurahan>(
    session?.targetKelurahan && KELURAHAN_LIST.includes(session.targetKelurahan)
      ? session.targetKelurahan
      : 'Jatihandap'
  );
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setTargetRole(currentUser?.role === 'cs' ? 'super_admin' : 'cs');
    setTargetKelurahan(
      session?.targetKelurahan && KELURAHAN_LIST.includes(session.targetKelurahan)
        ? session.targetKelurahan
        : currentUser?.role === 'admin_kelurahan' && currentUser.kelurahan === 'Jatihandap'
          ? 'Pasir Impun'
          : 'Jatihandap'
    );
    setNote('');
  }, [open, session?.sessionId, session?.targetKelurahan, currentUser?.role, currentUser?.kelurahan]);

  if (!open || !session) return null;

  const isSameUnit =
    targetRole === currentUser?.role &&
    (targetRole !== 'admin_kelurahan' || targetKelurahan === currentUser?.kelurahan);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSameUnit || busy) return;
    void onSubmit({
      targetRole,
      ...(targetRole === 'admin_kelurahan' ? { targetKelurahan } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-4"
        onClick={onClose}
      >
        <form
          onSubmit={handleFormSubmit}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200">
                <ArrowRightLeft className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Alihkan Percakapan Live Chat
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pelapor: <strong className="text-slate-800">{session.wargaName}</strong>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Tutup modal pengalihan chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700">Alihkan kepada:</p>
            <div className="grid gap-2">
              {currentUser?.role !== 'cs' && (
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors ${
                    targetRole === 'cs'
                      ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="transferRole"
                    checked={targetRole === 'cs'}
                    onChange={() => setTargetRole('cs')}
                    className="accent-emerald-700"
                  />
                  <span>Customer Service Lapor Simandja (CS)</span>
                </label>
              )}

              {currentUser?.role !== 'super_admin' && (
                <label
                  className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors ${
                    targetRole === 'super_admin'
                      ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="transferRole"
                    checked={targetRole === 'super_admin'}
                    onChange={() => setTargetRole('super_admin')}
                    className="accent-emerald-700"
                  />
                  <span>Admin Kecamatan Mandalajati</span>
                </label>
              )}

              <label
                className={`flex cursor-pointer items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors ${
                  targetRole === 'admin_kelurahan'
                    ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="transferRole"
                  checked={targetRole === 'admin_kelurahan'}
                  onChange={() => setTargetRole('admin_kelurahan')}
                  className="accent-emerald-700"
                />
                <span>Admin Kelurahan</span>
              </label>

              {targetRole === 'admin_kelurahan' && (
                <select
                  value={targetKelurahan}
                  onChange={(e) => setTargetKelurahan(e.target.value as Kelurahan)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  {KELURAHAN_LIST.filter(
                    (k) => !(currentUser?.role === 'admin_kelurahan' && currentUser.kelurahan === k)
                  ).map((k) => (
                    <option key={k} value={k}>
                      Kelurahan {k}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Catatan pengalihan (opsional)
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Warga menanyakan jadwal pelayanan di kelurahan..."
              className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy || isSameUnit}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-50"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {busy ? 'Mengalihkan...' : 'Alihkan Chat'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
