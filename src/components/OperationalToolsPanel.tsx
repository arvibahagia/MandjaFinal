import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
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

  // Forms — Koreksi
  const [corDate, setCorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corShift, setCorShift] = useState<'Pagi' | 'Malam' | 'Non Shift'>('Pagi');
  const [corIn, setCorIn] = useState('');
  const [corOut, setCorOut] = useState('');
  const [corReason, setCorReason] = useState('');

  // Forms — Tukar Shift
  const [swapPeerId, setSwapPeerId] = useState('');
  const [swapDate, setSwapDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [swapReason, setSwapReason] = useState('');

  // Forms — Patroli
  const [cpName, setCpName] = useState('');
  const [cpLoc, setCpLoc] = useState('');
  const [cpUnit, setCpUnit] = useState<UnitAbsensi>(
    (userKelurahan as UnitAbsensi) || 'Satgas Linmas Kecamatan'
  );
  const [checkinCode, setCheckinCode] = useState('');
  const [checkinNote, setCheckinNote] = useState('');

  // Forms — Inventaris
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('Komunikasi (HT)');
  const [invQty, setInvQty] = useState(1);
  const [invUnit, setInvUnit] = useState('Unit');
  const [invCond, setInvCond] = useState<InventoryCondition>('Baik');
  const [invScope, setInvScope] = useState<UnitAbsensi>(
    (userKelurahan as UnitAbsensi) || 'Satgas Linmas Kecamatan'
  );
  const [invHolder, setInvHolder] = useState('');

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

  const addCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiFetch('/api/patrol-checkpoints', {
        method: 'POST',
        body: JSON.stringify({ name: cpName, lokasi: cpLoc, unitScope: cpUnit }),
      });
      setCpName('');
      setCpLoc('');
      flash('Titik patroli QR berhasil ditambahkan.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const deleteCheckpoint = async (id: string) => {
    setErr('');
    try {
      await apiFetch(`/api/patrol-checkpoints/${id}`, { method: 'DELETE' });
      flash('Titik patroli dihapus.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const submitPatrolCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkinCode.trim()) return;
    setErr('');
    try {
      await apiFetch(`/api/patrol-checkpoints/${encodeURIComponent(checkinCode.trim())}/checkin`, {
        method: 'POST',
        body: JSON.stringify({ catatan: checkinNote }),
      });
      setCheckinCode('');
      setCheckinNote('');
      flash('Check-in patroli berhasil dicatat.');
      await loadActiveTab('patroli');
    } catch (e) {
      setErr((e as Error).message);
    }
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
        }),
      });
      setInvName('');
      setInvHolder('');
      setInvQty(1);
      flash('Barang inventaris berhasil ditambahkan.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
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

  const deleteInventory = async (id: string) => {
    setErr('');
    try {
      await apiFetch(`/api/inventory/${id}`, { method: 'DELETE' });
      flash('Barang inventaris dihapus.');
      await loadActiveTab('inventaris');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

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
          onClick={() => loadActiveTab(tab)}
          className="inline-flex self-end sm:self-auto shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-ink-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Muat Ulang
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

      {/* KOREKSI ABSENSI */}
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
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-civic-700 hover:bg-civic-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" />
                Kirim Pengajuan Koreksi
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-extrabold text-sm text-ink-900">
              Daftar Pengajuan Koreksi Absensi ({corrections.length})
            </div>
            {corrections.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada pengajuan koreksi absensi.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {corrections.map((c) => {
                  const canDecide =
                    isAdmin &&
                    c.status === 'Menunggu' &&
                    !(isSuperAdmin && Boolean(c.kelurahan));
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
                            Mode baca saja — diputuskan oleh Admin Kelurahan {c.kelurahan}.
                          </p>
                        )}
                      </div>
                      {canDecide && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button type="button" onClick={() => reviewCorrection(c.id, 'Disetujui')} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Setujui
                          </button>
                          <button type="button" onClick={() => reviewCorrection(c.id, 'Ditolak')} className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer">
                            <XCircle className="w-3.5 h-3.5" /> Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TUKAR SHIFT */}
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
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-civic-700 hover:bg-civic-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <ArrowLeftRight className="w-3.5 h-3.5" /> Kirim Permintaan Tukar Shift
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-extrabold text-sm text-ink-900">
              Riwayat Tukar Shift ({swaps.length})
            </div>
            {swaps.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada permintaan tukar shift.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {swaps.map((s) => {
                  const canPeerRespond = s.status === 'Menunggu Rekan' && s.targetUserId === userId;
                  const canAdminDecide =
                    isAdmin &&
                    s.status === 'Menunggu Admin' &&
                    !(isSuperAdmin && Boolean(s.kelurahan));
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
                            Mode baca saja — diputuskan oleh Admin Kelurahan {s.kelurahan}.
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
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={exportKpiCsv} disabled={kpiRows.length === 0} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Unduh CSV KPI Anggota
            </button>
            <button type="button" onClick={exportAttendanceCsv} className="inline-flex items-center gap-1.5 rounded-xl bg-ink-900 hover:bg-ink-800 px-3.5 py-2 text-xs font-bold text-white cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Unduh CSV Rekap Absensi
            </button>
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
                {kpiRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">Belum ada data KPI.</td>
                  </tr>
                ) : (
                  kpiRows.map((r, idx) => (
                    <tr key={r.userId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-bold text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-ink-900">{r.namaLengkap}</td>
                      <td className="px-3 py-2.5 text-slate-600">{r.unitTugas}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{r.totalHadir}</td>
                      <td className="px-3 py-2.5 text-center font-semibold text-emerald-700">{r.punctualityPct}%</td>
                      <td className="px-3 py-2.5 text-center">{r.totalKegiatan}</td>
                      <td className="px-3 py-2.5 text-center">{r.totalPatroli}</td>
                      <td className="px-3 py-2.5 text-center">
                        <span className="inline-flex rounded-full bg-civic-50 border border-civic-200 px-2.5 py-0.5 font-extrabold text-civic-800">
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
              <h3 className="text-sm font-extrabold text-ink-900">Tambah Titik Patroli QR</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="Nama Pos / Titik Rawan" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input required value={cpLoc} onChange={(e) => setCpLoc(e.target.value)} placeholder="Alamat / Lokasi" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                {isSuperAdmin ? (
                  <select value={cpUnit} onChange={(e) => setCpUnit(e.target.value as UnitAbsensi)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                ) : (
                  <input readOnly value={userKelurahan || ''} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600" />
                )}
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-civic-700 hover:bg-civic-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Tambah Titik Patroli
              </button>
            </form>
          )}

          {isAnggota && (
            <form onSubmit={submitPatrolCheckin} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-ink-900">Check-In Titik Patroli</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={checkinCode} onChange={(e) => setCheckinCode(e.target.value)} placeholder="Kode Titik (misal: PTR-JAT-123)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs uppercase" />
                <input value={checkinNote} onChange={(e) => setCheckinNote(e.target.value)} placeholder="Catatan situasi (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <QrCode className="w-3.5 h-3.5" /> Catat Check-In Patroli
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {checkpoints.map((cp) => (
              <div key={cp.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                      {cp.code}
                    </span>
                    <span className="text-[11px] text-slate-500">{cp.unitScope}</span>
                  </div>
                  <p className="font-bold text-sm text-ink-900">{cp.name}</p>
                  <p className="text-xs text-slate-600">{cp.lokasi}</p>
                  {isAnggota && (
                    <button
                      type="button"
                      onClick={() => setCheckinCode(cp.code)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-civic-700 hover:underline cursor-pointer"
                    >
                      Pilih kode ini
                    </button>
                  )}
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteCheckpoint(cp.id)} className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer" title="Hapus titik">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-extrabold text-sm text-ink-900">
              Log Patroli Terbaru ({patrolLogs.length})
            </div>
            {patrolLogs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">Belum ada check-in patroli.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {patrolLogs.map((l) => (
                  <div key={l.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-ink-900">{l.checkpointName}</span>{' '}
                      <span className="text-slate-500">({l.checkpointCode})</span> — {l.namaAnggota}
                      {l.catatan ? <span className="block text-[11px] text-slate-500">{l.catatan}</span> : null}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">{l.tanggal} · {l.waktuWib} WIB</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* INVENTARIS / SARPRAS */}
      {tab === 'inventaris' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={addInventory} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-ink-900">Tambah Inventaris / Sarpras Linmas</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Nama Barang (misal: HT Baofeng)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <input value={invCat} onChange={(e) => setInvCat(e.target.value)} placeholder="Kategori" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                <div className="flex gap-2">
                  <input type="number" min={1} value={invQty} onChange={(e) => setInvQty(Number(e.target.value) || 1)} className="w-20 rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                  <input value={invUnit} onChange={(e) => setInvUnit(e.target.value)} placeholder="Satuan" className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </div>
                <select value={invCond} onChange={(e) => setInvCond(e.target.value as InventoryCondition)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="Baik">Baik</option>
                  <option value="Perlu Servis">Perlu Servis</option>
                  <option value="Rusak">Rusak</option>
                </select>
                <input value={invHolder} onChange={(e) => setInvHolder(e.target.value)} placeholder="Penanggung jawab (opsional)" className="rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                {isSuperAdmin ? (
                  <select value={invScope} onChange={(e) => setInvScope(e.target.value as UnitAbsensi)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                    {UNIT_OPTIONS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                ) : (
                  <input readOnly value={userKelurahan || ''} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600" />
                )}
              </div>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-civic-700 hover:bg-civic-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Simpan Inventaris
              </button>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto">
            <table className="min-w-[640px] w-full text-xs">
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
                {inventory.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="px-4 py-6 text-center text-slate-500">Belum ada data inventaris.</td>
                  </tr>
                ) : (
                  inventory.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-600">{i.code}</td>
                      <td className="px-3 py-2.5 font-bold text-ink-900">
                        {i.name}
                        <span className="block text-[10px] font-normal text-slate-500">{i.category}</span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{i.unitScope}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{i.quantity} {i.unit}</td>
                      <td className="px-3 py-2.5">
                        {isAdmin ? (
                          <select
                            value={i.condition}
                            onChange={(e) => updateInventoryCondition(i.id, e.target.value as InventoryCondition)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold"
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
                        <td className="px-3 py-2.5 text-center">
                          <button type="button" onClick={() => deleteInventory(i.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer" title="Hapus">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
    </div>
  );
}
