import { ArrowLeft, CalendarClock, ShieldCheck } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { AttendanceWorkspace } from '../components/AttendanceWorkspace';
import { useAuth } from '../context/AuthContext';
import { getDashboardRouteForRole } from '../lib/api';

export function AttendancePage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: '/absensi' }} replace />;
  if (!['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to={getDashboardRouteForRole(user.role)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {user.role === 'anggota'
              ? 'Kembali ke Dashboard Anggota'
              : user.role === 'admin_kelurahan'
                ? 'Kembali ke Dashboard Kelurahan'
                : 'Kembali ke Dashboard Super Admin'}
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Absensi &amp; Jadwal Piket Satgas Linmas
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Pagi (<span className="font-mono">07:00–19:00</span>), Malam (
            <span className="font-mono">19:00–07:00</span>), &amp; Non Shift (
            <span className="font-mono">08:00–16:00 WIB</span> / fleksibel kegiatan) · Status{' '}
            <strong>Tepat Waktu</strong> / <strong>Telat</strong>
          </p>
        </div>

        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3 sm:shrink-0">
          {user.role === 'anggota' && (
            <Link
              to="/anggota?tab=izin"
              className="inline-flex items-center gap-2 px-4 py-3 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors whitespace-nowrap"
            >
              <CalendarClock className="w-4 h-4" />
              Menu Izin (Sakit / Cuti / Lainnya)
            </Link>
          )}
          <div className="bg-slate-950 text-white px-4 py-3 rounded-xl border border-slate-800 flex items-center gap-3 shrink-0">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="text-xs">
              <p className="font-bold">{user.namaLengkap}</p>
              <p className="text-slate-400">
                Unit: {user.unitTugas || user.kelurahan || 'Satgas Linmas Kecamatan'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <AttendanceWorkspace />
    </div>
  );
}
