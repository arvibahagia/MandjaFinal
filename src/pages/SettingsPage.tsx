import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmProvider';
import { apiFetch, compressImageFile, getDashboardRouteForRole } from '../lib/api';
import {
  getKodeWilayah,
  getMemberCategoryLabel,
  isLinmasRwMember,
  KELURAHAN_LIST,
  Kelurahan,
  KtaCard,
  PublicUser,
} from '../types';

export function SettingsPage() {
  const { user, loading, refreshUser, logout } = useAuth();
  const confirmAction = useConfirm();
  const navigate = useNavigate();

  const [namaLengkap, setNamaLengkap] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan | ''>('');
  const [rw, setRw] = useState('');
  const [tahunPengangkatan, setTahunPengangkatan] = useState('');
  const [nomorKta, setNomorKta] = useState('');
  const [nik, setNik] = useState('');
  const [hasKta, setHasKta] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passwordOtp, setPasswordOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [otpCooldown]);

  useEffect(() => {
    if (user) {
      setNamaLengkap(user.namaLengkap);
      setKelurahan(user.kelurahan || '');
      setRw(user.rw || '');
      setTahunPengangkatan(user.tahunPengangkatan || '');
      setNik((user.nik || '').replace(/\D/g, '').slice(0, 16));
      setAvatarUrl(user.avatarUrl || '');
      if (user.role === 'anggota') {
        apiFetch<{ kta: KtaCard | null }>('/api/kta/me')
          .then((res) => {
            if (res.kta) {
              setHasKta(true);
              setNomorKta(res.kta.nomorKta || '');
              if (res.kta.nik && !user.nik) {
                setNik(res.kta.nik.replace(/\D/g, '').slice(0, 16));
              }
              if (res.kta.tahunPengangkatan) {
                setTahunPengangkatan(res.kta.tahunPengangkatan);
              }
            }
          })
          .catch(() => null);
      }
    }
  }, [user]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/masuk" state={{ from: '/pengaturan' }} replace />;
  }

  const backHref = getDashboardRouteForRole(user.role);
  const isLinmasRw = isLinmasRwMember(user);
  const isAnggota = user.role === 'anggota';
  const isKecamatanScope =
    user.role === 'cs' ||
    user.role === 'super_admin' ||
    (user.role === 'anggota' &&
      !isLinmasRw &&
      (user.memberCategory === 'satgas' ||
        user.unitTugas === 'Satgas Linmas Kecamatan' ||
        (!user.kelurahan && user.memberCategory !== 'satlinmas')));
  const isKelurahanLocked = user.role === 'admin_kelurahan' || user.role === 'anggota';
  const liveKodeWilayah = getKodeWilayah(kelurahan || undefined, user.unitTugas);

  const passChecks = {
    minLen: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    digit: /\d/.test(newPassword),
  };
  const passReady =
    newPassword.length === 0 ||
    (passChecks.minLen && passChecks.upper && passChecks.lower && passChecks.digit);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, 420, 0.85);
      setAvatarUrl(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memproses foto profil. Pastikan berkas berupa gambar yang valid.'
      );
    } finally {
      input.value = '';
    }
  };

  const handleSendPasswordOtp = async () => {
    setOtpErr('');
    setOtpMsg('');
    setOtpSending(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/profile/request-password-otp', {
        method: 'POST',
      });
      setOtpSent(true);
      setOtpVerified(false);
      setPasswordOtp('');
      setOtpMsg(res.message || `Kode OTP telah dikirim ke ${user.email}.`);
      setOtpCooldown(45);
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : 'Gagal mengirim kode OTP ke email.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyPasswordOtp = async () => {
    const cleanCode = passwordOtp.replace(/\D/g, '').trim();
    if (cleanCode.length !== 6) {
      setOtpErr('Masukkan kode OTP 6 digit yang dikirim ke email Anda.');
      return;
    }
    setOtpErr('');
    setOtpMsg('');
    setOtpVerifying(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/profile/verify-password-otp', {
        method: 'POST',
        body: JSON.stringify({ otpCode: cleanCode }),
      });
      setOtpVerified(true);
      setOtpMsg(res.message || 'Email berhasil diverifikasi.');
    } catch (err) {
      setOtpVerified(false);
      setOtpErr(err instanceof Error ? err.message : 'Kode OTP tidak valid.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    if (newPassword) {
      if (!otpVerified) {
        setErrorMsg(
          'Harap verifikasi email Anda dengan kode OTP terlebih dahulu sebelum mengubah kata sandi.'
        );
        return;
      }
      if (!currentPassword) {
        setErrorMsg('Masukkan kata sandi saat ini untuk mengganti kata sandi Anda.');
        return;
      }
      if (!passReady) {
        setErrorMsg(
          'Kata sandi baru harus minimal 8 karakter dan mengandung huruf besar, huruf kecil, serta angka.'
        );
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
    }

    if (tahunPengangkatan.trim() && !/^\d{4}$/.test(tahunPengangkatan.trim())) {
      setErrorMsg('Tahun pengangkatan harus berupa 4 digit angka (contoh: 2024).');
      return;
    }

    const cleanNik = nik.replace(/\D/g, '');
    const canEditNik = user?.role === 'anggota' || user?.role === 'admin_kelurahan';
    if (canEditNik && cleanNik && cleanNik.length !== 16) {
      setErrorMsg('NIK harus terdiri dari tepat 16 digit angka (atau kosongkan jika belum ada).');
      return;
    }

    const confirmed = await confirmAction({
      title: 'Konfirmasi Simpan Profil',
      message: 'Apakah Anda yakin perubahan data profil dan NIK Anda sudah benar?',
      confirmLabel: 'Ya, Simpan',
      variant: 'primary',
    });
    if (!confirmed) return;

    setSaving(true);
    try {
      await apiFetch<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          namaLengkap: namaLengkap.trim(),
          kelurahan: isKelurahanLocked || isKecamatanScope ? undefined : kelurahan || undefined,
          rw: isLinmasRw ? rw.trim() : undefined,
          tahunPengangkatan: isAnggota ? tahunPengangkatan.trim() : undefined,
          nik: canEditNik ? cleanNik : undefined,
          avatarUrl,
          currentPassword: newPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
          passwordOtp: newPassword ? passwordOtp.replace(/\D/g, '').trim() : undefined,
        }),
      });
      let ktaError = '';
      if (isAnggota && (hasKta || nomorKta.trim() || tahunPengangkatan.trim())) {
        try {
          await apiFetch<{ kta: KtaCard }>('/api/kta/me', {
            method: 'PATCH',
            body: JSON.stringify({
              nomorKta: nomorKta.trim() || undefined,
              nik: cleanNik,
              tahunPengangkatan: tahunPengangkatan.trim() || undefined,
            }),
          });
        } catch (err) {
          ktaError =
            err instanceof Error
              ? err.message
              : 'Perubahan data KTA gagal disimpan.';
        }
      }
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordOtp('');
      setOtpSent(false);
      setOtpVerified(false);
      setOtpMsg('');
      setOtpErr('');
      if (ktaError) {
        setErrorMsg(`Profil utama tersimpan, namun data KTA gagal diperbarui: ${ktaError}`);
      } else {
        setSuccessMsg(
          isAnggota
            ? 'Profil, foto KTA, kode wilayah, dan data KTA Anda berhasil disimpan.'
            : 'Profil, data diri, dan pengaturan keamanan Anda berhasil disimpan.'
        );
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="page-canvas">
      <div className="relative container-shell max-w-4xl space-y-6 py-8 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Dashboard
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar dari Akun
        </button>
      </div>

      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_30px_80px_-55px_rgba(4,35,27,0.4)]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] bg-gradient-to-br from-ink-950 via-ink-950 to-ink-800 px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
          <div>
            <p className="eyebrow text-mint-300">Pengaturan Akun &amp; Keamanan</p>
            <h1 className="font-display mt-1.5 text-2xl font-extrabold">Profil &amp; Data Diri</h1>
            <p className="mt-1 text-xs text-slate-400">
              {isLinmasRw
                ? 'Kelola foto profil (otomatis untuk KTA Linmas RW), wilayah Kelurahan & RW, nomor KTA, dan keamanan akun.'
                : 'Kelola foto profil, nama lengkap, kelurahan domisili, kode wilayah, serta pembaruan kata sandi Anda.'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isAnggota && (
              <span className="rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-200">
                {getMemberCategoryLabel(user)}
                {isLinmasRw && rw ? ` · RW ${rw}` : ''}
              </span>
            )}
            <div className="rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 font-mono text-xs text-mint-300">
              @{user.username}
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-6 sm:p-8 space-y-6">
          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Avatar Section */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 overflow-hidden">
            <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={user.namaLengkap}
                  className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-2xl object-cover border border-slate-300"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                  <UserIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 break-words">{user.namaLengkap}</p>
                <p className="text-xs text-slate-500 mt-0.5 break-all">{user.email}</p>
                {isAnggota && (
                  <p className="mt-1.5 inline-flex max-w-full items-start gap-1.5 rounded-xl bg-emerald-100 px-2.5 py-1 text-[10px] leading-snug font-bold text-emerald-900">
                    <BadgeCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">
                      Foto profil otomatis digunakan sebagai Foto KTA resmi
                    </span>
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer transition-colors">
                    <Camera className="w-3.5 h-3.5" />
                    Ganti Foto Profil
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl('')}
                      className="px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-xl cursor-pointer"
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Identity Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Lengkap (Sesuai KTP)
              </label>
              <input
                type="text"
                required
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
              />
            </div>

            {!isKecamatanScope && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Wilayah Kelurahan {isKelurahanLocked ? '(Ditetapkan Admin)' : ''}
                </label>
                <select
                  value={kelurahan}
                  disabled={isKelurahanLocked}
                  onChange={(e) => setKelurahan(e.target.value as Kelurahan | '')}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:border-emerald-700 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
                >
                  <option value="">-- Pilih Kelurahan --</option>
                  {KELURAHAN_LIST.map((k) => (
                    <option key={k} value={k}>
                      Kelurahan {k}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-emerald-800">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  Kode Wilayah Kemendagri: <strong>{liveKodeWilayah}</strong>
                </p>
                {isKelurahanLocked && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Wilayah tugas hanya dapat diubah oleh Super Admin Kecamatan.
                  </p>
                )}
              </div>
            )}

            {isLinmasRw && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Wilayah RW (Khusus Linmas RW)
                </label>
                <input
                  type="text"
                  value={rw}
                  onChange={(e) => setRw(e.target.value)}
                  placeholder="Contoh: 05"
                  maxLength={10}
                  className="w-full px-3.5 py-2.5 border border-sky-300 bg-sky-50/40 rounded-xl text-sm font-mono font-bold focus:outline-none focus:border-sky-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Wilayah tugas khusus Linmas di tingkat RW pada Kelurahan {kelurahan || user.kelurahan || '-'}.
                </p>
              </div>
            )}
          </div>

          {(user.role === 'anggota' || user.role === 'admin_kelurahan') && (
            <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-2.5">
              <div className="flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-emerald-800" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Nomor Induk Kependudukan (NIK)
                </h2>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NIK (16 Digit)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={nik}
                  onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
                  placeholder="Contoh: 3273300101900001"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  {user.role === 'anggota'
                    ? 'Tersinkron otomatis dengan data NIK pada Kartu Tanda Anggota (KTA) Anda.'
                    : 'NIK akun Admin Kelurahan tersimpan permanen pada profil Anda.'}
                </p>
              </div>
            </div>
          )}

          {/* KTA Settings for Anggota / Linmas RW */}
          {isAnggota && (
            <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-4">
              <div className="flex items-center gap-2">
                <BadgeCheck className="w-4 h-4 text-emerald-800" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Pengaturan Nomor KTA &amp; Tahun Pengangkatan
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nomor KTA
                  </label>
                  <input
                    type="text"
                    value={nomorKta}
                    onChange={(e) => setNomorKta(e.target.value)}
                    placeholder="Contoh: 32.73.30.1001.2024.0001"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tahun Pengangkatan (4 Digit)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={tahunPengangkatan}
                    onChange={(e) => setTahunPengangkatan(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Contoh: 2024"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <p className="text-[11px] text-emerald-900 leading-relaxed">
                Perubahan Nomor KTA, Tahun Pengangkatan, Foto Profil, dan Kode Wilayah otomatis
                tersimpan permanen ke kartu KTA Anda.
              </p>
            </div>
          )}

          {/* Password Change */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-800" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Perbarui Kata Sandi (Opsional)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPass ? 'Sembunyikan' : 'Tampilkan'}
              </button>
            </div>

            {/* Email OTP verification required for changing password */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-amber-950">
                  <p className="font-bold">Verifikasi Email Wajib untuk Ubah Sandi</p>
                  <p className="text-[11px] text-amber-900/80">
                    Kirim kode OTP 6 digit ke <strong>{user.email}</strong> sebelum menyimpan kata sandi baru.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={otpSending || otpCooldown > 0}
                  onClick={() => void handleSendPasswordOtp()}
                  className="shrink-0 cursor-pointer rounded-xl bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {otpSending
                    ? 'Mengirim...'
                    : otpCooldown > 0
                      ? `Kirim Ulang (${otpCooldown}d)`
                      : otpSent
                        ? 'Kirim Ulang OTP'
                        : 'Kirim Kode OTP'}
                </button>
              </div>

              {otpSent && !otpVerified && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={passwordOtp}
                    onChange={(e) =>
                      setPasswordOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="Kode OTP 6 digit"
                    className="w-40 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-center font-mono text-sm font-bold tracking-widest text-slate-900 focus:border-emerald-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={otpVerifying || passwordOtp.length !== 6}
                    onClick={() => void handleVerifyPasswordOtp()}
                    className="cursor-pointer rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {otpVerifying ? 'Memverifikasi...' : 'Verifikasi OTP'}
                  </button>
                </div>
              )}

              {otpVerified && (
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Email terverifikasi! Kata sandi baru siap disimpan.
                </p>
              )}
              {otpMsg && !otpVerified && (
                <p className="text-[11px] font-medium text-emerald-800">{otpMsg}</p>
              )}
              {otpErr && (
                <p className="text-[11px] font-semibold text-red-700">{otpErr}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi Saat Ini
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required={newPassword.length > 0}
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Wajib diisi jika ubah sandi"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Sandi Baru
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  disabled={!otpVerified}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={otpVerified ? 'Kosongkan jika tetap' : 'Verifikasi OTP dulu'}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700 disabled:bg-slate-100 disabled:text-slate-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ulangi Kata Sandi Baru
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Ketik ulang sandi baru"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            {newPassword.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1">
                {[
                  { ok: passChecks.minLen, label: 'Min. 8 karakter' },
                  { ok: passChecks.upper, label: 'Huruf besar (A–Z)' },
                  { ok: passChecks.lower, label: 'Huruf kecil (a–z)' },
                  { ok: passChecks.digit, label: 'Angka (0–9)' },
                ].map((r) => (
                  <span
                    key={r.label}
                    className={`flex items-center gap-1 ${
                      r.ok ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    {r.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Persistent Session Info */}
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Keamanan Sesi Aktif:</strong> Akun Anda tetap masuk di perangkat ini agar Anda
              nyaman memantau pembaruan laporan, dan hanya akan keluar apabila Anda menekan tombol
              Keluar atau sesi dicabut oleh Super Admin.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Link
              to={backHref}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-xs font-bold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {saving ? 'Menyimpan Perubahan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}
