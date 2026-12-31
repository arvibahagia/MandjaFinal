import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Home,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FaceEnrollmentModal } from './FaceEnrollmentModal';
import {
  FaceAttendanceModal,
  type FaceVerificationResultPayload,
} from './FaceAttendanceModal';
import { DEFAULT_FACE_SETTINGS } from '../lib/faceVerification';
import { isRunningInIframe } from '../lib/notifications';
import { markSessionCamGranted, markSessionGeoGranted } from './DevicePermissionsCard';
import {
  analyzeFakeGpsSamples,
  checkMandalajatiGeofence,
  formatDistanceIndo,
  isGeolocationApiTampered,
  MAX_ALLOWED_GPS_ACCURACY_METERS,
  OFFICE_GEOFENCE_RADIUS_METERS,
  type FakeGpsAnalysis,
  type GeofenceCheckResult,
  type GpsSample,
} from '../lib/geofence';
import {
  daysInMonth,
  formatMonthYearIndo,
  getClockInWindowStatus,
  getClockOutLockStatus,
  getTanggalMerahDesember2026,
  isSameScheduleMemberName,
  isWeekendDay,
  pickDefaultScheduleForMonth,
  resolveShiftLegend,
  SHIFT_CODE_META,
} from '../lib/kecamatanSchedule';
import { downloadScheduleImage, downloadSchedulePdf, printScheduleA4 } from '../lib/pdfGenerator';
import { apiFetch, formatDateIndo } from '../lib/api';
import { usePublicSiteConfig } from '../lib/siteConfig';
import { ManualClockOutCameraModal } from './ManualClockOutCameraModal';
import {
  AnggotaDutyStatus,
  AttendanceRecord,
  FaceVerificationSettings,
  isLinmasRwMember,
  POLA_JADWAL_PIKET,
  UNIT_ABSENSI_LIST,
  UnitAbsensi,
  UnitShiftSchedule,
} from '../types';

