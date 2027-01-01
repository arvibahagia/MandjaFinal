import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { useConfirm } from './ConfirmProvider';
import { apiFetch } from '../lib/api';
import { AccountStatus, PublicUser, UserRole } from '../types';

interface CsAccountManagerPanelProps {
  currentUserRole: UserRole;
  onNotifyOk: (msg: string) => void;
  onNotifyErr: (msg: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  pelapor: 'Pelapor / Warga',
  anggota: 'Anggota',
  admin_kelurahan: 'Admin Kelurahan',
  cs: 'Customer Service',
  super_admin: 'Super Admin',
};

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  pelapor: 'bg-slate-100 text-slate-700 border-slate-200',
  anggota: 'bg-sky-50 text-sky-800 border-sky-200',
  admin_kelurahan: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  cs: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  super_admin: 'bg-amber-50 text-amber-900 border-amber-300',
};

export function CsAccountManagerPanel({
  currentUserRole,
  onNotifyOk,
  onNotifyErr,
}: CsAccountManagerPanelProps) {
  const confirm = useConfirm();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<string>('Semua');
  const [filterStatus, setFilterStatus] = useState<string>('Semua');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Edit modal state
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [editNama, setEditNama] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editNoHp, setEditNoHp] = useState('');
  const [editStatus, setEditStatus] = useState<AccountStatus>('Aktif');
  const [editEmailVerified, setEditEmailVerified] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [showEditPass, setShowEditPass] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  // Reset result modal (shows 6-digit code or fallback reset link)
  const [resetResult, setResetResult] = useState<{
    title: string;
    subtitle: string;
    value: string;
    label: string;
    expiresAt?: string;
  } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: PublicUser[] }>('/api/admin/users', {
        cache: 'no-store',
      });
      setUsers(Array.isArray(res.users) ? res.users : []);
    } catch (err) {
      onNotifyErr((err as Error).message || 'Gagal memuat daftar akun pengguna.');
    } finally {
      setLoading(false);
    }
  }, [onNotifyErr]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filterRole !== 'Semua' && u.role !== filterRole) return false;
      const st = u.status || 'Aktif';
      if (filterStatus !== 'Semua' && st !== filterStatus) return false;
      if (!q) return true;
      return (
        (u.namaLengkap || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.noHp || '').toLowerCase().includes(q) ||
        (u.nik || '').toLowerCase().includes(q)
      );
    });
  }, [users, search, filterRole, filterStatus]);

  const stats = useMemo(() => {
    const total = users.length;
    const unverified = users.filter((u) => !u.emailVerified).length;
    const inactive = users.filter((u) => (u.status || 'Aktif') !== 'Aktif').length;
    const pelapor = users.filter((u) => u.role === 'pelapor').length;
    return { total, unverified, inactive, pelapor };
  }, [users]);

  const isProtected = (u: PublicUser) =>
    currentUserRole === 'cs' && u.role === 'super_admin';

  const openEditModal = (u: PublicUser) => {
    if (isProtected(u)) return;
    setEditingUser(u);
    setEditNama(u.namaLengkap || '');
    setEditUsername(u.username || '');
    setEditEmail(u.email || '');
    setEditNoHp(u.noHp || '');
    setEditStatus(u.status || 'Aktif');
    setEditEmailVerified(Boolean(u.emailVerified));
    setEditPassword('');
    setShowEditPass(false);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || editSaving) return;
    setEditError('');
    if (editPassword.trim()) {
      const pw = editPassword;
      if (pw.length < 8 || !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw)) {
        setEditError(
          'Sandi sementara minimal 8 karakter dan mengandung huruf besar, huruf kecil, serta angka.'
        );
        return;
      }
    }
    setEditSaving(true);
    try {
      const res = await apiFetch<{ user: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(editingUser.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            namaLengkap: editNama.trim(),
            username: editUsername.trim().toLowerCase(),
            email: editEmail.trim().toLowerCase(),
            noHp: editNoHp.trim(),
            status: editStatus,
            emailVerified: editEmailVerified,
            ...(editPassword.trim() ? { password: editPassword } : {}),
          }),
        }
      );
      setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
      setEditingUser(null);
      onNotifyOk(
        `Akun @${res.user.username} berhasil diperbarui${editPassword.trim() ? ' (termasuk sandi sementara)' : ''}.`
      );
    } catch (err) {
      setEditError((err as Error).message || 'Gagal menyimpan perubahan akun.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleQuickVerify = async (u: PublicUser) => {
    if (isProtected(u) || busyId) return;
    setBusyId(u.id);
    try {
      const res = await apiFetch<{ user: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(u.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ emailVerified: true, status: 'Aktif' }),
        }
      );
      setUsers((prev) => prev.map((item) => (item.id === res.user.id ? res.user : item)));
      onNotifyOk(`Akun @${res.user.username} berhasil diaktifkan dan diverifikasi.`);
    } catch (err) {
      onNotifyErr((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSendResetEmail = async (u: PublicUser) => {
    if (isProtected(u) || busyId) return;
    const ok = await confirm({
      title: 'Kirim Tautan Reset Password?',
      message: `Sistem akan membuat tautan reset password baru dan mengirimkannya ke ${u.email} untuk akun @${u.username}.`,
      confirmLabel: 'Kirim Tautan',
      cancelLabel: 'Batal',
      variant: 'primary',
    });
    if (!ok) return;
    setBusyId(u.id);
    try {
      const res = await apiFetch<{
        emailSent: boolean;
        email: string;
        resetUrl?: string;
        expiresAt?: string;
        message: string;
      }>(`/api/admin/users/${encodeURIComponent(u.id)}/send-reset-email`, {
        method: 'POST',
      });
      if (res.emailSent) {
        onNotifyOk(res.message);
      } else if (res.resetUrl) {
        setResetResult({
          title: 'Tautan Reset Password Siap',
          subtitle: `SMTP belum aktif. Bagikan tautan ini secara aman kepada @${u.username} (${res.email}).`,
          label: 'Tautan Reset (Berlaku 30 Menit)',
          value: res.resetUrl,
          expiresAt: res.expiresAt,
        });
      }
    } catch (err) {
      onNotifyErr((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateResetCode = async (u: PublicUser) => {
    if (isProtected(u) || busyId) return;
    setBusyId(u.id);
    try {
      const res = await apiFetch<{ email: string; code: string; expiresAt: string }>(
        `/api/admin/users/${encodeURIComponent(u.id)}/reset-code`,
        { method: 'POST' }
      );
      setResetResult({
        title: 'Kode Reset Password Dibuat',
        subtitle: `Berikan kode 6 digit ini kepada pemilik akun @${u.username} (${res.email}) untuk verifikasi pemulihan.`,
        label: 'Kode Reset (Berlaku 60 Menit)',
        value: res.code,
        expiresAt: res.expiresAt,
      });
    } catch (err) {
      onNotifyErr((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeSessions = async (u: PublicUser) => {
    if (isProtected(u) || busyId) return;
    const ok = await confirm({
      title: 'Cabut Semua Sesi Aktif?',
      message: `Seluruh perangkat yang sedang login dengan akun @${u.username} akan dikeluarkan.`,
      confirmLabel: 'Cabut Sesi',
      cancelLabel: 'Batal',
      variant: 'warning',
    });
    if (!ok) return;
    setBusyId(u.id);
    try {
      const res = await apiFetch<{ message: string; user: PublicUser }>(
        `/api/admin/users/${encodeURIComponent(u.id)}/sessions`,
        { method: 'DELETE' }
      );
      setUsers((prev) => prev.map((item) => (item.id === res.user.id ? res.user : item)));
      onNotifyOk(res.message);
    } catch (err) {
      onNotifyErr((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotifyOk('Berhasil disalin ke clipboard.');
    } catch {
      onNotifyErr('Gagal menyalin otomatis. Silakan salin manual.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Mini Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Akun', val: stats.total, tone: 'text-slate-900' },
          { label: 'Akun Pelapor', val: stats.pelapor, tone: 'text-emerald-800' },
          { label: 'Belum Verifikasi', val: stats.unverified, tone: stats.unverified > 0 ? 'text-amber-700' : 'text-slate-900' },
          { label: 'Nonaktif / Tangguh', val: stats.inactive, tone: stats.inactive > 0 ? 'text-rose-700' : 'text-slate-900' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs"
          >
            <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
            <p className={`mt-0.5 font-mono text-xl font-black ${item.tone}`}>{item.val}</p>
          </div>
        ))}
      </div>

      {/* Main Card */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_50px_-32px_rgba(4,35,27,0.18)]">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <Users className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-extrabold text-slate-900">
                Kelola &amp; Pemulihan Akun Pengguna
              </h2>
              <p className="text-[11px] text-slate-500">
                Cari akun lupa username/email, kirim tautan reset sandi, perbaiki email, atau verifikasi akun.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, email, no. HP, username, atau NIK..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-xs focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-emerald-700 focus:outline-none sm:col-span-3"
          >
            <option value="Semua">Semua Peran</option>
            <option value="pelapor">Pelapor / Warga</option>
            <option value="anggota">Anggota</option>
            <option value="admin_kelurahan">Admin Kelurahan</option>
            <option value="cs">Customer Service</option>
            <option value="super_admin">Super Admin</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 focus:border-emerald-700 focus:outline-none sm:col-span-3"
          >
            <option value="Semua">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Nonaktif">Nonaktif</option>
            <option value="Ditangguhkan">Ditangguhkan</option>
          </select>
        </div>

        {/* User List */}
        {loading ? (
          <div className="p-8 text-center text-xs font-semibold text-slate-500">
            Memuat daftar akun pengguna...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada akun pengguna yang cocok dengan pencarian Anda.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredUsers.map((u) => {
              const protectedAccount = isProtected(u);
              const statusText = u.status || 'Aktif';
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:px-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt={u.namaLengkap}
                        width={40}
                        height={40}
                        className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 font-display text-sm font-black text-emerald-800">
                        {(u.namaLengkap || u.username || '?').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-extrabold text-slate-900 break-words">
                          {u.namaLengkap}
                        </p>
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          @{u.username}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ROLE_BADGE_CLASSES[u.role]}`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            statusText === 'Aktif'
                              ? 'bg-emerald-100 text-emerald-800'
                              : statusText === 'Ditangguhkan'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {statusText}
                        </span>
                        {u.emailVerified ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Terverifikasi
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <ShieldAlert className="h-3 w-3" />
                            Belum Verifikasi
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1 break-all">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {u.email || '-'}
                        </span>
                        {u.noHp && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            {u.noHp}
                          </span>
                        )}
                        {typeof u.activeSessionCount === 'number' && u.activeSessionCount > 0 && (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            {u.activeSessionCount} sesi aktif
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex max-w-full min-w-0 flex-wrap items-center gap-1.5 sm:shrink-0">
                    {protectedAccount ? (
                      <span className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Dilindungi
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(u)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Perbaiki Akun
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSendResetEmail(u)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                          title="Kirim ulang tautan reset password ke email pengguna"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Kirim Reset
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleGenerateResetCode(u)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                          title="Buat kode reset password 6 digit"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Kode Reset
                        </button>
                        {(!u.emailVerified || statusText !== 'Aktif') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleQuickVerify(u)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Aktifkan &amp; Verifikasi
                          </button>
                        )}
                        {(u.activeSessionCount || 0) > 0 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRevokeSessions(u)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-60"
                            title="Keluarkan seluruh sesi perangkat akun ini"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            Cabut Sesi
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit / Repair Account Modal */}
      {editingUser && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl">
              <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
                <div>
                  <h3 className="font-display text-sm font-extrabold text-slate-900">
                    Perbaiki Data Akun
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    @{editingUser.username} · {ROLE_LABELS[editingUser.role]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="space-y-4 p-5">
                {editError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{editError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nama Lengkap
                    </label>
                    <input
                      type="text"
                      required
                      value={editNama}
                      onChange={(e) => setEditNama(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={editUsername}
                      onChange={(e) =>
                        setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Alamat Email
                    </label>
                    <input
                      type="email"
                      required
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor HP / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={editNoHp}
                      onChange={(e) =>
                        setEditNoHp(e.target.value.replace(/[^\d+]/g, '').slice(0, 16))
                      }
                      placeholder="081234567890"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Status Akun
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-emerald-700 focus:outline-none"
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Nonaktif">Nonaktif</option>
                      <option value="Ditangguhkan">Ditangguhkan</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={editEmailVerified}
                        onChange={(e) => setEditEmailVerified(e.target.checked)}
                        className="h-4 w-4 rounded accent-emerald-700"
                      />
                      Email Terverifikasi
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-amber-950">
                      Setel Sandi Sementara (Opsional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowEditPass((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-amber-900"
                    >
                      {showEditPass ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                      {showEditPass ? 'Sembunyikan' : 'Lihat'}
                    </button>
                  </div>
                  <input
                    type={showEditPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Kosongkan jika tidak ingin mereset sandi"
                    className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
                  />
                  <p className="text-[11px] text-amber-900/80">
                    Jika diisi, seluruh sesi lama pengguna akan dicabut dan pengguna dapat login menggunakan sandi sementara ini (min. 8 karakter, huruf besar, kecil, angka).
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={editSaving}
                    className="cursor-pointer rounded-xl bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Reset Result Modal (Code or Fallback Link) */}
      {resetResult && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-extrabold text-slate-900">
                  {resetResult.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setResetResult(null)}
                  className="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">{resetResult.subtitle}</p>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
                <p className="text-[10px] font-bold uppercase text-emerald-800">
                  {resetResult.label}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <code className="break-all font-mono text-sm font-black text-emerald-950">
                    {resetResult.value}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText(resetResult.value)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-emerald-800 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-900"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Salin
                  </button>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setResetResult(null)}
                  className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
