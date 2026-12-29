import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeftRight,
  Award,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  History,
  MapPin,
  Package,
  Plus,
  Power,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import QrScannerModal from './QrScannerModal';
import { useConfirm } from './ConfirmProvider';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import {
  KELURAHAN_LIST,
  type AttendanceCorrectionRequest,
  type InventoryCondition,
  type InventoryItem,
  type MemberKpiRow,
  type PatrolCheckpoint,
  type PatrolLog,
  type ShiftSwapRequest,
  type UnitAbsensi,
} from '../types';

type PanelTab = 'koreksi' | 'tukar' | 'kpi' | 'patroli' | 'inventaris';

interface Props {
  role: 'anggota' | 'admin_kelurahan' | 'super_admin';
  userId: string;
  userKelurahan?: string;
  initialTab?: PanelTab;
}

const UNIT_OPTIONS: UnitAbsensi[] = ['Satgas Linmas Kecamatan', ...KELURAHAN_LIST];

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function OperationalToolsPanel({
  role,
  userId,
  userKelurahan,
  initialTab = 'koreksi',
}: Props) {
  const confirm = useConfirm();
  const { subscribeWsEvent } = useAuth();
  const isAdmin = role === 'super_admin' || role === 'admin_kelurahan';
  const isSuperAdmin = role === 'super_admin';
  const isAnggota = role === 'anggota';

  const [tab, setTab] = useState<PanelTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Data
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequest[]>([]);
  const [swaps, setSwaps] = useState<ShiftSwapRequest[]>([]);
  const [peers, setPeers] = useState<Array<{ id: string; namaLengkap: string; unitTugas: string }>>([]);
  const [kpiRows, setKpiRows] = useState<MemberKpiRow[]>([]);
  const [checkpoints, setCheckpoints] = useState<PatrolCheckpoint[]>([]);
  const [patrolLogs, setPatrolLogs] = useState<PatrolLog[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);

  // Forms: Koreksi
  const [corDate, setCorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corShift, setCorShift] = useState<'Pagi' | 'Malam' | 'Non Shift'>('Pagi');
  const [corIn, setCorIn] = useState('');
  const [corOut, setCorOut] = useState('');
  const [corReason, setCorReason] = useState('');

  // Forms: Tukar shift
  const [swapPeerId, setSwapPeerId] = useState('');
  const [swapDate, setSwapDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [swapReason, setSwapReason] = useState('');

  // Forms: Patroli
  const [cpName, setCpName] = useState('');
  const [cpLoc, setCpLoc] = useState('');
  const [cpDesc, setCpDesc] = useState('');
  const [cpUnit, setCpUnit] = useState<UnitAbsensi>(
    (userKelurahan as UnitAbsensi) || 'Satgas Linmas Kecamatan'
  );
  const [checkinCode, setCheckinCode] = useState('');
  const [checkinNote, setCheckinNote] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [cpSearch, setCpSearch] = useState('');
  const [cpStatusFilter, setCpStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [editingCp, setEditingCp] = useState<PatrolCheckpoint | null>(null);
  const [editCpName, setEditCpName] = useState('');
  const [editCpLoc, setEditCpLoc] = useState('');
  const [editCpDesc, setEditCpDesc] = useState('');
  const [editCpUnit, setEditCpUnit] = useState<UnitAbsensi>('Satgas Linmas Kecamatan');
  const [editCpActive, setEditCpActive] = useState(true);
  const [savingCpEdit, setSavingCpEdit] = useState(false);
  const [qrPreviewCp, setQrPreviewCp] = useState<PatrolCheckpoint | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [qrThumbs, setQrThumbs] = useState<Record<string, string>>({});

  // Forms: Inventaris
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('Komunikasi (HT)');
  const [invQty, setInvQty] = useState(1);
  const [invUnit, setInvUnit] = useState('Unit');
  const [invCond, setInvCond] = useState<InventoryCondition>('Baik');
  const [invScope, setInvScope] = useState<UnitAbsensi>(
    (userKelurahan as UnitAbsensi) || 'Satgas Linmas Kecamatan'
  );
  const [invHolder, setInvHolder] = useState('');
  const [invNotes, setInvNotes] = useState('');
  const [invSearch, setInvSearch] = useState('');
  const [invCondFilter, setInvCondFilter] = useState<'all' | InventoryCondition>('all');
  const [invUnitFilter, setInvUnitFilter] = useState<'all' | UnitAbsensi>('all');
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [editInvName, setEditInvName] = useState('');
  const [editInvCat, setEditInvCat] = useState('');
  const [editInvQty, setEditInvQty] = useState(1);
  const [editInvUnit, setEditInvUnit] = useState('Unit');
  const [editInvCond, setEditInvCond] = useState<InventoryCondition>('Baik');
  const [editInvScope, setEditInvScope] = useState<UnitAbsensi>('Satgas Linmas Kecamatan');
  const [editInvHolder, setEditInvHolder] = useState('');
  const [editInvNotes, setEditInvNotes] = useState('');
  const [savingInvEdit, setSavingInvEdit] = useState(false);

  // Filters: Koreksi, tukar, KPI
  const [corStatusFilter, setCorStatusFilter] = useState('all');
  const [swapStatusFilter, setSwapStatusFilter] = useState('all');
  const [kpiUnitFilter, setKpiUnitFilter] = useState<'all' | UnitAbsensi>('all');
  const [kpiSearch, setKpiSearch] = useState('');

  // Patroli GPS & Foto Bukti
  const [checkinLat, setCheckinLat] = useState<number | undefined>(undefined);
  const [checkinLng, setCheckinLng] = useState<number | undefined>(undefined);
  const [checkinGpsMsg, setCheckinGpsMsg] = useState('');
  const [checkinPhoto, setCheckinPhoto] = useState<string | undefined>(undefined);

  // Inventaris Peminjaman / Serah Terima
  const [loanItem, setLoanItem] = useState<InventoryItem | null>(null);
  const [loanBorrower, setLoanBorrower] = useState('');
  const [loanQty, setLoanQty] = useState(1);
  const [loanNotes, setLoanNotes] = useState('');
  const [savingLoan, setSavingLoan] = useState(false);

  const flash = (okMsg: string) => {
    setErr('');
    setMsg(okMsg);
    setTimeout(() => setMsg(''), 4000);
  };

  const loadActiveTab = useCallback(async (target: PanelTab) => {
    setLoading(true);
    setErr('');
    try {
      if (target === 'koreksi') {
        const res = await apiFetch<{ items: AttendanceCorrectionRequest[] }>('/api/attendance-corrections');
        setCorrections(res.items || []);
      } else if (target === 'tukar') {
        const res = await apiFetch<{ items: ShiftSwapRequest[] }>('/api/shift-swaps');
        setSwaps(res.items || []);
        if (isAnggota) {
          const p = await apiFetch<{ peers: Array<{ id: string; namaLengkap: string; unitTugas: string }> }>(
            '/api/shift-swaps/peers'
          );
          setPeers(p.peers || []);
        }
      } else if (target === 'kpi') {
        const res = await apiFetch<{ rows: MemberKpiRow[] }>('/api/stats/kpi');
        setKpiRows(res.rows || []);
      } else if (target === 'patroli') {
        const [cpRes, logRes] = await Promise.all([
          apiFetch<{ items: PatrolCheckpoint[] }>('/api/patrol-checkpoints'),
          apiFetch<{ items: PatrolLog[] }>('/api/patrol-logs'),
        ]);
        setCheckpoints(cpRes.items || []);
        setPatrolLogs(logRes.items || []);
      } else if (target === 'inventaris') {
        const res = await apiFetch<{ items: InventoryItem[] }>('/api/inventory');
        setInventory(res.items || []);
      }
    } catch (e) {
      setErr((e as Error).message || 'Gagal memuat data.');
    } finally {
      setLoading(false);
    }
  }, [isAnggota]);

  useEffect(() => {
    void loadActiveTab(tab);
  }, [tab, loadActiveTab]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'patrol:checked_in') {
        const incoming = evt.payload as PatrolLog | undefined;
        if (incoming?.id) {
          setPatrolLogs((prev) => (prev.some((l) => l.id === incoming.id) ? prev : [incoming, ...prev]));
        } else if (tab === 'patroli') {
          void loadActiveTab('patroli');
        }
      }
    });
  }, [subscribeWsEvent, tab, loadActiveTab]);

  // Handlers
  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/attendance-corrections', {
        method: 'POST',
        body: JSON.stringify({
          tanggal: corDate,
          shift: corShift,
          jamMasukBaru: corIn || undefined,
          jamKeluarBaru: corOut || undefined,
          alasan: corReason,
        }),
      });
      setCorIn('');
      setCorOut('');
      setCorReason('');
      flash('Pengajuan koreksi absensi berhasil dikirim.');
      await loadActiveTab('koreksi');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const reviewCorrection = async (id: string, status: 'Disetujui' | 'Ditolak') => {
    setErr('');
    try {
      await apiFetch(`/api/attendance-corrections/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      flash(`Pengajuan koreksi ${status.toLowerCase()}.`);
      await loadActiveTab('koreksi');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const submitSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/shift-swaps', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: swapPeerId,
          tanggal: swapDate,
          alasan: swapReason,
        }),
      });
      setSwapReason('');
      flash('Permintaan tukar shift dikirim ke rekan Anda.');
      await loadActiveTab('tukar');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const respondSwapPeer = async (id: string, accept: boolean) => {
    setErr('');
    try {
      await apiFetch(`/api/shift-swaps/${id}/peer`, {
        method: 'PATCH',
        body: JSON.stringify({ accept }),
      });
      flash(accept ? 'Tukar shift disetujui, menunggu persetujuan Admin.' : 'Tukar shift ditolak.');
      await loadActiveTab('tukar');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const reviewSwapAdmin = async (id: string, status: 'Disetujui' | 'Ditolak') => {
    setErr('');
    try {
      await apiFetch(`/api/shift-swaps/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      flash(`Tukar shift ${status.toLowerCase()}.`);
      await loadActiveTab('tukar');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  // Generate small QR thumbnails strictly for Super Admin
  useEffect(() => {
    let cancelled = false;
    if (!isSuperAdmin || tab !== 'patroli' || checkpoints.length === 0) {
      setQrThumbs({});
      return;
    }
    void (async () => {
      const next: Record<string, string> = {};
      for (const cp of checkpoints) {
        if (!cp.code) continue;
        try {
          next[cp.id] = await QRCode.toDataURL(cp.code, {
            width: 160,
            margin: 1,
            color: { dark: '#051611', light: '#ffffff' },
          });
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrThumbs(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, tab, checkpoints]);

  const openQrPreview = async (cp: PatrolCheckpoint) => {
    if (!isSuperAdmin || !cp.code) return;
    setQrPreviewCp(cp);
    try {
      const url = await QRCode.toDataURL(cp.code, {
        width: 420,
        margin: 2,
        color: { dark: '#051611', light: '#ffffff' },
      });
      setQrPreviewUrl(url);
    } catch {
      setQrPreviewUrl(qrThumbs[cp.id] || '');
    }
  };

  const downloadQrPng = (cp: PatrolCheckpoint, dataUrl: string) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-patroli-${cp.code.toLowerCase()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const printQrCard = (cp: PatrolCheckpoint, dataUrl: string) => {
    if (!dataUrl) return;
    const esc = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>QR ${esc(cp.code)}</title>
      <style>
        body{font-family:system-ui,-apple-system,sans-serif;margin:0;padding:24px;display:flex;justify-content:center;background:#f8fafc;}
        .card{width:340px;background:#fff;border:2px solid #051611;border-radius:16px;padding:24px;text-align:center;}
        .hdr{font-size:11px;font-weight:800;letter-spacing:.12em;color:#059669;text-transform:uppercase;}
        .ttl{font-size:18px;font-weight:800;color:#051611;margin:8px 0 4px;}
        .loc{font-size:12px;color:#475569;margin:0 0 16px;}
        img{width:240px;height:240px;border:1px solid #e2e8f0;border-radius:12px;padding:8px;background:#fff;}
        .code{display:inline-block;margin-top:14px;background:#051611;color:#fde68a;font-family:monospace;font-size:18px;font-weight:800;padding:8px 18px;border-radius:10px;letter-spacing:.08em;}
        .unit{margin-top:10px;font-size:11px;color:#64748b;font-weight:600;}
        @media print{body{background:#fff;padding:0;}}
      </style></head><body>
      <div class="card">
        <div class="hdr">LAPOR SiMandja · Pos Patroli Linmas</div>
        <div class="ttl">${esc(cp.name)}</div>
        <div class="loc">${esc(cp.lokasi)}</div>
        <img src="${dataUrl}" alt="QR ${esc(cp.code)}"
width={640} height={400} />
        <div class="code">${esc(cp.code)}</div>
        <div class="unit">${esc(cp.unitScope)}</div>
      </div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`);
    win.document.close();
  };

  const addCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/patrol-checkpoints', {
        method: 'POST',
        body: JSON.stringify({
          name: cpName,
          lokasi: cpLoc,
          description: cpDesc || undefined,
          unitScope: cpUnit,
        }),
      });
      setCpName('');
      setCpLoc('');
      setCpDesc('');
      flash('Titik patroli QR berhasil ditambahkan.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const openEditCheckpoint = (cp: PatrolCheckpoint) => {
    setEditingCp(cp);
    setEditCpName(cp.name);
    setEditCpLoc(cp.lokasi);
    setEditCpDesc(cp.description || '');
    setEditCpUnit(cp.unitScope);
    setEditCpActive(cp.active !== false);
  };

  const saveEditCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCp) return;
    setSavingCpEdit(true);
    setErr('');
    try {
      await apiFetch(`/api/patrol-checkpoints/${editingCp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editCpName,
          lokasi: editCpLoc,
          description: editCpDesc,
          active: editCpActive,
          ...(isSuperAdmin ? { unitScope: editCpUnit } : {}),
        }),
      });
      setEditingCp(null);
      flash('Titik patroli QR berhasil diperbarui.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSavingCpEdit(false);
    }
  };

  const toggleCheckpointActive = async (cp: PatrolCheckpoint) => {
    setErr('');
    try {
      await apiFetch(`/api/patrol-checkpoints/${cp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !cp.active }),
      });
      flash(`Titik patroli ${!cp.active ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const deleteCheckpoint = async (id: string, name?: string) => {
    const ok = await confirm({
      title: 'Hapus Titik Patroli?',
      message: `Apakah Anda yakin ingin menghapus titik patroli "${name || id}"?`,
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setErr('');
    try {
      await apiFetch(`/api/patrol-checkpoints/${id}`, { method: 'DELETE' });
      flash('Titik patroli dihapus.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const deletePatrolLog = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Log Patroli?',
      message: 'Apakah Anda yakin ingin menghapus riwayat check-in patroli ini?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setErr('');
    try {
      await apiFetch(`/api/patrol-logs/${id}`, { method: 'DELETE' });
      flash('Log patroli dihapus.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const deleteCorrection = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Pengajuan Koreksi?',
      message: 'Apakah Anda yakin ingin membatalkan / menghapus pengajuan koreksi absensi ini?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setErr('');
    try {
      await apiFetch(`/api/attendance-corrections/${id}`, { method: 'DELETE' });
      flash('Pengajuan koreksi absensi dihapus.');
      await loadActiveTab('koreksi');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const exportCorrectionsCsv = () => {
    downloadCsv(
      `koreksi-absensi-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tanggal', 'Nama Anggota', 'Unit', 'Shift', 'Jam Masuk Baru', 'Jam Pulang Baru', 'Alasan', 'Status'],
      filteredCorrections.map((c) => [
        c.tanggal,
        c.namaAnggota,
        c.unitTugas,
        c.shift,
        c.jamMasukBaru || '',
        c.jamKeluarBaru || '',
        c.alasan,
        c.status,
      ])
    );
    flash('CSV koreksi absensi berhasil diunduh.');
  };

  const deleteSwap = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Tukar Shift?',
      message: 'Apakah Anda yakin ingin membatalkan / menghapus permintaan tukar shift ini?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setErr('');
    try {
      await apiFetch(`/api/shift-swaps/${id}`, { method: 'DELETE' });
      flash('Permintaan tukar shift dihapus.');
      await loadActiveTab('tukar');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const capturePatrolGps = () => {
    if (!navigator.geolocation) {
      setCheckinGpsMsg('Browser tidak mendukung GPS.');
      return;
    }
    setCheckinGpsMsg('Mengambil lokasi GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCheckinLat(pos.coords.latitude);
        setCheckinLng(pos.coords.longitude);
        setCheckinGpsMsg(
          `GPS siap: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
        );
      },
      () => {
        setCheckinGpsMsg('Gagal mengambil GPS (pastikan izin lokasi aktif).');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePatrolPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_800_000) {
      setErr('Ukuran foto patroli maksimal 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCheckinPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const submitInventoryLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loanItem || !loanBorrower.trim()) return;
    setSavingLoan(true);
    setErr('');
    try {
      const res = await apiFetch<{ item: InventoryItem }>(`/api/inventory/${loanItem.id}/loans`, {
        method: 'POST',
        body: JSON.stringify({
          borrowerName: loanBorrower.trim(),
          quantity: loanQty,
          notes: loanNotes.trim() || undefined,
        }),
      });
      setLoanItem(res.item);
      setLoanBorrower('');
      setLoanQty(1);
      setLoanNotes('');
      flash('Peminjaman barang inventaris tercatat.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSavingLoan(false);
    }
  };

  const returnInventoryLoan = async (itemId: string, loanId: string) => {
    setErr('');
    try {
      const res = await apiFetch<{ item: InventoryItem }>(
        `/api/inventory/${itemId}/loans/${loanId}/return`,
        { method: 'PATCH' }
      );
      setLoanItem(res.item);
      flash('Pengembalian barang inventaris tercatat.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const rotateCheckpointCode = async (cp: PatrolCheckpoint) => {
    setErr('');
    try {
      const res = await apiFetch<{ item: PatrolCheckpoint }>(
        `/api/patrol-checkpoints/${cp.id}/rotate`,
        { method: 'POST' }
      );
      const updated = res.item;
      setCheckpoints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      if (qrPreviewCp?.id === updated.id) {
        setQrPreviewCp(updated);
        try {
          const url = await QRCode.toDataURL(updated.code, {
            width: 420,
            margin: 2,
            color: { dark: '#051611', light: '#ffffff' },
          });
          setQrPreviewUrl(url);
        } catch {
          // ignore
        }
      }
      flash(`Kode QR baru dibuat: ${updated.code} (kode lama langsung hangus).`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const submitPatrolCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkinCode.trim()) return;
    setErr('');
    try {
      const res = await apiFetch<{ scanCode?: string }>(
        `/api/patrol-checkpoints/${encodeURIComponent(checkinCode.trim())}/checkin`,
        {
          method: 'POST',
          body: JSON.stringify({
            catatan: checkinNote,
            ...(typeof checkinLat === 'number' && typeof checkinLng === 'number'
              ? { latitude: checkinLat, longitude: checkinLng }
              : {}),
            ...(checkinPhoto ? { fotoUrl: checkinPhoto } : {}),
          }),
        }
      );
      setCheckinCode('');
      setCheckinNote('');
      setCheckinLat(undefined);
      setCheckinLng(undefined);
      setCheckinGpsMsg('');
      setCheckinPhoto(undefined);
      flash(
        res?.scanCode
          ? `Check-in patroli tercatat! Kode unik bukti scan: ${res.scanCode}`
          : 'Check-in patroli berhasil dicatat.'
      );
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const exportPatrolLogsCsv = () => {
    downloadCsv(
      `log-patroli-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tanggal', 'Waktu WIB', 'Kode Titik', 'Nama Titik', 'Anggota', 'Unit', 'Catatan'],
      filteredPatrolLogs.map((l) => [
        l.tanggal,
        l.waktuWib,
        l.checkpointCode,
        l.checkpointName,
        l.namaAnggota,
        l.unitTugas,
        l.catatan || '',
      ])
    );
    flash('CSV log patroli berhasil diunduh.');
  };

  const addInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/inventory', {
        method: 'POST',
        body: JSON.stringify({
          name: invName,
          category: invCat,
          quantity: invQty,
          unit: invUnit,
          condition: invCond,
          unitScope: invScope,
          holderName: invHolder,
          notes: invNotes,
        }),
      });
      setInvName('');
      setInvHolder('');
      setInvNotes('');
      setInvQty(1);
      flash('Barang inventaris berhasil ditambahkan.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const openEditInventory = (item: InventoryItem) => {
    setEditingInv(item);
    setEditInvName(item.name);
    setEditInvCat(item.category);
    setEditInvQty(item.quantity);
    setEditInvUnit(item.unit);
    setEditInvCond(item.condition);
    setEditInvScope(item.unitScope);
    setEditInvHolder(item.holderName || '');
    setEditInvNotes(item.notes || '');
  };

  const saveEditInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInv) return;
    setSavingInvEdit(true);
    setErr('');
    try {
      await apiFetch(`/api/inventory/${editingInv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editInvName,
          category: editInvCat,
          quantity: editInvQty,
          unit: editInvUnit,
          condition: editInvCond,
          holderName: editInvHolder,
          notes: editInvNotes,
          ...(isSuperAdmin ? { unitScope: editInvScope } : {}),
        }),
      });
      setEditingInv(null);
      flash('Data inventaris berhasil diperbarui.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSavingInvEdit(false);
    }
  };

  const updateInventoryCondition = async (id: string, condition: InventoryCondition) => {
    setErr('');
    try {
      await apiFetch(`/api/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ condition }),
      });
      flash('Kondisi inventaris diperbarui.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const deleteInventory = async (id: string, name?: string) => {
    const ok = await confirm({
      title: 'Hapus Barang Inventaris?',
      message: `Apakah Anda yakin ingin menghapus barang inventaris "${name || id}"?`,
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    setErr('');
    try {
      await apiFetch(`/api/inventory/${id}`, { method: 'DELETE' });
      flash('Barang inventaris dihapus.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const exportInventoryCsv = () => {
    downloadCsv(
      `inventaris-linmas-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Kode', 'Nama Barang', 'Kategori', 'Unit', 'Jumlah', 'Satuan', 'Kondisi', 'Penanggung Jawab', 'Catatan'],
      filteredInventory.map((i) => [
        i.code,
        i.name,
        i.category,
        i.unitScope,
        i.quantity,
        i.unit,
        i.condition,
        i.holderName || '',
        i.notes || '',
      ])
    );
    flash('CSV inventaris berhasil diunduh.');
  };

  const filteredCorrections = useMemo(() => {
    if (corStatusFilter === 'all') return corrections;
    return corrections.filter((c) => c.status === corStatusFilter);
  }, [corrections, corStatusFilter]);

  const filteredSwaps = useMemo(() => {
    if (swapStatusFilter === 'all') return swaps;
    return swaps.filter((s) => s.status === swapStatusFilter);
  }, [swaps, swapStatusFilter]);

  const filteredKpiRows = useMemo(() => {
    const q = kpiSearch.trim().toLowerCase();
    return kpiRows.filter((r) => {
      if (kpiUnitFilter !== 'all' && r.unitTugas !== kpiUnitFilter) return false;
      if (!q) return true;
      return r.namaLengkap.toLowerCase().includes(q) || r.unitTugas.toLowerCase().includes(q);
    });
  }, [kpiRows, kpiUnitFilter, kpiSearch]);

  const filteredCheckpoints = useMemo(() => {
    const q = cpSearch.trim().toLowerCase();
    return checkpoints.filter((cp) => {
      if (cpStatusFilter === 'active' && !cp.active) return false;
      if (cpStatusFilter === 'inactive' && cp.active) return false;
      if (!q) return true;
      return (
        cp.name.toLowerCase().includes(q) ||
        cp.code.toLowerCase().includes(q) ||
        cp.lokasi.toLowerCase().includes(q) ||
        cp.unitScope.toLowerCase().includes(q)
      );
    });
  }, [checkpoints, cpSearch, cpStatusFilter]);

  const filteredPatrolLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return patrolLogs;
    return patrolLogs.filter(
      (l) =>
        l.checkpointName.toLowerCase().includes(q) ||
        l.checkpointCode.toLowerCase().includes(q) ||
        (l.scanCode || '').toLowerCase().includes(q) ||
        l.namaAnggota.toLowerCase().includes(q) ||
        l.tanggal.includes(q) ||
        (l.catatan || '').toLowerCase().includes(q)
    );
  }, [patrolLogs, logSearch]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    return inventory.filter((i) => {
      if (invCondFilter !== 'all' && i.condition !== invCondFilter) return false;
      if (invUnitFilter !== 'all' && i.unitScope !== invUnitFilter) return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.code.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        (i.holderName || '').toLowerCase().includes(q) ||
        (i.notes || '').toLowerCase().includes(q)
      );
    });
  }, [inventory, invSearch, invCondFilter, invUnitFilter]);

  const invSummary = useMemo(() => {
    const totalJenis = inventory.length;
    const totalUnit = inventory.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    const baik = inventory.filter((i) => i.condition === 'Baik').length;
    const servis = inventory.filter((i) => i.condition === 'Perlu Servis').length;
    const rusak = inventory.filter((i) => i.condition === 'Rusak').length;
    return { totalJenis, totalUnit, baik, servis, rusak };
  }, [inventory]);

  const exportAttendanceCsv = async () => {
    try {
      const res = await apiFetch<{ records: Array<Record<string, unknown>> }>('/api/attendance');
      const rows = (res.records || []).map((r) => [
        String(r.tanggal || ''),
        String(r.namaAnggota || ''),
        String(r.unitTugas || ''),
        String(r.shift || ''),
        String(r.jamMasukWib || ''),
        String(r.waktuKeluar ? new Date(String(r.waktuKeluar)).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : ''),
        String(r.ketepatan || ''),
        String(r.status || ''),
        String(r.catatan || ''),
      ]);
      downloadCsv(
        `rekap-absensi-${new Date().toISOString().slice(0, 10)}.csv`,
        ['Tanggal', 'Nama Anggota', 'Unit', 'Shift', 'Jam Masuk', 'Jam Pulang', 'Ketepatan', 'Status', 'Catatan'],
        rows
      );
      flash('CSV rekap absensi berhasil diunduh.');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const exportKpiCsv = () => {
    downloadCsv(
      `kpi-anggota-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Nama Anggota', 'Unit', 'Total Hadir', 'Tepat Waktu', 'Telat', '% Tepat Waktu', 'Kegiatan', 'Terpantau', 'Izin', 'Patroli', 'Skor KPI'],
      kpiRows.map((r) => [
        r.namaLengkap,
        r.unitTugas,
        r.totalHadir,
        r.tepatWaktu,
        r.telat,
        r.punctualityPct,
        r.totalKegiatan,
        r.kegiatanTerpantau,
        r.totalIzinDisetujui,
        r.totalPatroli,
        r.skorKinerja,
      ])
    );
    flash('CSV KPI kinerja anggota berhasil diunduh.');
  };

  const tabs: Array<{ id: PanelTab; label: string; icon: React.ReactNode }> = [
    { id: 'koreksi', label: 'Koreksi Absensi', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'tukar', label: 'Tukar Shift', icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: 'kpi', label: 'KPI & Ekspor CSV', icon: <Award className="w-4 h-4" /> },
    { id: 'patroli', label: 'Patroli QR', icon: <QrCode className="w-4 h-4" /> },
    { id: 'inventaris', label: 'Inventaris', icon: <Package className="w-4 h-4" /> },
  ];

  const statusBadge = (status: string) => {
    const cls =
      status === 'Disetujui'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : status === 'Ditolak'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-amber-50 text-amber-800 border-amber-200';
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${cls}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 max-w-full">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-ink-900 text-white border-ink-900 shadow-sm'
                  : 'bg-white text-ink-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={async () => {
            await loadActiveTab(tab);
            flash('Data berhasil diperbarui.');
          }}
          className="inline-flex self-end sm:self-auto shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Memuat...' : 'Muat Ulang'}
        </button>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {err}
        </div>
      )}

      {/* Koreksi absensi */}
      {tab === 'koreksi' && (
        <div className="space-y-4">
          {isAnggota && (
            <form onSubmit={submitCorrection} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-ink-900">Ajukan Koreksi / Sanggah Absensi</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Tanggal</span>
                  <input type="date" required value={corDate} onChange={(e) => setCorDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Shift</span>
                  <select value={corShift} onChange={(e) => setCorShift(e.target.value as 'Pagi' | 'Malam' | 'Non Shift')} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <option value="Pagi">Pagi</option>
                    <option value="Malam">Malam</option>
                    <option value="Non Shift">Non Shift</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Jam Masuk Koreksi</span>
                  <input type="time" value={corIn} onChange={(e) => setCorIn(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Jam Pulang Koreksi</span>
                  <input type="time" value={corOut} onChange={(e) => setCorOut(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
              </div>
              <textarea
                required
                minLength={5}
                value={corReason}
                onChange={(e) => setCorReason(e.target.value)}
                rows={2}
                placeholder="Alasan koreksi (misal: lembur / HP mati / kendala GPS)..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                Kirim Pengajuan Koreksi
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-sm text-ink-900">
                Daftar Pengajuan Koreksi Absensi ({filteredCorrections.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={corStatusFilter}
                  onChange={(e) => setCorStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="all">Semua Status</option>
                  <option value="Menunggu">Menunggu</option>
                  <option value="Disetujui">Disetujui</option>
                  <option value="Ditolak">Ditolak</option>
                </select>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={filteredCorrections.length === 0}
                    onClick={exportCorrectionsCsv}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                )}
              </div>
            </div>
            {filteredCorrections.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada pengajuan koreksi absensi.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredCorrections.map((c) => {
                  const canDecide =
                    isAdmin &&
                    c.status === 'Menunggu' &&
                    !(isSuperAdmin && Boolean(c.kelurahan));
                  const canDelete =
                    isAdmin || (isAnggota && c.userId === userId && c.status === 'Menunggu');
                  return (
                    <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-xs text-ink-900">{c.namaAnggota}</span>
                          <span className="text-[11px] text-slate-500">{c.unitTugas}</span>
                          {statusBadge(c.status)}
                        </div>
                        <p className="text-xs text-slate-700">
                          {c.tanggal} · Shift {c.shift}
                          {c.jamMasukBaru ? ` · Masuk: ${c.jamMasukBaru}` : ''}
                          {c.jamKeluarBaru ? ` · Pulang: ${c.jamKeluarBaru}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500">{c.alasan}</p>
                        {isSuperAdmin && Boolean(c.kelurahan) && c.status === 'Menunggu' && (
                          <p className="text-[11px] font-semibold text-amber-700">
                            Mode baca saja: diputuskan oleh Admin Kelurahan {c.kelurahan}.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canDecide && (
                          <>
                            <button type="button" onClick={() => reviewCorrection(c.id, 'Disetujui')} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
                            </button>
                            <button type="button" onClick={() => reviewCorrection(c.id, 'Ditolak')} className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">
                              <XCircle className="w-3.5 h-3.5" /> Tolak
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void deleteCorrection(c.id)}
                            className="p-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title={isAnggota ? 'Batalkan pengajuan' : 'Hapus data'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tukar shift */}
      {tab === 'tukar' && (
        <div className="space-y-4">
          {isAnggota && (
            <form onSubmit={submitSwap} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-ink-900">Ajukan Tukar Shift / Ganti Piket</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Pilih Rekan Se-Unit</span>
                  <select required value={swapPeerId} onChange={(e) => setSwapPeerId(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    <option value="">-- Pilih Rekan --</option>
                    {peers.map((p) => (
                      <option key={p.id} value={p.id}>{p.namaLengkap}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink-700 space-y-1">
                  <span>Tanggal Piket</span>
                  <input type="date" required value={swapDate} onChange={(e) => setSwapDate(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
              </div>
              <textarea
                required
                minLength={5}
                value={swapReason}
                onChange={(e) => setSwapReason(e.target.value)}
                rows={2}
                placeholder="Alasan tukar shift..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <ArrowLeftRight className="w-3.5 h-3.5" /> Kirim Permintaan Tukar Shift
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-sm text-ink-900">
                Riwayat Tukar Shift ({filteredSwaps.length})
              </span>
              <select
                value={swapStatusFilter}
                onChange={(e) => setSwapStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="all">Semua Status</option>
                <option value="Menunggu Rekan">Menunggu Rekan</option>
                <option value="Menunggu Admin">Menunggu Admin</option>
                <option value="Disetujui">Disetujui</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
            {filteredSwaps.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada permintaan tukar shift.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSwaps.map((s) => {
                  const canPeerRespond = s.status === 'Menunggu Rekan' && s.targetUserId === userId;
                  const canAdminDecide =
                    isAdmin &&
                    s.status === 'Menunggu Admin' &&
                    !(isSuperAdmin && Boolean(s.kelurahan));
                  const canDelete =
                    isAdmin ||
                    (isAnggota &&
                      s.requesterId === userId &&
                      ['Menunggu Rekan', 'Menunggu Admin'].includes(s.status));
                  return (
                    <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-xs text-ink-900">
                            {s.requesterName} ⇄ {s.targetUserName}
                          </span>
                          <span className="text-[11px] text-slate-500">{s.tanggal}</span>
                          {statusBadge(s.status)}
                        </div>
                        <p className="text-[11px] text-slate-500">{s.unitTugas} · {s.alasan}</p>
                        {isSuperAdmin && Boolean(s.kelurahan) && s.status === 'Menunggu Admin' && (
                          <p className="text-[11px] font-semibold text-amber-700">
                            Mode baca saja: diputuskan oleh Admin Kelurahan {s.kelurahan}.
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canPeerRespond && (
                          <>
                            <button type="button" onClick={() => respondSwapPeer(s.id, true)} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">Terima</button>
                            <button type="button" onClick={() => respondSwapPeer(s.id, false)} className="rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">Tolak</button>
                          </>
                        )}
                        {canAdminDecide && (
                          <>
                            <button type="button" onClick={() => reviewSwapAdmin(s.id, 'Disetujui')} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">Setujui</button>
                            <button type="button" onClick={() => reviewSwapAdmin(s.id, 'Ditolak')} className="rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">Tolak</button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void deleteSwap(s.id)}
                            className="p-1.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title={isAnggota ? 'Batalkan permintaan' : 'Hapus data'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* KPI & EKSPOR CSV */}
      {tab === 'kpi' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={kpiSearch}
                  onChange={(e) => setKpiSearch(e.target.value)}
                  placeholder="Cari nama personel..."
                  className="rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs"
                />
              </div>
              {isSuperAdmin && (
                <select
                  value={kpiUnitFilter}
                  onChange={(e) => setKpiUnitFilter(e.target.value as 'all' | UnitAbsensi)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">Semua Unit</option>
                  {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={exportKpiCsv} disabled={filteredKpiRows.length === 0} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Unduh CSV KPI Anggota
              </button>
              <button type="button" onClick={exportAttendanceCsv} className="inline-flex items-center gap-1.5 rounded-xl bg-ink-900 hover:bg-ink-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
                <Download className="w-3.5 h-3.5" /> Unduh CSV Rekap Absensi
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="min-w-[680px] w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left">#</th>
                  <th className="px-3 py-2.5 text-left">Nama Anggota</th>
                  <th className="px-3 py-2.5 text-left">Unit</th>
                  <th className="px-3 py-2.5 text-center">Hadir</th>
                  <th className="px-3 py-2.5 text-center">Tepat %</th>
                  <th className="px-3 py-2.5 text-center">Kegiatan</th>
                  <th className="px-3 py-2.5 text-center">Patroli</th>
                  <th className="px-3 py-2.5 text-center">Skor KPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredKpiRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">Belum ada data KPI.</td>
                  </tr>
                ) : (
                  filteredKpiRows.map((r, idx) => (
                    <tr key={r.userId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-bold text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-ink-900">{r.namaLengkap}</td>
                      <td className="px-3 py-2.5 text-slate-600">{r.unitTugas}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{r.totalHadir}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-emerald-700">{r.punctualityPct}%</td>
                      <td className="px-3 py-2.5 text-center">{r.totalKegiatan}</td>
                      <td className="px-3 py-2.5 text-center">{r.totalPatroli}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-extrabold text-emerald-800">
                          {r.skorKinerja}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PATROLI QR CHECKPOINT */}
      {tab === 'patroli' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={addCheckpoint} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-ink-900">Tambah Titik Patroli QR</h3>
                <span className="text-[11px] text-slate-500">Kode & QR siap cetak dibuat otomatis</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input required value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="Nama Pos / Titik Rawan" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input required value={cpLoc} onChange={(e) => setCpLoc(e.target.value)} placeholder="Alamat / Lokasi" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input value={cpDesc} onChange={(e) => setCpDesc(e.target.value)} placeholder="Keterangan titik (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                {isSuperAdmin ? (
                  <select value={cpUnit} onChange={(e) => setCpUnit(e.target.value as UnitAbsensi)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                ) : (
                  <input readOnly value={userKelurahan || ''} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600" />
                )}
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Tambah Titik Patroli
              </button>
            </form>
          )}

          {isAnggota && (
            <form onSubmit={submitPatrolCheckin} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-ink-900">Check-In Titik Patroli</h3>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" /> Scan Kamera QR
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={checkinCode} onChange={(e) => setCheckinCode(e.target.value)} placeholder="Kode Titik (misal: PTR-JAT-123)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs uppercase font-mono" />
                <input value={checkinNote} onChange={(e) => setCheckinNote(e.target.value)} placeholder="Catatan situasi (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={capturePatrolGps}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  {typeof checkinLat === 'number' ? 'Perbarui GPS' : 'Sertakan GPS (Opsional)'}
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-blue-600" />
                  <span>{checkinPhoto ? 'Ganti Foto Bukti' : 'Foto Bukti (Opsional)'}</span>
                  <input type="file" accept="image/*" capture="environment" onChange={handlePatrolPhoto} className="hidden" />
                </label>
                {checkinGpsMsg && <span className="text-[11px] font-semibold text-emerald-700">{checkinGpsMsg}</span>}
                {checkinPhoto && (
                  <button type="button" onClick={() => setCheckinPhoto(undefined)} className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer">
                    Hapus Foto
                  </button>
                )}
              </div>
              {checkinPhoto && (
                <img src={checkinPhoto} alt="Preview bukti patroli" className="h-24 w-24 rounded-xl object-cover border border-slate-200"
width={96} height={96} />
              )}
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <QrCode className="w-3.5 h-3.5" /> Catat Check-In Patroli
              </button>
            </form>
          )}

          {/* Filter titik patroli */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={cpSearch}
                onChange={(e) => setCpSearch(e.target.value)}
                placeholder="Cari kode, nama pos, lokasi, atau unit..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={cpStatusFilter}
                onChange={(e) => setCpStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">Semua Status ({checkpoints.length})</option>
                <option value="active">Aktif ({checkpoints.filter((c) => c.active).length})</option>
                <option value="inactive">Nonaktif ({checkpoints.filter((c) => !c.active).length})</option>
              </select>
            </div>
          </div>

          {filteredCheckpoints.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              {checkpoints.length === 0 ? 'Belum ada titik patroli QR. Tambahkan titik pertama melalui form di atas.' : 'Tidak ada titik patroli yang cocok dengan filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredCheckpoints.map((cp) => (
                <div key={cp.id} className={`rounded-2xl border bg-white p-3.5 flex items-start gap-3 transition-colors ${cp.active ? 'border-slate-200' : 'border-slate-200 bg-slate-50/70 opacity-80'}`}>
                  {isSuperAdmin ? (
                    <button
                      type="button"
                      onClick={() => void openQrPreview(cp)}
                      className="shrink-0 w-16 h-16 rounded-xl border border-slate-200 bg-white p-1 flex items-center justify-center hover:border-emerald-400 cursor-pointer"
                      title="Lihat / cetak QR Code"
                    >
                      {qrThumbs[cp.id] ? (
                        <img src={qrThumbs[cp.id]} alt={`QR ${cp.code}`} className="w-full h-full object-contain"
width={640} height={400} />
                      ) : (
                        <QrCode className="w-6 h-6 text-slate-400" />
                      )}
                    </button>
                  ) : (
                    <div
                      className="shrink-0 w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400"
                      title="QR Code hanya dapat dilihat Super Admin"
                    >
                      <QrCode className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isSuperAdmin && cp.code ? (
                        <span className="inline-flex rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                          {cp.code}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          QR Khusus Super Admin
                        </span>
                      )}
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold border ${cp.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                        {cp.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-ink-900 truncate">{cp.name}</p>
                    <p className="text-xs text-slate-600">{cp.lokasi}</p>
                    <p className="text-[11px] text-slate-500">{cp.unitScope}{cp.description ? ` · ${cp.description}` : ''}</p>
                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                      {isSuperAdmin && cp.code && (
                        <button
                          type="button"
                          onClick={() => void openQrPreview(cp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 px-2 py-1 text-[11px] font-bold text-slate-700 cursor-pointer"
                        >
                          <QrCode className="w-3 h-3" /> QR / Cetak
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditCheckpoint(cp)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2 py-1 text-[11px] font-bold text-blue-700 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleCheckpointActive(cp)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-800 cursor-pointer"
                            title={cp.active ? 'Nonaktifkan titik' : 'Aktifkan titik'}
                          >
                            <Power className="w-3 h-3" /> {cp.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteCheckpoint(cp.id, cp.name)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700 cursor-pointer"
                            title="Hapus titik"
                          >
                            <Trash2 className="w-3 h-3" /> Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-extrabold text-sm text-ink-900">
                Log Patroli Terbaru ({filteredPatrolLogs.length})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Cari nama/kode/tanggal..."
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={exportPatrolLogsCsv}
                  disabled={filteredPatrolLogs.length === 0}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>
            {filteredPatrolLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada check-in patroli.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {filteredPatrolLogs.map((l) => (
                  <div key={l.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-ink-900">{l.checkpointName}</span>
                        {isSuperAdmin && (
                          <span className="font-mono text-[11px] text-slate-500">({l.checkpointCode})</span>
                        )}
                        {l.scanCode && (
                          <span className="inline-flex rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                            {l.scanCode}
                          </span>
                        )}
                        <span>: {l.namaAnggota}</span>
                      </div>
                      {l.catatan ? <span className="block text-[11px] text-slate-500">{l.catatan}</span> : null}
                      <div className="flex flex-wrap items-center gap-2">
                        {typeof l.latitude === 'number' && typeof l.longitude === 'number' && (
                          <a
                            href={`https://maps.google.com/?q=${l.latitude},${l.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 hover:underline"
                          >
                            <MapPin className="w-3 h-3" /> Lihat GPS
                          </a>
                        )}
                        {l.fotoUrl && (
                          <a
                            href={l.fotoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-blue-700 hover:underline"
                          >
                            <Camera className="w-3 h-3" /> Foto Bukti
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">{l.tanggal} · {l.waktuWib} WIB</span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => void deletePatrolLog(l.id)}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Hapus log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inventaris dan sarpras */}
      {tab === 'inventaris' && (
        <div className="space-y-4">
          {/* Ringkasan KPI inventaris */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Jenis Barang</p>
              <p className="text-lg font-extrabold text-ink-900">{invSummary.totalJenis}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Unit</p>
              <p className="text-lg font-extrabold text-ink-900">{invSummary.totalUnit}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Baik</p>
              <p className="text-lg font-extrabold text-emerald-800">{invSummary.baik}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Perlu Servis</p>
              <p className="text-lg font-extrabold text-amber-800">{invSummary.servis}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 col-span-2 sm:col-span-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Rusak</p>
              <p className="text-lg font-extrabold text-rose-800">{invSummary.rusak}</p>
            </div>
          </div>

          {isAdmin && (
            <form onSubmit={addInventory} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-ink-900">Tambah Inventaris / Sarpras Linmas</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input required value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Nama Barang (misal: HT Baofeng)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input value={invCat} onChange={(e) => setInvCat(e.target.value)} placeholder="Kategori" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <div className="flex gap-2">
                  <input type="number" min={0} value={invQty} onChange={(e) => setInvQty(Math.max(0, Number(e.target.value) || 0))} className="w-20 rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                  <input value={invUnit} onChange={(e) => setInvUnit(e.target.value)} placeholder="Satuan" className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <select value={invCond} onChange={(e) => setInvCond(e.target.value as InventoryCondition)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="Baik">Baik</option>
                  <option value="Perlu Servis">Perlu Servis</option>
                  <option value="Rusak">Rusak</option>
                </select>
                <input value={invHolder} onChange={(e) => setInvHolder(e.target.value)} placeholder="Penanggung jawab (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input value={invNotes} onChange={(e) => setInvNotes(e.target.value)} placeholder="Catatan / nomor seri (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-2" />
                {isSuperAdmin ? (
                  <select value={invScope} onChange={(e) => setInvScope(e.target.value as UnitAbsensi)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                ) : (
                  <input readOnly value={userKelurahan || ''} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600" />
                )}
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Simpan Inventaris
              </button>
            </form>
          )}

          {/* Search & filter inventaris */}
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Cari kode, nama barang, kategori, PJ..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={invCondFilter}
                onChange={(e) => setInvCondFilter(e.target.value as 'all' | InventoryCondition)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">Semua Kondisi</option>
                <option value="Baik">Baik</option>
                <option value="Perlu Servis">Perlu Servis</option>
                <option value="Rusak">Rusak</option>
              </select>
              {isSuperAdmin && (
                <select
                  value={invUnitFilter}
                  onChange={(e) => setInvUnitFilter(e.target.value as 'all' | UnitAbsensi)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">Semua Unit</option>
                  {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              )}
              <button
                type="button"
                onClick={exportInventoryCsv}
                disabled={filteredInventory.length === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="min-w-[700px] w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left">Kode</th>
                  <th className="px-3 py-2.5 text-left">Nama Barang</th>
                  <th className="px-3 py-2.5 text-left">Unit</th>
                  <th className="px-3 py-2.5 text-center">Jumlah</th>
                  <th className="px-3 py-2.5 text-left">Kondisi</th>
                  <th className="px-3 py-2.5 text-left">PJ</th>
                  {isAdmin && <th className="px-3 py-2.5 text-center">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="px-4 py-6 text-center text-slate-500">
                      {inventory.length === 0 ? 'Belum ada data inventaris.' : 'Tidak ada barang yang cocok dengan filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-600">{i.code}</td>
                      <td className="px-3 py-2.5 font-bold text-ink-900">
                        {i.name}
                        <span className="block text-[10px] font-normal text-slate-500">
                          {i.category}{i.notes ? ` · ${i.notes}` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{i.unitScope}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{i.quantity} {i.unit}</td>
                      <td className="px-3 py-2.5">
                        {isAdmin ? (
                          <select
                            value={i.condition}
                            onChange={(e) => updateInventoryCondition(i.id, e.target.value as InventoryCondition)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold bg-white"
                          >
                            <option value="Baik">Baik</option>
                            <option value="Perlu Servis">Perlu Servis</option>
                            <option value="Rusak">Rusak</option>
                          </select>
                        ) : (
                          statusBadge(i.condition)
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{i.holderName || '-'}</td>
                      {isAdmin && (
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setLoanItem(i);
                                setLoanBorrower('');
                                setLoanQty(1);
                                setLoanNotes('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-bold cursor-pointer"
                              title="Catat peminjaman / riwayat"
                            >
                              <History className="w-3 h-3" /> Pinjam
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditInventory(i)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold cursor-pointer"
                              title="Edit barang"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteInventory(i.id, i.name)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: QR CODE PREVIEW, DOWNLOAD & CETAK (KHUSUS SUPER ADMIN) */}
      {isSuperAdmin && qrPreviewCp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">QR Titik Patroli</p>
                <h4 className="text-base font-extrabold text-ink-900">{qrPreviewCp.name}</h4>
                <p className="text-xs text-slate-500">{qrPreviewCp.lokasi}</p>
              </div>
              <button type="button" onClick={() => setQrPreviewCp(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
              {qrPreviewUrl ? (
                <img src={qrPreviewUrl} alt={`QR ${qrPreviewCp.code}`} className="w-56 h-56 rounded-xl bg-white p-2 border border-slate-200"
width={640} height={400} />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">Memuat QR...</div>
              )}
              <span className="mt-3 inline-flex rounded-xl bg-slate-900 px-4 py-1.5 font-mono text-base font-bold text-amber-300 tracking-wider">
                {qrPreviewCp.code}
              </span>
              <span className="mt-1 text-[11px] font-semibold text-slate-500">{qrPreviewCp.unitScope}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => downloadQrPng(qrPreviewCp, qrPreviewUrl)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Unduh PNG
              </button>
              <button
                type="button"
                onClick={() => printQrCard(qrPreviewCp, qrPreviewUrl)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-ink-900 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Kartu
              </button>
            </div>
            <button
              type="button"
              onClick={() => void rotateCheckpointCode(qrPreviewCp)}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-xs font-bold text-amber-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Ganti Kode QR (Jika Bocor)
            </button>
            <p className="text-[10.5px] text-center text-slate-500 leading-relaxed">
              Stiker QR di lokasi tetap sama (tidak perlu cetak ulang). Setiap kali anggota berhasil scan, sistem otomatis membuat kode bukti scan unik baru (<span className="font-mono font-bold">SCN-...</span>) di dashboard anggota.
            </p>
          </div>
        </div>
      )}

      {/* Modal edit titik patroli */}
      {editingCp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form onSubmit={saveEditCheckpoint} className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-extrabold text-ink-900">
                Edit Titik Patroli{editingCp.code ? ` (${editingCp.code})` : ''}
              </h4>
              <button type="button" onClick={() => setEditingCp(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Nama Pos / Titik Rawan</span>
                <input required value={editCpName} onChange={(e) => setEditCpName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Alamat / Lokasi</span>
                <input required value={editCpLoc} onChange={(e) => setEditCpLoc(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Keterangan Titik</span>
                <input value={editCpDesc} onChange={(e) => setEditCpDesc(e.target.value)} placeholder="Opsional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              {isSuperAdmin && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Unit / Kelurahan</span>
                  <select value={editCpUnit} onChange={(e) => setEditCpUnit(e.target.value as UnitAbsensi)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </label>
              )}
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer pt-1">
                <input type="checkbox" checked={editCpActive} onChange={(e) => setEditCpActive(e.target.checked)} className="rounded border-slate-300" />
                Titik patroli aktif (dapat di-check-in anggota)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCp(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={savingCpEdit} className="rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                {savingCpEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal edit inventaris */}
      {editingInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form onSubmit={saveEditInventory} className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-extrabold text-ink-900">Edit Inventaris ({editingInv.code})</h4>
              <button type="button" onClick={() => setEditingInv(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold text-slate-600">Nama Barang</span>
                <input required value={editInvName} onChange={(e) => setEditInvName(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Kategori</span>
                <input value={editInvCat} onChange={(e) => setEditInvCat(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Kondisi</span>
                <select value={editInvCond} onChange={(e) => setEditInvCond(e.target.value as InventoryCondition)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="Baik">Baik</option>
                  <option value="Perlu Servis">Perlu Servis</option>
                  <option value="Rusak">Rusak</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Jumlah</span>
                <input type="number" min={0} value={editInvQty} onChange={(e) => setEditInvQty(Math.max(0, Number(e.target.value) || 0))} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Satuan</span>
                <input value={editInvUnit} onChange={(e) => setEditInvUnit(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">Penanggung Jawab</span>
                <input value={editInvHolder} onChange={(e) => setEditInvHolder(e.target.value)} placeholder="Opsional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
              {isSuperAdmin && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">Unit / Kelurahan</span>
                  <select value={editInvScope} onChange={(e) => setEditInvScope(e.target.value as UnitAbsensi)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </label>
              )}
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold text-slate-600">Catatan / Nomor Seri</span>
                <input value={editInvNotes} onChange={(e) => setEditInvNotes(e.target.value)} placeholder="Opsional" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingInv(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                Batal
              </button>
              <button type="submit" disabled={savingInvEdit} className="rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                {savingInvEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => {
          setCheckinCode(code);
          const found = checkpoints.find((c) => c.code.toUpperCase() === code.toUpperCase());
          flash(
            found
              ? `QR terbaca: ${found.name} (${found.code}). Silakan klik Catat Check-In Patroli.`
              : `QR terbaca: ${code}. Silakan klik Catat Check-In Patroli.`
          );
        }}
      />

      {/* Modal riwayat peminjaman inventaris */}
      {loanItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Peminjaman / Serah Terima</p>
                <h4 className="text-base font-extrabold text-ink-900">{loanItem.name} ({loanItem.code})</h4>
                <p className="text-xs text-slate-500">{loanItem.unitScope} · Stok: {loanItem.quantity} {loanItem.unit}</p>
              </div>
              <button type="button" onClick={() => setLoanItem(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={submitInventoryLoan} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="text-xs font-extrabold text-ink-900">Catat Peminjaman Baru</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input required value={loanBorrower} onChange={(e) => setLoanBorrower(e.target.value)} placeholder="Nama peminjam" className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
                <input type="number" min={1} value={loanQty} onChange={(e) => setLoanQty(Math.max(1, Number(e.target.value) || 1))} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              </div>
              <input value={loanNotes} onChange={(e) => setLoanNotes(e.target.value)} placeholder="Keperluan / shift (opsional)" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />
              <button type="submit" disabled={savingLoan} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> {savingLoan ? 'Menyimpan...' : 'Catat Peminjaman'}
              </button>
            </form>

            <div className="space-y-2">
              <div className="text-xs font-extrabold text-ink-900">
                Riwayat Peminjaman ({(loanItem.loans || []).length})
              </div>
              {(!loanItem.loans || loanItem.loans.length === 0) ? (
                <p className="text-xs text-slate-500 text-center py-4 border border-dashed border-slate-200 rounded-xl">
                  Belum ada catatan peminjaman barang ini.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                  {loanItem.loans.map((ln) => (
                    <div key={ln.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
                      <div>
                        <p className="font-bold text-ink-900">{ln.borrowerName} ({ln.quantity} {loanItem.unit})</p>
                        <p className="text-[11px] text-slate-500">
                          Pinjam: {new Date(ln.borrowedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                          {ln.notes ? ` · ${ln.notes}` : ''}
                        </p>
                        {ln.returnedAt && (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            Kembali: {new Date(ln.returnedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                          </p>
                        )}
                      </div>
                      {!ln.returnedAt ? (
                        <button
                          type="button"
                          onClick={() => void returnInventoryLoan(loanItem.id, ln.id)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          Tandai Kembali
                        </button>
                      ) : (
                        <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Selesai
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