function getCurrentWibParts(): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  formatted: string;
} {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const getPart = (t: string) => parts.find((p) => p.type === t)?.value || '0';
  const year = Number(getPart('year')) || 2026;
  const month = Number(getPart('month')) || 12;
  const day = Number(getPart('day')) || 1;
  const hour = Number(getPart('hour')) % 24;
  const minute = Number(getPart('minute'));
  return {
    year,
    month,
    day,
    hour,
    minute,
    formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

function previewPunctuality(
  hour: number,
  minute: number,
  shift: 'Pagi' | 'Malam' | 'Non Shift',
  kegiatanFleksibel = false,
  isSelfScheduled = false
): { ketepatan: 'Tepat Waktu' | 'Telat' | 'Mandiri'; telatMenit: number } {
  if (isSelfScheduled) return { ketepatan: 'Mandiri', telatMenit: 0 };
  const totalMins = hour * 60 + minute;
  if (shift === 'Pagi') {
    const cutoff = 7 * 60;
    if (totalMins > cutoff) return { ketepatan: 'Telat', telatMenit: totalMins - cutoff };
    return { ketepatan: 'Tepat Waktu', telatMenit: 0 };
  }
  if (shift === 'Non Shift') {
    if (kegiatanFleksibel) return { ketepatan: 'Tepat Waktu', telatMenit: 0 };
    const cutoff = 8 * 60;
    if (totalMins > cutoff) return { ketepatan: 'Telat', telatMenit: totalMins - cutoff };
    return { ketepatan: 'Tepat Waktu', telatMenit: 0 };
  }
  const cutoff = 19 * 60;
  if (totalMins > cutoff) return { ketepatan: 'Telat', telatMenit: totalMins - cutoff };
  if (totalMins < 7 * 60) return { ketepatan: 'Telat', telatMenit: 24 * 60 - cutoff + totalMins };
  return { ketepatan: 'Tepat Waktu', telatMenit: 0 };
}

interface AttendanceWorkspaceProps {
  onAttendanceChanged?: (nextDutyStatus?: AnggotaDutyStatus) => void;
}

export function AttendanceWorkspace({ onAttendanceChanged }: AttendanceWorkspaceProps) {
  const { user, subscribeWsEvent, tteSettings, refreshUser } = useAuth();
  const { siteConfig } = usePublicSiteConfig();
  const isSuperAdmin = user?.role === 'super_admin';
  const lockedUnitTugas: UnitAbsensi =
    user?.unitTugas || user?.kelurahan || 'Satgas Linmas Kecamatan';
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [schedules, setSchedules] = useState<UnitShiftSchedule[]>([]);
  const [shift, setShift] = useState<'Pagi' | 'Malam' | 'Non Shift'>('Pagi');
  const [kegiatanFleksibel, setKegiatanFleksibel] = useState(false);
  const [autoClockOutEnabled, setAutoClockOutEnabled] = useState(true);
  const [togglingAutoOut, setTogglingAutoOut] = useState(false);
  const [scheduleTab, setScheduleTab] = useState<'resmi' | 'rotasi'>('resmi');
  const [selectedScheduleUnit, setSelectedScheduleUnit] = useState<UnitAbsensi>(
    () => (user?.role === 'super_admin' ? 'Satgas Linmas Kecamatan' : lockedUnitTugas)
  );
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [downloadingScheduleFmt, setDownloadingScheduleFmt] = useState<'png' | 'pdf' | 'print' | null>(null);
  const [filterUnit, setFilterUnit] = useState<string>('Semua');
  const [catatan, setCatatan] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [wibNow, setWibNow] = useState(getCurrentWibParts);
  const [nowDate, setNowDate] = useState(() => new Date());
  const [clockInBusy, setClockInBusy] = useState(false);
  const [clockOutBusyId, setClockOutBusyId] = useState<string | null>(null);
  const [clockOutError, setClockOutError] = useState<{ recordId: string; message: string } | null>(
    null
  );

  // GPS Geofence, Anti-Fake GPS & Dinas Luar state
  const [geoCoords, setGeoCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [geoSamples, setGeoSamples] = useState<GpsSample[]>([]);
  const [geoTampered, setGeoTampered] = useState(false);
  const [fakeGpsAnalysis, setFakeGpsAnalysis] = useState<FakeGpsAnalysis | null>(null);
  const [geoCheck, setGeoCheck] = useState<GeofenceCheckResult | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState('');
  const geoCapturedAtRef = useRef<number>(0);
  const [isDinasLuar, setIsDinasLuar] = useState(false);
  const [dinasLuarLokasi, setDinasLuarLokasi] = useState('');
  const [dinasLuarKeterangan, setDinasLuarKeterangan] = useState('');
  const [dinasLuarTanggalMulai, setDinasLuarTanggalMulai] = useState('');
  const [dinasLuarTanggalSelesai, setDinasLuarTanggalSelesai] = useState('');
  const [dinasLuarJamMulai, setDinasLuarJamMulai] = useState('');
  const [dinasLuarJamSelesai, setDinasLuarJamSelesai] = useState('');
  const [isWfh, setIsWfh] = useState(false);
  const [wfhKeterangan, setWfhKeterangan] = useState('');
  const [wfhDateMode, setWfhDateMode] = useState<'single' | 'multi'>('single');
  const [wfhDateDraft, setWfhDateDraft] = useState('');
  const [wfhTanggalList, setWfhTanggalList] = useState<string[]>([]);
  const [isP3kEligible, setIsP3kEligible] = useState(() => Boolean(user?.isP3k));
  const geoWatchIdRef = useRef<number | null>(null);
  const geoSettleTimerRef = useRef<number | null>(null);

  // Face Verification AI (@vladmandic/human) state
  const [faceSettings, setFaceSettings] = useState<FaceVerificationSettings>(DEFAULT_FACE_SETTINGS);
  const faceSettingsRef = useRef<FaceVerificationSettings>(DEFAULT_FACE_SETTINGS);
  faceSettingsRef.current = faceSettings;
  const effectiveMinRadiusMeters = faceSettings.minAttendanceRadiusMeters ?? 0;
  const effectiveMaxRadiusMeters =
    faceSettings.maxAttendanceRadiusMeters ?? OFFICE_GEOFENCE_RADIUS_METERS;
  const [faceEmbeddings, setFaceEmbeddings] = useState<number[][]>([]);
  const [faceSampleCount, setFaceSampleCount] = useState<number>(
    () => user?.faceSampleCount ?? 0
  );
  const [allowFaceReenroll, setAllowFaceReenroll] = useState<boolean>(
    () => Boolean(user?.allowFaceReenroll)
  );
  const [faceProfileLoading, setFaceProfileLoading] = useState(false);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [faceScanModalOpen, setFaceScanModalOpen] = useState(false);
  const [faceScanMode, setFaceScanMode] = useState<'clock_in' | 'clock_out'>('clock_in');
  const [pendingClockOut, setPendingClockOut] = useState<{
    recordId: string;
    alasanPulangFleksibel?: string;
    gpsCapturedAt: number;
    gpsPayload: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      geoSamples?: GpsSample[];
      geoTampered?: boolean;
    };
  } | null>(null);
  const [manualClockOutTarget, setManualClockOutTarget] = useState<{
    recordId: string;
    shiftLabel: string;
    alasanPulangFleksibel?: string;
    gpsCapturedAt: number;
    gpsPayload: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      geoSamples?: GpsSample[];
      geoTampered?: boolean;
    };
  } | null>(null);
  const [flexExitReason, setFlexExitReason] = useState('');
  const [manualFallbackExpanded, setManualFallbackExpanded] = useState(false);
  const [previewSelfieUrl, setPreviewSelfieUrl] = useState<string | null>(null);

  // Camera state (cadangan absensi manual, mendukung kamera depan dan belakang)
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeDeviceIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const cameraReqIdRef = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWibNow(getCurrentWibParts());
      setNowDate(new Date());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const stopCamera = () => {
    cameraReqIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    activeDeviceIdRef.current = null;
    setCameraOpen(false);
    setCameraSwitching(false);
  };

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => null);
    }
  }, [cameraOpen, cameraFacing]);

  const stopGeoWatch = () => {
    if (geoWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
    if (geoSettleTimerRef.current !== null) {
      window.clearTimeout(geoSettleTimerRef.current);
      geoSettleTimerRef.current = null;
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cameraReqIdRef.current += 1;
      stopGeoWatch();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const loadAttendance = () => {
    apiFetch<{ records: AttendanceRecord[] }>('/api/attendance', { cache: 'no-store' })
      .then((res) => setRecords(res.records))
      .catch((err) => setError((err as Error).message));
  };

  const loadSchedules = () => {
    apiFetch<{ schedules: UnitShiftSchedule[] }>('/api/schedules', { cache: 'no-store' })
      .then((res) => {
        const list = Array.isArray(res.schedules) ? res.schedules : [];
        if (!isSuperAdmin) {
          setSchedules(list.filter((s) => s.unitTugas === lockedUnitTugas));
        } else {
          setSchedules(list);
        }
      })
      .catch(() => null);
  };

  const loadFaceProfileAndSettings = () => {
    apiFetch<{ settings?: FaceVerificationSettings; isP3kEligible?: boolean }>(
      '/api/attendance/face-settings',
      { cache: 'no-store' }
    )
      .then((res) => {
        if (res.settings) setFaceSettings(res.settings);
        if (typeof res.isP3kEligible === 'boolean') setIsP3kEligible(res.isP3kEligible);
      })
      .catch(() => null);

    if (user?.role === 'anggota') {
      setFaceProfileLoading(true);
      apiFetch<{
        faceRegistered?: boolean;
        faceSampleCount?: number;
        faceEmbeddings?: number[][];
        allowFaceReenroll?: boolean;
        isP3kEligible?: boolean;
      }>('/api/attendance/face-profile', { cache: 'no-store' })
        .then((res) => {
          const embs = Array.isArray(res.faceEmbeddings) ? res.faceEmbeddings : [];
          setFaceEmbeddings(embs);
          setFaceSampleCount(res.faceSampleCount ?? embs.length);
          setAllowFaceReenroll(Boolean(res.allowFaceReenroll));
          if (typeof res.isP3kEligible === 'boolean') setIsP3kEligible(res.isP3kEligible);
        })
        .catch(() => null)
        .finally(() => setFaceProfileLoading(false));
    }
  };

  const detectLocation = () => {
    stopGeoWatch();
    if (!navigator.geolocation) {
      setGeoError('Browser tidak mendukung GPS. Jika sedang bertugas di luar wilayah, gunakan Mode Dinas Luar.');
      return;
    }

    const tampered = isGeolocationApiTampered();
    setGeoTampered(tampered);
    if (tampered) {
      const analysis = analyzeFakeGpsSamples([], true);
      setFakeGpsAnalysis(analysis);
      setGeoCheck(null);
      setGeoCoords(null);
      setGeoSamples([]);
      setGeoLoading(false);
      setGeoError('');
      return;
    }

    setGeoLoading(true);
    setGeoError('');
    setFakeGpsAnalysis(null);

    const collected: GpsSample[] = [];
    let settled = false;

    const finalizeWatch = () => {
      if (settled) return;
      settled = true;
      stopGeoWatch();
      setGeoLoading(false);
    };

    const handlePosition = (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracy =
        typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
          ? pos.coords.accuracy
          : null;
      const sample: GpsSample = {
        lat,
        lng,
        accuracy,
        altitude:
          typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
            ? pos.coords.altitude
            : null,
        altitudeAccuracy:
          typeof pos.coords.altitudeAccuracy === 'number' &&
          Number.isFinite(pos.coords.altitudeAccuracy)
            ? pos.coords.altitudeAccuracy
            : null,
        speed:
          typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
            ? pos.coords.speed
            : null,
        heading:
          typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
            ? pos.coords.heading
            : null,
        timestamp: typeof pos.timestamp === 'number' ? pos.timestamp : Date.now(),
      };

      collected.push(sample);
      const snapshot = collected.slice(-4);
      geoCapturedAtRef.current = Date.now();
      setGeoCoords({ lat, lng, accuracy: accuracy ?? undefined });
      setGeoSamples(snapshot);
      markSessionGeoGranted();

      const analysis = analyzeFakeGpsSamples(snapshot, tampered);
      setFakeGpsAnalysis(analysis);

      const check = checkMandalajatiGeofence(lat, lng, accuracy ?? undefined, {
        minRadiusMeters: faceSettingsRef.current.minAttendanceRadiusMeters,
        maxRadiusMeters: faceSettingsRef.current.maxAttendanceRadiusMeters,
      });
      setGeoCheck(check);

      // Langsung hentikan jika Fake GPS terdeteksi atau sudah terkumpul 3 sampel akurat
      if (analysis.suspected || collected.length >= 3) {
        finalizeWatch();
        return;
      }

      // Setelah sampel pertama masuk, tunggu maksimal 2,2 detik untuk verifikasi anti-spoofing multi-sampel
      if (geoSettleTimerRef.current === null) {
        geoSettleTimerRef.current = window.setTimeout(() => {
          finalizeWatch();
        }, 2200);
      }
    };

    const handleGeoError = (err: GeolocationPositionError) => {
      if (collected.length > 0) {
        finalizeWatch();
        return;
      }
      finalizeWatch();
      if (err.code === 1) {
        setGeoError(
          isRunningInIframe()
            ? 'Izin lokasi GPS diblokir oleh browser atau frame pratinjau. Izinkan lewat ikon gembok bilah alamat, buka tab baru, atau aktifkan Mode Dinas Luar.'
            : 'Izin lokasi GPS ditolak. Izinkan akses lokasi presisi tinggi di pengaturan browser untuk absen di area kantor.'
        );
      } else {
        setGeoError(
          'Gagal mengunci sinyal GPS presisi tinggi. Aktifkan GPS perangkat (High Accuracy) di area terbuka lalu klik Deteksi GPS.'
        );
      }
    };

    // Wajib GPS presisi tinggi & real-time (maximumAge: 0) tanpa fallback cache basi
    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      handlePosition,
      handleGeoError,
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  useEffect(() => {
    if (user && ['anggota', 'admin_kelurahan', 'super_admin'].includes(user.role)) {
      loadAttendance();
      loadSchedules();
    }
    if (user?.role === 'anggota') {
      detectLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (!isSuperAdmin) {
      setSelectedScheduleUnit(lockedUnitTugas);
      return;
    }
    const hasOwnUnitSchedule = schedules.some((s) => s.unitTugas === lockedUnitTugas);
    if (hasOwnUnitSchedule) {
      setSelectedScheduleUnit(lockedUnitTugas);
    } else {
      setSelectedScheduleUnit('Satgas Linmas Kecamatan');
    }
  }, [user, isSuperAdmin, lockedUnitTugas, schedules.length]);

  useEffect(() => {
    if (!user) return;
    loadFaceProfileAndSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'attendance:updated') {
        loadAttendance();
      }
      if (evt.type === 'schedule:updated') {
        loadSchedules();
      }
      if (evt.type === 'face_settings:updated' && evt.payload) {
        setFaceSettings(evt.payload as FaceVerificationSettings);
      }
      if (evt.type === 'face_profile:reset') {
        setFaceEmbeddings([]);
        setFaceSampleCount(0);
        setAllowFaceReenroll(false);
        void refreshUser();
      }
      if (evt.type === 'face_profile:updated') {
        loadFaceProfileAndSettings();
        void refreshUser();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeWsEvent]);

  const unitSchedules = useMemo(() => {
    const allowedTarget = isSuperAdmin ? selectedScheduleUnit : lockedUnitTugas;
    const list = schedules.filter((s) => s.unitTugas === allowedTarget);
    return list.sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
  }, [schedules, selectedScheduleUnit, isSuperAdmin, lockedUnitTugas]);

  const defaultUnitSchedule = useMemo(
    () => pickDefaultScheduleForMonth(unitSchedules, wibNow.year, wibNow.month),
    [unitSchedules, wibNow.year, wibNow.month]
  );

  const activeSchedule = useMemo(() => {
    if (unitSchedules.length === 0) {
      return null;
    }
    if (selectedScheduleId) {
      const exact = unitSchedules.find((s) => s.id === selectedScheduleId);
      if (exact) return exact;
    }
    return defaultUnitSchedule;
  }, [unitSchedules, selectedScheduleId, defaultUnitSchedule]);

  useEffect(() => {
    if (unitSchedules.length === 0 && scheduleTab !== 'resmi') {
      setScheduleTab('resmi');
    }
  }, [unitSchedules.length, scheduleTab]);

  useEffect(() => {
    if (defaultUnitSchedule && !unitSchedules.some((s) => s.id === selectedScheduleId)) {
      setSelectedScheduleId(defaultUnitSchedule.id);
    }
  }, [unitSchedules, selectedScheduleId, defaultUnitSchedule]);

  // Saat pergantian bulan WIB terjadi, otomatis arahkan ke jadwal bulan yang baru berjalan
  const lastWibPeriodRef = useRef(`${wibNow.year}-${wibNow.month}`);
  useEffect(() => {
    const periodKey = `${wibNow.year}-${wibNow.month}`;
    if (lastWibPeriodRef.current !== periodKey) {
      lastWibPeriodRef.current = periodKey;
      if (defaultUnitSchedule) {
        setSelectedScheduleId(defaultUnitSchedule.id);
      }
    }
  }, [wibNow.year, wibNow.month, defaultUnitSchedule]);

  const [tteQrDataUrl, setTteQrDataUrl] = useState<string>('');
  useEffect(() => {
    if (!activeSchedule?.tte?.enabled) {
      setTteQrDataUrl('');
      return;
    }
    const verifyPayload = [
      'TTE-ELEKTRONIK-SIMANDJA',
      `KODE:${activeSchedule.tte.signatureCode}`,
      `UNIT:${activeSchedule.unitTugas}`,
      `PERIODE:${formatMonthYearIndo(activeSchedule.year, activeSchedule.month)}`,
      `PEJABAT:${activeSchedule.tte.signerName}`,
      `JABATAN:${activeSchedule.tte.signerTitle}`,
      `NIP:${activeSchedule.tte.signerNip || '-'}`,
      `WAKTU:${activeSchedule.tte.signedAt}`,
    ].join('|');

    let cancelled = false;
    QRCode.toDataURL(verifyPayload, {
      width: 144,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setTteQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setTteQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeSchedule]);

  const memberScheduleToday = useMemo(() => {
    if (!user) return null;
    const targetList = schedules
      .filter((s) => s.unitTugas === lockedUnitTugas)
      .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
    const findMemberInSchedule = (sched?: UnitShiftSchedule) =>
      sched?.members.find((m) => isSameScheduleMemberName(user.namaLengkap, m.nama));

    const currentMonthSchedule = targetList.find(
      (s) => s.year === wibNow.year && s.month === wibNow.month
    );
    const currentMember = findMemberInSchedule(currentMonthSchedule);
    const todayTotalDays = currentMember?.days.length || 31;
    const todayIdx = Math.min(todayTotalDays - 1, Math.max(0, wibNow.day - 1));
    const todayCode = currentMember ? currentMember.days[todayIdx] || 'L' : null;

    // Cek jadwal kemarin (mendukung pergantian bulan/tahun) untuk lanjutan Piket Malam terakhir (00:00–06:59 WIB)
    const prevDate = new Date(Date.UTC(wibNow.year, wibNow.month - 1, wibNow.day - 1));
    const prevYear = prevDate.getUTCFullYear();
    const prevMonth = prevDate.getUTCMonth() + 1;
    const prevDay = prevDate.getUTCDate();
    const prevMonthSchedule = targetList.find((s) => s.year === prevYear && s.month === prevMonth);
    const prevMember = findMemberInSchedule(prevMonthSchedule);
    const prevTotalDays = prevMember?.days.length || 31;
    const prevIdx = Math.min(prevTotalDays - 1, Math.max(0, prevDay - 1));
    const prevCode = prevMember ? prevMember.days[prevIdx] || 'L' : null;

    const isNightShiftCarryover =
      (!todayCode || todayCode === 'L') && prevCode === 'M' && wibNow.hour < 7;

    if (!currentMonthSchedule || !currentMember) {
      if (isNightShiftCarryover && prevMonthSchedule && prevMember) {
        return {
          member: prevMember,
          code: 'L' as const,
          effectiveCode: 'M' as const,
          isNightShiftCarryover: true,
          prevDay,
          prevMonthLabel: formatMonthYearIndo(prevMonthSchedule.year, prevMonthSchedule.month),
          day: wibNow.day,
          monthLabel: formatMonthYearIndo(wibNow.year, wibNow.month),
          shiftLegend: prevMonthSchedule.shiftLegend,
        };
      }
      return null;
    }

    const code = todayCode || 'L';
    return {
      member: currentMember,
      code,
      effectiveCode: isNightShiftCarryover ? ('M' as const) : code,
      isNightShiftCarryover,
      prevDay,
      prevMonthLabel: prevMonthSchedule
        ? formatMonthYearIndo(prevMonthSchedule.year, prevMonthSchedule.month)
        : formatMonthYearIndo(currentMonthSchedule.year, currentMonthSchedule.month),
      day: wibNow.day,
      monthLabel: formatMonthYearIndo(currentMonthSchedule.year, currentMonthSchedule.month),
      shiftLegend: currentMonthSchedule.shiftLegend,
    };
  }, [user, lockedUnitTugas, schedules, wibNow.year, wibNow.month, wibNow.day, wibNow.hour]);

  useEffect(() => {
    if (isDinasLuar) return;
    if (memberScheduleToday?.effectiveCode === 'P') setShift('Pagi');
    if (memberScheduleToday?.effectiveCode === 'M') setShift('Malam');
    if (memberScheduleToday?.effectiveCode === 'N') setShift('Non Shift');
  }, [memberScheduleToday?.effectiveCode, isDinasLuar]);

  if (!user) return null;

  const isAnggota = user.role === 'anggota';

  const startCameraStream = async (targetFacing: 'environment' | 'user') => {
    const reqId = ++cameraReqIdRef.current;
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser tidak mendukung akses kamera langsung. Gunakan Chrome/Safari pada koneksi HTTPS.'
      );
      return;
    }
    setCameraSwitching(true);
    const previousDeviceId = activeDeviceIdRef.current;
    try {
      // Hentikan stream lama terlebih dahulu (wajib di Android/iOS sebelum ganti lensa)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }

      let stream: MediaStream | null = null;
      // 1. Coba exact facingMode agar HP langsung berpindah antara kamera depan/belakang
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: targetFacing } },
          audio: false,
        });
      } catch (exactErr) {
        const exactName = (exactErr as Error)?.name || '';
        if (
          exactName === 'NotAllowedError' ||
          exactName === 'PermissionDeniedError' ||
          exactName === 'SecurityError'
        ) {
          throw exactErr;
        }
      }

      // 2. Jika browser menolak exact, coba pilih deviceId lain (mis. perangkat multi-kamera)
      if (!stream && navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          if (videoInputs.length > 1) {
            const wantFront = targetFacing === 'user';
            const labelMatch = videoInputs.find((d) => {
              const lbl = d.label.toLowerCase();
              return wantFront
                ? /front|user|selfie|depan|facetime/.test(lbl)
                : /back|rear|environment|belakang/.test(lbl);
            });
            const altDevice =
              labelMatch ||
              videoInputs.find((d) => d.deviceId && d.deviceId !== previousDeviceId) ||
              videoInputs[0];
            if (altDevice?.deviceId) {
              stream = await navigator.mediaDevices.getUserMedia({
                video: { deviceId: { exact: altDevice.deviceId } },
                audio: false,
              });
            }
          }
        } catch {
          // lanjut ke fallback ideal
        }
      }

      // 3. Fallback ideal facingMode lalu default video: true (laptop/desktop 1 kamera)
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: targetFacing } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      if (!mountedRef.current || reqId !== cameraReqIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const activeTrack = stream.getVideoTracks()[0];
      const settings = activeTrack?.getSettings?.();
      activeDeviceIdRef.current = settings?.deviceId || null;
      const resolvedFacing: 'environment' | 'user' =
        settings?.facingMode === 'user'
          ? 'user'
          : settings?.facingMode === 'environment'
            ? 'environment'
            : targetFacing;

      streamRef.current = stream;
      setCameraFacing(resolvedFacing);
      markSessionCamGranted();
      setCameraOpen(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => null);
      }
    } catch (err) {
      if (!mountedRef.current || reqId !== cameraReqIdRef.current) return;
      const errName = (err as Error)?.name || '';
      const denied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError';
      setCameraError(
        denied
          ? isRunningInIframe()
            ? 'Izin kamera ditolak atau dibatasi di mode pratinjau. Izinkan di ikon gembok browser atau buka di tab baru.'
            : 'Izin akses kamera ditolak. Izinkan kamera di pengaturan situs browser untuk mengambil foto langsung di lokasi.'
          : 'Kamera tidak terdeteksi atau sedang dipakai aplikasi lain. Tutup aplikasi lain yang memakai kamera lalu coba lagi.'
      );
    } finally {
      if (mountedRef.current && reqId === cameraReqIdRef.current) {
        setCameraSwitching(false);
      }
    }
  };

  const handleOpenCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    await startCameraStream(facing);
  };

  const handleSwitchCamera = async () => {
    const nextFacing: 'environment' | 'user' =
      cameraFacing === 'environment' ? 'user' : 'environment';
    await startCameraStream(nextFacing);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    const maxW = 720;
    const ratio = video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
    canvas.width = Math.min(maxW, video.videoWidth || maxW);
    canvas.height = Math.round(canvas.width / ratio);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      setFotoUrl(dataUrl);
    }
    stopCamera();
  };

  const hasScheduledDutyToday = Boolean(
    memberScheduleToday && memberScheduleToday.effectiveCode !== 'L'
  );
  const scheduledShiftToday: 'Pagi' | 'Malam' | 'Non Shift' | null =
    memberScheduleToday?.effectiveCode === 'P'
      ? 'Pagi'
      : memberScheduleToday?.effectiveCode === 'M'
        ? 'Malam'
        : memberScheduleToday?.effectiveCode === 'N'
          ? 'Non Shift'
          : null;

  const todayWibIso = `${wibNow.year}-${String(wibNow.month).padStart(2, '0')}-${String(
    wibNow.day
  ).padStart(2, '0')}`;
  const myActiveAttendance =
    user?.role === 'anggota'
      ? records.find((rec) => rec.userId === user.id && rec.status === 'Bertugas')
      : undefined;
  const myTodayRecords =
    user?.role === 'anggota'
      ? records.filter((rec) => rec.userId === user.id && rec.tanggal === todayWibIso)
      : [];
  const canStartTonightMalam2 =
    myTodayRecords.length > 0 &&
    (shift === 'Malam' || memberScheduleToday?.effectiveCode === 'M') &&
    wibNow.hour >= 18 &&
    myTodayRecords.every(
      (rec) =>
        rec.shift === 'Malam' &&
        rec.status === 'Selesai' &&
        Boolean(rec.jamMasukWib) &&
        rec.jamMasukWib! < '07:00'
    );
  const myTodayAttendance = canStartTonightMalam2 ? undefined : myTodayRecords[0];
  const hasBlockedDoubleClockIn = Boolean(myActiveAttendance || myTodayAttendance);

  const effectiveSelectedShift = isWfh ? 'Non Shift' : shift;
  const clockInWindow = getClockInWindowStatus(
    effectiveSelectedShift,
    wibNow.hour,
    wibNow.minute,
    { kegiatanFleksibel, isWfh, shiftHours: siteConfig.shiftHours }
  );
  const isFakeGpsBlocked = Boolean(fakeGpsAnalysis?.suspected);
  const isScheduleSatisfied =
    isDinasLuar || isWfh || (hasScheduledDutyToday && scheduledShiftToday === shift);
  const isLocationSatisfied =
    !isFakeGpsBlocked &&
    (isWfh
      ? wfhKeterangan.trim().length >= 5
      : isDinasLuar
        ? dinasLuarLokasi.trim().length >= 3 && dinasLuarKeterangan.trim().length >= 5
        : Boolean(geoCoords && geoCheck?.inside && !geoCheck.accuracyTooLow));
  const isPhotoSatisfied = Boolean(fotoUrl);
  const isFaceEnrolled = faceEmbeddings.length >= 3;
  const faceEnabled = faceSettings.allowFaceAttendance !== false;
  const manualEnabled = Boolean(faceSettings.allowManualFallback);

  const canStartFaceScan =
    faceEnabled &&
    !clockInBusy &&
    !hasBlockedDoubleClockIn &&
    !isFakeGpsBlocked &&
    isScheduleSatisfied &&
    (isWfh || isDinasLuar || clockInWindow.allowed) &&
    isLocationSatisfied &&
    isFaceEnrolled;

  const canSubmitManualClockIn =
    manualEnabled &&
    !clockInBusy &&
    !hasBlockedDoubleClockIn &&
    !isFakeGpsBlocked &&
    isScheduleSatisfied &&
    (isWfh || isDinasLuar || clockInWindow.allowed) &&
    isLocationSatisfied &&
    isPhotoSatisfied;

  const validatePreClockIn = (): boolean => {
    if (myActiveAttendance) {
      setError(
        'Anda masih memiliki sesi piket aktif. Selesaikan piket (Akhiri Piket) terlebih dahulu sebelum mencatat absensi baru.'
      );
      return false;
    }
    if (myTodayAttendance) {
      setError(
        'Anda sudah tercatat absen hari ini. Sistem mencegah absensi ganda pada tanggal yang sama.'
      );
      return false;
    }
    if (isFakeGpsBlocked) {
      setError(
        `Fake GPS / lokasi palsu terdeteksi! ${
          fakeGpsAnalysis?.primaryReason ||
          'Matikan aplikasi Fake GPS / Mock Location lalu klik Deteksi GPS ulang.'
        }`
      );
      return false;
    }
    if (!isScheduleSatisfied) {
      setError(
        'Hari ini Anda tidak terjadwal piket (Lepas Piket / Belum Terjadwal). Absensi hanya bisa dilakukan sesuai jadwal piket atau klik Mode Dinas Luar / WFH P3K.'
      );
      return false;
    }
    if (!isWfh && !isDinasLuar && !clockInWindow.allowed) {
      setError(
        clockInWindow.reason || 'Waktu absensi masuk untuk shift ini belum dibuka.'
      );
      return false;
    }
    if (isWfh) {
      if (wfhKeterangan.trim().length < 5) {
        setError('Untuk Mode WFH P3K, isi uraian rencana kerja / tugas WFH minimal 5 karakter.');
        return false;
      }
      if (wfhDateMode === 'multi' && wfhTanggalList.length === 0) {
        setError('Pilih minimal 1 tanggal WFH atau beralih ke mode Satu Hari.');
        return false;
      }
    } else if (isDinasLuar) {
      if (dinasLuarLokasi.trim().length < 3 || dinasLuarKeterangan.trim().length < 5) {
        setError('Untuk Mode Dinas Luar, isi lokasi tugas luar dan keterangan surat tugas/kegiatan.');
        return false;
      }
      if (
        dinasLuarTanggalMulai &&
        dinasLuarTanggalSelesai &&
        dinasLuarTanggalSelesai < dinasLuarTanggalMulai
      ) {
        setError('Tanggal selesai Dinas Luar tidak boleh lebih awal dari tanggal mulai.');
        return false;
      }
    } else {
      if (!geoCoords || !geoCheck) {
        setError(
          'Lokasi GPS belum terdeteksi. Aktifkan GPS akurasi tinggi dan pastikan berada di dekat Kantor Kecamatan Mandalajati atau Kantor Kelurahan.'
        );
        return false;
      }
      if (geoCheck.accuracyTooLow) {
        setError(
          `Sinyal GPS terlalu lemah (±${geoCheck.accuracyMeters ?? 0} m, maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka lalu klik Deteksi GPS ulang.`
        );
        return false;
      }
      if (!geoCheck.inside) {
        setError(
          `Maaf kamu tidak berada di wilayah kantor. Lokasi Anda berjarak ${formatDistanceIndo(
            geoCheck.distanceMeters
          )} dari ${geoCheck.nearestOfficeName} (batas maksimal ${geoCheck.maxRadiusMeters} m dari Kantor Kecamatan/Kelurahan).`
        );
        return false;
      }
    }
    return true;
  };

  const readFreshClockOutGps = (): Promise<{
    lat: number;
    lng: number;
    accuracy?: number;
    samples: GpsSample[];
    tampered: boolean;
  }> => {
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(
          new Error(
            'Browser Anda tidak mendukung akses lokasi GPS. Aktifkan GPS di perangkat untuk melanjutkan absensi di dekat kantor.'
          )
        );
        return;
      }
      const tampered = isGeolocationApiTampered();
      if (tampered) {
        setGeoTampered(true);
        reject(
          new Error(
            'Indikasi manipulasi GPS (Fake GPS) terdeteksi pada browser. Matikan aplikasi lokasi palsu lalu coba ulang.'
          )
        );
        return;
      }

      const collected: GpsSample[] = [];
      let finished = false;
      let watchId: number | null = null;
      let settleTimer: number | null = null;

      const finish = (err?: Error) => {
        if (finished) return;
        finished = true;
        if (watchId !== null) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
        if (settleTimer !== null) {
          window.clearTimeout(settleTimer);
          settleTimer = null;
        }
        if (err) {
          reject(err);
          return;
        }
        const latest = collected[collected.length - 1];
        const snapshot = collected.slice(-4);
        const accuracy = latest.accuracy ?? undefined;
        geoCapturedAtRef.current = Date.now();
        setGeoCoords({ lat: latest.lat, lng: latest.lng, accuracy });
        setGeoSamples(snapshot);
        setGeoCheck(
          checkMandalajatiGeofence(latest.lat, latest.lng, accuracy, {
            minRadiusMeters: faceSettingsRef.current.minAttendanceRadiusMeters,
            maxRadiusMeters: faceSettingsRef.current.maxAttendanceRadiusMeters,
          })
        );
        const analysis = analyzeFakeGpsSamples(snapshot, false);
        setFakeGpsAnalysis(analysis);
        if (analysis.suspected) {
          reject(
            new Error(
              `Fake GPS / lokasi palsu terdeteksi! ${
                analysis.primaryReason || 'Matikan aplikasi lokasi palsu lalu coba lagi.'
              }`
            )
          );
          return;
        }
        resolve({
          lat: latest.lat,
          lng: latest.lng,
          accuracy,
          samples: snapshot,
          tampered: false,
        });
      };

      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          markSessionGeoGranted();
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy =
            typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
              ? pos.coords.accuracy
              : null;
          collected.push({
            lat,
            lng,
            accuracy,
            altitude:
              typeof pos.coords.altitude === 'number' && Number.isFinite(pos.coords.altitude)
                ? pos.coords.altitude
                : null,
            altitudeAccuracy:
              typeof pos.coords.altitudeAccuracy === 'number' &&
              Number.isFinite(pos.coords.altitudeAccuracy)
                ? pos.coords.altitudeAccuracy
                : null,
            speed:
              typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
                ? pos.coords.speed
                : null,
            heading:
              typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading)
                ? pos.coords.heading
                : null,
            timestamp: typeof pos.timestamp === 'number' ? pos.timestamp : Date.now(),
          });

          const quickAnalysis = analyzeFakeGpsSamples(collected, false);
          if (quickAnalysis.suspected || collected.length >= 3) {
            finish();
            return;
          }
          if (settleTimer === null) {
            settleTimer = window.setTimeout(() => {
              finish();
            }, 1600);
          }
        },
        (geoErr) => {
          if (collected.length > 0) {
            finish();
            return;
          }
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            finish(
              new Error(
                'Izin lokasi GPS ditolak. Izinkan akses lokasi di browser dan pastikan Anda berada di dekat Kantor Kecamatan/Kelurahan.'
              )
            );
          } else {
            finish(
              new Error(
                'Gagal mendapatkan lokasi GPS terkini. Aktifkan GPS akurasi tinggi, pindah ke area terbuka dekat kantor, lalu coba lagi.'
              )
            );
          }
        },
        { enableHighAccuracy: true, timeout: 14000, maximumAge: 0 }
      );
    });
  };

  const ensureFreshOfficeGps = async (): Promise<{
    latitude?: number;
    longitude?: number;
    accuracyMeters?: number;
    geoSamples?: GpsSample[];
    geoTampered?: boolean;
  }> => {
    if (isWfh || isDinasLuar) {
      return {
        latitude: geoCoords?.lat,
        longitude: geoCoords?.lng,
        accuracyMeters: geoCoords?.accuracy,
        geoSamples,
        geoTampered,
      };
    }

    const isFresh =
      Boolean(geoCoords) &&
      geoSamples.length > 0 &&
      geoCapturedAtRef.current > 0 &&
      Date.now() - geoCapturedAtRef.current <= 55_000;

    if (isFresh && geoCoords) {
      return {
        latitude: geoCoords.lat,
        longitude: geoCoords.lng,
        accuracyMeters: geoCoords.accuracy,
        geoSamples,
        geoTampered,
      };
    }

    const gps = await readFreshClockOutGps();
    const check = checkMandalajatiGeofence(gps.lat, gps.lng, gps.accuracy, {
      minRadiusMeters: faceSettingsRef.current.minAttendanceRadiusMeters,
      maxRadiusMeters: faceSettingsRef.current.maxAttendanceRadiusMeters,
    });
    if (check.accuracyTooLow) {
      throw new Error(
        `Sinyal GPS terlalu lemah (±${check.accuracyMeters ?? 0} m, maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka lalu klik Deteksi GPS ulang.`
      );
    }
    if (!check.inside) {
      if (check.tooClose) {
        throw new Error(
          `Lokasi Anda terlalu dekat dengan titik kantor (${formatDistanceIndo(
            check.distanceMeters
          )} dari ${check.nearestOfficeName}, batas minimal ${check.minRadiusMeters ?? 0} m).`
        );
      }
      throw new Error(
        `Maaf kamu tidak berada di wilayah kantor. Lokasi Anda berjarak ${formatDistanceIndo(
          check.distanceMeters
        )} dari ${check.nearestOfficeName} (batas maksimal ${check.maxRadiusMeters} m dari Kantor Kecamatan/Kelurahan).`
      );
    }
    return {
      latitude: gps.lat,
      longitude: gps.lng,
      accuracyMeters: gps.accuracy,
      geoSamples: gps.samples,
      geoTampered: gps.tampered,
    };
  };

  const submitAttendanceRecord = async (params: {
    metode_absen: 'wajah' | 'manual';
    foto_bukti: string;
    skor_kemiripan?: number;
    skor_liveness?: number;
    skor_antispoof?: number;
    liveEmbedding?: number[];
    faceChallengeToken?: string;
    freshGps?: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      geoSamples?: GpsSample[];
      geoTampered?: boolean;
    };
  }) => {
    setClockInBusy(true);
    try {
      const gpsPayload = params.freshGps ?? (await ensureFreshOfficeGps());
      const effectiveShift = isWfh ? 'Non Shift' : shift;
      const res = await apiFetch<{
        record: AttendanceRecord;
        dutyStatus?: AnggotaDutyStatus;
      }>('/api/attendance/clock-in', {
        method: 'POST',
        body: JSON.stringify({
          shift: effectiveShift,
          kegiatanFleksibel:
            effectiveShift === 'Non Shift' ? Boolean(kegiatanFleksibel || isWfh) : undefined,
          autoClockOutEnabled,
          unitTugas: lockedUnitTugas,
          namaAnggota: user.namaLengkap,
          catatan,
          fotoUrl: params.foto_bukti,
          foto_bukti: params.foto_bukti,
          metode_absen: params.metode_absen,
          skor_kemiripan: params.skor_kemiripan,
          skor_liveness: params.skor_liveness,
          skor_antispoof: params.skor_antispoof,
          liveEmbedding: params.liveEmbedding,
          faceChallengeToken: params.faceChallengeToken,
          latitude: gpsPayload.latitude,
          longitude: gpsPayload.longitude,
          accuracyMeters: gpsPayload.accuracyMeters,
          geoSamples: gpsPayload.geoSamples,
          geoTampered: gpsPayload.geoTampered,
          isDinasLuar: !isWfh && isDinasLuar,
          dinasLuarLokasi: !isWfh && isDinasLuar ? dinasLuarLokasi.trim() : undefined,
          dinasLuarKeterangan: !isWfh && isDinasLuar ? dinasLuarKeterangan.trim() : undefined,
          dinasLuarTanggalMulai:
            !isWfh && isDinasLuar && dinasLuarTanggalMulai ? dinasLuarTanggalMulai : undefined,
          dinasLuarTanggalSelesai:
            !isWfh && isDinasLuar && dinasLuarTanggalSelesai ? dinasLuarTanggalSelesai : undefined,
          dinasLuarJamMulai:
            !isWfh && isDinasLuar && dinasLuarJamMulai ? dinasLuarJamMulai : undefined,
          dinasLuarJamSelesai:
            !isWfh && isDinasLuar && dinasLuarJamSelesai ? dinasLuarJamSelesai : undefined,
          isWfh,
          wfhKeterangan: isWfh ? wfhKeterangan.trim() : undefined,
          wfhTanggalList:
            isWfh
              ? wfhDateMode === 'multi' && wfhTanggalList.length > 0
                ? wfhTanggalList
                : [todayWibIso]
              : undefined,
        }),
      });
      setRecords((prev) => [res.record, ...prev]);
      setCatatan('');
      setFotoUrl('');
      setDinasLuarLokasi('');
      setDinasLuarKeterangan('');
      setWfhKeterangan('');
      const ket = res.record.ketepatan || 'Tepat Waktu';
      const lateNote =
        ket === 'Telat' && res.record.telatMenit
          ? ` (Telat ${res.record.telatMenit} menit)`
          : '';
      const modeLabel = res.record.isWfh
        ? ' [WFH P3K]'
        : res.record.isDinasLuar
          ? ` [Dinas Luar: ${res.record.dinasLuarLokasi}]`
          : res.record.detectedKelurahan
            ? ` [Wilayah Kel. ${res.record.detectedKelurahan}]`
            : '';
      const methodNote =
        params.metode_absen === 'wajah' && typeof res.record.skor_kemiripan === 'number'
          ? ` · Verifikasi Wajah (${Math.round(res.record.skor_kemiripan)}%)`
          : ' · Metode Manual';
      setMessage(
        `Absensi ${res.record.namaAnggota}${modeLabel} · Shift ${res.record.shift} tercatat (${ket}${lateNote}${methodNote}). Status Anda aktif Piket hingga jadwal pulang.`
      );
      void refreshUser();
      onAttendanceChanged?.(res.dutyStatus);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setClockInBusy(false);
    }
  };

  const handleOpenFaceScan = async () => {
    setMessage('');
    setError('');
    if (!faceEnabled) {
      setError(
        'Absensi Verifikasi Wajah sedang dinonaktifkan oleh Super Admin. Gunakan Absensi Manual (Kamera Langsung) di bawah.'
      );
      return;
    }
    if (!isFaceEnrolled) {
      setEnrollModalOpen(true);
      return;
    }
    if (!validatePreClockIn()) return;
    if (!isWfh && !isDinasLuar && Date.now() - geoCapturedAtRef.current > 55_000) {
      setClockInBusy(true);
      try {
        await ensureFreshOfficeGps();
      } catch (err) {
        setError((err as Error).message || 'Gagal memperbarui lokasi GPS sebelum scan wajah.');
        setClockInBusy(false);
        return;
      }
      setClockInBusy(false);
    }
    setPendingClockOut(null);
    setFaceScanMode('clock_in');
    setFaceScanModalOpen(true);
  };

  const handleClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (!manualEnabled) {
      setError(
        'Absensi manual dinonaktifkan oleh Super Admin. Wajib menggunakan tombol Verifikasi Wajah Langsung.'
      );
      return;
    }
    if (!validatePreClockIn()) return;
    if (!fotoUrl) {
      setError('Ambil foto bukti langsung melalui kamera terlebih dahulu sebelum absen manual.');
      return;
    }
    await submitAttendanceRecord({
      metode_absen: 'manual',
      foto_bukti: fotoUrl,
    });
  };

  const prepareClockOutGps = async (recordId: string) => {
    const targetRecord = records.find((r) => r.id === recordId);
    const bypassOfficeGeofence = Boolean(targetRecord?.isWfh || targetRecord?.isDinasLuar);
    let gpsPayload: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      geoSamples?: GpsSample[];
      geoTampered?: boolean;
    } = {};

    if (bypassOfficeGeofence) {
      try {
        const gps = await readFreshClockOutGps();
        gpsPayload = {
          latitude: gps.lat,
          longitude: gps.lng,
          accuracyMeters: gps.accuracy,
          geoSamples: gps.samples,
          geoTampered: gps.tampered,
        };
      } catch {
        // WFH P3K / Dinas Luar tetap bisa akhiri tugas walau GPS kantor tidak aktif
      }
      return gpsPayload;
    }

    const gps = await readFreshClockOutGps();
    const check = checkMandalajatiGeofence(gps.lat, gps.lng, gps.accuracy, {
      minRadiusMeters: faceSettingsRef.current.minAttendanceRadiusMeters,
      maxRadiusMeters: faceSettingsRef.current.maxAttendanceRadiusMeters,
    });
    if (check.accuracyTooLow) {
      throw new Error(
        `Sinyal GPS terlalu lemah (±${check.accuracyMeters ?? 0} m, maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dekat kantor lalu coba lagi.`
      );
    }
    if (!check.inside) {
      if (check.tooClose) {
        throw new Error(
          `Tidak bisa mengakhiri piket karena lokasi Anda terlalu dekat dengan titik kantor (${formatDistanceIndo(
            check.distanceMeters
          )} dari ${check.nearestOfficeName}, batas minimal ${check.minRadiusMeters ?? 0} m).`
        );
      }
      throw new Error(
        `Tidak bisa mengakhiri piket karena lokasi Anda jauh dari kantor. Jarak Anda ${formatDistanceIndo(
          check.distanceMeters
        )} dari ${check.nearestOfficeName} (batas maksimal ${check.maxRadiusMeters} m dari Kantor Kecamatan/Kelurahan).`
      );
    }
    return {
      latitude: gps.lat,
      longitude: gps.lng,
      accuracyMeters: gps.accuracy,
      geoSamples: gps.samples,
      geoTampered: gps.tampered,
    };
  };

  const executeClockOutRequest = async (
    recordId: string,
    initialGpsPayload: {
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      geoSamples?: GpsSample[];
      geoTampered?: boolean;
    },
    extra: {
      metode_absen_pulang: 'wajah' | 'manual';
      foto_bukti_pulang?: string;
      skor_kemiripan_pulang?: number;
      skor_liveness_pulang?: number;
      skor_antispoof_pulang?: number;
      liveEmbedding?: number[];
      faceChallengeToken?: string;
      alasanPulangFleksibel?: string;
      gpsCapturedAt?: number;
    }
  ) => {
    setClockOutBusyId(recordId);
    try {
      let gpsPayload = initialGpsPayload;
      if (extra.gpsCapturedAt && Date.now() - extra.gpsCapturedAt > 65_000) {
        gpsPayload = await prepareClockOutGps(recordId);
      }
      const res = await apiFetch<{
        record: AttendanceRecord;
        dutyStatus?: AnggotaDutyStatus;
      }>('/api/attendance/clock-out', {
        method: 'POST',
        body: JSON.stringify({
          recordId,
          ...gpsPayload,
          metode_absen_pulang: extra.metode_absen_pulang,
          foto_bukti_pulang: extra.foto_bukti_pulang,
          skor_kemiripan_pulang: extra.skor_kemiripan_pulang,
          skor_liveness_pulang: extra.skor_liveness_pulang,
          skor_antispoof_pulang: extra.skor_antispoof_pulang,
          liveEmbedding: extra.liveEmbedding,
          faceChallengeToken: extra.faceChallengeToken,
          alasanPulangFleksibel: extra.alasanPulangFleksibel,
        }),
      });
      setRecords((prev) => prev.map((r) => (r.id === res.record.id ? res.record : r)));
      setFlexExitReason('');
      const methodLabel =
        extra.metode_absen_pulang === 'wajah' &&
        typeof res.record.skor_kemiripan_pulang === 'number'
          ? ` · Verifikasi Wajah (${Math.round(res.record.skor_kemiripan_pulang)}%)`
          : ' · Metode Manual';
      const nextStatusLabel = res.dutyStatus?.dutyType
        ? ` Status kini: ${res.dutyStatus.dutyType}.`
        : '';
      setMessage(
        `${res.record.isWfh ? 'WFH P3K' : 'Piket'} ${res.record.namaAnggota} (${res.record.shift}) telah selesai dicatat${methodLabel}.${nextStatusLabel}`
      );
      void refreshUser();
      onAttendanceChanged?.(res.dutyStatus);
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengakhiri piket.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
    } finally {
      setClockOutBusyId(null);
    }
  };

  const handleStartClockOutFace = async (recordId: string, flexibleReason?: string) => {
    setError('');
    setMessage('');
    setClockOutError(null);
    if (!faceEnabled) {
      const msg =
        'Verifikasi Wajah sedang dinonaktifkan oleh Super Admin. Gunakan tombol Akhiri Manual (Kamera Langsung).';
      setError(msg);
      setClockOutError({ recordId, message: msg });
      return;
    }
    if (!isFaceEnrolled) {
      const msg =
        'Daftarkan wajah Anda terlebih dahulu (3–5 sampel) sebelum mengakhiri piket dengan Verifikasi Wajah.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
      setEnrollModalOpen(true);
      return;
    }
    setClockOutBusyId(recordId);
    try {
      const gpsPayload = await prepareClockOutGps(recordId);
      setPendingClockOut({
        recordId,
        gpsPayload,
        gpsCapturedAt: Date.now(),
        alasanPulangFleksibel: flexibleReason?.trim() || undefined,
      });
      setFaceScanMode('clock_out');
      setFaceScanModalOpen(true);
    } catch (err) {
      const msg = (err as Error).message || 'Gagal memverifikasi lokasi GPS untuk akhiri piket.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
    } finally {
      setClockOutBusyId(null);
    }
  };

  const handleToggleAutoClockOut = async (recordId: string, nextEnabled: boolean) => {
    setTogglingAutoOut(true);
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/attendance/${recordId}/auto-clock-out`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setRecords((prev) =>
        prev.map((r) => (r.id === recordId ? { ...r, autoClockOutDisabled: !nextEnabled } : r))
      );
      setMessage(
        nextEnabled
          ? 'Pulang otomatis diaktifkan kembali untuk sesi piket ini.'
          : 'Pulang otomatis dinonaktifkan (Mode Lembur). Jangan lupa absen pulang manual setelah selesai.'
      );
    } catch (err) {
      setError((err as Error).message || 'Gagal mengubah pengaturan pulang otomatis.');
    } finally {
      setTogglingAutoOut(false);
    }
  };

  const handleClockOutManual = async (recordId: string, flexibleReason?: string) => {
    setError('');
    setMessage('');
    setClockOutError(null);
    if (!manualEnabled) {
      const msg =
        'Akhiri piket manual dinonaktifkan oleh Super Admin. Wajib menggunakan Verifikasi Wajah.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
      return;
    }
    const targetRec = records.find((r) => r.id === recordId);
    setClockOutBusyId(recordId);
    try {
      const gpsPayload = await prepareClockOutGps(recordId);
      setManualClockOutTarget({
        recordId,
        shiftLabel: targetRec ? `Shift ${targetRec.shift}` : 'Piket',
        alasanPulangFleksibel: flexibleReason?.trim() || undefined,
        gpsCapturedAt: Date.now(),
        gpsPayload,
      });
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengakhiri piket.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
    } finally {
      setClockOutBusyId(null);
    }
  };

  const handleFaceVerified = async (result: FaceVerificationResultPayload) => {
    setFaceScanModalOpen(false);
    setMessage('');
    setError('');
    if (faceScanMode === 'clock_out' && pendingClockOut) {
      const target = pendingClockOut;
      setPendingClockOut(null);
      await executeClockOutRequest(target.recordId, target.gpsPayload, {
        metode_absen_pulang: 'wajah',
        foto_bukti_pulang: result.foto_bukti,
        skor_kemiripan_pulang: result.skor_kemiripan,
        skor_liveness_pulang: result.skor_liveness,
        skor_antispoof_pulang: result.skor_antispoof,
        liveEmbedding: result.liveEmbedding,
        faceChallengeToken: result.faceChallengeToken,
        alasanPulangFleksibel: target.alasanPulangFleksibel,
        gpsCapturedAt: target.gpsCapturedAt,
      });
      return;
    }
    await submitAttendanceRecord({
      metode_absen: 'wajah',
      foto_bukti: result.foto_bukti,
      skor_kemiripan: result.skor_kemiripan,
      skor_liveness: result.skor_liveness,
      skor_antispoof: result.skor_antispoof,
      liveEmbedding: result.liveEmbedding,
      faceChallengeToken: result.faceChallengeToken,
    });
  };

  const scheduleDays = POLA_JADWAL_PIKET.map((code, idx) => {
    const d = new Date();
    d.setDate(d.getDate() + idx);
    return {
      dayIndex: idx + 1,
      dateLabel: d.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      }),
      code,
    };
  });

  // Security & privacy rule: Anggota ONLY ever sees their own attendance records
  const filteredRecords = records.filter((rec) => {
    if (isAnggota) {
      return rec.userId === user.id;
    }
    const unit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
    return filterUnit === 'Semua' || unit === filterUnit;
  });

  const punctualityPreview = previewPunctuality(
    wibNow.hour,
    wibNow.minute,
    effectiveSelectedShift,
    kegiatanFleksibel || isWfh,
    isDinasLuar || isWfh
  );

  const totalDaysActive = activeSchedule
    ? daysInMonth(activeSchedule.year, activeSchedule.month)
    : 31;

  const myActiveClockOutLock = myActiveAttendance
    ? getClockOutLockStatus(myActiveAttendance.shift, myActiveAttendance.waktuMasuk, nowDate, {
        kegiatanFleksibel: myActiveAttendance.kegiatanFleksibel,
        isWfh: myActiveAttendance.isWfh,
        isDinasLuar: myActiveAttendance.isDinasLuar,
        shiftHours: siteConfig.shiftHours,
      })
    : null;
  const canUseFlexibleEarlyExit = Boolean(
    myActiveAttendance &&
      myActiveClockOutLock &&
      !myActiveClockOutLock.canClockOut &&
      myActiveClockOutLock.allowFlexibleExit &&
      flexExitReason.trim().length >= 5
  );

  return (
    <div className="space-y-6">
      {/* Banner sesi piket aktif */}
      {myActiveAttendance && myActiveClockOutLock && (
        <section className="relative overflow-hidden rounded-2xl border border-amber-300/90 bg-gradient-to-r from-ink-950 via-emerald-950 to-ink-950 p-5 text-white shadow-lg">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/40 bg-mint-400/15 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-mint-200 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-300 animate-pulse" />
                  Sesi Piket Aktif · Shift {myActiveAttendance.shift}
                </span>
                <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                  Masuk: {formatDateIndo(myActiveAttendance.waktuMasuk, true)}
                  {myActiveAttendance.jamMasukWib ? ` (${myActiveAttendance.jamMasukWib} WIB)` : ''}
                </span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                {myActiveAttendance.shift === 'Malam'
                  ? 'Piket Malam Sedang Berlangsung: Akhiri Piket / Absen Pulang Pukul 07:00 WIB'
                  : `Piket ${myActiveAttendance.shift} Sedang Berlangsung`}
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 max-w-2xl">
                {myActiveAttendance.shift === 'Malam'
                  ? `Status Anda tetap Piket hingga klik Akhiri Piket (${
                      faceEnabled && manualEnabled
                        ? 'Verifikasi Wajah atau Kamera Manual'
                        : faceEnabled
                          ? 'Wajib Verifikasi Wajah'
                          : 'Kamera Manual Langsung'
                    } + zona GPS kantor). Mulai pukul 07:00 WIB, klik tombol di samping agar status berubah menjadi Lepas Piket / Libur.`
                  : `Status Anda tetap aktif Piket (${myActiveAttendance.jamShift}) hingga klik Akhiri Piket (${
                      faceEnabled && manualEnabled
                        ? 'Verifikasi Wajah atau Kamera Manual'
                        : faceEnabled
                          ? 'Wajib Verifikasi Wajah'
                          : 'Kamera Manual Langsung'
                    } + zona GPS kantor, terbuka pukul ${myActiveClockOutLock.unlockLabel}).`}
              </p>
              <label className="mt-2 inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer hover:bg-white/15 transition-colors">
                <input
                  type="checkbox"
                  checked={!myActiveAttendance.autoClockOutDisabled}
                  disabled={togglingAutoOut}
                  onChange={(e) =>
                    handleToggleAutoClockOut(myActiveAttendance.id, e.target.checked)
                  }
                  className="w-3.5 h-3.5 accent-amber-400 rounded cursor-pointer"
                />
                <span>
                  {myActiveAttendance.autoClockOutDisabled
                    ? 'Pulang Otomatis NONAKTIF (Mode Lembur, absen manual)'
                    : myActiveAttendance.kegiatanFleksibel && !myActiveAttendance.isWfh
                      ? 'Pulang Otomatis AKTIF (otomatis 2 jam setelah masuk)'
                      : 'Pulang Otomatis AKTIF (otomatis 1 jam setelah jam pulang)'}
                </span>
              </label>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
              {myActiveClockOutLock.canClockOut || canUseFlexibleEarlyExit ? (
                <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                  {faceEnabled && (
                    <button
                      type="button"
                      disabled={clockOutBusyId === myActiveAttendance.id}
                      onClick={() =>
                        handleStartClockOutFace(
                          myActiveAttendance.id,
                          canUseFlexibleEarlyExit ? flexExitReason.trim() : undefined
                        )
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-3 text-xs font-extrabold text-ink-950 shadow-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <ScanFace className="w-4 h-4" />
                      {clockOutBusyId === myActiveAttendance.id
                        ? 'Memverifikasi Lokasi GPS...'
                        : canUseFlexibleEarlyExit
                          ? 'Pulang Fleksibel (Verifikasi Wajah)'
                          : 'Akhiri Piket (Verifikasi Wajah)'}
                    </button>
                  )}
                  {manualEnabled && (
                    <button
                      type="button"
                      disabled={clockOutBusyId === myActiveAttendance.id}
                      onClick={() =>
                        handleClockOutManual(
                          myActiveAttendance.id,
                          canUseFlexibleEarlyExit ? flexExitReason.trim() : undefined
                        )
                      }
                      className={
                        !faceEnabled
                          ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-3 text-xs font-extrabold text-ink-950 shadow-md transition-colors cursor-pointer disabled:opacity-60'
                          : 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer disabled:opacity-60'
                      }
                    >
                      <Camera className={faceEnabled ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                      {clockOutBusyId === myActiveAttendance.id && !faceEnabled
                        ? 'Memverifikasi Lokasi GPS...'
                        : canUseFlexibleEarlyExit
                          ? 'Pulang Fleksibel (Kamera Manual)'
                          : !faceEnabled
                            ? 'Akhiri Piket (Kamera Manual Langsung)'
                            : 'Akhiri Manual (Kamera Langsung)'}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-stretch sm:items-end gap-1.5">
                  <span className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200">
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                    Absen Pulang Terbuka Pukul {myActiveClockOutLock.unlockLabel}
                  </span>
                  {myActiveClockOutLock.reason && (
                    <span className="text-[11px] font-mono text-mint-300 sm:text-right max-w-sm">
                      {myActiveClockOutLock.reason}
                    </span>
                  )}
                </div>
              )}

              {!myActiveClockOutLock.canClockOut && myActiveClockOutLock.allowFlexibleExit && (
                <div className="mt-1 w-full sm:max-w-xs space-y-1 rounded-xl border border-sky-400/35 bg-white/10 p-2.5">
                  <label className="block text-[10.5px] font-bold text-sky-200">
                    Pulang Fleksibel Non Shift (isi alasan min. 5 karakter):
                  </label>
                  <input
                    type="text"
                    value={flexExitReason}
                    onChange={(e) => setFlexExitReason(e.target.value)}
                    placeholder="Contoh: Tugas lapangan selesai / koordinasi kelurahan"
                    className="w-full rounded-lg border border-white/20 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-400 focus:border-amber-300 focus:outline-none"
                  />
                </div>
              )}

              {clockOutError?.recordId === myActiveAttendance.id && (
                <span className="text-[11px] font-semibold text-amber-200 bg-red-950/70 border border-red-400/40 rounded-lg px-2.5 py-1.5 sm:text-right max-w-sm">
                  {clockOutError.message}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Catat Absensi */}
        {isAnggota && (
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Catat Kehadiran Piket &amp; Bukti Lokasi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lampirkan <strong>foto bukti di lokasi</strong> &amp; pastikan berada sangat dekat
                (≤ {effectiveMaxRadiusMeters} m) dengan <strong>Kantor Kecamatan Mandalajati</strong>{' '}
                atau <strong>Kantor Kelurahan</strong> (atau gunakan <strong>Mode Dinas Luar</strong>).
              </p>
            </div>

            {message && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{message}</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                {error}
              </div>
            )}

            {/* Step 1: Geofencing Lokasi Kantor Kecamatan/Kelurahan & Anti-Fake GPS */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <MapPin className="h-4 w-4 text-emerald-700" />
                  Lokasi Wilayah Kantor Absensi
                </span>
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={geoLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${geoLoading ? 'animate-spin' : ''}`} />
                  {geoLoading ? 'Memverifikasi GPS...' : 'Deteksi GPS'}
                </button>
              </div>

              {isFakeGpsBlocked ? (
                <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-[11px] font-semibold text-red-900 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-extrabold text-red-800">
                      Fake GPS / Lokasi Palsu Terdeteksi! Absensi Diblokir.
                    </p>
                    <p className="font-medium text-red-800">
                      {fakeGpsAnalysis?.primaryReason ||
                        'Terdeteksi manipulasi titik lokasi pada perangkat.'}{' '}
                      Matikan aplikasi Fake GPS / Mock Location, lalu klik <strong>Deteksi GPS</strong>{' '}
                      ulang.
                    </p>
                  </div>
                </div>
              ) : geoCheck ? (
                <div
                  className={`rounded-xl border px-3 py-2.5 text-[11px] font-semibold ${
                    geoCheck.inside && !geoCheck.accuracyTooLow
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {geoCheck.accuracyTooLow ? (
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                      <span>
                        Sinyal GPS terlalu lemah (±{geoCheck.accuracyMeters ?? 0} m, batas maksimal{' '}
                        {MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka agar titik GPS
                        kantor terbaca akurat lalu klik <strong>Deteksi GPS</strong>.
                      </span>
                    </div>
                  ) : geoCheck.inside ? (
                    <span>
                      Terverifikasi di wilayah <strong>{geoCheck.nearestOfficeName}</strong> (jarak{' '}
                      {formatDistanceIndo(geoCheck.distanceMeters)}
                      {geoCheck.accuracyMeters !== undefined
                        ? ` · akurasi ±${geoCheck.accuracyMeters}m`
                        : ''}
                      ). Absen reguler diizinkan.
                    </span>
                  ) : (
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-red-800">
                          Maaf kamu tidak berada di wilayah kantor.
                        </p>
                        <p className="font-medium text-red-800 mt-0.5">
                          Jarak Anda {formatDistanceIndo(geoCheck.distanceMeters)} dari{' '}
                          {geoCheck.nearestOfficeName} (harus ≤ {geoCheck.maxRadiusMeters} m dari
                          Kantor Kecamatan Mandalajati atau Kantor Kelurahan
                          {geoCheck.accuracyMeters !== undefined
                            ? ` · akurasi ±${geoCheck.accuracyMeters}m`
                            : ''}
                          ).
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-slate-600">
                  {geoError ||
                    `Wajib berada di radius ≤ ${effectiveMaxRadiusMeters} m dari Kantor Kecamatan Mandalajati atau Kantor Kelurahan (Jatihandap, Karangpamulang, Pasir Impun, Sindangjaya).`}
                </p>
              )}

              {isP3kEligible && (
                <label className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                    <Home className="h-4 w-4 text-indigo-700" />
                    Mode WFH (Khusus P3K)
                  </span>
                  <input
                    type="checkbox"
                    checked={isWfh}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIsWfh(next);
                      if (next) {
                        setIsDinasLuar(false);
                        setShift('Non Shift');
                      }
                    }}
                    className="h-4 w-4 accent-indigo-700 rounded"
                  />
                </label>
              )}

              {isWfh && isP3kEligible && (
                <div className="space-y-3 rounded-xl border border-indigo-200 bg-white p-3">
                  <div>
                    <label className="block text-[11px] font-bold text-indigo-950 mb-1">
                      Uraian Tugas / Rencana Kerja WFH (Khusus P3K) *
                    </label>
                    <textarea
                      rows={2}
                      value={wfhKeterangan}
                      onChange={(e) => setWfhKeterangan(e.target.value)}
                      placeholder="Contoh: Penyusunan rekap laporan bulanan trantibum & koordinasi daring wilayah."
                      className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  {/* Pilihan Tanggal WFH: Satu Hari atau Beberapa Tanggal */}
                  <div className="space-y-2 border-t border-indigo-100 pt-2.5">
                    <span className="block text-[11px] font-bold text-indigo-950">
                      Pilih Tanggal WFH
                    </span>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-indigo-50 p-1">
                      <button
                        type="button"
                        onClick={() => setWfhDateMode('single')}
                        className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                          wfhDateMode === 'single'
                            ? 'bg-indigo-700 text-white shadow-xs'
                            : 'text-indigo-800 hover:bg-indigo-100'
                        }`}
                      >
                        Satu Hari ({todayWibIso})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWfhDateMode('multi');
                          if (wfhTanggalList.length === 0) {
                            setWfhTanggalList([todayWibIso]);
                          }
                        }}
                        className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                          wfhDateMode === 'multi'
                            ? 'bg-indigo-700 text-white shadow-xs'
                            : 'text-indigo-800 hover:bg-indigo-100'
                        }`}
                      >
                        Pilih Tanggal ({wfhTanggalList.length})
                      </button>
                    </div>

                    {wfhDateMode === 'multi' && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={wfhDateDraft}
                            onChange={(e) => setWfhDateDraft(e.target.value)}
                            className="min-w-0 flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none sm:text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!wfhDateDraft) return;
                              setWfhTanggalList((prev) =>
                                prev.includes(wfhDateDraft)
                                  ? prev
                                  : [...prev, wfhDateDraft].sort().slice(0, 31)
                              );
                              setWfhDateDraft('');
                            }}
                            className="shrink-0 cursor-pointer rounded-xl bg-indigo-700 px-3 py-2 text-[11px] font-bold text-white hover:bg-indigo-800"
                          >
                            + Tambah
                          </button>
                        </div>
                        {wfhTanggalList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {wfhTanggalList.map((tgl) => (
                              <span
                                key={tgl}
                                className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-900"
                              >
                                {formatDateIndo(tgl)}
                                <button
                                  type="button"
                                  aria-label={`Hapus tanggal ${tgl}`}
                                  onClick={() =>
                                    setWfhTanggalList((prev) => prev.filter((d) => d !== tgl))
                                  }
                                  className="cursor-pointer rounded-full p-0.5 text-indigo-600 hover:bg-indigo-200 hover:text-indigo-950"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-[10px] text-indigo-700">
                    Mode WFH khusus P3K tidak memerlukan jarak kantor ≤ {effectiveMaxRadiusMeters} m untuk absen masuk maupun selesai tugas.
                  </p>
                </div>
              )}

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Briefcase className="h-4 w-4 text-sky-700" />
                  Mode Dinas Luar (Luar Wilayah Mandalajati)
                </span>
                <input
                  type="checkbox"
                  checked={isDinasLuar}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIsDinasLuar(next);
                    if (next) setIsWfh(false);
                  }}
                  className="h-4 w-4 accent-sky-700 rounded"
                />
              </label>

              {isDinasLuar && (
                <div className="space-y-2.5 rounded-xl border border-sky-200 bg-white p-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Lokasi Dinas Luar *
                    </label>
                    <input
                      type="text"
                      value={dinasLuarLokasi}
                      onChange={(e) => setDinasLuarLokasi(e.target.value)}
                      placeholder="Contoh: Kantor Satpol PP Kota Bandung / Bakesbangpol"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Keterangan Tugas / Nomor Surat Tugas *
                    </label>
                    <textarea
                      rows={2}
                      value={dinasLuarKeterangan}
                      onChange={(e) => setDinasLuarKeterangan(e.target.value)}
                      placeholder="Contoh: Rapat koordinasi pengamanan trantibum tingkat Kota Bandung."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-600 focus:outline-none"
                    />
                  </div>

                  {/* Rentang Tanggal Dinas Luar */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        Tanggal Mulai
                      </label>
                      <input
                        type="date"
                        value={dinasLuarTanggalMulai}
                        onChange={(e) => setDinasLuarTanggalMulai(e.target.value)}
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none sm:text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        Tanggal Selesai
                      </label>
                      <input
                        type="date"
                        value={dinasLuarTanggalSelesai}
                        min={dinasLuarTanggalMulai || undefined}
                        onChange={(e) => setDinasLuarTanggalSelesai(e.target.value)}
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none sm:text-xs"
                      />
                    </div>
                  </div>

                  {/* Rentang Jam Dinas Luar */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        Jam Mulai (WIB)
                      </label>
                      <input
                        type="time"
                        value={dinasLuarJamMulai}
                        onChange={(e) => setDinasLuarJamMulai(e.target.value)}
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none sm:text-xs"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        Jam Selesai (WIB)
                      </label>
                      <input
                        type="time"
                        value={dinasLuarJamSelesai}
                        onChange={(e) => setDinasLuarJamSelesai(e.target.value)}
                        className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-sky-600 focus:outline-none sm:text-xs"
                      />
                    </div>
                  </div>

                  {(dinasLuarTanggalMulai || dinasLuarJamMulai) && (
                    <p className="rounded-lg bg-sky-50 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold text-sky-900">
                      Jadwal Dinas Luar:{' '}
                      {dinasLuarTanggalMulai
                        ? dinasLuarTanggalSelesai
                          ? `${formatDateIndo(dinasLuarTanggalMulai)} – ${formatDateIndo(dinasLuarTanggalSelesai)}`
                          : formatDateIndo(dinasLuarTanggalMulai)
                        : 'Hari ini'}
                      {dinasLuarJamMulai
                        ? ` · ${dinasLuarJamMulai}${dinasLuarJamSelesai ? `–${dinasLuarJamSelesai}` : ''} WIB`
                        : ''}
                    </p>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleClockIn} className="space-y-4">
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Unit Tugas (Terisi Otomatis Sesuai Akun)
                  </label>
                  <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold bg-slate-100 text-slate-900 flex items-center justify-between gap-2 min-w-0">
                    <span className="truncate">
                      {isLinmasRwMember(user)
                        ? `Linmas RW ${user.rw || '-'} · Kel. ${user.kelurahan || lockedUnitTugas}`
                        : lockedUnitTugas === 'Satgas Linmas Kecamatan'
                          ? 'Satgas Linmas Kecamatan'
                          : `Satlinmas Kelurahan ${lockedUnitTugas}`}
                    </span>
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Anggota (Otomatis Sesuai Akun)
                  </label>
                  <div className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-bold bg-slate-100 text-slate-900 flex items-center justify-between gap-2 min-w-0">
                    <span className="truncate">{user.namaLengkap}</span>
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  {memberScheduleToday ? (
                    <div className="mt-1.5 space-y-1">
                      <p className="text-[11px] text-slate-600">
                        Jadwal tgl {memberScheduleToday.day} ({memberScheduleToday.monthLabel}):{' '}
                        <span
                          style={{
                            backgroundColor: resolveShiftLegend(memberScheduleToday.shiftLegend)[
                              memberScheduleToday.code
                            ].color,
                            color: resolveShiftLegend(memberScheduleToday.shiftLegend)[
                              memberScheduleToday.code
                            ].textColor,
                          }}
                          className="inline-block px-2 py-0.5 rounded font-bold border border-black/15"
                        >
                          {
                            resolveShiftLegend(memberScheduleToday.shiftLegend)[
                              memberScheduleToday.code
                            ].label
                          }
                        </span>
                      </p>
                      {memberScheduleToday.isNightShiftCarryover && !isDinasLuar && !isWfh && (
                        <p className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                          Tanggal hari ini sudah masuk <strong>Lepas Piket</strong>, namun Anda masih
                          dapat melakukan absensi lanjutan <strong>Piket Malam tgl {memberScheduleToday.prevDay} ({memberScheduleToday.prevMonthLabel})</strong> hingga pukul 06:59 WIB (Shift Malam 19:00–07:00 WIB).
                        </p>
                      )}
                      {!hasScheduledDutyToday && !isDinasLuar && !isWfh && (
                        <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                          Hari ini jadwal Anda <strong>Lepas Piket / Libur</strong>. Absensi hanya
                          diizinkan saat jadwal piket atau setelah klik <strong>Mode Dinas Luar</strong>
                          {isP3kEligible ? ' / Mode WFH P3K' : ''}.
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                      Jadwal piket Anda bulan ini ({formatMonthYearIndo(wibNow.year, wibNow.month)})
                      belum tersedia / belum terdaftar. Aktifkan <strong>Mode Dinas Luar</strong> jika
                      sedang bertugas di lapangan.
                    </p>
                  )}
                </div>
              </div>

              {isDinasLuar || isWfh ? (
                <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 text-xs text-sky-950">
                  <p className="font-bold">
                    {isDinasLuar
                      ? 'Mode Dinas Luar Aktif: Jadwal Mandiri'
                      : 'Mode WFH P3K Aktif: Jadwal Mandiri'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-sky-800">
                    Tidak terikat jadwal piket, jam buka/tutup shift, maupun status{' '}
                    <strong>Tepat Waktu / Telat</strong>. Jadwal tanggal dan jam ditentukan sendiri
                    pada kolom mode di atas.
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pilih Shift / Mode Bertugas
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(['Pagi', 'Malam', 'Non Shift'] as const).map((sOption) => {
                      const isLockedBySchedule =
                        !hasScheduledDutyToday || scheduledShiftToday !== sOption;
                      const subLabel =
                        sOption === 'Pagi'
                          ? '07:00–19:00 (12 Jam · Buka 06:00)'
                          : sOption === 'Malam'
                            ? '19:00–07:00 (12 Jam · Buka 18:00)'
                            : '08:00–16:00 (8 Jam / Fleksibel)';
                      return (
                        <button
                          key={sOption}
                          type="button"
                          disabled={isLockedBySchedule}
                          title={
                            isLockedBySchedule
                              ? 'Terkunci sesuai jadwal piket hari ini. Klik Mode Dinas Luar jika bertugas di luar jadwal.'
                              : `Pilih ${sOption}`
                          }
                          onClick={() => setShift(sOption)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            isLockedBySchedule
                              ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                              : shift === sOption
                                ? sOption === 'Pagi'
                                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950 cursor-pointer'
                                  : sOption === 'Malam'
                                    ? 'border-slate-900 bg-slate-950 text-white cursor-pointer'
                                    : 'border-sky-700 bg-sky-50 text-sky-950 cursor-pointer'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <p className="text-xs font-bold">
                            {sOption === 'Non Shift' ? 'Non Shift' : `Shift ${sOption}`}
                          </p>
                          <p className="text-[11px] font-mono mt-0.5 opacity-80">{subLabel}</p>
                        </button>
                      );
                    })}
                  </div>

                  {!clockInWindow.allowed && (
                    <p className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-800">
                      {clockInWindow.reason}
                    </p>
                  )}

                  {shift === 'Non Shift' && (
                    <label className="mt-2.5 flex items-center gap-2.5 p-3 rounded-xl bg-sky-50/70 border border-sky-200 text-xs text-sky-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={kegiatanFleksibel}
                        onChange={(e) => setKegiatanFleksibel(e.target.checked)}
                        className="w-4 h-4 accent-sky-700 rounded"
                      />
                      <span className="font-medium">
                        Mode Kegiatan / Pulang Fleksibel (di luar jam standar 8 jam 08:00–16:00 WIB)
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Toggle Pulang Otomatis (bisa dimatikan saat lembur) */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoClockOutEnabled}
                  onChange={(e) => setAutoClockOutEnabled(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-600 rounded shrink-0 cursor-pointer"
                />
                <span>
                  <span className="font-bold block">Aktifkan Absen Pulang Otomatis</span>
                  <span className="text-[11px] text-amber-900/80">
                    Jika aktif, sistem menutup piket 1 jam setelah jam pulang (atau 2 jam untuk mode kegiatan). Nonaktifkan jika Anda akan lembur agar bisa absen pulang manual.
                  </span>
                </span>
              </label>

              {/* Real-time WIB Punctuality Status Preview */}
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  punctualityPreview.ketepatan === 'Mandiri'
                    ? 'bg-sky-50 border-sky-200 text-sky-900'
                    : punctualityPreview.ketepatan === 'Telat'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {punctualityPreview.ketepatan === 'Telat' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" />
                  ) : (
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        punctualityPreview.ketepatan === 'Mandiri'
                          ? 'text-sky-700'
                          : 'text-emerald-700'
                      }`}
                    />
                  )}
                  <span>
                    Waktu saat ini:{' '}
                    <strong className="font-mono">{wibNow.formatted} WIB</strong>
                  </span>
                </span>
                <span className="font-bold whitespace-nowrap">
                  {punctualityPreview.ketepatan === 'Mandiri'
                    ? isDinasLuar
                      ? 'Dinas Luar · Mandiri'
                      : 'WFH · Mandiri'
                    : punctualityPreview.ketepatan === 'Telat'
                      ? `Telat (${punctualityPreview.telatMenit} mnt)`
                      : 'Tepat Waktu'}
                </span>
              </div>

              {/* Metode verifikasi wajah */}
              {faceEnabled ? (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                        <ScanFace className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-emerald-950">
                          {manualEnabled
                            ? 'Verifikasi Wajah Langsung (Utama)'
                            : 'Verifikasi Wajah Langsung (Metode Wajib)'}
                        </p>
                        <p className="text-[11px] text-emerald-800">
                          {faceProfileLoading
                            ? 'Memeriksa data wajah...'
                            : isFaceEnrolled
                              ? `Terdaftar · ${faceSampleCount} sampel · Auto-Capture`
                              : faceSampleCount > 0 || user?.faceRegistered
                                ? `Data wajah lama belum lengkap (${faceSampleCount}/3 sampel): lengkapi 3-5 sampel`
                                : 'Belum mendaftar wajah (butuh 3–5 sampel)'}
                        </p>
                      </div>
                    </div>
                    {!isFaceEnrolled ? (
                      <button
                        type="button"
                        onClick={() => setEnrollModalOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Daftar Wajah
                      </button>
                    ) : allowFaceReenroll ? (
                      <button
                        type="button"
                        onClick={() => setEnrollModalOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Ubah Wajah (Diizinkan Super Admin)
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white/80 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                        <Lock className="h-3 w-3 text-emerald-700" />
                        Terkunci Permanen
                      </span>
                    )}
                  </div>

                  {hasBlockedDoubleClockIn ? (
                    <div className="rounded-xl border border-emerald-300 bg-white px-3.5 py-3 text-xs font-semibold text-emerald-950 flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                      <span>
                        {myActiveAttendance
                          ? 'Anda sudah absen masuk dan sedang berstatus Piket. Gunakan tombol Akhiri Piket saat jadwal pulang tiba.'
                          : 'Absensi Anda hari ini sudah tercatat. Sistem mencegah absensi ganda pada tanggal yang sama.'}
                      </span>
                    </div>
                  ) : !isFaceEnrolled ? (
                    <button
                      type="button"
                      onClick={() => setEnrollModalOpen(true)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-bold text-white transition-colors hover:bg-emerald-800 cursor-pointer"
                    >
                      <ScanFace className="h-4 w-4 text-emerald-300" />
                      Daftar Wajah Sekarang (3–5 Sampel · Sekali Daftar)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canStartFaceScan}
                      onClick={handleOpenFaceScan}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      <ScanFace className="h-4 w-4" />
                      {clockInBusy
                        ? 'Menyimpan Absensi...'
                        : isWfh
                          ? 'Absen WFH P3K (Verifikasi Wajah)'
                          : isDinasLuar
                            ? 'Absen Dinas Luar (Verifikasi Wajah)'
                            : 'Absen Wajah Langsung (Auto-Capture)'}
                    </button>
                  )}

                  <p className="text-[10px] text-emerald-900/80">
                    Threshold aktif: Kemiripan ≥ {Math.round(faceSettings.minSimilarity * 100)}% ·
                    Liveness ≥ {Math.round(faceSettings.minLiveness * 100)}% · Anti-Spoof ≥{' '}
                    {Math.round(faceSettings.minAntispoof * 100)}%.
                    {isFaceEnrolled && !allowFaceReenroll
                      ? ' Data wajah hanya didaftarkan 1 kali; perubahan hanya dapat dibuka oleh Super Admin.'
                      : ''}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-[11px] font-medium text-amber-950 flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>
                    Absensi <strong>Verifikasi Wajah</strong> sedang dinonaktifkan oleh Super Admin. Gunakan <strong>Absensi Manual (Kamera Langsung)</strong> di bawah.
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Kesiapsiagaan / Patroli (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Siaga Mako Kecamatan, kelengkapan HT & kendaraan patroli siap."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              {((faceEnabled && !canStartFaceScan) || (!faceEnabled && !canSubmitManualClockIn)) &&
                !clockInBusy &&
                !hasBlockedDoubleClockIn && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-[11px] text-amber-950 space-y-1">
                    <p className="font-bold">
                      {faceEnabled
                        ? 'Syarat agar absensi wajah siap digunakan:'
                        : 'Syarat agar absensi manual siap dikirim:'}
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                      {faceEnabled && !isFaceEnrolled && (
                        <li>
                          Daftarkan 3–5 sampel wajah terlebih dahulu melalui tombol Daftar Wajah.
                        </li>
                      )}
                      {!faceEnabled && !isPhotoSatisfied && (
                        <li>
                          Ambil foto bukti langsung melalui tombol <strong>Kamera Depan</strong> atau{' '}
                          <strong>Kamera Belakang</strong> di bawah.
                        </li>
                      )}
                      {isFakeGpsBlocked && (
                        <li className="font-bold text-red-700">
                          Fake GPS / lokasi palsu terdeteksi. Matikan Fake GPS lalu klik Deteksi GPS
                          ulang.
                        </li>
                      )}
                      {!isScheduleSatisfied && (
                        <li>
                          Memiliki jadwal piket hari ini atau aktifkan <strong>Mode Dinas Luar</strong>
                          {isP3kEligible ? ' / Mode WFH (Khusus P3K)' : ''}.
                        </li>
                      )}
                      {!isWfh && !isDinasLuar && !clockInWindow.allowed && <li>{clockInWindow.reason}</li>}
                      {!isFakeGpsBlocked && !isLocationSatisfied && (
                        <li>
                          {isWfh
                            ? 'Isi uraian tugas / rencana kerja WFH (minimal 5 karakter).'
                            : isDinasLuar
                              ? 'Isi lokasi dan keterangan tugas Dinas Luar.'
                              : geoCheck?.accuracyTooLow
                                ? `Sinyal GPS terlalu lemah (±${geoCheck.accuracyMeters ?? 0} m, maks ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Klik Deteksi GPS ulang.`
                                : geoCheck && !geoCheck.inside
                                  ? `Maaf kamu tidak berada di wilayah kantor (jarak ${formatDistanceIndo(
                                      geoCheck.distanceMeters
                                    )} dari ${geoCheck.nearestOfficeName}).`
                                  : `Lokasi GPS harus berada di dekat (≤ ${effectiveMaxRadiusMeters} m) Kantor Kecamatan Mandalajati atau Kantor Kelurahan.`}
                        </li>
                      )}
                    </ul>
                  </div>
                )}

              {/* Metode absensi manual */}
              {manualEnabled ? (
                <div
                  className={`rounded-2xl border overflow-hidden ${
                    !faceEnabled
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-slate-200 bg-slate-50/80'
                  }`}
                >
                  {faceEnabled ? (
                    <button
                      type="button"
                      onClick={() => setManualFallbackExpanded((v) => !v)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-slate-700 hover:bg-slate-100/80"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Camera className="h-4 w-4 text-slate-500" />
                        Absensi Manual (Cadangan Foto Lokasi)
                      </span>
                      {manualFallbackExpanded ? (
                        <ChevronUp className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2 px-4 py-3 bg-emerald-50/80">
                      <span className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                        <Camera className="h-4 w-4 text-emerald-700" />
                        Absensi Manual Langsung (Metode Wajib)
                      </span>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                        Kamera Langsung
                      </span>
                    </div>
                  )}

                  {(manualFallbackExpanded || !faceEnabled) && (
                    <div className="space-y-3 border-t border-slate-200 bg-white p-4">
                      <p className="text-[11px] text-slate-500">
                        {!faceEnabled
                          ? 'Ambil foto bukti langsung dari kamera di lokasi untuk mencatat absensi masuk (unggah galeri dinonaktifkan untuk anti-curang).'
                          : 'Gunakan metode cadangan ini hanya jika kamera verifikasi wajah sedang terkendala. Wajib ambil foto langsung dari kamera di lokasi (unggah galeri dinonaktifkan untuk anti-curang).'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={cameraSwitching}
                          onClick={() => handleOpenCamera('user')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Kamera Depan
                        </button>
                        <button
                          type="button"
                          disabled={cameraSwitching}
                          onClick={() => handleOpenCamera('environment')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl cursor-pointer disabled:opacity-60"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Kamera Belakang
                        </button>
                      </div>

                      {cameraError && <p className="text-xs text-red-700">{cameraError}</p>}

                      {cameraOpen && (
                        <div className="p-3 rounded-xl border border-slate-300 bg-slate-950 space-y-2.5">
                          <div className="relative overflow-hidden rounded-lg bg-black">
                            <video
                              ref={videoRef}
                              autoPlay
                              playsInline
                              muted
                              className={`w-full h-56 sm:h-60 object-cover ${
                                cameraFacing === 'user' ? 'scale-x-[-1]' : ''
                              }`}
                            />
                            <div className="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white">
                              <span className="h-2 w-2 rounded-full bg-emerald-400" />
                              {cameraFacing === 'user' ? 'Kamera Depan' : 'Kamera Belakang'}
                            </div>
                            <button
                              type="button"
                              disabled={cameraSwitching}
                              onClick={handleSwitchCamera}
                              title="Putar Kamera Depan / Belakang"
                              className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg bg-white/90 hover:bg-white px-2.5 py-1 text-[11px] font-bold text-slate-900 shadow cursor-pointer disabled:opacity-60"
                            >
                              <SwitchCamera className="w-3.5 h-3.5" />
                              {cameraSwitching
                                ? 'Mengganti...'
                                : cameraFacing === 'user'
                                  ? 'Ke Belakang'
                                  : 'Ke Depan'}
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={cameraSwitching}
                              onClick={handleSwitchCamera}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <SwitchCamera className="w-3.5 h-3.5" />
                              Putar Kamera
                            </button>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={stopCamera}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" /> Batal
                              </button>
                              <button
                                type="button"
                                disabled={cameraSwitching}
                                onClick={handleCapturePhoto}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer disabled:opacity-60"
                              >
                                <Camera className="w-3.5 h-3.5" /> Ambil Foto
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {fotoUrl && (
                        <div className="flex items-center gap-3 pt-1">
                          <img
                            src={fotoUrl}
                            alt="Foto Bukti Kehadiran Manual"
                            className="w-16 h-16 object-cover rounded-xl border-2 border-emerald-500 shrink-0"
width={64} height={64} />
                          <div className="space-y-1 min-w-0">
                            <p className="text-[11px] font-bold text-emerald-700">
                              Foto cadangan manual siap dikirim.
                            </p>
                            <button
                              type="button"
                              onClick={() => setFotoUrl('')}
                              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                            >
                              Hapus / Ambil Ulang Foto
                            </button>
                          </div>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={!canSubmitManualClockIn}
                        className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                          !faceEnabled
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm py-3 text-sm'
                            : 'text-slate-900 bg-slate-200 hover:bg-slate-300'
                        }`}
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        {clockInBusy
                          ? 'Menyimpan Absensi...'
                          : isWfh
                            ? 'Catat Absen WFH P3K (Manual)'
                            : isDinasLuar
                              ? 'Catat Absen Dinas Luar (Manual)'
                              : 'Catat Masuk Piket (Manual)'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600 flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <span>
                    Absensi manual dinonaktifkan oleh Super Admin. Wajib menggunakan tombol <strong>Verifikasi Wajah Langsung</strong> di atas.
                  </span>
                </div>
              )}
            </form>
          </section>
        )}

        {/* Daftar Absensi Piket */}
        <section
          className={`${
            isAnggota ? 'lg:col-span-7' : 'lg:col-span-12'
          } bg-white border border-slate-200 rounded-2xl p-6 space-y-5`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {isAnggota
                  ? 'Log Kehadiran Piket Saya'
                  : 'Log Kehadiran Piket Kecamatan & Kelurahan'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAnggota
                  ? `Menampilkan ${filteredRecords.length} catatan kehadiran piket pribadi atas nama ${user.namaLengkap} (riwayat anggota lain disembunyikan).`
                  : `Menampilkan ${filteredRecords.length} catatan kehadiran piket dengan status ketepatan waktu.`}
              </p>
            </div>
            {user.role !== 'admin_kelurahan' && !isAnggota && (
              <select
                value={filterUnit}
                onChange={(e) => setFilterUnit(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
              >
                <option value="Semua">Semua Unit Tugas</option>
                {UNIT_ABSENSI_LIST.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredRecords.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
              {isAnggota
                ? 'Belum ada catatan kehadiran piket atas nama Anda. Gunakan formulir di samping untuk mencatat absensi masuk.'
                : 'Belum ada catatan kehadiran piket pada unit yang dipilih.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((rec) => {
                const displayUnit = rec.unitTugas || rec.kelurahan || 'Satgas Linmas Kecamatan';
                const ketepatan = rec.ketepatan || 'Tepat Waktu';
                const isLate = ketepatan === 'Telat';
                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      {(rec.foto_bukti || rec.fotoUrl) && (
                        <button
                          type="button"
                          onClick={() => setPreviewSelfieUrl(rec.foto_bukti || rec.fotoUrl || null)}
                          className="group relative shrink-0 cursor-pointer overflow-hidden rounded-lg border border-slate-300"
                          title="Klik untuk memperbesar foto bukti"
                        >
                          <img
                            src={rec.foto_bukti || rec.fotoUrl}
                            alt={`Foto piket ${rec.namaAnggota}`}
                            className="w-12 h-12 object-cover transition-transform group-hover:scale-105"
width={48} height={48} />
                        </button>
                      )}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900">{rec.namaAnggota}</span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-semibold text-emerald-800">
                            {displayUnit === 'Satgas Linmas Kecamatan'
                              ? 'Satgas Linmas Kecamatan'
                              : `Satlinmas Kel. ${displayUnit}`}
                          </span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="font-mono font-semibold text-slate-700">
                            Shift {rec.shift} ({rec.jamShift})
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            Masuk: {formatDateIndo(rec.waktuMasuk, true)}
                            {rec.jamMasukWib ? ` (${rec.jamMasukWib} WIB)` : ''}
                          </span>
                          {rec.waktuKeluar
                            ? ` · Selesai: ${formatDateIndo(rec.waktuKeluar, true)}`
                            : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {rec.metode_absen === 'wajah' ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900 border border-emerald-200">
                              <ScanFace className="h-3 w-3" />
                              Wajah
                              {typeof rec.skor_kemiripan === 'number'
                                ? ` · ${Math.round(rec.skor_kemiripan)}%`
                                : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              <Camera className="h-3 w-3" />
                              Manual
                            </span>
                          )}
                          {rec.isWfh ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-900 border border-indigo-200">
                              <Home className="h-3 w-3" />
                              WFH P3K
                            </span>
                          ) : rec.isDinasLuar ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900 border border-sky-200">
                              <Briefcase className="h-3 w-3" />
                              Dinas Luar: {rec.dinasLuarLokasi}
                            </span>
                          ) : rec.detectedKelurahan ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100/80 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                              <MapPin className="h-3 w-3" />
                              Kel. {rec.detectedKelurahan}
                            </span>
                          ) : null}
                          {rec.metode_absen === 'wajah' &&
                            typeof rec.skor_liveness === 'number' &&
                            typeof rec.skor_antispoof === 'number' && (
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                                Live {Math.round(rec.skor_liveness)}% · Anti-Spoof{' '}
                                {Math.round(rec.skor_antispoof)}%
                              </span>
                            )}
                        </div>
                        {rec.isWfh && rec.wfhKeterangan && (
                          <p className="text-[11px] text-indigo-900">
                            Tugas WFH: {rec.wfhKeterangan}
                          </p>
                        )}
                        {rec.isWfh && Array.isArray(rec.wfhTanggalList) && rec.wfhTanggalList.length > 0 && (
                          <p className="font-mono text-[10.5px] font-semibold text-indigo-700">
                            Tanggal WFH: {rec.wfhTanggalList.map((d) => formatDateIndo(d)).join(', ')}
                          </p>
                        )}
                        {rec.isDinasLuar && rec.dinasLuarKeterangan && (
                          <p className="text-[11px] text-sky-900">
                            Tugas: {rec.dinasLuarKeterangan}
                          </p>
                        )}
                        {rec.isDinasLuar &&
                          (rec.dinasLuarTanggalMulai ||
                            rec.dinasLuarTanggalSelesai ||
                            rec.dinasLuarJamMulai ||
                            rec.dinasLuarJamSelesai) && (
                            <p className="font-mono text-[10.5px] font-semibold text-sky-700">
                              Jadwal:{' '}
                              {rec.dinasLuarTanggalMulai
                                ? rec.dinasLuarTanggalSelesai
                                  ? `${formatDateIndo(rec.dinasLuarTanggalMulai)} – ${formatDateIndo(rec.dinasLuarTanggalSelesai)}`
                                  : formatDateIndo(rec.dinasLuarTanggalMulai)
                                : formatDateIndo(rec.tanggal)}
                              {rec.dinasLuarJamMulai
                                ? ` · ${rec.dinasLuarJamMulai}${rec.dinasLuarJamSelesai ? `–${rec.dinasLuarJamSelesai}` : ''} WIB`
                                : ''}
                            </p>
                          )}
                        {rec.catatan && <p className="text-xs text-slate-700">{rec.catatan}</p>}
                      {(rec.metode_absen_pulang === 'wajah' || rec.metode_absen_pulang === 'manual') && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {rec.metode_absen_pulang === 'wajah' ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-900 border border-teal-200">
                              <ScanFace className="h-3 w-3" />
                              Pulang Wajah
                              {typeof rec.skor_kemiripan_pulang === 'number'
                                ? ` · ${Math.round(rec.skor_kemiripan_pulang)}%`
                                : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-300">
                              <Camera className="h-3 w-3" />
                              Pulang Manual
                            </span>
                          )}
                          {rec.foto_bukti_pulang && (
                            <button
                              type="button"
                              onClick={() => setPreviewSelfieUrl(rec.foto_bukti_pulang || null)}
                              className="text-[10px] font-bold text-teal-800 underline hover:text-teal-950 cursor-pointer"
                            >
                              Lihat Foto Pulang
                            </button>
                          )}
                        </div>
                      )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span
                        className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                          ketepatan === 'Mandiri'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : isLate
                              ? 'bg-red-50 text-red-800 border-red-200'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        }`}
                      >
                        {ketepatan === 'Mandiri'
                          ? rec.isDinasLuar
                            ? 'Dinas Luar · Mandiri'
                            : 'WFH · Mandiri'
                          : isLate && rec.telatMenit
                            ? `Telat (${rec.telatMenit} menit)`
                            : ketepatan}
                      </span>

                      {rec.status === 'Bertugas' && rec.userId === user.id && isAnggota ? (() => {
                        const lock = getClockOutLockStatus(rec.shift, rec.waktuMasuk, nowDate, {
                          kegiatanFleksibel: rec.kegiatanFleksibel,
                          isWfh: rec.isWfh,
                          isDinasLuar: rec.isDinasLuar,
                          shiftHours: siteConfig.shiftHours,
                        });
                        const rowFlexReady = Boolean(
                          !lock.canClockOut && lock.allowFlexibleExit && flexExitReason.trim().length >= 5
                        );
                        return lock.canClockOut || rowFlexReady ? (
                          <div className="flex flex-col items-end gap-1">
                            {faceEnabled && (
                              <button
                                type="button"
                                disabled={clockOutBusyId === rec.id}
                                onClick={() =>
                                  handleStartClockOutFace(
                                    rec.id,
                                    rowFlexReady ? flexExitReason.trim() : undefined
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer disabled:opacity-60"
                              >
                                <ScanFace className="w-3.5 h-3.5" />
                                {clockOutBusyId === rec.id
                                  ? rec.isWfh
                                    ? 'Menyelesaikan WFH...'
                                    : 'Cek Lokasi GPS...'
                                  : rowFlexReady
                                    ? 'Pulang Fleksibel (Wajah)'
                                    : rec.isWfh
                                      ? 'Selesai WFH (Wajah)'
                                      : 'Akhiri Piket (Wajah)'}
                              </button>
                            )}
                            {manualEnabled && (
                              <button
                                type="button"
                                disabled={clockOutBusyId === rec.id}
                                onClick={() =>
                                  handleClockOutManual(
                                    rec.id,
                                    rowFlexReady ? flexExitReason.trim() : undefined
                                  )
                                }
                                className={
                                  !faceEnabled
                                    ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer disabled:opacity-60'
                                    : 'inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md cursor-pointer disabled:opacity-60'
                                }
                              >
                                <Camera className={!faceEnabled ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
                                {clockOutBusyId === rec.id && !faceEnabled
                                  ? 'Cek Lokasi GPS...'
                                  : rowFlexReady
                                    ? 'Pulang Fleksibel (Manual)'
                                    : !faceEnabled
                                      ? 'Akhiri Piket (Manual)'
                                      : 'Akhiri Manual'}
                              </button>
                            )}
                            {clockOutError?.recordId === rec.id && (
                              <span className="text-[10px] font-semibold text-red-700 text-right max-w-[240px]">
                                {clockOutError.message}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              type="button"
                              disabled
                              title={lock.reason || `Terkunci hingga ${lock.unlockLabel}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-500 bg-slate-200 border border-slate-300 rounded-lg cursor-not-allowed"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              Terkunci s/d {lock.unlockLabel}
                            </button>
                            <span className="text-[10px] text-slate-500 text-right max-w-[190px]">
                              {rec.shift === 'Pagi'
                                ? 'Shift Pagi (12 jam) pulang pukul 19:00 WIB'
                                : rec.shift === 'Malam'
                                  ? 'Shift Malam (12 jam) pulang pukul 07:00 WIB'
                                  : 'Non Shift (8 jam) pulang 16:00 WIB atau isi alasan Pulang Fleksibel di banner atas'}
                            </span>
                          </div>
                        );
                      })() : (
                        <span
                          className={`text-[11px] font-semibold ${
                            rec.status === 'Bertugas' ? 'text-emerald-800' : 'text-slate-500'
                          }`}
                        >
                          {rec.status}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Jadwal piket resmi */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Matriks Penugasan Resmi
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
              {scheduleTab === 'resmi'
                ? activeSchedule?.title ||
                  `JADWAL PIKET ${selectedScheduleUnit.toUpperCase()}`
                : 'Pola Jadwal Piket Berurutan Satlinmas Kelurahan'}
            </h2>
          </div>

          {unitSchedules.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setScheduleTab('resmi')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    scheduleTab === 'resmi'
                      ? 'bg-slate-950 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Jadwal Piket Resmi
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleTab('rotasi')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    scheduleTab === 'rotasi'
                      ? 'bg-slate-950 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pola Rotasi 16 Hari
                </button>
              </div>
            </div>
          )}
        </div>

        {scheduleTab === 'resmi' ? (
          <div className="space-y-5">
            {/* Unit & Period Selectors */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs font-bold text-slate-700">Satuan:</label>
                {isSuperAdmin ? (
                  <select
                    value={selectedScheduleUnit}
                    onChange={(e) => {
                      setSelectedScheduleUnit(e.target.value as UnitAbsensi);
                      setSelectedScheduleId('');
                    }}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                  >
                    {UNIT_ABSENSI_LIST.map((u) => (
                      <option key={u} value={u}>
                        {u === 'Satgas Linmas Kecamatan'
                          ? 'Satgas Linmas Kecamatan'
                          : `Satlinmas Kel. ${u}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-950">
                    <Lock className="w-3 h-3 text-emerald-700" />
                    {lockedUnitTugas === 'Satgas Linmas Kecamatan'
                      ? 'Satgas Linmas Kecamatan'
                      : `Satlinmas Kel. ${lockedUnitTugas}`}
                  </span>
                )}

                {unitSchedules.length > 0 && (
                  <>
                    <label className="text-xs font-bold text-slate-700 ml-2">Periode:</label>
                    <select
                      value={activeSchedule?.id || ''}
                      onChange={(e) => setSelectedScheduleId(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                    >
                      {unitSchedules.map((s) => (
                        <option key={s.id} value={s.id}>
                          {formatMonthYearIndo(s.year, s.month)}
                          {s.year === wibNow.year && s.month === wibNow.month ? ' (Bulan Ini)' : ''}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              {activeSchedule && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeSchedule.tte?.enabled && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      <BadgeCheck className="w-3.5 h-3.5 text-emerald-700" />
                      TTE Elektronik
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-slate-500">
                    {activeSchedule.members.length} personel · {totalDaysActive} hari
                  </span>
                  <button
                    type="button"
                    disabled={downloadingScheduleFmt !== null}
                    onClick={async () => {
                      setError('');
                      setDownloadingScheduleFmt('png');
                      try {
                        const file = await downloadScheduleImage(activeSchedule);
                        setMessage(`Jadwal piket berhasil diunduh sebagai ${file}.`);
                      } catch (err) {
                        setError((err as Error).message || 'Gagal mengunduh gambar jadwal piket.');
                      } finally {
                        setDownloadingScheduleFmt(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900 cursor-pointer disabled:opacity-50"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                    {downloadingScheduleFmt === 'png' ? 'Mengunduh...' : 'Unduh Gambar'}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingScheduleFmt !== null}
                    onClick={async () => {
                      setError('');
                      setDownloadingScheduleFmt('print');
                      try {
                        await printScheduleA4(activeSchedule);
                        setMessage('Jendela cetak A4 Landscape siap dicetak (1 halaman penuh).');
                      } catch (err) {
                        setError((err as Error).message || 'Gagal membuka cetak jadwal piket.');
                      } finally {
                        setDownloadingScheduleFmt(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-900 cursor-pointer disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5 text-sky-700" />
                    {downloadingScheduleFmt === 'print' ? 'Menyiapkan...' : 'Cetak A4'}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingScheduleFmt !== null}
                    onClick={async () => {
                      setError('');
                      setDownloadingScheduleFmt('pdf');
                      try {
                        const file = await downloadSchedulePdf(activeSchedule);
                        setMessage(`Jadwal piket berhasil diunduh sebagai ${file}.`);
                      } catch (err) {
                        setError((err as Error).message || 'Gagal mengunduh PDF jadwal piket.');
                      } finally {
                        setDownloadingScheduleFmt(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5 text-mint-300" />
                    {downloadingScheduleFmt === 'pdf' ? 'Mengunduh...' : 'Unduh PDF'}
                  </button>
                </div>
              )}
            </div>

            {activeSchedule ? (
              <>
                <div className="overflow-x-auto border border-slate-300 rounded-xl">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-900 border-b border-slate-300">
                        <th
                          rowSpan={2}
                          className="px-2.5 py-2 border-r border-slate-300 text-center font-bold w-10"
                        >
                          NO
                        </th>
                        <th
                          rowSpan={2}
                          className="px-3 py-2 border-r border-slate-300 text-left font-bold min-w-[132px] sm:min-w-[190px] sticky left-0 bg-slate-100 z-10"
                        >
                          NAMA
                        </th>
                        <th
                          colSpan={totalDaysActive}
                          className="px-2 py-1.5 border-b border-slate-300 font-bold text-center"
                        >
                          TANGGAL ({formatMonthYearIndo(activeSchedule.year, activeSchedule.month)})
                        </th>
                      </tr>
                      <tr className="bg-slate-50 text-slate-800 border-b border-slate-300 font-mono">
                        {Array.from({ length: totalDaysActive }, (_, i) => i + 1).map((d) => {
                          const tglMerah =
                            activeSchedule.year === 2026 && activeSchedule.month === 12
                              ? getTanggalMerahDesember2026(d)
                              : null;
                          const isWknd = isWeekendDay(activeSchedule.year, activeSchedule.month, d);
                          const isCurrentDay =
                            activeSchedule.year === wibNow.year &&
                            activeSchedule.month === wibNow.month &&
                            d === wibNow.day;
                          return (
                            <th
                              key={d}
                              title={
                                tglMerah
                                  ? `${d} ${formatMonthYearIndo(activeSchedule.year, activeSchedule.month)}: ${tglMerah}`
                                  : isWknd
                                    ? `${d}: Akhir Pekan (Sabtu/Minggu)`
                                    : `${d} ${formatMonthYearIndo(activeSchedule.year, activeSchedule.month)}`
                              }
                              className={`px-1 py-1.5 border-r last:border-r-0 border-slate-300 text-center min-w-[26px] font-bold ${
                                isCurrentDay
                                  ? 'bg-slate-950 text-white'
                                  : tglMerah
                                    ? 'bg-red-100 text-red-900'
                                    : isWknd
                                      ? 'bg-amber-50 text-amber-900'
                                      : ''
                              }`}
                            >
                              {d}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {activeSchedule.members.map((member) => (
                        <tr key={member.no} className="border-b last:border-b-0 border-slate-300">
                          <td
                            className={`px-2.5 py-2 border-r border-slate-300 text-center font-mono font-semibold ${
                              member.pppkPw
                                ? 'bg-slate-300 text-slate-950'
                                : 'bg-white text-slate-700'
                            }`}
                          >
                            {member.no}
                          </td>
                          <td
                            className={`px-3 py-2 border-r border-slate-300 font-bold whitespace-nowrap sticky left-0 z-10 ${
                              member.pppkPw
                                ? 'bg-slate-300 text-slate-950'
                                : 'bg-white text-slate-900'
                            }`}
                          >
                            {member.nama}
                          </td>
                          {Array.from({ length: totalDaysActive }, (_, idx) => {
                            const code = member.days[idx] || 'L';
                            const item = resolveShiftLegend(activeSchedule.shiftLegend)[code];
                            const dayNum = idx + 1;
                            const isToday =
                              activeSchedule.year === wibNow.year &&
                              activeSchedule.month === wibNow.month &&
                              dayNum === wibNow.day;
                            const tglMerah =
                              activeSchedule.year === 2026 && activeSchedule.month === 12
                                ? getTanggalMerahDesember2026(dayNum)
                                : null;
                            return (
                              <td
                                key={idx}
                                title={`${member.nama} · Tgl ${dayNum} ${formatMonthYearIndo(activeSchedule.year, activeSchedule.month)}${
                                  tglMerah ? ` (${tglMerah})` : ''
                                }: ${item.label}`}
                                style={{ backgroundColor: item.color, color: item.textColor }}
                                className={`border-r last:border-r-0 border-slate-300 text-center font-mono font-bold text-[10px] py-2 ${
                                  isToday
                                    ? 'ring-2 ring-inset ring-slate-950'
                                    : tglMerah
                                      ? 'ring-1 ring-inset ring-red-600/70'
                                      : ''
                                }`}
                              >
                                {item.short}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Official Legend, Note, and Signatory */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 text-xs">
                  <div className="lg:col-span-7 space-y-3">
                    <p className="font-bold text-slate-900 uppercase tracking-wider">
                      Keterangan &amp; Aturan Jam Piket
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(['P', 'M', 'L', 'N'] as const).map((code) => {
                        const item = resolveShiftLegend(activeSchedule.shiftLegend)[code];
                        return (
                          <div key={code} className="flex items-center gap-2.5">
                            <span
                              style={{ backgroundColor: item.color, color: item.textColor }}
                              className="w-10 h-5 rounded border border-black/15 shrink-0 flex items-center justify-center font-mono text-[10px] font-extrabold"
                            >
                              {code}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {item.label} ({code})
                            </span>
                          </div>
                        );
                      })}
                      <div className="flex items-center gap-2.5">
                        <span className="w-10 h-5 rounded border border-slate-400 bg-slate-300 shrink-0" />
                        <span className="font-semibold text-slate-800">PPPK PW</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 space-y-1">
                      {activeSchedule.note ? (
                        <p className="italic font-medium">{activeSchedule.note}</p>
                      ) : (
                        <p className="italic">
                          Catatan : untuk yg non shift bila mana ada kegiatan di hari sabtu/minggu
                          mohon untuk menyesuaikan
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-5 flex flex-col sm:items-end justify-center text-slate-800 space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-4 min-w-0">
                    {(() => {
                      const isKec = activeSchedule.unitTugas === 'Satgas Linmas Kecamatan';
                      const scopedSig =
                        activeSchedule.unitTugas === 'Satgas Linmas Kecamatan'
                          ? tteSettings.kecamatan
                          : tteSettings.kelurahan[activeSchedule.unitTugas];
                      const displayTitle =
                        (activeSchedule.tte?.enabled
                          ? activeSchedule.tte.signerTitle || activeSchedule.signatoryTitle
                          : activeSchedule.signatoryTitle) ||
                        scopedSig?.title ||
                        (isKec
                          ? 'Kasi. Trantib Kec. Mandalajati'
                          : `Kasi. Pemerintahan Kel. ${activeSchedule.unitTugas}`);
                      const displayName =
                        (activeSchedule.tte?.enabled
                          ? activeSchedule.tte.signerName || activeSchedule.signatoryName
                          : activeSchedule.signatoryName) ||
                        scopedSig?.name ||
                        '';
                      const displayNip =
                        (activeSchedule.tte?.enabled
                          ? activeSchedule.tte.signerNip ?? activeSchedule.signatoryNip
                          : activeSchedule.signatoryNip) ??
                        scopedSig?.nip ??
                        '';
                      return (
                        <>
                          <p className="font-semibold break-words sm:text-right">{displayTitle}</p>

                          {activeSchedule.tte?.enabled ? (
                            <div className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2.5 my-1 p-2 rounded-xl bg-white border border-emerald-200">
                              {tteQrDataUrl && (
                                <img
                                  src={tteQrDataUrl}
                                  alt={`QR TTE Elektronik ${activeSchedule.tte.signatureCode}`}
                                  width={56}
                                  height={56}
                                  className="w-14 h-14 rounded-lg border border-emerald-200 bg-white p-0.5 shrink-0"
                                />
                              )}
                              <div className="sm:text-right space-y-0.5 min-w-0">
                                <p className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5 text-[10px] font-extrabold border border-emerald-200">
                                  <BadgeCheck className="w-3 h-3 shrink-0" />
                                  TTE Elektronik
                                </p>
                                <p className="font-mono text-[10px] font-bold text-emerald-900 break-all">
                                  {activeSchedule.tte.signatureCode}
                                </p>
                                {activeSchedule.tte.signedAt && (
                                  <p className="text-[10px] text-slate-500">
                                    {formatDateIndo(activeSchedule.tte.signedAt)}
                                  </p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="pt-3" />
                          )}

                          <p className="font-display font-extrabold text-sm text-slate-950 break-words sm:text-right">
                            {displayName || '-'}
                          </p>
                          {displayNip && (
                            <p className="font-mono text-xs text-slate-600 break-all sm:text-right">
                              {displayNip}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-1.5">
                <p className="text-sm font-bold text-slate-800">Jadwal piket belum tersedia</p>
                <p className="text-xs text-slate-500 max-w-xl mx-auto leading-relaxed">
                  Jadwal piket resmi untuk{' '}
                  <strong>
                    {selectedScheduleUnit === 'Satgas Linmas Kecamatan'
                      ? 'Satgas Linmas Kecamatan'
                      : `Satlinmas Kelurahan ${selectedScheduleUnit}`}
                  </strong>{' '}
                  belum dibuat. Karena jadwal piket tiap kelurahan dan kecamatan berbeda, jadwal
                  baru akan tampil setelah dibuat oleh Admin.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 font-mono font-semibold">
              Pola Tetap: Pagi · Pagi · Malam · Malam · Libur · Libur · Pagi · Pagi · Malam ·
              Malam · Libur · Libur · Malam · Malam · Libur · Libur
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
              {scheduleDays.map((item) => (
                <div
                  key={item.dayIndex}
                  className={`p-3 rounded-xl border text-center space-y-1 transition-colors ${
                    item.code === 'PAGI'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : item.code === 'MALAM'
                        ? 'bg-slate-950 border-slate-800 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  <p className="text-[11px] font-mono opacity-75">Hari {item.dayIndex}</p>
                  <p className="text-xs font-semibold">{item.dateLabel}</p>
                  <p className="font-mono text-xs font-extrabold tracking-wide pt-0.5">
                    {item.code}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Modal Multi-Enrollment Wajah (3–5 Sampel) */}
      <FaceEnrollmentModal
        open={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        employeeName={user.namaLengkap}
        onSaved={(res) => {
          setEnrollModalOpen(false);
          setFaceSampleCount(res.faceSampleCount);
          setAllowFaceReenroll(false);
          setMessage(
            `Data wajah berhasil didaftarkan (${res.faceSampleCount} sampel) dan dikunci. Anda kini dapat menggunakan Verifikasi Wajah untuk absen datang & pulang.`
          );
          void refreshUser();
          loadFaceProfileAndSettings();
        }}
      />

      {/* Modal Verifikasi Wajah Langsung (Oval Frame + Auto-Capture) */}
      <FaceAttendanceModal
        open={faceScanModalOpen}
        onClose={() => {
          setFaceScanModalOpen(false);
          setPendingClockOut(null);
        }}
        onVerified={handleFaceVerified}
        storedEmbeddings={faceEmbeddings}
        settings={faceSettings}
        employeeName={user.namaLengkap}
        mode={faceScanMode}
      />

      {/* Modal Kamera Langsung untuk Cadangan Akhiri Piket Manual */}
      <ManualClockOutCameraModal
        open={Boolean(manualClockOutTarget)}
        onClose={() => setManualClockOutTarget(null)}
        employeeName={user.namaLengkap}
        shiftLabel={manualClockOutTarget?.shiftLabel || 'Piket'}
        submitting={Boolean(manualClockOutTarget && clockOutBusyId === manualClockOutTarget.recordId)}
        onCaptured={async (photoDataUrl) => {
          const target = manualClockOutTarget;
          if (!target) return;
          setManualClockOutTarget(null);
          await executeClockOutRequest(target.recordId, target.gpsPayload, {
            metode_absen_pulang: 'manual',
            foto_bukti_pulang: photoDataUrl,
            alasanPulangFleksibel: target.alasanPulangFleksibel,
            gpsCapturedAt: target.gpsCapturedAt,
          });
        }}
      />

      {/* Modal Perbesar Foto Bukti Kehadiran */}
      {previewSelfieUrl && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewSelfieUrl(null)}
        >
          <div
            className="relative max-w-md overflow-hidden rounded-2xl bg-white p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewSelfieUrl(null)}
              className="absolute top-3 right-3 rounded-full bg-slate-900/80 p-1.5 text-white hover:bg-slate-900"
              aria-label="Tutup pratinjau foto"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={previewSelfieUrl}
              alt="Foto Bukti Kehadiran"
              className="max-h-[75vh] w-full rounded-xl object-contain"
width={640} height={400} />
          </div>
        </div>
      )}
    </div>
  );
}
