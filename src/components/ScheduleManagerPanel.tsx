import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  Palette,
  Pipette,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from './ConfirmProvider';
import { apiFetch } from '../lib/api';
import {
  daysInMonth,
  DEFAULT_SHIFT_LEGEND,
  formatMonthYearIndo,
  isWeekendDay,
  MONTH_NAMES_ID,
  pickDefaultScheduleForMonth,
  resolveShiftLegend,
  SHIFT_CODE_META,
  SHIFT_COLOR_PRESETS,
} from '../lib/kecamatanSchedule';
import { downloadScheduleImage, downloadSchedulePdf } from '../lib/pdfGenerator';
import {
  downloadScheduleExcelTemplate,
  parseScheduleSpreadsheet,
} from '../lib/scheduleSpreadsheet';
import {
  parseSchedulePhotoLocal,
  type SchedulePhotoOcrProgress,
  type ShiftColorMap,
} from '../lib/schedulePhotoOcr';
import {
  PublicUser,
  ScheduleMemberRow,
  ShiftCode,
  TteSettings,
  UNIT_ABSENSI_LIST,
  UnitAbsensi,
  UnitShiftSchedule,
} from '../types';

interface ScheduleManagerPanelProps {
  user: PublicUser;
}

const CODE_CYCLE: ShiftCode[] = ['P', 'M', 'L', 'N'];

const PRESET_CYCLES: { label: string; desc: string; pattern: ShiftCode[] }[] = [
  { label: '2P · 2M · 2L', desc: 'Siklus 6 hari standar', pattern: ['P', 'P', 'M', 'M', 'L', 'L'] },
  { label: '1P · 1M · 1L', desc: 'Rotasi cepat 3 hari', pattern: ['P', 'M', 'L'] },
  {
    label: '2P · 2M · 2L · 2M · 2L',
    desc: 'Siklus 10 hari',
    pattern: ['P', 'P', 'M', 'M', 'L', 'L', 'M', 'M', 'L', 'L'],
  },
  { label: '1P · 1L', desc: 'Pagi selang-seling', pattern: ['P', 'L'] },
  { label: '1M · 1L', desc: 'Malam selang-seling', pattern: ['M', 'L'] },
];

const WEEKDAY_LABELS_ID: { dayOfWeek: number; short: string; label: string }[] = [
  { dayOfWeek: 1, short: 'Sen', label: 'Senin' },
  { dayOfWeek: 2, short: 'Sel', label: 'Selasa' },
  { dayOfWeek: 3, short: 'Rab', label: 'Rabu' },
  { dayOfWeek: 4, short: 'Kam', label: 'Kamis' },
  { dayOfWeek: 5, short: 'Jum', label: 'Jumat' },
  { dayOfWeek: 6, short: 'Sab', label: 'Sabtu' },
  { dayOfWeek: 0, short: 'Min', label: 'Minggu' },
];

function getMemberAssignmentType(member: ScheduleMemberRow): 'shift' | 'non_shift' {
  if (member.assignmentType === 'non_shift') return 'non_shift';
  if (member.assignmentType === 'shift') return 'shift';
  const hasN = member.days.some((d) => d === 'N');
  const hasPM = member.days.some((d) => d === 'P' || d === 'M');
  if (hasN && !hasPM) return 'non_shift';
  return 'shift';
}

function getScopedTteSignatory(
  unitTugas: UnitAbsensi,
  tteSettings?: TteSettings
): { title: string; name: string; nip: string; enabled: boolean } {
  const isKec = unitTugas === 'Satgas Linmas Kecamatan';
  if (isKec) {
    return {
      title: tteSettings?.kecamatan?.title || 'Kasi. Trantib Kec. Mandalajati',
      name: tteSettings?.kecamatan?.name || 'OLEH SOLIHIN, SHI',
      nip: tteSettings?.kecamatan?.nip ?? 'NIP. 19690519 199803 1 004',
      enabled: tteSettings?.kecamatan?.enabled !== false,
    };
  }
  const kelSig = tteSettings?.kelurahan?.[unitTugas];
  return {
    title: kelSig?.title || `Kasi. Pemerintahan Kel. ${unitTugas}`,
    name: kelSig?.name || '',
    nip: kelSig?.nip || '',
    enabled: kelSig?.enabled !== false,
  };
}

function buildAutomaticTte(
  unitTugas: UnitAbsensi,
  signatoryTitle?: string,
  signatoryName?: string,
  signatoryNip?: string,
  existing?: UnitShiftSchedule['tte'],
  tteSettings?: TteSettings
): UnitShiftSchedule['tte'] {
  const isKec = unitTugas === 'Satgas Linmas Kecamatan';
  const scoped = getScopedTteSignatory(unitTugas, tteSettings);
  const resolvedTitle = signatoryTitle || existing?.signerTitle || scoped.title;
  const resolvedName = signatoryName || existing?.signerName || scoped.name;
  const resolvedNip = signatoryNip ?? existing?.signerNip ?? scoped.nip;
  return {
    enabled: scoped.enabled,
    signerTitle: resolvedTitle,
    signerName: resolvedName,
    signerNip: resolvedNip || undefined,
    signatureCode: existing?.signatureCode || '',
    signedAt: existing?.signedAt || new Date().toISOString(),
    issuerUnit: isKec ? 'Kecamatan Mandalajati' : `Kelurahan ${unitTugas}`,
  };
}

function normalizeScheduleDraft(
  sched: UnitShiftSchedule,
  tteSettings?: TteSettings
): UnitShiftSchedule {
  const clonedLegend = sched.shiftLegend
    ? {
        ...(sched.shiftLegend.P ? { P: { ...sched.shiftLegend.P } } : {}),
        ...(sched.shiftLegend.M ? { M: { ...sched.shiftLegend.M } } : {}),
        ...(sched.shiftLegend.L ? { L: { ...sched.shiftLegend.L } } : {}),
        ...(sched.shiftLegend.N ? { N: { ...sched.shiftLegend.N } } : {}),
      }
    : undefined;
  return {
    ...sched,
    shiftLegend: clonedLegend,
    members: sched.members.map((m) => ({
      ...m,
      assignmentType: getMemberAssignmentType(m),
      days: [...m.days],
    })),
    tte: buildAutomaticTte(
      sched.unitTugas,
      sched.signatoryTitle,
      sched.signatoryName,
      sched.signatoryNip,
      sched.tte,
      tteSettings
    ),
  };
}

function buildEmptySchedule(
  unitTugas: UnitAbsensi,
  year: number,
  month: number,
  tteSettings?: TteSettings
): UnitShiftSchedule {
  const totalDays = daysInMonth(year, month);
  const isKecamatan = unitTugas === 'Satgas Linmas Kecamatan';
  const unitLabel = isKecamatan
    ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
    : `SATLINMAS KELURAHAN ${unitTugas.toUpperCase()}`;
  const scoped = getScopedTteSignatory(unitTugas, tteSettings);
  const sigTitle = scoped.title;
  const sigName = scoped.name;
  const sigNip = scoped.nip;
  return {
    id: `${unitTugas}::${year}-${String(month).padStart(2, '0')}`,
    unitTugas,
    year,
    month,
    title: `JADWAL PIKET ANGGOTA ${unitLabel} BULAN ${formatMonthYearIndo(year, month)}`,
    note: 'Catatan : untuk yg non shift bila mana ada kegiatan di hari sabtu/minggu mohon untuk menyesuaikan',
    signatoryTitle: sigTitle,
    signatoryName: sigName,
    signatoryNip: sigNip,
    tte: buildAutomaticTte(unitTugas, sigTitle, sigName, sigNip, undefined, tteSettings),
    members: [
      {
        no: 1,
        nama: 'ANGGOTA 1',
        pppkPw: false,
        assignmentType: 'shift',
        days: Array.from({ length: totalDays }, (_, i) => {
          const mod = i % 6;
          return mod < 2 ? 'P' : mod < 4 ? 'M' : 'L';
        }),
      },
    ],
    sourceType: 'manual',
    updatedAt: new Date().toISOString(),
  };
}

function getWibYearMonth(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === 'year')?.value || new Date().getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value || new Date().getMonth() + 1);
  return { year, month };
}

