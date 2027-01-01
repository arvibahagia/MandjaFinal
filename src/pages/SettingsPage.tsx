import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmProvider';
import { ModalPortal } from '../components/ModalPortal';
import { AnggotaDeviceLockCard } from '../components/AnggotaDeviceLockCard';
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
  const [noHp, setNoHp] = useState('');
  const [kelurahan, setKelurahan] = useState<Kelurahan | ''>('');
  const [rw, setRw] = useState('');
  const [tahunPengangkatan, setTahunPengangkatan] = useState('');
  const [nomorKta, setNomorKta] = useState('');
  const [nik, setNik] = useState('');
  const [hasKta, setHasKta] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Modal: Ubah Email
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailVerifyMethod, setEmailVerifyMethod] = useState<'password' | 'otp'>('password');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpSending, setEmailOtpSending] = useState(false);
  const [emailOtpCooldown, setEmailOtpCooldown] = useState(0);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const [emailErr, setEmailErr] = useState('');

  // Modal: Ubah Sandi
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [passwordOtp, setPasswordOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [otpCooldown]);

  useEffect(() => {
    if (emailOtpCooldown <= 0) return;
    const t = window.setTimeout(() => setEmailOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [emailOtpCooldown]);

  useEffect(() => {
    if (user) {
      setNamaLengkap(user.namaLengkap);
      setNoHp(user.noHp || '');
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
  const isEmailChangeExempt =
    user.role === 'super_admin' || user.role === 'admin_kelurahan' || user.role === 'cs';
  const isKecamatanScope =
    user.role === 'cs' ||
    user.role === 'super_admin' ||
    (user.role === 'anggota' &&
      !isLinmasRw &&
      (user.memberCategory === 'satgas' ||
        user.unitTugas === 'Satgas Linmas Kecamatan' ||
        (!user.kelurahan && user.memberCategory !== 'satlinmas')));
  const isKelurahanLocked = user.role === 'admin_kelurahan';
  const liveKodeWilayah = getKodeWilayah(kelurahan || undefined, user.unitTugas);

  const passChecks = {
    minLen: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    digit: /\d/.test(newPassword),
  };
  const passReady =
    passChecks.minLen && passChecks.upper && passChecks.lower && passChecks.digit;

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

  // --- Email Change Flow ---
  const openEmailModal = () => {
    setNewEmail('');
    setEmailVerifyMethod('password');
    setEmailCurrentPassword('');
    setEmailOtp('');
    setEmailOtpSent(false);
    setEmailMsg('');
    setEmailErr('');
    setEmailModalOpen(true);
  };

  const handleSendEmailOtp = async () => {
    setEmailErr('');
    setEmailMsg('');
    setEmailOtpSending(true);
    try {
      const res = await apiFetch<{ message: string; exempt?: boolean }>(
        '/api/auth/profile/request-email-otp',
        { method: 'POST' }
      );
      if (res.exempt) {
        setEmailMsg(res.message);
      } else {
        setEmailOtpSent(true);
        setEmailOtp('');
        setEmailMsg(res.message || `Kode OTP telah dikirim ke ${user.email}.`);
        setEmailOtpCooldown(45);
      }
    } catch (err) {
      setEmailErr(err instanceof Error ? err.message : 'Gagal mengirim kode OTP ke email lama.');
    } finally {
      setEmailOtpSending(false);
    }
  };

  const handleSubmitEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailErr('');
    setEmailMsg('');
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setEmailErr('Pastikan email yang Anda masukkan benar');
      return;
    }
    if (!isEmailChangeExempt) {
      if (emailVerifyMethod === 'otp') {
        const cleanOtp = emailOtp.replace(/\D/g, '').trim();
        if (cleanOtp.length !== 6) {
          setEmailErr('Masukkan kode OTP 6 digit yang dikirim ke email lama Anda.');
          return;
        }
      } else if (!emailCurrentPassword) {
        setEmailErr('Masukkan kata sandi saat ini untuk memverifikasi perubahan email.');
        return;
      }
    }
    setEmailSaving(true);
    try {
      const res = await apiFetch<{ message: string; user: PublicUser }>(
        '/api/auth/profile/change-email',
        {
          method: 'POST',
          body: JSON.stringify({
            newEmail: cleanEmail,
            otpCode:
              !isEmailChangeExempt && emailVerifyMethod === 'otp'
                ? emailOtp.replace(/\D/g, '').trim()
                : undefined,
            currentPassword:
              !isEmailChangeExempt && emailVerifyMethod === 'password'
                ? emailCurrentPassword
                : undefined,
          }),
        }
      );
      await refreshUser();
      setEmailModalOpen(false);
      setSuccessMsg(res.message || `Alamat email berhasil diperbarui menjadi ${cleanEmail}.`);
      setErrorMsg('');
    } catch (err) {
      setEmailErr(err instanceof Error ? err.message : 'Gagal memperbarui alamat email.');
    } finally {
      setEmailSaving(false);
    }
  };

  // --- Password Change Flow (click triggers email OTP directly) ---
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

  const openPasswordModalAndSendOtp = () => {
    setPassModalOpen(true);
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordOtp('');
    setOtpVerified(false);
    setShowPass(false);
    setOtpMsg('');
    setOtpErr('');
    if (otpCooldown <= 0) {
      void handleSendPasswordOtp();
    }
  };

  const handleVerifyPasswordOtp = async (e: React.FormEvent) => {
    e.preventDefault();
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
      setOtpMsg(res.message || 'Email berhasil diverifikasi. Silakan masukkan kata sandi baru.');
    } catch (err) {
      setOtpVerified(false);
      setOtpErr(err instanceof Error ? err.message : 'Kode OTP tidak valid.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpErr('');
    if (!otpVerified) {
      setOtpErr('Harap verifikasi kode OTP email terlebih dahulu.');
      return;
    }
    if (!passReady) {
      setOtpErr(
        'Kata sandi baru minimal 8 karakter dan mengandung huruf besar, huruf kecil, serta angka.'
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setOtpErr('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setPassSaving(true);
    try {
      await apiFetch<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          newPassword,
          passwordOtp: passwordOtp.replace(/\D/g, '').trim(),
        }),
      });
      setPassModalOpen(false);
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordOtp('');
      setOtpSent(false);
      setOtpVerified(false);
      setSuccessMsg('Kata sandi Anda berhasil diperbarui. Sesi perangkat lain telah dikeluarkan.');
      setErrorMsg('');
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : 'Gagal menyimpan kata sandi baru.');
    } finally {
      setPassSaving(false);
    }
  };

  // --- Save Profile Data ---
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg('');
    setErrorMsg('');

    if (tahunPengangkatan.trim() && !/^\d{4}$/.test(tahunPengangkatan.trim())) {
      setErrorMsg('Tahun pengangkatan harus berupa 4 digit angka (contoh: 2024).');
      return;
    }

    const cleanPhone = noHp.replace(/[^\d+]/g, '');
    if (cleanPhone && !/^\+?\d{8,16}$/.test(cleanPhone)) {
      setErrorMsg('Nomor HP harus berupa 8–16 digit angka (contoh: 081234567890).');
      return;
    }

    const cleanNik = nik.replace(/\D/g, '');
    const canEditNik = user?.role === 'anggota' || user?.role === 'admin_kelurahan';
    if (canEditNik && cleanNik && cleanNik.length !== 16) {
      setErrorMsg('NIK harus terdiri dari tepat 16 digit angka (atau kosongkan jika belum ada).');
      return;
    }

    if (isAnggota && !kelurahan) {
      setErrorMsg('Kelurahan wajib dipilih sebagai acuan kode wilayah nomor KTA.');
      return;
    }

    const confirmed = await confirmAction({
      title: 'Konfirmasi Simpan Profil',
      message: 'Apakah Anda yakin perubahan data profil Anda sudah benar?',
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
          noHp: cleanPhone,
          kelurahan: isAnggota
            ? kelurahan
            : isKelurahanLocked || isKecamatanScope
              ? undefined
              : kelurahan || undefined,
          rw: isLinmasRw ? rw.trim() : undefined,
          tahunPengangkatan: isAnggota ? tahunPengangkatan.trim() : undefined,
          nik: canEditNik ? cleanNik : undefined,
          avatarUrl,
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
      if (ktaError) {
        setErrorMsg(`Profil utama tersimpan, namun data KTA gagal diperbarui: ${ktaError}`);
      } else {
        setSuccessMsg(
          isAnggota
            ? 'Profil, foto KTA, kode wilayah, dan data KTA Anda berhasil disimpan.'
            : 'Profil dan data diri Anda berhasil disimpan.'
        );
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Konfirmasi Keluar',
      message: 'Apakah kamu yakin ingin keluar?',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (!ok) return;
    await logout();
    navigate('/');
  };

  return (
    <div className="page-canvas">
      <div className="relative container-shell space-y-6 py-8 lg:py-10">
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar dari Akun
          </button>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_30px_80px_-55px_rgba(4,35,27,0.4)]">
          <div className="flex flex-col justify-between gap-4 border-b border-white/[0.07] bg-ink-950 px-6 py-6 text-white sm:flex-row sm:items-center sm:px-8">
            <div>
              <p className="eyebrow text-mint-300">Pengaturan Akun &amp; Keamanan</p>
              <h1 className="font-display mt-1.5 text-2xl font-extrabold">Profil &amp; Data Diri</h1>
              <p className="mt-1 text-xs text-slate-400">
                {isLinmasRw
                  ? 'Kelola foto profil (otomatis untuk KTA Linmas RW), wilayah Kelurahan & RW, nomor KTA, email, dan kata sandi.'
                  : 'Kelola foto profil, data diri, alamat email, serta kata sandi akun Anda.'}
              </p>
            </div>
            <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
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
width={64} height={64} />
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor HP / WhatsApp (Opsional)
                </label>
                <input
                  type="tel"
                  value={noHp}
                  onChange={(e) => setNoHp(e.target.value.replace(/[^\d+]/g, '').slice(0, 16))}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:border-emerald-700"
                />
              </div>

              {(isAnggota || !isKecamatanScope) && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Wilayah Kelurahan {isAnggota ? <span className="text-rose-600">* (Wajib)</span> : isKelurahanLocked ? '(Ditetapkan Admin)' : ''}
                  </label>
                  <select
                    required={isAnggota}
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
                  {isAnggota ? (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {isKecamatanScope
                        ? 'Khusus Satgas Kecamatan: kelurahan hanya dipakai sebagai acuan kode desa/kelurahan pada nomor KTA (satuan tugas tetap Satgas Linmas Kecamatan).'
                        : 'Wajib dipilih sebagai acuan kelurahan tugas dan kode wilayah pada nomor KTA Anda.'}
                    </p>
                  ) : isKelurahanLocked ? (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Wilayah tugas hanya dapat diubah oleh Super Admin Kecamatan.
                    </p>
                  ) : null}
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

            {/* Account and security section */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-200/80 px-5 py-3.5">
                <ShieldCheck className="h-4 w-4 text-emerald-800" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Akun &amp; Keamanan
                </h2>
              </div>
              <div className="divide-y divide-slate-200/80">
                {/* Action 1: Email (clickable -> Ubah Email modal) */}
                <button
                  type="button"
                  onClick={openEmailModal}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                      <Mail className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">Email</p>
                      <p className="truncate text-xs text-slate-600">{user.email}</p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-800">
                    Ubah
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>

                {/* Action 2: Ubah sandi -> (immediately sends OTP & opens modal) */}
                <button
                  type="button"
                  onClick={openPasswordModalAndSendOtp}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Lock className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">Ubah sandi</p>
                      <p className="text-[11px] text-slate-500">
                        Kirim kode verifikasi ke email terdaftar Anda
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-800">
                    Ubah sandi
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </div>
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

        {isAnggota && (
          <div className="mt-5">
            <AnggotaDeviceLockCard />
          </div>
        )}
      </div>

      {/* Modal: Ubah Email */}
      {emailModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-emerald-800" />
                  <h3 className="font-display text-sm font-extrabold text-slate-900">Ubah Email</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(false)}
                  className="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitEmailChange} className="space-y-4 p-5">
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
                  <p className="text-[11px] font-semibold text-slate-500">Email Saat Ini</p>
                  <p className="font-bold text-slate-900 break-all">{user.email}</p>
                </div>

                {isEmailChangeExempt && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <p>
                      Role Anda memiliki pengecualian verifikasi. Anda dapat langsung memperbarui
                      alamat email baru tanpa kode OTP email lama atau kata sandi.
                    </p>
                  </div>
                )}

                {emailErr && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{emailErr}</span>
                  </div>
                )}

                {emailMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{emailMsg}</span>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Alamat Email Baru
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="nama@domain.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                {!isEmailChangeExempt && (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold text-slate-700">
                      Pilih Metode Verifikasi
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEmailVerifyMethod('password');
                          setEmailErr('');
                        }}
                        className={`cursor-pointer rounded-xl px-3 py-2 text-[11px] font-bold transition-colors ${
                          emailVerifyMethod === 'password'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Kata Sandi
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmailVerifyMethod('otp');
                          setEmailErr('');
                        }}
                        className={`cursor-pointer rounded-xl px-3 py-2 text-[11px] font-bold transition-colors ${
                          emailVerifyMethod === 'otp'
                            ? 'bg-emerald-800 text-white'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        OTP Email Lama
                      </button>
                    </div>

                    {emailVerifyMethod === 'password' ? (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Kata Sandi Saat Ini
                        </label>
                        <input
                          type="password"
                          required
                          autoComplete="current-password"
                          value={emailCurrentPassword}
                          onChange={(e) => setEmailCurrentPassword(e.target.value)}
                          placeholder="Masukkan kata sandi saat ini"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-600">
                            Kirim kode ke email lama Anda
                          </span>
                          <button
                            type="button"
                            disabled={emailOtpSending || emailOtpCooldown > 0}
                            onClick={() => void handleSendEmailOtp()}
                            className="cursor-pointer rounded-lg bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-800 disabled:opacity-60"
                          >
                            {emailOtpSending
                              ? 'Mengirim...'
                              : emailOtpCooldown > 0
                                ? `Tunggu (${emailOtpCooldown}d)`
                                : emailOtpSent
                                  ? 'Kirim Ulang'
                                  : 'Kirim OTP'}
                          </button>
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={emailOtp}
                          onChange={(e) =>
                            setEmailOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="Kode OTP 6 digit"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm font-bold tracking-widest focus:border-emerald-700 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(false)}
                    className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={emailSaving}
                    className="cursor-pointer rounded-xl bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    {emailSaving ? 'Menyimpan...' : 'Simpan Email'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Ubah Sandi */}
      {passModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-700" />
                  <h3 className="font-display text-sm font-extrabold text-slate-900">Ubah Sandi</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPassModalOpen(false)}
                  className="cursor-pointer rounded-full p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 p-5">
                {otpErr && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{otpErr}</span>
                  </div>
                )}

                {otpMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{otpMsg}</span>
                  </div>
                )}

                {!otpVerified ? (
                  <form onSubmit={handleVerifyPasswordOtp} className="space-y-4">
                    <p className="text-xs leading-relaxed text-slate-600">
                      Kami telah mengirimkan kode verifikasi OTP 6 digit ke email terdaftar Anda{' '}
                      <strong className="break-all text-slate-900">{user.email}</strong>. Masukkan
                      kode tersebut untuk melanjutkan.
                    </p>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Kode OTP (6 Digit)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        autoFocus
                        value={passwordOtp}
                        onChange={(e) =>
                          setPasswordOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="000000"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-center font-mono text-lg font-extrabold tracking-[0.35em] text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={otpSending || otpCooldown > 0}
                        onClick={() => void handleSendPasswordOtp()}
                        className="cursor-pointer text-xs font-bold text-amber-800 hover:underline disabled:opacity-50"
                      >
                        {otpSending
                          ? 'Mengirim...'
                          : otpCooldown > 0
                            ? `Kirim ulang (${otpCooldown}d)`
                            : 'Kirim ulang OTP'}
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPassModalOpen(false)}
                          className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={otpVerifying || passwordOtp.length !== 6}
                          className="cursor-pointer rounded-xl bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                        >
                          {otpVerifying ? 'Memverifikasi...' : 'Verifikasi'}
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleSaveNewPassword} className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-emerald-800">
                        Masukkan kata sandi baru Anda
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPass((p) => !p)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                      >
                        {showPass ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {showPass ? 'Sembunyikan' : 'Tampilkan'}
                      </button>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Kata Sandi Baru
                      </label>
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        Konfirmasi Kata Sandi Baru
                      </label>
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Ulangi kata sandi baru"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      {[
                        { ok: passChecks.minLen, label: 'Min. 8 karakter' },
                        { ok: passChecks.upper, label: 'Huruf besar (A–Z)' },
                        { ok: passChecks.lower, label: 'Huruf kecil (a–z)' },
                        { ok: passChecks.digit, label: 'Angka (0–9)' },
                      ].map((r) => (
                        <span
                          key={r.label}
                          className={`flex items-center gap-1 ${
                            r.ok ? 'font-semibold text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          {r.label}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPassModalOpen(false)}
                        className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={passSaving || !passReady || newPassword !== confirmNewPassword}
                        className="cursor-pointer rounded-xl bg-emerald-800 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                      >
                        {passSaving ? 'Menyimpan...' : 'Simpan Sandi Baru'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
