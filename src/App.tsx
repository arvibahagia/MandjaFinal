import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { GlobalLayout } from './components/GlobalLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { AccessibilityWidget } from './components/AccessibilityWidget';
import { ConfirmProvider } from './components/ConfirmProvider';
import { HomePage } from './pages/HomePage';

const CHUNK_RELOAD_KEY = 'simandja_chunk_reload_ts';

function isDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Unable to preload CSS/i.test(
    msg
  );
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const delays = [400, 1000];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        const mod = await importer();
        try {
          window.sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          // ignore storage errors
        }
        return mod;
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err)) {
          throw err;
        }
        if (attempt < delays.length) {
          await new Promise((resolve) => window.setTimeout(resolve, delays[attempt]));
        }
      }
    }

    // One-time loop-safe page reload to recover from stale dev/build module hashes
    try {
      const now = Date.now();
      const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      if (!lastReload || now - lastReload > 15_000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
    } catch {
      // ignore storage errors
    }

    throw lastError;
  });
}

// Route-level code splitting with automatic retry & stale-chunk recovery
const AboutPage = lazyWithRetry(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const AdminCreatePostPage = lazyWithRetry(() =>
  import('./pages/AdminCreatePostPage').then((m) => ({ default: m.AdminCreatePostPage }))
);
const AdminDashboardPage = lazyWithRetry(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const CsDashboardPage = lazyWithRetry(() =>
  import('./pages/CsDashboardPage').then((m) => ({ default: m.CsDashboardPage }))
);
const AdminEditPostPage = lazyWithRetry(() =>
  import('./pages/AdminEditPostPage').then((m) => ({ default: m.AdminEditPostPage }))
);
const AdminPostsPage = lazyWithRetry(() =>
  import('./pages/AdminPostsPage').then((m) => ({ default: m.AdminPostsPage }))
);
const AnggotaDashboardPage = lazyWithRetry(() =>
  import('./pages/AnggotaDashboardPage').then((m) => ({ default: m.AnggotaDashboardPage }))
);
const AttendancePage = lazyWithRetry(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);
const ContactPage = lazyWithRetry(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const CreateReportPage = lazyWithRetry(() =>
  import('./pages/CreateReportPage').then((m) => ({ default: m.CreateReportPage }))
);
const CustomPageView = lazyWithRetry(() =>
  import('./pages/CustomPageView').then((m) => ({ default: m.CustomPageView }))
);
const LiveAgentPage = lazyWithRetry(() =>
  import('./pages/LiveAgentPage').then((m) => ({ default: m.LiveAgentPage }))
);
const LoginPage = lazyWithRetry(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const MaintenancePage = lazyWithRetry(() =>
  import('./pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage }))
);
const PetaRawanBencanaPage = lazyWithRetry(() =>
  import('./pages/PetaRawanBencanaPage').then((m) => ({ default: m.PetaRawanBencanaPage }))
);
const PublicInfoPage = lazyWithRetry(() =>
  import('./pages/PublicInfoPage').then((m) => ({ default: m.PublicInfoPage }))
);
const RegisterPage = lazyWithRetry(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ResetPasswordPage = lazyWithRetry(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const SettingsPage = lazyWithRetry(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StatsPage = lazyWithRetry(() =>
  import('./pages/StatsPage').then((m) => ({ default: m.StatsPage }))
);
const TrackStatusPage = lazyWithRetry(() =>
  import('./pages/TrackStatusPage').then((m) => ({ default: m.TrackStatusPage }))
);
const UserDashboardPage = lazyWithRetry(() =>
  import('./pages/UserDashboardPage').then((m) => ({ default: m.UserDashboardPage }))
);
const NotFoundPage = lazyWithRetry(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const LegalPage = lazyWithRetry(() =>
  import('./pages/LegalPage').then((m) => ({ default: m.LegalPage }))
);
const EmergencyPage = lazyWithRetry(() =>
  import('./pages/EmergencyPage').then((m) => ({ default: m.EmergencyPage }))
);
const VerifyDocPage = lazyWithRetry(() =>
  import('./pages/VerifyDocPage').then((m) => ({ default: m.VerifyDocPage }))
);
const GuidePage = lazyWithRetry(() =>
  import('./pages/GuidePage').then((m) => ({ default: m.GuidePage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] bg-[#f3f6f3] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl animate-pulse space-y-5">
        <div className="h-24 rounded-3xl bg-slate-200/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-2xl bg-slate-200/70" />
          <div className="h-28 rounded-2xl bg-slate-200/70" />
          <div className="h-28 rounded-2xl bg-slate-200/70" />
        </div>
        <div className="h-44 rounded-3xl bg-slate-200/60" />
      </div>
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Terjadi kendala tampilan.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f6f3] p-6 text-center text-slate-900">
          <div className="max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Tampilan Sedang Dimuat Ulang
            </h1>
            <p className="text-xs leading-relaxed text-slate-600">
              Terjadi kendala saat memuat halaman. Klik tombol di bawah ini untuk menyegarkan
              tampilan website LAPOR SiMandja.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function MaintenanceCheckFallback() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-ink-950 text-slate-300"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-mint-400/25 border-t-mint-400" />
        <p className="text-xs font-medium tracking-wide text-slate-400">Memeriksa status layanan...</p>
      </div>
    </div>
  );
}

function AppRoutes() {
  const { user, maintenance, maintenanceLoaded, serverDown } = useAuth();
  const location = useLocation();

  // Warm up key citizen page chunks during idle time (skip during maintenance or slow connections)
  useEffect(() => {
    if (!maintenanceLoaded || maintenance.enabled || serverDown) return;
    const conn = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }
    const prefetchCoreRoutes = () => {
      void import('./pages/CreateReportPage');
      void import('./pages/TrackStatusPage');
      void import('./pages/PublicInfoPage');
      void import('./pages/LiveAgentPage');
      void import('./pages/StatsPage');
      void import('./pages/LoginPage');
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetchCoreRoutes, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetchCoreRoutes, 2000);
    return () => window.clearTimeout(timer);
  }, [maintenanceLoaded, maintenance.enabled, serverDown]);

  if (!maintenanceLoaded && !serverDown && location.pathname !== '/masuk') {
    return <MaintenanceCheckFallback />;
  }

  const isMaintenanceBlocked =
    serverDown ||
    (maintenance.enabled && user?.role !== 'super_admin' && location.pathname !== '/masuk');

  if (isMaintenanceBlocked) {
    return (
      <Suspense fallback={<MaintenanceCheckFallback />}>
        <Routes>
          <Route path="*" element={<MaintenancePage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/daftar" element={<RegisterPage />} />
        <Route path="/masuk" element={<LoginPage />} />
        <Route path="/reset-sandi" element={<ResetPasswordPage />} />
        <Route path="/buat-laporan" element={<CreateReportPage />} />
        <Route path="/lapor" element={<Navigate to="/buat-laporan" replace />} />
        <Route path="/peta-rawan-bencana" element={<PetaRawanBencanaPage />} />
        <Route path="/informasi-publik" element={<PublicInfoPage />} />
        <Route path="/informasi-publik/:slug" element={<PublicInfoPage />} />
        <Route path="/tentang" element={<AboutPage />} />
        <Route path="/pusat-bantuan" element={<ContactPage />} />
        <Route path="/kontak" element={<Navigate to="/pusat-bantuan" replace />} />
        <Route path="/hubungi-kami" element={<ContactPage />} />
        <Route path="/layanan-pengaduan-langsung" element={<LiveAgentPage />} />
        <Route path="/live-agent" element={<LiveAgentPage />} />
        <Route path="/cek-status" element={<TrackStatusPage />} />
        <Route path="/cek-status/:ticketId" element={<TrackStatusPage />} />
        <Route path="/lacak" element={<Navigate to="/cek-status" replace />} />
        <Route path="/lacak/:ticketId" element={<Navigate to="/cek-status" replace />} />
        <Route path="/statistik" element={<StatsPage />} />
        <Route path="/dashboard" element={<UserDashboardPage />} />
        <Route path="/pengaturan" element={<SettingsPage />} />
        <Route path="/anggota" element={<AnggotaDashboardPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/admin-kelurahan" element={<AdminDashboardPage />} />
        <Route path="/cs" element={<CsDashboardPage />} />
        <Route path="/admin/postingan" element={<AdminPostsPage />} />
        <Route path="/admin/tambah-postingan" element={<AdminCreatePostPage />} />
        <Route path="/admin/edit-postingan/:id" element={<AdminEditPostPage />} />
        <Route path="/absensi" element={<AttendancePage />} />
        <Route path="/privasi" element={<LegalPage mode="privasi" />} />
        <Route path="/syarat-ketentuan" element={<LegalPage mode="syarat" />} />
        <Route path="/darurat" element={<EmergencyPage />} />
        <Route path="/verifikasi" element={<VerifyDocPage />} />
        <Route path="/verifikasi/:kode" element={<VerifyDocPage />} />
        <Route path="/panduan" element={<GuidePage />} />
        <Route path="/halaman/:slug" element={<CustomPageView />} />
        <Route path="/maintenance" element={<MaintenancePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ThemeProvider>
            <AccessibilityProvider>
              <ConfirmProvider>
                <GlobalLayout>
                  <AppRoutes />
                </GlobalLayout>
                <AccessibilityWidget />
              </ConfirmProvider>
            </AccessibilityProvider>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}