export function ScheduleManagerPanel({ user }: ScheduleManagerPanelProps) {
  const { tteSettings, showAuthToast } = useAuth();
  const confirmAction = useConfirm();
  const isSuperAdmin = user.role === 'super_admin';
  const missingKelurahan = !isSuperAdmin && !user.kelurahan;
  const lockedKelurahan: UnitAbsensi = user.kelurahan || 'Jatihandap';
  const initialPeriod = useMemo(getWibYearMonth, []);

  const [schedules, setSchedules] = useState<UnitShiftSchedule[]>([]);
  const [selectedUnit, setSelectedUnit] = useState<UnitAbsensi>(
    isSuperAdmin ? 'Satgas Linmas Kecamatan' : lockedKelurahan
  );
  const [targetYear, setTargetYear] = useState<number>(initialPeriod.year);
  const [targetMonth, setTargetMonth] = useState<number>(initialPeriod.month);
  const [draft, setDraft] = useState<UnitShiftSchedule>(() =>
    buildEmptySchedule(
      isSuperAdmin ? 'Satgas Linmas Kecamatan' : lockedKelurahan,
      initialPeriod.year,
      initialPeriod.month,
      tteSettings
    )
  );

  const [generatingNext, setGeneratingNext] = useState(false);
  const [overrideNextCycle, setOverrideNextCycle] = useState(false);
  const [importingSheet, setImportingSheet] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [photoMonth, setPhotoMonth] = useState<number>(targetMonth);
  const [photoYear, setPhotoYear] = useState<number>(targetYear);
  const [photoProgress, setPhotoProgress] = useState<SchedulePhotoOcrProgress | null>(null);
  const [photoError, setPhotoError] = useState<string>('');
  const [photoColors, setPhotoColors] = useState<ShiftColorMap>({
    P: DEFAULT_SHIFT_LEGEND.P.color,
    M: DEFAULT_SHIFT_LEGEND.M.color,
    L: DEFAULT_SHIFT_LEGEND.L.color,
    N: DEFAULT_SHIFT_LEGEND.N.color,
  });
  const [photoEyedropTarget, setPhotoEyedropTarget] = useState<ShiftCode | null>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingSchedule, setDeletingSchedule] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Manual Shift Cycle Builder state
  const [customCycle, setCustomCycle] = useState<ShiftCode[]>(['P', 'P', 'M', 'M', 'L', 'L']);
  const [cycleTargetMode, setCycleTargetMode] = useState<
    'rotate_all_shift' | 'same_all_shift' | 'selected_rotate' | 'selected_same' | 'single'
  >('rotate_all_shift');
  const [cycleMemberIdx, setCycleMemberIdx] = useState<number>(0);
  const [selectedMemberIndices, setSelectedMemberIndices] = useState<number[]>([]);
  const [cycleStartDay, setCycleStartDay] = useState<number>(1);
  const [cycleStartStep, setCycleStartStep] = useState<number>(1);
  const [cycleStaggerStep, setCycleStaggerStep] = useState<number>(2);
  const [skipNonShiftInShiftCycle, setSkipNonShiftInShiftCycle] = useState<boolean>(true);
  const [loadingUnitMembers, setLoadingUnitMembers] = useState<boolean>(false);

  // Separate Non Shift Schedule Builder state
  const [nonShiftMode, setNonShiftMode] = useState<'weekly' | 'cycle'>('weekly');
  const [nonShiftWeeklyPattern, setNonShiftWeeklyPattern] = useState<Record<number, ShiftCode>>({
    1: 'N',
    2: 'N',
    3: 'N',
    4: 'N',
    5: 'N',
    6: 'L',
    0: 'L',
  });
  const [nonShiftCycle, setNonShiftCycle] = useState<ShiftCode[]>(['N', 'N', 'N', 'N', 'N', 'L', 'L']);
  const [nonShiftTargetMode, setNonShiftTargetMode] = useState<
    'all_non_shift' | 'selected' | 'single'
  >('all_non_shift');
  const [nonShiftMemberIdx, setNonShiftMemberIdx] = useState<number>(0);
  const [nonShiftStartDay, setNonShiftStartDay] = useState<number>(1);

  // Download & TTE Elektronik QR Preview
  const [downloadingFormat, setDownloadingFormat] = useState<'png' | 'pdf' | null>(null);
  const [tteQrPreviewUrl, setTteQrPreviewUrl] = useState<string>('');

  const loadSchedules = async () => {
    if (missingKelurahan) {
      setSchedules([]);
      return;
    }
    try {
      const res = await apiFetch<{ schedules: UnitShiftSchedule[] }>('/api/schedules', {
        cache: 'no-store',
      });
      const list = Array.isArray(res.schedules) ? res.schedules : [];
      setSchedules(isSuperAdmin ? list : list.filter((s) => s.unitTugas === lockedKelurahan));
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  useEffect(() => {
    if (statusMsg) showAuthToast({ type: 'success', title: 'Berhasil', message: statusMsg });
  }, [statusMsg, showAuthToast]);

  useEffect(() => {
    if (errorMsg) showAuthToast({ type: 'error', title: 'Gagal', message: errorMsg });
  }, [errorMsg, showAuthToast]);

  useEffect(() => {
    if (!missingKelurahan) {
      loadSchedules();
    }
  }, [missingKelurahan]);

  useEffect(() => {
    if (!isSuperAdmin && user.kelurahan) {
      setSelectedUnit(user.kelurahan);
    }
  }, [isSuperAdmin, user.kelurahan]);

  const unitSchedules = useMemo(
    () =>
      schedules
        .filter((s) => s.unitTugas === selectedUnit)
        .sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month)),
    [schedules, selectedUnit]
  );

  // Synchronize draft when selectedUnit or schedules change
  useEffect(() => {
    const exact = unitSchedules.find((s) => s.year === targetYear && s.month === targetMonth);
    if (exact) {
      setDraft(normalizeScheduleDraft(exact, tteSettings));
    } else if (unitSchedules.length > 0 && !schedules.some((s) => s.id === draft.id)) {
      const nowWib = getWibYearMonth();
      const preferred = pickDefaultScheduleForMonth(unitSchedules, nowWib.year, nowWib.month);
      if (preferred) {
        setTargetYear(preferred.year);
        setTargetMonth(preferred.month);
        setDraft(normalizeScheduleDraft(preferred, tteSettings));
      } else {
        setDraft(buildEmptySchedule(selectedUnit, targetYear, targetMonth, tteSettings));
      }
    } else {
      setDraft(buildEmptySchedule(selectedUnit, targetYear, targetMonth, tteSettings));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnit, targetYear, targetMonth, schedules]);

  // Keep selected single member index and checklist indices within bounds
  useEffect(() => {
    if (cycleMemberIdx >= draft.members.length) {
      setCycleMemberIdx(Math.max(0, draft.members.length - 1));
    }
    if (nonShiftMemberIdx >= draft.members.length) {
      setNonShiftMemberIdx(Math.max(0, draft.members.length - 1));
    }
    setSelectedMemberIndices((prev) => prev.filter((idx) => idx < draft.members.length));
  }, [draft.members.length, cycleMemberIdx, nonShiftMemberIdx]);

  // Generate QR preview automatically for TTE Elektronik
  useEffect(() => {
    const verifyText = [
      'TTE-ELEKTRONIK-SIMANDJA',
      `KODE:${draft.tte?.signatureCode || 'AUTO-TTE-PREVIEW'}`,
      `UNIT:${selectedUnit}`,
      `PERIODE:${formatMonthYearIndo(draft.year, draft.month)}`,
      `PEJABAT:${draft.signatoryName || user.namaLengkap}`,
      `JABATAN:${draft.signatoryTitle || '-'}`,
      `NIP:${draft.signatoryNip || '-'}`,
      `WAKTU:${draft.tte?.signedAt || draft.updatedAt}`,
    ].join('|');

    let cancelled = false;
    QRCode.toDataURL(verifyText, {
      width: 140,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setTteQrPreviewUrl(url);
      })
      .catch(() => {
        if (!cancelled) setTteQrPreviewUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [
    draft.tte?.signatureCode,
    draft.tte?.signedAt,
    draft.signatoryName,
    draft.signatoryTitle,
    draft.signatoryNip,
    draft.year,
    draft.month,
    draft.updatedAt,
    selectedUnit,
    user.namaLengkap,
  ]);

  const handleSelectSavedSchedule = (sched: UnitShiftSchedule) => {
    setTargetYear(sched.year);
    setTargetMonth(sched.month);
    setDraft(normalizeScheduleDraft(sched, tteSettings));
    setStatusMsg('');
    setErrorMsg('');
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportingSheet(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const result = await parseScheduleSpreadsheet(file, targetYear, targetMonth);
      setDraft((prev) => ({
        ...prev,
        unitTugas: selectedUnit,
        year: targetYear,
        month: targetMonth,
        members: result.members,
        sourceType: 'manual',
      }));
      setSelectedMemberIndices([]);
      const warnSuffix =
        result.warnings.length > 0 ? ` Catatan: ${result.warnings.join(' ')}` : '';
      setStatusMsg(
        `Berhasil mengimpor ${result.members.length} anggota dari file ${result.fileType.toUpperCase()} (${file.name}). Periksa tabel di bawah lalu klik Simpan Jadwal Piket.${warnSuffix}`
      );
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal membaca file Excel/CSV.');
    } finally {
      setImportingSheet(false);
    }
  };

  const openPhotoOcrModal = () => {
    const resolved = resolveShiftLegend(draft.shiftLegend);
    setPhotoMonth(targetMonth);
    setPhotoYear(targetYear);
    setPhotoColors({
      P: resolved.P.color,
      M: resolved.M.color,
      L: resolved.L.color,
      N: resolved.N.color,
    });
    setPhotoEyedropTarget(null);
    setPhotoFile(null);
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl('');
    }
    setPhotoProgress(null);
    setPhotoError('');
    setPhotoModalOpen(true);
  };

  const closePhotoOcrModal = () => {
    if (scanningPhoto) return;
    setPhotoModalOpen(false);
    setPhotoEyedropTarget(null);
    setPhotoFile(null);
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl('');
    }
    setPhotoProgress(null);
    setPhotoError('');
  };

  const handleResetPhotoColors = () => {
    const resolved = resolveShiftLegend(draft.shiftLegend);
    setPhotoColors({
      P: resolved.P.color,
      M: resolved.M.color,
      L: resolved.L.color,
      N: resolved.N.color,
    });
    setPhotoEyedropTarget(null);
  };

  const handleSamplePhotoColor = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!photoEyedropTarget) return;
    e.preventDefault();
    e.stopPropagation();
    const img = e.currentTarget;
    const rect = img.getBoundingClientRect();
    if (!img.naturalWidth || !img.naturalHeight || rect.width <= 0 || rect.height <= 0) return;

    // Hitung koordinat aktual di dalam area gambar (mengingat object-contain)
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = rect.width / rect.height;
    let renderW = rect.width;
    let renderH = rect.height;
    let offsetX = 0;
    let offsetY = 0;
    if (imgAspect > boxAspect) {
      renderH = rect.width / imgAspect;
      offsetY = (rect.height - renderH) / 2;
    } else {
      renderW = rect.height * imgAspect;
      offsetX = (rect.width - renderW) / 2;
    }
    const relX = (e.clientX - rect.left - offsetX) / renderW;
    const relY = (e.clientY - rect.top - offsetY) / renderH;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const px = Math.min(img.naturalWidth - 1, Math.max(0, Math.floor(relX * img.naturalWidth)));
    const py = Math.min(img.naturalHeight - 1, Math.max(0, Math.floor(relY * img.naturalHeight)));
    const pixel = ctx.getImageData(px, py, 1, 1).data;
    const hex = `#${[pixel[0], pixel[1], pixel[2]]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')}`;
    setPhotoColors((prev) => ({ ...prev, [photoEyedropTarget]: hex }));
    setPhotoEyedropTarget(null);
  };

  const handlePickPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setPhotoError('');
    setPhotoEyedropTarget(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setPhotoError('Pilih foto jadwal dalam format PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setPhotoError('Ukuran foto maksimal 15 MB.');
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
  };

  const handleRunLocalPhotoOcr = async () => {
    if (!photoFile || scanningPhoto) return;
    setScanningPhoto(true);
    setPhotoEyedropTarget(null);
    setPhotoError('');
    setErrorMsg('');
    setStatusMsg('');
    setPhotoProgress({ stage: 'Menyiapkan foto jadwal...', percent: 5 });
    try {
      const result = await parseSchedulePhotoLocal(
        photoFile,
        photoYear,
        photoMonth,
        (p) => setPhotoProgress(p),
        photoColors
      );
      setTargetYear(photoYear);
      setTargetMonth(photoMonth);
      const unitTitlePart =
        selectedUnit === 'Satgas Linmas Kecamatan'
          ? 'SATGAS LINMAS KECAMATAN MANDALAJATI'
          : `SATLINMAS KELURAHAN ${selectedUnit.toUpperCase()}`;
      setDraft((prev) => {
        const currentLegend = resolveShiftLegend(prev.shiftLegend);
        return {
          ...prev,
          id: `${selectedUnit}::${photoYear}-${String(photoMonth).padStart(2, '0')}`,
          unitTugas: selectedUnit,
          year: photoYear,
          month: photoMonth,
          title: `JADWAL PIKET ANGGOTA ${unitTitlePart} BULAN ${formatMonthYearIndo(photoYear, photoMonth)}`,
          shiftLegend: {
            P: { color: photoColors.P, label: currentLegend.P.label },
            M: { color: photoColors.M, label: currentLegend.M.label },
            L: { color: photoColors.L, label: currentLegend.L.label },
            N: { color: photoColors.N, label: currentLegend.N.label },
          },
          members: result.members,
          sourceType: 'photo',
        };
      });
      setSelectedMemberIndices([]);
      const warnSuffix =
        result.warnings.length > 0 ? ` Catatan: ${result.warnings.join(' ')}` : '';
      setStatusMsg(
        `Berhasil membaca ${result.detectedRows} anggota untuk ${formatMonthYearIndo(photoYear, photoMonth)} dari foto "${photoFile.name}" (P:${result.detectedColors.P}, M:${result.detectedColors.M}, L:${result.detectedColors.L}, N:${result.detectedColors.N}) secara lokal (Tesseract.js + warna). Silakan periksa tabel sebelum klik Simpan Jadwal Piket.${warnSuffix}`
      );
      setPhotoModalOpen(false);
      setPhotoFile(null);
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
        setPhotoPreviewUrl('');
      }
      setPhotoProgress(null);
    } catch (err) {
      setPhotoError(
        (err as Error).message ||
          'Gagal membaca foto jadwal secara lokal. Pastikan foto lurus, terang, dan warna tabel terlihat jelas.'
      );
    } finally {
      setScanningPhoto(false);
    }
  };

  const handleDownloadExcelTemplate = async () => {
    setDownloadingTemplate(true);
    setErrorMsg('');
    try {
      await downloadScheduleExcelTemplate(draft);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal membuat template Excel.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleAutoGenerateNext = async () => {
    setGeneratingNext(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const sourceSched = unitSchedules.find(
        (s) => s.year === targetYear && s.month === targetMonth
      ) || unitSchedules[0];
      if (!sourceSched) {
        throw new Error(
          `Belum ada jadwal sebelumnya untuk ${selectedUnit}. Simpan atau impor 1 bulan jadwal terlebih dahulu sebelum auto-generate.`
        );
      }
      if (overrideNextCycle && customCycle.length === 0) {
        throw new Error(
          'Opsi ganti siklus aktif, namun urutan siklus Shift masih kosong. Tambahkan minimal 1 langkah siklus di panel bawah.'
        );
      }
      const payload: Record<string, unknown> = {
        unitTugas: selectedUnit,
        sourceYear: sourceSched.year,
        sourceMonth: sourceSched.month,
      };
      if (overrideNextCycle && customCycle.length > 0) {
        payload.overrideCycle = customCycle;
        payload.overrideStartStep = cycleStartStep;
        payload.overrideStaggerStep =
          cycleTargetMode === 'rotate_all_shift' || cycleTargetMode === 'selected_rotate'
            ? cycleStaggerStep
            : 0;
        payload.overrideSkipNonShift = skipNonShiftInShiftCycle;
      }
      const res = await apiFetch<{
        schedule: UnitShiftSchedule;
        cycleMode?: 'continued' | 'override';
      }>('/api/schedules/auto-generate-next', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const created = normalizeScheduleDraft(res.schedule, tteSettings);
      setSchedules((prev) => {
        const next = [created, ...prev.filter((s) => s.id !== created.id)];
        return next.sort((a, b) => (b.year !== a.year ? b.year - a.year : b.month - a.month));
      });
      setTargetYear(created.year);
      setTargetMonth(created.month);
      setDraft(created);
      const modeDesc =
        res.cycleMode === 'override'
          ? `dengan siklus baru (${customCycle.join('·')})`
          : 'menyesuaikan siklus bulan sebelumnya';
      setStatusMsg(
        `Jadwal bulan berikutnya (${formatMonthYearIndo(
          res.schedule.year,
          res.schedule.month
        )}) untuk ${res.schedule.unitTugas} berhasil dibuat ${modeDesc} dan tersimpan.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGeneratingNext(false);
    }
  };

  const handleCycleCell = (memberIdx: number, dayIdx: number) => {
    setDraft((prev) => {
      const nextMembers = prev.members.map((m, idx) => {
        if (idx !== memberIdx) return m;
        const curr = m.days[dayIdx] || 'L';
        const nextCode = CODE_CYCLE[(CODE_CYCLE.indexOf(curr) + 1) % CODE_CYCLE.length];
        const nextDays = [...m.days];
        nextDays[dayIdx] = nextCode;
        return { ...m, days: nextDays };
      });
      return { ...prev, members: nextMembers };
    });
  };

  const handleUpdateMemberName = (memberIdx: number, value: string) => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((m, idx) => (idx === memberIdx ? { ...m, nama: value } : m)),
    }));
  };

  const handleTogglePppk = (memberIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((m, idx) =>
        idx === memberIdx ? { ...m, pppkPw: !m.pppkPw } : m
      ),
    }));
  };

  const handleToggleMemberAssignmentType = (memberIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((m, idx) => {
        if (idx !== memberIdx) return m;
        const currType = getMemberAssignmentType(m);
        return {
          ...m,
          assignmentType: currType === 'non_shift' ? 'shift' : 'non_shift',
        };
      }),
    }));
  };

  const handleSetMemberAssignmentType = (memberIdx: number, nextType: 'shift' | 'non_shift') => {
    setDraft((prev) => ({
      ...prev,
      members: prev.members.map((m, idx) =>
        idx === memberIdx ? { ...m, assignmentType: nextType } : m
      ),
    }));
  };

  const handleToggleSelectMember = (memberIdx: number) => {
    setSelectedMemberIndices((prev) =>
      prev.includes(memberIdx) ? prev.filter((i) => i !== memberIdx) : [...prev, memberIdx]
    );
  };

  const handleAddMemberRow = () => {
    const totalDays = daysInMonth(draft.year, draft.month);
    setDraft((prev) => {
      const nextNo = prev.members.length + 1;
      const newRow: ScheduleMemberRow = {
        no: nextNo,
        nama: `ANGGOTA BARU ${nextNo}`,
        pppkPw: false,
        assignmentType: 'shift',
        days: Array.from({ length: totalDays }, () => 'L'),
      };
      return { ...prev, members: [...prev.members, newRow] };
    });
  };

  const handleRemoveMemberRow = (memberIdx: number) => {
    setDraft((prev) => {
      const filtered = prev.members.filter((_, idx) => idx !== memberIdx);
      return {
        ...prev,
        members: filtered.map((m, idx) => ({ ...m, no: idx + 1 })),
      };
    });
  };

  const handleLoadUnitMembers = async () => {
    setLoadingUnitMembers(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const res = await apiFetch<{ users: PublicUser[] }>('/api/admin/users');
      const unitMembers = (res.users || []).filter(
        (u) => u.role === 'anggota' && (u.unitTugas || u.kelurahan) === selectedUnit
      );
      if (unitMembers.length === 0) {
        setErrorMsg(
          `Belum ada akun anggota terdaftar di unit ${
            selectedUnit === 'Satgas Linmas Kecamatan'
              ? 'Satgas Linmas Kecamatan'
              : `Satlinmas Kelurahan ${selectedUnit}`
          }. Anda tetap dapat menambah nama secara manual dengan tombol Tambah Anggota.`
        );
        return;
      }

      const monthDays = daysInMonth(draft.year, draft.month);
      setDraft((prev) => {
        const isOnlyPlaceholder =
          prev.members.length === 1 && prev.members[0].nama.trim().toUpperCase() === 'ANGGOTA 1';
        const baseList = isOnlyPlaceholder ? [] : [...prev.members];
        const existingNames = new Set(baseList.map((m) => m.nama.trim().toUpperCase()));
        let added = 0;
        for (const u of unitMembers) {
          const upperName = u.namaLengkap.trim().toUpperCase();
          if (!upperName || existingNames.has(upperName)) continue;
          existingNames.add(upperName);
          added++;
          baseList.push({
            no: baseList.length + 1,
            nama: upperName,
            pppkPw: false,
            assignmentType: 'shift',
            days: Array.from({ length: monthDays }, () => 'L'),
          });
        }
        return {
          ...prev,
          sourceType: 'manual',
          members: baseList.map((m, idx) => ({ ...m, no: idx + 1 })),
        };
      });
      setStatusMsg(
        `Berhasil memuat daftar anggota terdaftar unit ${selectedUnit} ke editor jadwal.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoadingUnitMembers(false);
    }
  };

  const handleAppendCycleCode = (code: ShiftCode) => {
    setCustomCycle((prev) => (prev.length >= 31 ? prev : [...prev, code]));
  };

  const handleRemoveCycleIndex = (idx: number) => {
    setCustomCycle((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMoveCycleStep = (idx: number, direction: -1 | 1) => {
    setCustomCycle((prev) => {
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleAppendNonShiftCycleCode = (code: ShiftCode) => {
    setNonShiftCycle((prev) => (prev.length >= 31 ? prev : [...prev, code]));
  };

  const handleRemoveNonShiftCycleIndex = (idx: number) => {
    setNonShiftCycle((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleMoveNonShiftCycleStep = (idx: number, direction: -1 | 1) => {
    setNonShiftCycle((prev) => {
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const handleApplyManualCycle = () => {
    setErrorMsg('');
    if (customCycle.length === 0) {
      setErrorMsg('Tentukan minimal 1 shift dalam siklus piket sebelum menerapkan ke tabel.');
      return;
    }
    if (
      (cycleTargetMode === 'selected_rotate' || cycleTargetMode === 'selected_same') &&
      selectedMemberIndices.length === 0
    ) {
      setErrorMsg('Centang minimal 1 anggota pada tabel (atau klik Pilih Anggota) terlebih dahulu.');
      return;
    }

    const monthDays = daysInMonth(draft.year, draft.month);
    const startDayIdx = Math.max(0, Math.min(monthDays - 1, cycleStartDay - 1));
    const startStepOffset = Math.max(0, cycleStartStep - 1) % customCycle.length;
    const isRotating =
      cycleTargetMode === 'rotate_all_shift' || cycleTargetMode === 'selected_rotate';
    let activeMemberSeq = 0;

    setDraft((prev) => {
      const nextMembers = prev.members.map((member, mIdx) => {
        const isSelected = selectedMemberIndices.includes(mIdx);
        const currentType = getMemberAssignmentType(member);

        if (cycleTargetMode === 'single' && mIdx !== cycleMemberIdx) {
          return member;
        }
        if (
          (cycleTargetMode === 'selected_rotate' || cycleTargetMode === 'selected_same') &&
          !isSelected
        ) {
          return member;
        }
        if (
          (cycleTargetMode === 'rotate_all_shift' || cycleTargetMode === 'same_all_shift') &&
          skipNonShiftInShiftCycle &&
          currentType === 'non_shift'
        ) {
          return member;
        }

        const memberRotationOffset = isRotating ? activeMemberSeq * cycleStaggerStep : 0;
        activeMemberSeq += 1;

        const nextDays = Array.from({ length: monthDays }, (_, dIdx) => member.days[dIdx] || 'L');
        for (let dIdx = startDayIdx; dIdx < monthDays; dIdx++) {
          const cycleIdx =
            (dIdx - startDayIdx + startStepOffset + memberRotationOffset) % customCycle.length;
          nextDays[dIdx] = customCycle[cycleIdx];
        }
        return {
          ...member,
          assignmentType: 'shift' as const,
          days: nextDays,
        };
      });
      return {
        ...prev,
        sourceType: 'manual',
        members: nextMembers,
      };
    });

    setStatusMsg(
      `Siklus Shift (${customCycle.join('-')}) berhasil diterapkan mulai tanggal ${
        startDayIdx + 1
      }. Klik Simpan Jadwal Piket jika sudah sesuai.`
    );
  };

  const handleApplyNonShiftSchedule = () => {
    setErrorMsg('');
    if (nonShiftMode === 'cycle' && nonShiftCycle.length === 0) {
      setErrorMsg('Tentukan minimal 1 kode pada siklus Non Shift sebelum menerapkan ke tabel.');
      return;
    }
    if (nonShiftTargetMode === 'selected' && selectedMemberIndices.length === 0) {
      setErrorMsg('Centang minimal 1 anggota pada daftar Non Shift atau tabel terlebih dahulu.');
      return;
    }

    const monthDays = daysInMonth(draft.year, draft.month);
    const startDayIdx = Math.max(0, Math.min(monthDays - 1, nonShiftStartDay - 1));
    const matchedCount = draft.members.reduce((acc, member, mIdx) => {
      const currentType = getMemberAssignmentType(member);
      const shouldApply =
        nonShiftTargetMode === 'single'
          ? mIdx === nonShiftMemberIdx
          : nonShiftTargetMode === 'selected'
            ? selectedMemberIndices.includes(mIdx)
            : currentType === 'non_shift';
      return acc + (shouldApply ? 1 : 0);
    }, 0);

    if (matchedCount === 0 && nonShiftTargetMode === 'all_non_shift') {
      setErrorMsg(
        'Belum ada anggota yang ditandai sebagai Non Shift. Centang anggota pada bagian "Tentukan Anggota Non Shift" di atas terlebih dahulu.'
      );
      return;
    }

    setDraft((prev) => ({
      ...prev,
      sourceType: 'manual',
      members: prev.members.map((member, mIdx) => {
        const currentType = getMemberAssignmentType(member);
        const shouldApply =
          nonShiftTargetMode === 'single'
            ? mIdx === nonShiftMemberIdx
            : nonShiftTargetMode === 'selected'
              ? selectedMemberIndices.includes(mIdx)
              : currentType === 'non_shift';

        if (!shouldApply) return member;

        const nextDays = Array.from({ length: monthDays }, (_, dIdx) => member.days[dIdx] || 'L');
        for (let dIdx = startDayIdx; dIdx < monthDays; dIdx++) {
          if (nonShiftMode === 'weekly') {
            const dow = new Date(Date.UTC(prev.year, prev.month - 1, dIdx + 1)).getUTCDay();
            nextDays[dIdx] = nonShiftWeeklyPattern[dow] || 'L';
          } else {
            nextDays[dIdx] = nonShiftCycle[(dIdx - startDayIdx) % nonShiftCycle.length];
          }
        }
        return {
          ...member,
          assignmentType: 'non_shift' as const,
          days: nextDays,
        };
      }),
    }));

    setStatusMsg(
      nonShiftMode === 'weekly'
        ? `Jadwal Non Shift (pola mingguan) berhasil diterapkan ke ${matchedCount} anggota Non Shift terpilih.`
        : `Siklus kustom Non Shift (${nonShiftCycle.join('-')}) berhasil diterapkan ke ${matchedCount} anggota terpilih.`
    );
  };

  const handleDownloadSchedule = async (format: 'png' | 'pdf') => {
    setErrorMsg('');
    setDownloadingFormat(format);
    try {
      const normalized = normalizeScheduleDraft(draft, tteSettings);
      const filename =
        format === 'png'
          ? await downloadScheduleImage(normalized)
          : await downloadSchedulePdf(normalized);
      setStatusMsg(`Jadwal piket berhasil diunduh sebagai ${filename}.`);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal mengunduh jadwal piket.');
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const confirmed = await confirmAction({
      title: 'Konfirmasi Simpan Jadwal',
      message: `Apakah Anda yakin jadwal piket ${selectedUnit} bulan ${formatMonthYearIndo(
        draft.year,
        draft.month
      )} sudah benar?`,
      confirmLabel: 'Ya, Simpan Jadwal',
      variant: 'primary',
    });
    if (!confirmed) return;

    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const scoped = getScopedTteSignatory(selectedUnit, tteSettings);
      const effectiveSignerName = (draft.signatoryName || scoped.name || user.namaLengkap || '').trim();
      const effectiveSignerTitle = (draft.signatoryTitle || scoped.title).trim();
      const effectiveSignerNip = (draft.signatoryNip ?? scoped.nip).trim();

      const res = await apiFetch<{ schedule: UnitShiftSchedule }>('/api/schedules', {
        method: 'POST',
        body: JSON.stringify({
          unitTugas: selectedUnit,
          year: draft.year,
          month: draft.month,
          title: draft.title,
          note: draft.note,
          signatoryTitle: effectiveSignerTitle,
          signatoryName: effectiveSignerName,
          signatoryNip: effectiveSignerNip,
          ...(draft.shiftLegend ? { shiftLegend: draft.shiftLegend } : {}),
          tte: {
            enabled: scoped.enabled,
            signerTitle: effectiveSignerTitle,
            signerName: effectiveSignerName,
            signerNip: effectiveSignerNip,
          },
          members: draft.members.map((m) => ({
            ...m,
            assignmentType: getMemberAssignmentType(m),
          })),
          sourceType: 'manual',
        }),
      });
      await loadSchedules();
      setDraft(normalizeScheduleDraft(res.schedule, tteSettings));
      setConfirmDeleteId(null);
      setStatusMsg(
        `Jadwal ${res.schedule.unitTugas} bulan ${formatMonthYearIndo(
          res.schedule.year,
          res.schedule.month
        )} berhasil disimpan dengan TTE Elektronik otomatis (${res.schedule.tte?.signatureCode || 'Terverifikasi'}).`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSavedSchedule = async (scheduleId: string) => {
    setDeletingSchedule(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await apiFetch<{ ok: boolean }>(`/api/schedules/${encodeURIComponent(scheduleId)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      await loadSchedules();
      setDraft(buildEmptySchedule(selectedUnit, targetYear, targetMonth, tteSettings));
      setStatusMsg('Jadwal piket berhasil dihapus secara permanen.');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setDeletingSchedule(false);
    }
  };

  const resolvedLegend = useMemo(
    () => resolveShiftLegend(draft.shiftLegend),
    [draft.shiftLegend]
  );

  const handleUpdateLegendEntry = (
    code: ShiftCode,
    patch: { color?: string; label?: string }
  ) => {
    setDraft((prev) => {
      const current = resolveShiftLegend(prev.shiftLegend);
      const nextLegend = {
        P: { color: current.P.color, label: current.P.label },
        M: { color: current.M.color, label: current.M.label },
        L: { color: current.L.color, label: current.L.label },
        N: { color: current.N.color, label: current.N.label },
      };
      nextLegend[code] = {
        color: patch.color !== undefined ? patch.color : nextLegend[code].color,
        label: patch.label !== undefined ? patch.label : nextLegend[code].label,
      };
      return { ...prev, shiftLegend: nextLegend };
    });
  };

  const handleResetLegend = () => {
    setDraft((prev) => ({
      ...prev,
      shiftLegend: {
        P: { ...DEFAULT_SHIFT_LEGEND.P },
        M: { ...DEFAULT_SHIFT_LEGEND.M },
        L: { ...DEFAULT_SHIFT_LEGEND.L },
        N: { ...DEFAULT_SHIFT_LEGEND.N },
      },
    }));
    setStatusMsg('Warna dan arti kode jadwal dikembalikan ke pengaturan default. Klik Simpan Jadwal Piket untuk menerapkan.');
  };

  const totalDays = daysInMonth(draft.year, draft.month);

  if (missingKelurahan) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs font-semibold text-amber-900">
        Akun Admin Kelurahan ini belum memiliki wilayah kelurahan yang terdaftar. Hubungi Super
        Admin Kecamatan untuk melengkapi data wilayah sebelum mengelola Jadwal Piket.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Control Header & Unit Scope */}
      <div className="bg-white border border-slate-200/80 rounded-3xl shadow-[0_20px_50px_-45px_rgba(4,35,27,0.35)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                Kelola Jadwal Piket Manual &amp; TTE Elektronik
              </h2>
              {!isSuperAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <Lock className="w-3 h-3" />
                  Khusus Wilayah Kel. {user.kelurahan}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {isSuperAdmin
                ? 'Atur siklus piket Shift & Non Shift secara manual untuk Kecamatan dan 4 Kelurahan, terapkan TTE Elektronik otomatis, unduh PNG/PDF, atau lanjutkan ke bulan berikutnya.'
                : `Sebagai Admin Kelurahan ${user.kelurahan}, Anda dapat menyusun jadwal piket Shift & Non Shift secara manual, mengunduh PNG/PDF, dan melanjutkan bulan berikutnya khusus untuk Kelurahan ${user.kelurahan}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openPhotoOcrModal}
              title="Baca tabel jadwal piket langsung dari foto secara lokal (Tesseract.js + deteksi warna, 100% gratis tanpa API Key)"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-indigo-300 bg-indigo-50 px-3.5 py-2.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 cursor-pointer transition-colors"
            >
              <Camera className="w-3.5 h-3.5 text-indigo-700" />
              Scan Foto (Lokal)
            </button>

            <label className="inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-emerald-700" />
              {importingSheet ? 'Membaca File...' : 'Import Excel/CSV'}
              <input
                type="file"
                accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleImportSpreadsheet}
                disabled={importingSheet}
                className="hidden"
              />
            </label>

            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={handleDownloadExcelTemplate}
              title="Unduh template Excel (.xlsx) berwarna sesuai bulan & satuan"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {downloadingTemplate ? (
                <Download className="w-3.5 h-3.5 text-slate-500 animate-pulse" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              )}
              Template Excel
            </button>

            <button
              type="button"
              disabled={generatingNext || unitSchedules.length === 0}
              onClick={handleAutoGenerateNext}
              className="btn-shine inline-flex items-center justify-center gap-2 rounded-full bg-ink-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-ink-800 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <CalendarPlus className="w-4 h-4 text-mint-300" />
              {generatingNext ? 'Membuat Bulan Berikutnya...' : 'Auto Generate Bulan Berikutnya'}
            </button>
          </div>
        </div>

        {/* Auto-generate cycle continuation toggle */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <label className="inline-flex items-start sm:items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideNextCycle}
              onChange={(e) => setOverrideNextCycle(e.target.checked)}
              className="mt-0.5 sm:mt-0 h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>
              Ganti siklus saat Auto Generate bulan berikutnya
              <span className="font-normal text-slate-500">
                {overrideNextCycle
                  ? ` — akan memakai siklus baru dari panel Pengaturan Shift (${customCycle.length > 0 ? customCycle.join('·') : 'kosong'}).`
                  : ' — jika tidak dicentang, otomatis menyesuaikan siklus yang sudah ada sebelumnya.'}
              </span>
            </span>
          </label>
          {overrideNextCycle && (
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {PRESET_CYCLES.slice(0, 3).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCustomCycle([...preset.pattern])}
                  className="px-2 py-0.5 rounded-md border border-emerald-200 bg-white hover:bg-emerald-50 text-[10px] font-bold text-emerald-900 cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Unit & Period Selection */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Satuan / Wilayah Jadwal
            </label>
            {isSuperAdmin ? (
              <select
                value={selectedUnit}
                onChange={(e) => {
                  const nextUnit = e.target.value as UnitAbsensi;
                  const nowWib = getWibYearMonth();
                  setSelectedUnit(nextUnit);
                  setTargetYear(nowWib.year);
                  setTargetMonth(nowWib.month);
                }}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
              >
                {UNIT_ABSENSI_LIST.map((u) => (
                  <option key={u} value={u}>
                    {u === 'Satgas Linmas Kecamatan'
                      ? 'Satgas Linmas Kecamatan'
                      : `Satlinmas Kelurahan ${u}`}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full px-3.5 py-2 border border-slate-200 bg-slate-100 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-between">
                <span>Satlinmas Kelurahan {user.kelurahan}</span>
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Bulan Jadwal</label>
            <select
              value={targetMonth}
              onChange={(e) => setTargetMonth(Number(e.target.value))}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
            >
              {MONTH_NAMES_ID.map((mName, idx) => (
                <option key={mName} value={idx + 1}>
                  {mName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Tahun</label>
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value))}
              className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-white"
            >
              {Array.from(
                new Set([
                  2026,
                  2027,
                  2028,
                  targetYear,
                  draft.year,
                  ...unitSchedules.map((s) => s.year),
                ])
              )
                .sort((a, b) => a - b)
                .map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Saved Schedules Quick Switcher or Not Available Notice */}
        {unitSchedules.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-semibold text-slate-500">Jadwal Tersimpan:</span>
            {unitSchedules.map((s) => {
              const isSelected = s.year === targetYear && s.month === targetMonth;
              const isCurrentMonth =
                s.year === initialPeriod.year && s.month === initialPeriod.month;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectSavedSchedule(s)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : isCurrentMonth
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>
                    {formatMonthYearIndo(s.year, s.month)} ({s.members.length} org)
                  </span>
                  {isCurrentMonth && (
                    <span
                      className={`rounded-full px-1.5 py-0 text-[9px] font-extrabold uppercase ${
                        isSelected
                          ? 'bg-mint-400 text-ink-950'
                          : 'bg-emerald-700 text-white'
                      }`}
                    >
                      Bulan Ini
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl border border-dashed border-amber-300 bg-amber-50/80 text-xs text-amber-950">
            <p className="font-bold">Jadwal piket belum tersedia</p>
            <p className="mt-0.5 text-amber-900">
              Belum ada jadwal piket tersimpan untuk{' '}
              <strong>
                {selectedUnit === 'Satgas Linmas Kecamatan'
                  ? 'Satgas Linmas Kecamatan'
                  : `Satlinmas Kelurahan ${selectedUnit}`}
              </strong>
              . Karena jadwal piket tiap kelurahan dan kecamatan berbeda, silakan atur siklus atau
              isi tabel jadwal di bawah lalu klik <strong>Simpan Jadwal Piket</strong>.
            </p>
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Interactive Schedule Editor Table */}
      <form
        onSubmit={handleSaveSchedule}
        className="bg-white border border-slate-200/80 rounded-3xl shadow-[0_20px_50px_-45px_rgba(4,35,27,0.35)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900">
              Editor Interaktif Matriks Piket — {formatMonthYearIndo(draft.year, draft.month)}
              {!unitSchedules.some((s) => s.year === draft.year && s.month === draft.month) && (
                <span className="ml-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                  Belum Tersimpan
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik sel tanggal (P/M/L/N) atau ubah tipe Shift/Non Shift per anggota, lalu klik Simpan
              atau unduh PNG/PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => handleDownloadSchedule('png')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold text-emerald-900 cursor-pointer disabled:opacity-50"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {downloadingFormat === 'png' ? 'Membuat Gambar...' : 'Unduh Gambar'}
            </button>
            <button
              type="button"
              disabled={downloadingFormat !== null}
              onClick={() => handleDownloadSchedule('pdf')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-mint-300" />
              {downloadingFormat === 'pdf' ? 'Membuat PDF...' : 'Unduh PDF'}
            </button>
            <button
              type="button"
              onClick={handleAddMemberRow}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Anggota
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Menyimpan...' : 'Simpan Jadwal Piket'}
            </button>
            {unitSchedules.some((s) => s.id === draft.id) &&
              (confirmDeleteId === draft.id ? (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-2.5 py-1.5">
                  <button
                    type="button"
                    disabled={deletingSchedule}
                    onClick={() => handleDeleteSavedSchedule(draft.id)}
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60"
                  >
                    {deletingSchedule ? 'Menghapus...' : 'Ya, Hapus'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingSchedule}
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(draft.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Jadwal
                </button>
              ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Judul Resmi Tabel</label>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
          />
        </div>

        {/* Custom Color & Meaning Legend per Schedule / Unit */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-emerald-700" />
                Atur Warna &amp; Arti Warna Kode (P / M / L / N)
              </h4>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Berlaku khusus untuk jadwal{' '}
                <strong>
                  {selectedUnit === 'Satgas Linmas Kecamatan'
                    ? 'Satgas Linmas Kecamatan'
                    : `Satlinmas Kelurahan ${selectedUnit}`}
                </strong>{' '}
                agar tidak sama dengan wilayah lain. Tampil otomatis di tabel, absensi, serta unduhan
                Gambar &amp; PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetLegend}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {CODE_CYCLE.map((code) => {
              const item = resolvedLegend[code];
              const rawLabel = draft.shiftLegend?.[code]?.label ?? item.label;
              return (
                <div
                  key={`legend-${code}`}
                  className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      style={{ backgroundColor: item.color, color: item.textColor }}
                      className="w-9 h-9 rounded-lg border border-black/15 font-mono text-sm font-extrabold flex items-center justify-center shrink-0"
                    >
                      {code}
                    </span>
                    <div className="flex-1 min-w-0">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                        Arti Warna Kode {code}
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={rawLabel}
                        placeholder={DEFAULT_SHIFT_LEGEND[code].label}
                        onChange={(e) => handleUpdateLegendEntry(code, { label: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {SHIFT_COLOR_PRESETS.map((preset) => {
                        const isActive = item.color.toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={`${code}-${preset.hex}`}
                            type="button"
                            title={`${preset.name} (${preset.hex})`}
                            aria-label={`Pilih warna ${preset.name} untuk kode ${code}`}
                            onClick={() => handleUpdateLegendEntry(code, { color: preset.hex })}
                            style={{ backgroundColor: preset.hex }}
                            className={`w-5 h-5 rounded-md border cursor-pointer transition-transform ${
                              isActive
                                ? 'border-slate-950 ring-2 ring-slate-900/30 scale-110'
                                : 'border-black/15 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold text-slate-600 cursor-pointer shrink-0">
                      <input
                        type="color"
                        value={item.color}
                        onChange={(e) => handleUpdateLegendEntry(code, { color: e.target.value })}
                        className="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-transparent"
                      />
                      <span>{item.color.toUpperCase()}</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Manual Shift Cycle Builder (All Shift, Selected 1-by-1, or 1 Member + Custom Order) */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                <Repeat className="w-4 h-4 text-emerald-700" />
                1. Pengaturan Jadwal Anggota SHIFT (Siklus &amp; Urutan Bebas)
              </h4>
              <p className="text-[11px] text-emerald-900/80 mt-0.5">
                Susun urutan hari siklus sendiri (geser kiri/kanan dengan panah), lalu terapkan ke
                semua anggota Shift, anggota yang dicentang, atau atur 1 per 1.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingUnitMembers}
              onClick={handleLoadUnitMembers}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-[11px] font-bold text-emerald-900 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-emerald-700" />
              {loadingUnitMembers ? 'Memuat Anggota...' : 'Muat Anggota Terdaftar'}
            </button>
          </div>

          {/* Step 1: Compose & Reorder Cycle Sequence */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700">
                Susun &amp; Urutkan Siklus Shift ({customCycle.length} Hari):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_CYCLES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    title={preset.desc}
                    onClick={() => setCustomCycle([...preset.pattern])}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['P', 'M', 'L', 'N'] as ShiftCode[]).map((code) => {
                const item = resolvedLegend[code];
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleAppendCycleCode(code)}
                    style={{ backgroundColor: item.color, color: item.textColor }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border border-black/15 cursor-pointer hover:opacity-90"
                  >
                    <Plus className="w-3 h-3" />
                    {item.label} ({code})
                  </button>
                );
              })}
              <button
                type="button"
                disabled={customCycle.length === 0}
                onClick={() => setCustomCycle((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
              >
                Hapus Terakhir
              </button>
              <button
                type="button"
                disabled={customCycle.length === 0}
                onClick={() => setCustomCycle([])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-[11px] font-semibold text-rose-700 cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-3 h-3" />
                Kosongkan
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl bg-white border border-emerald-200/80 min-h-[46px]">
              {customCycle.length === 0 ? (
                <span className="text-[11px] text-slate-400 italic">
                  Belum ada langkah siklus. Klik tombol + Pagi / Malam / Lepas / Non Shift di atas.
                </span>
              ) : (
                customCycle.map((code, idx) => {
                  const item = resolvedLegend[code];
                  return (
                    <div
                      key={`${code}-${idx}`}
                      style={{ backgroundColor: item.color, color: item.textColor }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-[11px] font-mono font-bold border border-black/15"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCycleStep(idx, -1)}
                        title="Geser ke kiri"
                        className="p-0.5 rounded hover:bg-black/10 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <span className="px-1">
                        <span className="opacity-70 text-[10px]">{idx + 1}.</span>
                        {code}
                      </span>
                      <button
                        type="button"
                        disabled={idx === customCycle.length - 1}
                        onClick={() => handleMoveCycleStep(idx, 1)}
                        title="Geser ke kanan"
                        className="p-0.5 rounded hover:bg-black/10 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCycleIndex(idx)}
                        title={`Hapus hari ke-${idx + 1}`}
                        className="ml-0.5 px-1 rounded hover:bg-black/15 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Step 2: Target & Start Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                Target Anggota Shift
              </label>
              <select
                value={cycleTargetMode}
                onChange={(e) =>
                  setCycleTargetMode(
                    e.target.value as
                      | 'rotate_all_shift'
                      | 'same_all_shift'
                      | 'selected_rotate'
                      | 'selected_same'
                      | 'single'
                  )
                }
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
              >
                <option value="rotate_all_shift">Semua Anggota Shift (Rotasi Bergilir)</option>
                <option value="same_all_shift">Semua Anggota Shift (Pola Sama)</option>
                <option value="selected_rotate">
                  Anggota Terpilih Saja — Rotasi ({selectedMemberIndices.length} org)
                </option>
                <option value="selected_same">
                  Anggota Terpilih Saja — Pola Sama ({selectedMemberIndices.length} org)
                </option>
                <option value="single">1 Anggota Tertentu (Atur 1-per-1)</option>
              </select>
            </div>

            {cycleTargetMode === 'single' ? (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Pilih Anggota (1 per 1)
                </label>
                <select
                  value={cycleMemberIdx}
                  onChange={(e) => setCycleMemberIdx(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                >
                  {draft.members.map((m, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {m.nama || `ANGGOTA ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ) : cycleTargetMode === 'rotate_all_shift' || cycleTargetMode === 'selected_rotate' ? (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Geser Siklus per Anggota
                </label>
                <select
                  value={cycleStaggerStep}
                  onChange={(e) => setCycleStaggerStep(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                >
                  <option value={1}>Geser 1 hari tiap anggota</option>
                  <option value={2}>Geser 2 hari tiap anggota (Regu 2 hari)</option>
                  <option value={3}>Geser 3 hari tiap anggota</option>
                  <option value={4}>Geser 4 hari tiap anggota</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Mulai dari Langkah Siklus
                </label>
                <select
                  value={cycleStartStep}
                  onChange={(e) => setCycleStartStep(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                >
                  {(customCycle.length > 0 ? customCycle : ['P' as ShiftCode]).map((c, i) => (
                    <option key={i} value={i + 1}>
                      Hari ke-{i + 1} siklus ({c})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                Mulai dari Tanggal
              </label>
              <select
                value={cycleStartDay}
                onChange={(e) => setCycleStartDay(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold font-mono"
              >
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Tanggal {d}
                  </option>
                ))}
              </select>
            </div>

            {(cycleTargetMode === 'rotate_all_shift' || cycleTargetMode === 'selected_rotate') && (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Mulai dari Langkah Siklus
                </label>
                <select
                  value={cycleStartStep}
                  onChange={(e) => setCycleStartStep(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                >
                  {(customCycle.length > 0 ? customCycle : ['P' as ShiftCode]).map((c, i) => (
                    <option key={i} value={i + 1}>
                      Hari ke-{i + 1} siklus ({c})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={skipNonShiftInShiftCycle}
                onChange={(e) => setSkipNonShiftInShiftCycle(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-700"
              />
              Lindungi anggota bertipe Non Shift / PPPK PW agar tidak tertimpa saat mengatur semua Shift
            </label>

            <button
              type="button"
              onClick={handleApplyManualCycle}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-[11px] font-bold text-white cursor-pointer shrink-0"
            >
              <Repeat className="w-3.5 h-3.5" />
              Terapkan Jadwal Shift
            </button>
          </div>
        </div>

        {/* Dedicated Non-Shift Section (Designate Members + Custom Separate Non-Shift Schedule) */}
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-sky-950 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-700" />
                2. Penentuan &amp; Siklus Khusus Anggota NON SHIFT (Terpisah dari Shift)
              </h4>
              <p className="text-[11px] text-sky-900/80 mt-0.5">
                Tentukan siapa saja anggota Non Shift, lalu buat pola hari mingguan atau urutan siklus
                tersendiri yang berbeda dari jadwal Shift.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-full bg-white border border-sky-200 text-sky-900">
                Non Shift: {draft.members.filter((m) => getMemberAssignmentType(m) === 'non_shift').length} org
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-emerald-900">
                Shift: {draft.members.filter((m) => getMemberAssignmentType(m) === 'shift').length} org
              </span>
            </div>
          </div>

          {/* Member Designation Pills */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-slate-700">
              Pilih Siapa Saja yang Termasuk NON SHIFT (klik nama untuk mengubah tipe Shift / Non Shift):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {draft.members.map((m, idx) => {
                const isNonShift = getMemberAssignmentType(m) === 'non_shift';
                return (
                  <button
                    key={`ns-pick-${idx}`}
                    type="button"
                    onClick={() => handleToggleMemberAssignmentType(idx)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                      isNonShift
                        ? 'bg-sky-600 text-white border-sky-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-80">{idx + 1}.</span>
                    <span className="uppercase">{m.nama || `ANGGOTA ${idx + 1}`}</span>
                    <span className="rounded px-1 py-0.5 text-[10px] bg-black/10">
                      {isNonShift ? 'NON SHIFT' : 'SHIFT'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Non Shift Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="inline-flex rounded-xl border border-sky-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setNonShiftMode('weekly')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  nonShiftMode === 'weekly'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pola Mingguan (Senin–Minggu)
              </button>
              <button
                type="button"
                onClick={() => setNonShiftMode('cycle')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  nonShiftMode === 'cycle'
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Siklus Kustom Non Shift
              </button>
            </div>

            {nonShiftMode === 'weekly' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setNonShiftWeeklyPattern({ 1: 'N', 2: 'N', 3: 'N', 4: 'N', 5: 'N', 6: 'L', 0: 'L' })
                  }
                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-[10px] font-bold text-sky-900 cursor-pointer"
                >
                  Sen–Jum N · Sab–Min L
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNonShiftWeeklyPattern({ 1: 'N', 2: 'N', 3: 'N', 4: 'N', 5: 'N', 6: 'N', 0: 'L' })
                  }
                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-[10px] font-bold text-sky-900 cursor-pointer"
                >
                  Sen–Sab N · Min L
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNonShiftWeeklyPattern({ 1: 'N', 2: 'N', 3: 'N', 4: 'N', 5: 'N', 6: 'N', 0: 'N' })
                  }
                  className="px-2.5 py-1 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-[10px] font-bold text-sky-900 cursor-pointer"
                >
                  Setiap Hari N
                </button>
              </div>
            )}
          </div>

          {nonShiftMode === 'weekly' ? (
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {WEEKDAY_LABELS_ID.map((wd) => {
                const code = nonShiftWeeklyPattern[wd.dayOfWeek] || 'L';
                const item = resolvedLegend[code];
                return (
                  <button
                    key={wd.dayOfWeek}
                    type="button"
                    onClick={() =>
                      setNonShiftWeeklyPattern((prev) => ({
                        ...prev,
                        [wd.dayOfWeek]:
                          prev[wd.dayOfWeek] === 'N'
                            ? 'L'
                            : prev[wd.dayOfWeek] === 'L'
                              ? 'P'
                              : 'N',
                      }))
                    }
                    title={`Klik untuk ubah hari ${wd.label} (${item.label})`}
                    style={{ backgroundColor: item.color, color: item.textColor }}
                    className="p-2 rounded-xl border border-black/15 text-center cursor-pointer transition-opacity hover:opacity-90"
                  >
                    <span className="block text-[10px] font-bold uppercase">{wd.short}</span>
                    <span className="block font-mono text-xs font-extrabold mt-0.5">{code}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['N', 'L', 'P', 'M'] as ShiftCode[]).map((code) => {
                  const item = resolvedLegend[code];
                  return (
                    <button
                      key={`ns-add-${code}`}
                      type="button"
                      onClick={() => handleAppendNonShiftCycleCode(code)}
                      style={{ backgroundColor: item.color, color: item.textColor }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border border-black/15 cursor-pointer hover:opacity-90"
                    >
                      <Plus className="w-3 h-3" />
                      {item.label} ({code})
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={nonShiftCycle.length === 0}
                  onClick={() => setNonShiftCycle([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-[11px] font-semibold text-rose-700 cursor-pointer disabled:opacity-40"
                >
                  Kosongkan
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl bg-white border border-sky-200 min-h-[44px]">
                {nonShiftCycle.map((code, idx) => {
                  const item = resolvedLegend[code];
                  return (
                    <div
                      key={`ns-step-${code}-${idx}`}
                      style={{ backgroundColor: item.color, color: item.textColor }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-[11px] font-mono font-bold border border-black/15"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveNonShiftCycleStep(idx, -1)}
                        className="p-0.5 rounded hover:bg-black/10 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <span className="px-1">
                        {idx + 1}.{code}
                      </span>
                      <button
                        type="button"
                        disabled={idx === nonShiftCycle.length - 1}
                        onClick={() => handleMoveNonShiftCycleStep(idx, 1)}
                        className="p-0.5 rounded hover:bg-black/10 disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveNonShiftCycleIndex(idx)}
                        className="ml-0.5 px-1 rounded hover:bg-black/15 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs items-end">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">
                Target Penerapan Non Shift
              </label>
              <select
                value={nonShiftTargetMode}
                onChange={(e) =>
                  setNonShiftTargetMode(
                    e.target.value as 'all_non_shift' | 'selected' | 'single'
                  )
                }
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
              >
                <option value="all_non_shift">Semua Anggota Bertipe Non Shift</option>
                <option value="selected">
                  Anggota Terpilih Saja ({selectedMemberIndices.length} org)
                </option>
                <option value="single">1 Anggota Tertentu</option>
              </select>
            </div>

            {nonShiftTargetMode === 'single' ? (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Pilih Anggota Non Shift
                </label>
                <select
                  value={nonShiftMemberIdx}
                  onChange={(e) => setNonShiftMemberIdx(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold"
                >
                  {draft.members.map((m, idx) => (
                    <option key={idx} value={idx}>
                      {idx + 1}. {m.nama || `ANGGOTA ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Mulai dari Tanggal
                </label>
                <select
                  value={nonShiftStartDay}
                  onChange={(e) => setNonShiftStartDay(Number(e.target.value))}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-xl bg-white text-xs font-semibold font-mono"
                >
                  {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      Tanggal {d}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleApplyNonShiftSchedule}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-[11px] font-bold text-white cursor-pointer"
            >
              Terapkan Jadwal Non Shift
            </button>
          </div>
        </div>

        {/* Checklist Selection Quick Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <span className="font-bold text-slate-700">
            Pilihan Anggota ({selectedMemberIndices.length}/{draft.members.length} dicentang):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedMemberIndices(draft.members.map((_, i) => i))}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedMemberIndices(
                  draft.members
                    .map((m, i) => (getMemberAssignmentType(m) === 'shift' ? i : -1))
                    .filter((i) => i >= 0)
                )
              }
              className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 font-semibold text-emerald-900 cursor-pointer"
            >
              Pilih Semua Shift
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedMemberIndices(
                  draft.members
                    .map((m, i) => (getMemberAssignmentType(m) === 'non_shift' ? i : -1))
                    .filter((i) => i >= 0)
                )
              }
              className="px-2.5 py-1 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 font-semibold text-sky-900 cursor-pointer"
            >
              Pilih Semua Non Shift
            </button>
            <button
              type="button"
              onClick={() => setSelectedMemberIndices([])}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-500 cursor-pointer"
            >
              Batal Pilih
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-300 rounded-xl">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-900 border-b border-slate-300">
                <th className="px-2 py-2 border-r border-slate-300 text-center whitespace-nowrap">
                  Pilih
                </th>
                <th className="px-2 py-2 border-r border-slate-300 text-center w-9">NO</th>
                <th className="px-3 py-2 border-r border-slate-300 text-left min-w-[175px] sticky left-0 bg-slate-100 z-10">
                  NAMA ANGGOTA
                </th>
                <th className="px-2 py-2 border-r border-slate-300 text-center whitespace-nowrap">
                  TIPE
                </th>
                <th className="px-2 py-2 border-r border-slate-300 text-center whitespace-nowrap">
                  PPPK PW
                </th>
                {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => {
                  const isWknd = isWeekendDay(draft.year, draft.month, d);
                  return (
                    <th
                      key={d}
                      className={`px-1 py-2 border-r last:border-r-0 border-slate-300 text-center min-w-[28px] font-mono ${
                        isWknd ? 'bg-amber-50 text-amber-900' : ''
                      }`}
                    >
                      {d}
                    </th>
                  );
                })}
                <th className="px-2 py-2 border-l border-slate-300 text-center whitespace-nowrap">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {draft.members.map((member, mIdx) => {
                const mType = getMemberAssignmentType(member);
                const isChecked = selectedMemberIndices.includes(mIdx);
                return (
                  <tr key={mIdx} className="border-b last:border-b-0 border-slate-300">
                    <td className="px-2 py-1.5 border-r border-slate-300 text-center bg-white">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSelectMember(mIdx)}
                        aria-label={`Pilih ${member.nama}`}
                        className="w-3.5 h-3.5 accent-emerald-700 cursor-pointer"
                      />
                    </td>
                    <td
                      className={`px-2 py-1.5 border-r border-slate-300 text-center font-mono font-bold ${
                        member.pppkPw ? 'bg-slate-300 text-slate-950' : 'bg-white'
                      }`}
                    >
                      {mIdx + 1}
                    </td>
                    <td
                      className={`px-2 py-1.5 border-r border-slate-300 sticky left-0 z-10 ${
                        member.pppkPw ? 'bg-slate-300' : 'bg-white'
                      }`}
                    >
                      <input
                        type="text"
                        value={member.nama}
                        onChange={(e) => handleUpdateMemberName(mIdx, e.target.value)}
                        className="w-full min-w-[155px] bg-transparent font-bold text-slate-950 focus:outline-none focus:bg-white/80 rounded px-1 py-0.5 uppercase"
                      />
                    </td>
                    <td className="px-2 py-1.5 border-r border-slate-300 text-center bg-white">
                      <button
                        type="button"
                        onClick={() => handleSetMemberAssignmentType(mIdx, mType === 'non_shift' ? 'shift' : 'non_shift')}
                        className={`px-2 py-1 rounded-full text-[10px] font-extrabold border cursor-pointer whitespace-nowrap ${
                          mType === 'non_shift'
                            ? 'bg-sky-100 text-sky-900 border-sky-300'
                            : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        }`}
                      >
                        {mType === 'non_shift' ? 'Non Shift' : 'Shift'}
                      </button>
                    </td>
                    <td className="px-2 py-1.5 border-r border-slate-300 text-center bg-white">
                      <input
                        type="checkbox"
                        checked={Boolean(member.pppkPw)}
                        onChange={() => handleTogglePppk(mIdx)}
                        aria-label={`Tandai ${member.nama} sebagai PPPK PW`}
                        className="w-3.5 h-3.5 accent-slate-800 cursor-pointer"
                      />
                    </td>
                    {Array.from({ length: totalDays }, (_, dIdx) => {
                      const code = member.days[dIdx] || 'L';
                      const item = resolvedLegend[code];
                      return (
                        <td
                          key={dIdx}
                          className="border-r last:border-r-0 border-slate-300 p-0 text-center"
                        >
                          <button
                            type="button"
                            onClick={() => handleCycleCell(mIdx, dIdx)}
                            title={`Tgl ${dIdx + 1}: ${item.label} (klik untuk ubah)`}
                            style={{ backgroundColor: item.color, color: item.textColor }}
                            className="w-full h-8 font-mono font-bold text-[10px] cursor-pointer hover:opacity-85"
                          >
                            {item.short}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-2 py-1.5 border-l border-slate-300 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (mType === 'non_shift') {
                              setNonShiftTargetMode('single');
                              setNonShiftMemberIdx(mIdx);
                            } else {
                              setCycleTargetMode('single');
                              setCycleMemberIdx(mIdx);
                            }
                          }}
                          title="Atur jadwal anggota ini 1-per-1"
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-emerald-100 text-[10px] font-bold text-slate-700 hover:text-emerald-900 cursor-pointer"
                        >
                          Atur
                        </button>
                        <button
                          type="button"
                          disabled={draft.members.length <= 1}
                          onClick={() => handleRemoveMemberRow(mIdx)}
                          aria-label={`Hapus baris ${member.nama}`}
                          className="p-1 text-red-600 hover:bg-red-50 rounded disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Catatan Kaki Jadwal
            </label>
            <input
              type="text"
              value={draft.note || ''}
              onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Jabatan TTD</label>
              <input
                type="text"
                value={draft.signatoryTitle || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, signatoryTitle: e.target.value }))}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nama Pejabat</label>
              <input
                type="text"
                value={draft.signatoryName || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, signatoryName: e.target.value }))}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">NIP</label>
              <input
                type="text"
                value={draft.signatoryNip || ''}
                onChange={(e) => setDraft((prev) => ({ ...prev, signatoryNip: e.target.value }))}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-xl text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* Automatic TTE Elektronik (Tanda Tangan Elektronik) */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                <BadgeCheck className="w-4 h-4 text-emerald-700" />
                TTE Elektronik Otomatis (Tanda Tangan Elektronik)
              </span>
              <p className="text-[11px] text-emerald-900/80 mt-0.5">
                Setiap jadwal piket yang dibuat atau disimpan otomatis dibubuhi stempel TTE
                Elektronik &amp; QR verifikasi resmi (termasuk di hasil unduhan Gambar &amp; PDF).
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  signatoryName: user.namaLengkap,
                  signatoryTitle:
                    prev.signatoryTitle ||
                    (selectedUnit === 'Satgas Linmas Kecamatan'
                      ? 'Kasi. Ketentraman dan Ketertiban'
                      : `Lurah ${selectedUnit}`),
                  tte: buildAutomaticTte(
                    selectedUnit,
                    prev.signatoryTitle,
                    user.namaLengkap,
                    prev.signatoryNip,
                    prev.tte
                  ),
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-[11px] font-bold text-emerald-900 cursor-pointer shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Gunakan Nama Akun Saya
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-xl bg-white border border-emerald-200">
            {tteQrPreviewUrl && (
              <img
                src={tteQrPreviewUrl}
                alt="Pratinjau QR TTE Elektronik"
                className="w-14 h-14 rounded-lg border border-emerald-200 bg-white p-0.5 shrink-0"
              />
            )}
            <div className="space-y-0.5 text-xs">
              <p className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5 text-[10px] font-extrabold border border-emerald-200">
                <BadgeCheck className="w-3 h-3" />
                TTE ELEKTRONIK OTOMATIS AKTIF
              </p>
              <p className="font-bold text-slate-900">
                {draft.signatoryTitle || 'Pejabat Penandatangan'} —{' '}
                {draft.signatoryName || user.namaLengkap}
              </p>
              {draft.signatoryNip && (
                <p className="font-mono text-[10px] text-slate-600">{draft.signatoryNip}</p>
              )}
              <p className="font-mono text-[10px] text-emerald-800">
                Kode TTE:{' '}
                {draft.tte?.signatureCode
                  ? draft.tte.signatureCode
                  : 'Diterbitkan otomatis saat menyimpan jadwal'}
              </p>
            </div>
          </div>
        </div>
      </form>

      {photoModalOpen && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Scan Foto Jadwal Lokal"
        >
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] font-bold tracking-wider text-indigo-700 uppercase">
                  100% Gratis · Tanpa API Key
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Scan Foto Jadwal (Tesseract.js + Warna)
                </h3>
              </div>
              <button
                type="button"
                disabled={scanningPhoto}
                onClick={closePhotoOcrModal}
                aria-label="Tutup modal scan foto"
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="photo-ocr-month"
                  className="mb-1 block text-xs font-bold text-slate-800"
                >
                  Jadwal Bulan Apa?
                </label>
                <select
                  id="photo-ocr-month"
                  value={photoMonth}
                  disabled={scanningPhoto}
                  onChange={(e) => setPhotoMonth(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:outline-none"
                >
                  {MONTH_NAMES_ID.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="photo-ocr-year"
                  className="mb-1 block text-xs font-bold text-slate-800"
                >
                  Tahun
                </label>
                <select
                  id="photo-ocr-year"
                  value={photoYear}
                  disabled={scanningPhoto}
                  onChange={(e) => setPhotoYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-600 focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035].map(
                    (y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-slate-800">
                  Sesuaikan Warna Shift di Foto ({daysInMonth(photoYear, photoMonth)} hari ·{' '}
                  {formatMonthYearIndo(photoYear, photoMonth)})
                </p>
                <button
                  type="button"
                  disabled={scanningPhoto}
                  onClick={handleResetPhotoColors}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset Default
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(['P', 'M', 'L', 'N'] as const).map((code) => {
                  const isPicking = photoEyedropTarget === code;
                  const shortName =
                    code === 'P'
                      ? 'Pagi'
                      : code === 'M'
                        ? 'Malam'
                        : code === 'L'
                          ? 'Libur'
                          : 'Non Shift';
                  return (
                    <div
                      key={code}
                      className={`space-y-1.5 rounded-xl border bg-white p-2 ${
                        isPicking ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <label className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-md border border-slate-300">
                            <input
                              type="color"
                              value={photoColors[code]}
                              disabled={scanningPhoto}
                              onChange={(e) =>
                                setPhotoColors((prev) => ({ ...prev, [code]: e.target.value }))
                              }
                              className="absolute -inset-1 h-8 w-8 cursor-pointer border-0 p-0"
                              aria-label={`Pilih warna untuk ${code} (${shortName})`}
                            />
                          </label>
                          <div className="leading-tight">
                            <span className="text-[11px] font-extrabold text-slate-900">
                              {code} · {shortName}
                            </span>
                            <span className="block font-mono text-[9.5px] text-slate-500 uppercase">
                              {photoColors[code]}
                            </span>
                          </div>
                        </div>
                        {photoPreviewUrl && (
                          <button
                            type="button"
                            disabled={scanningPhoto}
                            onClick={() =>
                              setPhotoEyedropTarget((prev) => (prev === code ? null : code))
                            }
                            title={`Klik untuk mengambil warna ${code} langsung dari foto`}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                              isPicking
                                ? 'border-indigo-600 bg-indigo-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-indigo-50 hover:text-indigo-800'
                            }`}
                          >
                            <Pipette className="h-3 w-3" />
                            <span>{isPicking ? 'Klik Foto' : 'Ambil'}</span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {SHIFT_COLOR_PRESETS.slice(0, 8).map((preset) => (
                          <button
                            key={preset.hex}
                            type="button"
                            disabled={scanningPhoto}
                            onClick={() =>
                              setPhotoColors((prev) => ({ ...prev, [code]: preset.hex }))
                            }
                            title={preset.name}
                            aria-label={`Preset ${preset.name} untuk ${code}`}
                            className={`h-4 w-4 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                              photoColors[code].toLowerCase() === preset.hex.toLowerCase()
                                ? 'border-slate-900 ring-1 ring-slate-900'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: preset.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              {photoEyedropTarget && (
                <p className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-indigo-800">
                  Mode Ambil Warna aktif untuk <strong>{photoEyedropTarget}</strong>: klik langsung
                  sel berwarna pada pratinjau foto di bawah.
                </p>
              )}
            </div>

            <div className="space-y-2">
              {photoPreviewUrl ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-3">
                  <img
                    src={photoPreviewUrl}
                    alt="Pratinjau foto jadwal"
                    onClick={handleSamplePhotoColor}
                    className={`max-h-52 w-full rounded-lg object-contain ${
                      photoEyedropTarget ? 'cursor-crosshair ring-2 ring-indigo-400' : ''
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
                    {photoFile && (
                      <span className="max-w-[220px] truncate text-slate-600">
                        {photoFile.name}
                      </span>
                    )}
                    <label className="cursor-pointer font-bold text-indigo-700 hover:underline">
                      Ganti Foto
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        disabled={scanningPhoto}
                        onChange={handlePickPhotoFile}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40">
                  <Camera className="h-5 w-5 text-indigo-600" />
                  <span>Pilih Foto Tabel Jadwal (PNG / JPG / WebP)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={scanningPhoto}
                    onChange={handlePickPhotoFile}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {photoProgress && (
              <div className="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900">
                  <span>{photoProgress.stage}</span>
                  <span className="font-mono">{photoProgress.percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-200/70">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${photoProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {photoError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{photoError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={scanningPhoto}
                onClick={closePhotoOcrModal}
                className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={scanningPhoto || !photoFile}
                onClick={() => void handleRunLocalPhotoOcr()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{scanningPhoto ? 'Membaca Foto...' : 'Baca Foto Sekarang'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
