import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldAlert,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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
import { downloadScheduleImage, downloadSchedulePdf } from '../lib/pdfGenerator';
import { apiFetch, compressImageFile, formatDateIndo } from '../lib/api';
import {
  AttendanceRecord,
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
  kegiatanFleksibel = false
): { ketepatan: 'Tepat Waktu' | 'Telat'; telatMenit: number } {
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
  onAttendanceChanged?: () => void;
}

export function AttendanceWorkspace({ onAttendanceChanged }: AttendanceWorkspaceProps) {
  const { user, subscribeWsEvent, tteSettings } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const lockedUnitTugas: UnitAbsensi =
    user?.unitTugas || user?.kelurahan || 'Satgas Linmas Kecamatan';
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [schedules, setSchedules] = useState<UnitShiftSchedule[]>([]);
  const [shift, setShift] = useState<'Pagi' | 'Malam' | 'Non Shift'>('Pagi');
  const [kegiatanFleksibel, setKegiatanFleksibel] = useState(false);
  const [scheduleTab, setScheduleTab] = useState<'resmi' | 'rotasi'>('resmi');
  const [selectedScheduleUnit, setSelectedScheduleUnit] = useState<UnitAbsensi>(
    () => (user?.role === 'super_admin' ? 'Satgas Linmas Kecamatan' : lockedUnitTugas)
  );
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [downloadingScheduleFmt, setDownloadingScheduleFmt] = useState<'png' | 'pdf' | null>(null);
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
  const [isDinasLuar, setIsDinasLuar] = useState(false);
  const [dinasLuarLokasi, setDinasLuarLokasi] = useState('');
  const [dinasLuarKeterangan, setDinasLuarKeterangan] = useState('');
  const geoWatchIdRef = useRef<number | null>(null);
  const geoSettleTimerRef = useRef<number | null>(null);

  // Camera state (foto bukti di lokasi — mendukung kamera depan & belakang)
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeDeviceIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWibNow(getCurrentWibParts());
      setNowDate(new Date());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const stopCamera = () => {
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
    return () => {
      stopGeoWatch();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const loadAttendance = () => {
    apiFetch<{ records: AttendanceRecord[] }>('/api/attendance')
      .then((res) => setRecords(res.records))
      .catch((err) => setError((err as Error).message));
  };

  const loadSchedules = () => {
    apiFetch<{ schedules: UnitShiftSchedule[] }>('/api/schedules')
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
      setGeoCoords({ lat, lng, accuracy: accuracy ?? undefined });
      setGeoSamples(snapshot);
      markSessionGeoGranted();

      const analysis = analyzeFakeGpsSamples(snapshot, tampered);
      setFakeGpsAnalysis(analysis);

      const check = checkMandalajatiGeofence(lat, lng, accuracy ?? undefined);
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
    return subscribeWsEvent((evt) => {
      if (evt.type === 'attendance:updated') {
        loadAttendance();
      }
      if (evt.type === 'schedule:updated') {
        loadSchedules();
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

    // Cek jadwal kemarin (mendukung pergantian bulan/tahun) untuk lanjutan Piket Malam terakhir (00:00–11:59 WIB)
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
      (!todayCode || todayCode === 'L') && prevCode === 'M' && wibNow.hour < 12;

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
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser tidak mendukung akses kamera langsung. Gunakan tombol Unggah Foto Bukti.');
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
      const errName = (err as Error)?.name || '';
      const denied =
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError';
      setCameraError(
        denied
          ? isRunningInIframe()
            ? 'Izin kamera ditolak atau dibatasi di mode pratinjau. Izinkan di ikon gembok browser, buka tab baru, atau unggah foto bukti.'
            : 'Izin akses kamera ditolak. Izinkan kamera di pengaturan situs browser atau unggah foto bukti.'
          : 'Kamera tidak terdeteksi atau sedang dipakai aplikasi lain. Silakan unggah foto bukti di lokasi.'
      );
    } finally {
      setCameraSwitching(false);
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

  const clockInWindow = getClockInWindowStatus(shift, wibNow.hour, wibNow.minute);
  const isFakeGpsBlocked = Boolean(fakeGpsAnalysis?.suspected);
  const isScheduleSatisfied =
    isDinasLuar || (hasScheduledDutyToday && scheduledShiftToday === shift);
  const isLocationSatisfied =
    !isFakeGpsBlocked &&
    (isDinasLuar
      ? dinasLuarLokasi.trim().length >= 3 && dinasLuarKeterangan.trim().length >= 5
      : Boolean(geoCoords && geoCheck?.inside && !geoCheck.accuracyTooLow));
  const isPhotoSatisfied = Boolean(fotoUrl);

  const canSubmitClockIn =
    !clockInBusy &&
    !isFakeGpsBlocked &&
    isScheduleSatisfied &&
    clockInWindow.allowed &&
    isLocationSatisfied &&
    isPhotoSatisfied;

  const handleClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');

    if (isFakeGpsBlocked) {
      setError(
        `Fake GPS / lokasi palsu terdeteksi! ${
          fakeGpsAnalysis?.primaryReason ||
          'Matikan aplikasi Fake GPS / Mock Location lalu klik Deteksi GPS ulang.'
        }`
      );
      return;
    }
    if (!isScheduleSatisfied) {
      setError(
        'Hari ini Anda tidak terjadwal piket (Lepas Piket / Belum Terjadwal). Absensi hanya bisa dilakukan sesuai jadwal piket atau klik Mode Dinas Luar.'
      );
      return;
    }
    if (!clockInWindow.allowed) {
      setError(
        clockInWindow.reason || 'Waktu absensi masuk untuk shift ini belum dibuka.'
      );
      return;
    }
    if (!fotoUrl) {
      setError('Ambil atau unggah foto bukti kehadiran di lokasi terlebih dahulu sebelum absen.');
      return;
    }
    if (!isDinasLuar) {
      if (!geoCoords || !geoCheck) {
        setError(
          'Lokasi GPS belum terdeteksi. Aktifkan GPS akurasi tinggi dan pastikan berada di dekat Kantor Kecamatan Mandalajati atau Kantor Kelurahan.'
        );
        return;
      }
      if (geoCheck.accuracyTooLow) {
        setError(
          `Sinyal GPS terlalu lemah (±${geoCheck.accuracyMeters ?? 0} m, maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka lalu klik Deteksi GPS ulang.`
        );
        return;
      }
      if (!geoCheck.inside) {
        setError(
          `Maaf kamu tidak berada di wilayah kantor. Lokasi Anda berjarak ${formatDistanceIndo(
            geoCheck.distanceMeters
          )} dari ${geoCheck.nearestOfficeName} (batas maksimal ${geoCheck.maxRadiusMeters} m dari Kantor Kecamatan/Kelurahan).`
        );
        return;
      }
    } else {
      if (dinasLuarLokasi.trim().length < 3 || dinasLuarKeterangan.trim().length < 5) {
        setError('Untuk Mode Dinas Luar, isi lokasi tugas luar dan keterangan surat tugas/kegiatan.');
        return;
      }
    }

    setClockInBusy(true);
    try {
      const res = await apiFetch<{ record: AttendanceRecord }>('/api/attendance/clock-in', {
        method: 'POST',
        body: JSON.stringify({
          shift,
          kegiatanFleksibel: shift === 'Non Shift' ? kegiatanFleksibel : undefined,
          unitTugas: lockedUnitTugas,
          namaAnggota: user.namaLengkap,
          catatan,
          fotoUrl,
          latitude: geoCoords?.lat,
          longitude: geoCoords?.lng,
          accuracyMeters: geoCoords?.accuracy,
          geoSamples,
          geoTampered,
          isDinasLuar,
          dinasLuarLokasi: isDinasLuar ? dinasLuarLokasi.trim() : undefined,
          dinasLuarKeterangan: isDinasLuar ? dinasLuarKeterangan.trim() : undefined,
        }),
      });
      setRecords((prev) => [res.record, ...prev]);
      setCatatan('');
      setFotoUrl('');
      setDinasLuarLokasi('');
      setDinasLuarKeterangan('');
      const ket = res.record.ketepatan || 'Tepat Waktu';
      const lateNote =
        ket === 'Telat' && res.record.telatMenit
          ? ` (Telat ${res.record.telatMenit} menit)`
          : '';
      const modeLabel = res.record.isDinasLuar
        ? ` [Dinas Luar: ${res.record.dinasLuarLokasi}]`
        : res.record.detectedKelurahan
          ? ` [Wilayah Kel. ${res.record.detectedKelurahan}]`
          : '';
      setMessage(
        `Absensi ${res.record.namaAnggota}${modeLabel} · Shift ${res.record.shift} tercatat dengan status: ${ket}${lateNote}.`
      );
      onAttendanceChanged?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setClockInBusy(false);
    }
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
            'Browser Anda tidak mendukung akses lokasi GPS. Aktifkan GPS di perangkat untuk mengakhiri piket di dekat kantor.'
          )
        );
        return;
      }
      const tampered = isGeolocationApiTampered();
      if (tampered) {
        setGeoTampered(true);
        reject(
          new Error(
            'Indikasi manipulasi GPS (Fake GPS) terdeteksi pada browser. Matikan aplikasi lokasi palsu lalu coba akhiri piket ulang.'
          )
        );
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          markSessionGeoGranted();
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy =
            typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
              ? pos.coords.accuracy
              : undefined;
          const sample: GpsSample = {
            lat,
            lng,
            accuracy: accuracy ?? null,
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
            timestamp: pos.timestamp || Date.now(),
          };
          const samples = [sample];
          setGeoCoords({ lat, lng, accuracy });
          setGeoSamples(samples);
          setGeoCheck(checkMandalajatiGeofence(lat, lng, accuracy));
          setFakeGpsAnalysis(analyzeFakeGpsSamples(samples, false));
          resolve({ lat, lng, accuracy, samples, tampered: false });
        },
        (geoErr) => {
          if (geoErr.code === geoErr.PERMISSION_DENIED) {
            reject(
              new Error(
                'Izin lokasi GPS ditolak. Izinkan akses lokasi di browser dan pastikan Anda berada di dekat Kantor Kecamatan/Kelurahan untuk mengakhiri piket.'
              )
            );
          } else {
            reject(
              new Error(
                'Gagal mendapatkan lokasi GPS terkini. Aktifkan GPS akurasi tinggi, pindah ke area terbuka dekat kantor, lalu coba lagi.'
              )
            );
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  };

  const handleClockOut = async (recordId: string) => {
    setError('');
    setMessage('');
    setClockOutError(null);
    setClockOutBusyId(recordId);
    try {
      const gps = await readFreshClockOutGps();
      const check = checkMandalajatiGeofence(gps.lat, gps.lng, gps.accuracy);
      if (check.accuracyTooLow) {
        throw new Error(
          `Sinyal GPS terlalu lemah (±${check.accuracyMeters ?? 0} m, maksimal ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Pindah ke area terbuka dekat kantor lalu coba lagi.`
        );
      }
      if (!check.inside) {
        throw new Error(
          `Tidak bisa mengakhiri piket karena lokasi Anda jauh dari kantor. Jarak Anda ${formatDistanceIndo(
            check.distanceMeters
          )} dari ${check.nearestOfficeName} (batas maksimal ${OFFICE_GEOFENCE_RADIUS_METERS} m dari Kantor Kecamatan/Kelurahan).`
        );
      }
      const res = await apiFetch<{ record: AttendanceRecord }>('/api/attendance/clock-out', {
        method: 'POST',
        body: JSON.stringify({
          recordId,
          latitude: gps.lat,
          longitude: gps.lng,
          accuracyMeters: gps.accuracy,
          geoSamples: gps.samples,
          geoTampered: gps.tampered,
        }),
      });
      setRecords((prev) => prev.map((r) => (r.id === res.record.id ? res.record : r)));
      setMessage(`Piket ${res.record.namaAnggota} (${res.record.shift}) telah selesai dicatat.`);
      onAttendanceChanged?.();
    } catch (err) {
      const msg = (err as Error).message || 'Gagal mengakhiri piket.';
      setError(msg);
      setClockOutError({ recordId, message: msg });
    } finally {
      setClockOutBusyId(null);
    }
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
    shift,
    kegiatanFleksibel
  );

  const totalDaysActive = activeSchedule
    ? daysInMonth(activeSchedule.year, activeSchedule.month)
    : 31;

  const myActiveAttendance = isAnggota
    ? records.find((rec) => rec.userId === user.id && rec.status === 'Bertugas')
    : undefined;
  const myActiveClockOutLock = myActiveAttendance
    ? getClockOutLockStatus(myActiveAttendance.shift, myActiveAttendance.waktuMasuk, nowDate)
    : null;

  return (
    <div className="space-y-6">
      {/* BANNER SESI PIKET AKTIF — MEMUDAHKAN ABSEN PULANG / AKHIRI PIKET TERMASUK LEPAS PIKET MALAM KEDUA DI JAM 07:00 WIB */}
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
                  ? 'Piket Malam Sedang Berlangsung — Akhiri Piket / Absen Pulang Pukul 07:00 WIB'
                  : `Piket ${myActiveAttendance.shift} Sedang Berlangsung`}
              </h3>
              <p className="text-xs leading-relaxed text-slate-300 max-w-2xl">
                {myActiveAttendance.shift === 'Malam'
                  ? 'Laporan masyarakat tetap masuk ke akun Anda hingga pukul 07:00 WIB (termasuk pada pagi hari Lepas Piket malam kedua). Mulai pukul 07:00 WIB, klik tombol di samping untuk Absen Pulang / Akhiri Piket.'
                  : `Anda tercatat aktif bertugas (${myActiveAttendance.jamShift}). Tombol Akhiri Piket / Absen Pulang terbuka otomatis pukul ${myActiveClockOutLock.unlockLabel}.`}
              </p>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
              {myActiveClockOutLock.canClockOut ? (
                <button
                  type="button"
                  disabled={clockOutBusyId === myActiveAttendance.id}
                  onClick={() => handleClockOut(myActiveAttendance.id)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-5 py-3 text-xs font-extrabold text-ink-950 shadow-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4" />
                  {clockOutBusyId === myActiveAttendance.id
                    ? 'Memverifikasi Lokasi GPS...'
                    : 'Akhiri Piket / Absen Pulang'}
                </button>
              ) : (
                <div className="flex flex-col items-stretch sm:items-end gap-1">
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
              {clockOutError?.recordId === myActiveAttendance.id && (
                <span className="text-[11px] font-semibold text-amber-200 bg-red-950/70 border border-red-400/40 rounded-lg px-2.5 py-1.5 sm:text-right max-w-sm">
                  {clockOutError.message}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* JADWAL PIKET RESMI KECAMATAN & KELURAHAN */}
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
                                  ? `${d} ${formatMonthYearIndo(activeSchedule.year, activeSchedule.month)} — ${tglMerah}`
                                  : isWknd
                                    ? `${d} — Akhir Pekan (Sabtu/Minggu)`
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
                (≤ {OFFICE_GEOFENCE_RADIUS_METERS} m) dengan <strong>Kantor Kecamatan Mandalajati</strong>{' '}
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
                    `Wajib berada di radius ≤ ${OFFICE_GEOFENCE_RADIUS_METERS} m dari Kantor Kecamatan Mandalajati atau Kantor Kelurahan (Jatihandap, Karangpamulang, Pasir Impun, Sindangjaya).`}
                </p>
              )}

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 cursor-pointer">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Briefcase className="h-4 w-4 text-sky-700" />
                  Mode Dinas Luar (Luar Wilayah Mandalajati)
                </span>
                <input
                  type="checkbox"
                  checked={isDinasLuar}
                  onChange={(e) => setIsDinasLuar(e.target.checked)}
                  className="h-4 w-4 accent-sky-700 rounded"
                />
              </label>

              {isDinasLuar && (
                <div className="space-y-2.5 pt-1">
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
                      {memberScheduleToday.isNightShiftCarryover && !isDinasLuar && (
                        <p className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900">
                          Tanggal hari ini sudah masuk <strong>Lepas Piket</strong>, namun Anda masih
                          dapat melakukan absensi lanjutan <strong>Piket Malam tgl {memberScheduleToday.prevDay} ({memberScheduleToday.prevMonthLabel})</strong> hingga pukul 12:00 WIB.
                        </p>
                      )}
                      {!hasScheduledDutyToday && !isDinasLuar && (
                        <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                          Hari ini jadwal Anda <strong>Lepas Piket / Libur</strong>. Absensi hanya
                          diizinkan saat jadwal piket atau setelah klik <strong>Mode Dinas Luar</strong>.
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Shift / Mode Bertugas
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['Pagi', 'Malam', 'Non Shift'] as const).map((sOption) => {
                    const isLockedBySchedule =
                      !isDinasLuar && (!hasScheduledDutyToday || scheduledShiftToday !== sOption);
                    const subLabel =
                      sOption === 'Pagi'
                        ? '07:00–19:00 (Buka 06:00)'
                        : sOption === 'Malam'
                          ? '19:00–07:00 WIB'
                          : '08:00–16:00 / Fleksibel';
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
                      Sedang ada kegiatan fleksibel (tugas di luar jam standar 08:00–16:00 WIB)
                    </span>
                  </label>
                )}
              </div>

              {/* Real-time WIB Punctuality Status Preview */}
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  punctualityPreview.ketepatan === 'Telat'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {punctualityPreview.ketepatan === 'Telat' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-700" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                  )}
                  <span>
                    Waktu saat ini:{' '}
                    <strong className="font-mono">{wibNow.formatted} WIB</strong>
                  </span>
                </span>
                <span className="font-bold whitespace-nowrap">
                  {punctualityPreview.ketepatan === 'Telat'
                    ? `Telat (${punctualityPreview.telatMenit} mnt)`
                    : 'Tepat Waktu'}
                </span>
              </div>

              {/* Foto Bukti Kehadiran di Lokasi (Wajib) */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Foto Bukti Kehadiran di Lokasi (Wajib) *
                </label>
                <p className="text-[11px] text-slate-500">
                  Ambil foto langsung dari kamera atau unggah foto bukti di lokasi tugas (tanpa
                  pencocokan wajah).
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
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer">
                    Unggah Foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const compressed = await compressImageFile(f, 720);
                          setFotoUrl(compressed);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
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
                      <div className="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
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
                      alt="Foto Bukti Kehadiran di Lokasi"
                      className="w-16 h-16 object-cover rounded-xl border-2 border-emerald-500 shrink-0"
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-[11px] font-bold text-emerald-700">
                        Foto bukti kehadiran di lokasi siap dikirim.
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Catatan Kesiapsiagaan / Patroli
                </label>
                <textarea
                  rows={3}
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Contoh: Siaga Mako Kecamatan, kelengkapan HT & kendaraan patroli siap."
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              {!canSubmitClockIn && !clockInBusy && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-[11px] text-amber-950 space-y-1">
                  <p className="font-bold">Syarat agar tombol absen aktif:</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                    {isFakeGpsBlocked && (
                      <li className="font-bold text-red-700">
                        Fake GPS / lokasi palsu terdeteksi. Matikan Fake GPS lalu klik Deteksi GPS
                        ulang.
                      </li>
                    )}
                    {!isScheduleSatisfied && (
                      <li>
                        Memiliki jadwal piket hari ini atau mengaktifkan <strong>Mode Dinas Luar</strong>.
                      </li>
                    )}
                    {!clockInWindow.allowed && <li>{clockInWindow.reason}</li>}
                    {!isFakeGpsBlocked && !isLocationSatisfied && (
                      <li>
                        {isDinasLuar
                          ? 'Isi lokasi dan keterangan tugas Dinas Luar.'
                          : geoCheck?.accuracyTooLow
                            ? `Sinyal GPS terlalu lemah (±${geoCheck.accuracyMeters ?? 0} m, maks ${MAX_ALLOWED_GPS_ACCURACY_METERS} m). Klik Deteksi GPS ulang.`
                            : geoCheck && !geoCheck.inside
                              ? `Maaf kamu tidak berada di wilayah kantor (jarak ${formatDistanceIndo(
                                  geoCheck.distanceMeters
                                )} dari ${geoCheck.nearestOfficeName}).`
                              : `Lokasi GPS harus berada di dekat (≤ ${OFFICE_GEOFENCE_RADIUS_METERS} m) Kantor Kecamatan Mandalajati atau Kantor Kelurahan.`}
                      </li>
                    )}
                    {!fotoUrl && <li>Ambil atau unggah foto bukti kehadiran di lokasi.</li>}
                  </ul>
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmitClockIn}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                {clockInBusy
                  ? 'Menyimpan Absensi & Lokasi...'
                  : isDinasLuar
                    ? 'Catat Absen Dinas Luar'
                    : 'Catat Masuk Piket'}
              </button>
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
                      {rec.fotoUrl && (
                        <img
                          src={rec.fotoUrl}
                          alt={`Foto piket ${rec.namaAnggota}`}
                          className="w-12 h-12 rounded-lg object-cover border border-slate-300 shrink-0"
                        />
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
                        {(rec.isDinasLuar || rec.detectedKelurahan || rec.faceVerified) && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {rec.isDinasLuar ? (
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
                            {rec.fotoUrl && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                <Camera className="h-3 w-3 text-emerald-700" />
                                Foto Bukti Lokasi
                              </span>
                            )}
                          </div>
                        )}
                        {rec.isDinasLuar && rec.dinasLuarKeterangan && (
                          <p className="text-[11px] text-sky-900">
                            Tugas: {rec.dinasLuarKeterangan}
                          </p>
                        )}
                        {rec.catatan && <p className="text-xs text-slate-700">{rec.catatan}</p>}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span
                        className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${
                          isLate
                            ? 'bg-red-50 text-red-800 border-red-200'
                            : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        }`}
                      >
                        {isLate && rec.telatMenit
                          ? `Telat (${rec.telatMenit} menit)`
                          : ketepatan}
                      </span>

                      {rec.status === 'Bertugas' && rec.userId === user.id && isAnggota ? (() => {
                        const lock = getClockOutLockStatus(rec.shift, rec.waktuMasuk, nowDate);
                        return lock.canClockOut ? (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              type="button"
                              disabled={clockOutBusyId === rec.id}
                              onClick={() => handleClockOut(rec.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg cursor-pointer disabled:opacity-60"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              {clockOutBusyId === rec.id ? 'Cek Lokasi GPS...' : 'Selesai Piket'}
                            </button>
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
                            <span className="text-[10px] text-slate-500 text-right max-w-[180px]">
                              {rec.shift === 'Pagi'
                                ? 'Shift Pagi baru bisa akhiri piket pukul 19:00 WIB'
                                : 'Shift Malam baru bisa akhiri piket pukul 07:00 WIB'}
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
    </div>
  );
}
