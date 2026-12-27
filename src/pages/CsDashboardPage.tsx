import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  CheckCircle2,
  Download,
  FilePlus2,
  Headset,
  ImagePlus,
  Inbox,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import LiveChatQuickReplies from '../components/LiveChatQuickReplies';
import { useAuth } from '../context/AuthContext';
import {
  apiFetch,
  compressImageFile,
  formatDateIndo,
  getDashboardRouteForRole,
} from '../lib/api';
import { computeReportSla } from '../lib/sla';
import {
  ChatMessage,
  ChatSessionSummary,
  KELURAHAN_LIST,
  PublicUser,
  Report,
  TahapLaporan,
  TAHAPAN_TRANSPARANSI,
  URGENSI_LIST,
  Urgensi,
} from '../types';

type CsView = 'chat' | 'laporan' | 'rekap';

interface DispositionOfficerStat {
  userId: string;
  userName: string;
  diterima: number;
  ajukanTolak: number;
  tolakDisetujui: number;
  menungguKonfirmasi: number;
}

const CS_STATUS_LABEL = 'CUSTOMER SERVICE LAPOR SIMANDJA';

export function CsDashboardPage() {
  const { user, loading, logout, subscribeWsEvent, showAuthToast } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const initialTabParam = new URLSearchParams(location.search).get('tab');
  const [view, setView] = useState<CsView>(
    initialTabParam === 'laporan' || initialTabParam === 'rekap' ? initialTabParam : 'chat'
  );

  // Presence state
  const [presenceMode, setPresenceMode] = useState<'auto' | 'online' | 'standby'>('auto');
  const [adminOnline, setAdminOnline] = useState(true);
  const [presenceBusy, setPresenceBusy] = useState(false);

  // Global feedback
  const [refreshing, setRefreshing] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Live Chat state
  const [chatSessions, setChatSessions] = useState<ChatSessionSummary[]>([]);
  const [chatFilterStatus, setChatFilterStatus] = useState<'aktif_all' | 'menunggu' | 'aktif' | 'ditutup'>('aktif_all');
  const [chatFilterTarget, setChatFilterTarget] = useState<string>('Semua');
  const [chatSearch, setChatSearch] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatImage, setChatImage] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const msgsEndRef = useRef<HTMLDivElement | null>(null);

  // Convert chat to report modal
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [convertJudul, setConvertJudul] = useState('');
  const [convertKel, setConvertKel] = useState<string>('Jatihandap');
  const [convertUrgensi, setConvertUrgensi] = useState<Urgensi>('Sedang');
  const [convertLokasi, setConvertLokasi] = useState('');
  const [convertBusy, setConvertBusy] = useState(false);

  // Follow-up modal
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpTicket, setFollowUpTicket] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);

  // Reports state
  const [reports, setReports] = useState<Report[]>([]);
  const [officers, setOfficers] = useState<PublicUser[]>([]);
  const [reportSearch, setReportSearch] = useState('');
  const [filterKel, setFilterKel] = useState<string>('Semua');
  const [filterUrg, setFilterUrg] = useState<string>('Semua');
  const [filterTahap, setFilterTahap] = useState<string>('Aktif');
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);

  // Report action states
  const [nextTahap, setNextTahap] = useState<TahapLaporan>('Proses Verifikasi');
  const [progressNote, setProgressNote] = useState('');
  const [progressBusy, setProgressBusy] = useState(false);
  const [showDisposisiPicker, setShowDisposisiPicker] = useState(false);
  const [assignedIds, setAssignedIds] = useState<string[]>([]);
  const [assignBusy, setAssignBusy] = useState(false);
  const [showCancelDisp, setShowCancelDisp] = useState(false);
  const [cancelDispReason, setCancelDispReason] = useState('');
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [rejectBusyId, setRejectBusyId] = useState<string | null>(null);
  const [reviewReply, setReviewReply] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Rekap / Disposition Stats
  const [dispStats, setDispStats] = useState<{
    summary: {
      totalDiterima: number;
      totalMenungguApprovalTolak: number;
      totalTolakDisetujui: number;
      totalTolakDitolak: number;
      totalMenungguKonfirmasi: number;
    };
    officers: DispositionOfficerStat[];
  } | null>(null);

  const notifyOk = useCallback(
    (msg: string) => {
      setStatusNotice(msg);
      setErrorNotice('');
      showAuthToast({ type: 'success', title: 'CS SiMandja', message: msg });
    },
    [showAuthToast]
  );

  const notifyErr = useCallback(
    (msg: string) => {
      setErrorNotice(msg);
      setStatusNotice('');
      showAuthToast({ type: 'error', title: 'Gagal', message: msg });
    },
    [showAuthToast]
  );

  const fetchPresence = useCallback(async () => {
    try {
      const res = await apiFetch<{
        adminOnline: boolean;
        mode?: 'auto' | 'online' | 'standby';
      }>('/api/chat/status', { cache: 'no-store' });
      setAdminOnline(Boolean(res.adminOnline));
      if (res.mode) setPresenceMode(res.mode);
    } catch {
      // ignore
    }
  }, []);

  const fetchChatSessions = useCallback(async () => {
    try {
      const res = await apiFetch<{ sessions: ChatSessionSummary[] }>('/api/chat/sessions', {
        cache: 'no-store',
      });
      setChatSessions(Array.isArray(res.sessions) ? res.sessions : []);
    } catch {
      // ignore
    }
  }, []);

  const fetchChatMessages = useCallback(async (sid: string) => {
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(
        `/api/chat/messages/${encodeURIComponent(sid)}`,
        { cache: 'no-store' }
      );
      setChatMessages(Array.isArray(res.messages) ? res.messages : []);
      void apiFetch(`/api/chat/sessions/${encodeURIComponent(sid)}/read`, { method: 'POST' }).catch(
        () => null
      );
    } catch {
      setChatMessages([]);
    }
  }, []);

  const fetchReports = useCallback(async () => {
    try {
      const res = await apiFetch<{ reports: Report[] }>('/api/reports', { cache: 'no-store' });
      const list = Array.isArray(res.reports) ? res.reports : [];
      setReports(list);
      setSelectedReport((prev) => {
        if (!prev) return list[0] || null;
        return list.find((r) => r.id === prev.id) || list[0] || null;
      });
    } catch {
      // ignore
    }
  }, []);

  const fetchOfficers = useCallback(async () => {
    try {
      const res = await apiFetch<{ users: PublicUser[] }>('/api/admin/users', { cache: 'no-store' });
      setOfficers((res.users || []).filter((u) => u.role === 'anggota' && (u.status || 'Aktif') === 'Aktif'));
    } catch {
      // ignore
    }
  }, []);

  const fetchDispositionStats = useCallback(async () => {
    try {
      const res = await apiFetch<{
        summary: {
          totalDiterima: number;
          totalMenungguApprovalTolak: number;
          totalTolakDisetujui: number;
          totalTolakDitolak: number;
          totalMenungguKonfirmasi: number;
        };
        officers: DispositionOfficerStat[];
      }>('/api/reports/disposition-stats', { cache: 'no-store' });
      setDispStats(res);
    } catch {
      // ignore
    }
  }, []);

  const handleRefreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      fetchPresence(),
      fetchChatSessions(),
      fetchReports(),
      fetchOfficers(),
      fetchDispositionStats(),
      ...(selectedSessionId ? [fetchChatMessages(selectedSessionId)] : []),
    ]);
    setRefreshing(false);
  }, [
    fetchPresence,
    fetchChatSessions,
    fetchReports,
    fetchOfficers,
    fetchDispositionStats,
    fetchChatMessages,
    selectedSessionId,
  ]);

  useEffect(() => {
    if (user?.role === 'cs') {
      void fetchPresence();
      void fetchChatSessions();
      void fetchReports();
      void fetchOfficers();
      void fetchDispositionStats();
    }
  }, [user?.role, fetchPresence, fetchChatSessions, fetchReports, fetchOfficers, fetchDispositionStats]);

  // Real-time WebSocket updates
  useEffect(() => {
    if (user?.role !== 'cs') return;
    return subscribeWsEvent((ev) => {
      if (ev.type === 'chat:message' && ev.payload) {
        const msg = ev.payload as ChatMessage;
        if (msg.sessionId === selectedSessionId) {
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
        void fetchChatSessions();
      } else if (ev.type === 'chat:session_updated' || ev.type === 'chat:session_deleted') {
        void fetchChatSessions();
      } else if (ev.type === 'chat:message_deleted' && ev.payload) {
        const d = ev.payload as { id?: string; sessionId?: string };
        if (d.sessionId === selectedSessionId && d.id) {
          setChatMessages((prev) => prev.filter((m) => m.id !== d.id));
        }
      } else if (
        ev.type === 'report:created' ||
        ev.type === 'report:updated' ||
        ev.type === 'report:deleted'
      ) {
        void fetchReports();
        void fetchDispositionStats();
      }
    });
  }, [user?.role, selectedSessionId, subscribeWsEvent, fetchChatSessions, fetchReports, fetchDispositionStats]);

  useEffect(() => {
    if (selectedSessionId) {
      void fetchChatMessages(selectedSessionId);
    } else {
      setChatMessages([]);
    }
  }, [selectedSessionId, fetchChatMessages]);

  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  useEffect(() => {
    if (selectedReport) {
      setNextTahap(selectedReport.tahap);
      setAssignedIds(selectedReport.assignedUserIds || []);
    }
    setShowCancelDisp(false);
    setCancelDispReason('');
    setRejectNotes({});
    setReviewReply('');
    setProgressNote('');
  }, [selectedReport?.id]);

  // Derived stats
  const selectedSession = useMemo(
    () => chatSessions.find((s) => s.sessionId === selectedSessionId) || null,
    [chatSessions, selectedSessionId]
  );

  const hasPendingRejection = (rep: Report) =>
    !rep.kasusDitutup &&
    Boolean(
      rep.dispositionResponses &&
        Object.values(rep.dispositionResponses).some(
          (r) => r.status === 'Ditolak' && (!r.approvalStatus || r.approvalStatus === 'Menunggu')
        )
    );

  const kpi = useMemo(() => {
    const waitingChats = chatSessions.filter((s) => (s.status || 'menunggu') === 'menunggu').length;
    const activeChats = chatSessions.filter((s) => s.status === 'aktif').length;
    const unreadChats = chatSessions.reduce((sum, s) => sum + (s.unreadByAdmin || 0), 0);
    const activeReports = reports.filter((r) => !r.isSpam && !r.kasusDitutup && r.tahap !== 'Selesai');
    const urgentReports = activeReports.filter((r) => r.urgensi === 'Darurat').length;
    const pendingRejects = activeReports.filter((r) => hasPendingRejection(r)).length;
    return {
      waitingChats,
      activeChats,
      unreadChats,
      activeReportsCount: activeReports.length,
      urgentReports,
      pendingRejects,
    };
  }, [chatSessions, reports]);

  const filteredSessions = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return chatSessions.filter((s) => {
      const st = s.status || 'menunggu';
      if (chatFilterStatus === 'aktif_all' && st === 'ditutup') return false;
      if (chatFilterStatus !== 'aktif_all' && st !== chatFilterStatus) return false;
      if (chatFilterTarget === 'Kecamatan' && s.targetType === 'kelurahan') return false;
      if (chatFilterTarget !== 'Semua' && chatFilterTarget !== 'Kecamatan') {
        if (s.targetType !== 'kelurahan' || s.targetKelurahan !== chatFilterTarget) return false;
      }
      if (!q) return true;
      return (
        (s.wargaName || '').toLowerCase().includes(q) ||
        (s.lastMessageText || '').toLowerCase().includes(q) ||
        (s.targetKelurahan || '').toLowerCase().includes(q)
      );
    });
  }, [chatSessions, chatFilterStatus, chatFilterTarget, chatSearch]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (filterKel !== 'Semua' && r.kelurahan !== filterKel) return false;
      if (filterUrg !== 'Semua' && r.urgensi !== filterUrg) return false;
      if (filterTahap === 'Aktif' && (r.isSpam || r.kasusDitutup || r.tahap === 'Selesai')) return false;
      if (filterTahap === 'Selesai' && (r.isSpam || (!r.kasusDitutup && r.tahap !== 'Selesai'))) return false;
      if (filterTahap === 'Spam' && !r.isSpam) return false;
      if (filterTahap === 'MenungguTolak' && !hasPendingRejection(r)) return false;
      if (
        !['Semua', 'Aktif', 'Selesai', 'Spam', 'MenungguTolak'].includes(filterTahap) &&
        (r.isSpam || r.tahap !== filterTahap)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.ticketNumber.toLowerCase().includes(q) ||
        r.judul.toLowerCase().includes(q) ||
        r.lokasi.toLowerCase().includes(q) ||
        r.namaPelapor.toLowerCase().includes(q)
      );
    });
  }, [reports, reportSearch, filterKel, filterUrg, filterTahap]);

  // Handlers
  const handleSetPresence = async (mode: 'auto' | 'online' | 'standby') => {
    setPresenceBusy(true);
    try {
      const res = await apiFetch<{ adminOnline: boolean; mode?: 'auto' | 'online' | 'standby' }>(
        '/api/chat/admin-status',
        { method: 'POST', body: JSON.stringify({ mode }) }
      );
      setAdminOnline(Boolean(res.adminOnline));
      setPresenceMode(res.mode || mode);
      notifyOk(`Status CS diubah ke: ${mode === 'online' ? 'Online' : mode === 'standby' ? 'Standby' : 'Otomatis'}.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setPresenceBusy(false);
    }
  };

  const handleAcceptChat = async () => {
    if (!selectedSession) return;
    setChatBusy(true);
    try {
      await apiFetch(`/api/chat/sessions/${encodeURIComponent(selectedSession.sessionId)}/accept`, {
        method: 'POST',
      });
      await fetchChatSessions();
      notifyOk(`Percakapan dengan ${selectedSession.wargaName} diterima.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setChatBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || (!chatInput.trim() && !chatImage) || chatSending) return;
    setChatSending(true);
    try {
      const res = await apiFetch<{ message: ChatMessage }>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: selectedSession.sessionId,
          text: chatInput.trim(),
          ...(chatImage ? { imageUrl: chatImage } : {}),
        }),
      });
      setChatMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setChatInput('');
      setChatImage('');
      await fetchChatSessions();
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setChatSending(false);
    }
  };

  const handlePickChatPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1024, 0.78);
      setChatImage(dataUrl);
    } catch {
      notifyErr('Gagal memproses foto lampiran.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCloseChat = async () => {
    if (!selectedSession) return;
    setChatBusy(true);
    try {
      await apiFetch(`/api/chat/sessions/${encodeURIComponent(selectedSession.sessionId)}/close`, {
        method: 'POST',
      });
      await fetchChatSessions();
      await fetchChatMessages(selectedSession.sessionId);
      notifyOk('Sesi percakapan telah ditutup.');
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setChatBusy(false);
    }
  };

  const handleDeleteChatSession = async () => {
    if (!selectedSession) return;
    setChatBusy(true);
    try {
      await apiFetch(`/api/chat/sessions/${encodeURIComponent(selectedSession.sessionId)}`, {
        method: 'DELETE',
      });
      setSelectedSessionId(null);
      setChatMessages([]);
      await fetchChatSessions();
      notifyOk('Sesi percakapan dihapus.');
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setChatBusy(false);
    }
  };

  const handleDeleteChatMessage = async (msgId: string) => {
    try {
      await apiFetch(`/api/chat/messages/${encodeURIComponent(msgId)}`, { method: 'DELETE' });
      setChatMessages((prev) => prev.filter((m) => m.id !== msgId));
    } catch (err) {
      notifyErr((err as Error).message);
    }
  };

  const handleConvertChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || convertBusy) return;
    setConvertBusy(true);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/chat/sessions/${encodeURIComponent(selectedSession.sessionId)}/convert-to-report`,
        {
          method: 'POST',
          body: JSON.stringify({
            judul: convertJudul.trim() || `Laporan dari Live Chat ${selectedSession.wargaName}`,
            kelurahan: convertKel,
            urgensi: convertUrgensi,
            lokasi: convertLokasi.trim() || `Wilayah Kel. ${convertKel}`,
          }),
        }
      );
      setShowConvertModal(false);
      setConvertJudul('');
      setConvertLokasi('');
      await fetchReports();
      notifyOk(`Chat berhasil dikonversi ke tiket ${res.report.ticketNumber}.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setConvertBusy(false);
    }
  };

  const handleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || followUpBusy) return;
    setFollowUpBusy(true);
    try {
      await apiFetch(
        `/api/chat/sessions/${encodeURIComponent(selectedSession.sessionId)}/follow-up`,
        {
          method: 'POST',
          body: JSON.stringify({
            ticketNumber: followUpTicket.trim() || undefined,
            note: followUpNote.trim() || undefined,
          }),
        }
      );
      setShowFollowUpModal(false);
      setFollowUpTicket('');
      setFollowUpNote('');
      await fetchReports();
      notifyOk('Follow up laporan berhasil dikirim dari live chat.');
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setFollowUpBusy(false);
    }
  };

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport || progressBusy) return;
    setProgressBusy(true);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/progress`,
        {
          method: 'POST',
          body: JSON.stringify({
            tahap: nextTahap,
            catatan: progressNote.trim() || `Status diperbarui ke ${nextTahap} oleh CS.`,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setProgressNote('');
      notifyOk(`Progres tiket ${res.report.ticketNumber} diperbarui ke ${res.report.tahap}.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setProgressBusy(false);
    }
  };

  const handleSaveAssign = async () => {
    if (!selectedReport || assignBusy) return;
    setAssignBusy(true);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign`,
        { method: 'PATCH', body: JSON.stringify({ assignedUserIds: assignedIds }) }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setShowDisposisiPicker(false);
      void fetchDispositionStats();
      notifyOk(`Disposisi tiket ${res.report.ticketNumber} diperbarui.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setAssignBusy(false);
    }
  };

  const handleCancelDisp = async () => {
    if (!selectedReport || assignBusy) return;
    setAssignBusy(true);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign/cancel`,
        { method: 'PATCH', body: JSON.stringify({ reason: cancelDispReason.trim() || undefined }) }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setAssignedIds([]);
      setShowCancelDisp(false);
      setCancelDispReason('');
      void fetchDispositionStats();
      notifyOk(`Disposisi tiket ${res.report.ticketNumber} dibatalkan.`);
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setAssignBusy(false);
    }
  };

  const handleRejectDecision = async (anggotaUserId: string, decision: 'Setujui' | 'Tolak') => {
    if (!selectedReport || rejectBusyId) return;
    setRejectBusyId(anggotaUserId);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/assign/reject-decision`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            anggotaUserId,
            decision,
            note: (rejectNotes[anggotaUserId] || '').trim() || undefined,
          }),
        }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setAssignedIds(res.report.assignedUserIds || []);
      if (decision === 'Setujui' && (!res.report.assignedUserIds || res.report.assignedUserIds.length === 0)) {
        setShowDisposisiPicker(true);
      }
      void fetchDispositionStats();
      notifyOk(
        decision === 'Setujui'
          ? 'Penolakan disposisi disetujui. Silakan tunjuk petugas pengganti.'
          : 'Pengajuan penolakan ditolak. Petugas tetap ditugaskan.'
      );
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setRejectBusyId(null);
    }
  };

  const handleToggleSpam = async () => {
    if (!selectedReport) return;
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/spam`,
        { method: 'PATCH', body: JSON.stringify({ isSpam: !selectedReport.isSpam }) }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      notifyOk(res.report.isSpam ? 'Tiket ditandai sebagai Spam.' : 'Tiket dipulihkan dari Spam.');
    } catch (err) {
      notifyErr((err as Error).message);
    }
  };

  const handleCloseCase = async () => {
    if (!selectedReport) return;
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/close`,
        { method: 'PATCH', body: JSON.stringify({ closed: !selectedReport.kasusDitutup }) }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      notifyOk(res.report.kasusDitutup ? 'Kasus laporan ditutup resmi.' : 'Kasus laporan dibuka kembali.');
    } catch (err) {
      notifyErr((err as Error).message);
    }
  };

  const handleReplyReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport || !reviewReply.trim() || reviewBusy) return;
    setReviewBusy(true);
    try {
      const res = await apiFetch<{ report: Report }>(
        `/api/reports/${encodeURIComponent(selectedReport.id)}/reviews/reply`,
        { method: 'POST', body: JSON.stringify({ komentar: reviewReply.trim() }) }
      );
      setReports((prev) => prev.map((r) => (r.id === res.report.id ? res.report : r)));
      setSelectedReport(res.report);
      setReviewReply('');
      notifyOk('Balasan ulasan warga berhasil dikirim.');
    } catch (err) {
      notifyErr((err as Error).message);
    } finally {
      setReviewBusy(false);
    }
  };

  const handleExportCsv = () => {
    const rows = dispStats?.officers || [];
    if (rows.length === 0) return;
    const headers = ['Nama Anggota', 'Diterima', 'Menunggu Konfirmasi', 'Ajukan Tolak', 'Tolak Disetujui'];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = `\uFEFF${[
      headers.map(esc).join(','),
      ...rows.map((r) => [r.userName, r.diterima, r.menungguKonfirmasi, r.ajukanTolak, r.tolakDisetujui].map(esc).join(',')),
    ].join('\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-disposisi-cs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-[520px] animate-pulse rounded-3xl border border-slate-200 bg-white" />
      </div>
    );
  }
  if (!user) return <Navigate to="/masuk" state={{ from: '/cs' }} replace />;
  if (user.role !== 'cs') return <Navigate to={getDashboardRouteForRole(user.role)} replace />;

  return (
    <div className="min-h-screen bg-[#eef2f0] pb-12">
      {/* Dedicated CS Command Top Header */}
      <header className="border-b border-emerald-900/20 bg-gradient-to-r from-[#071f1a] via-[#0b2f26] to-[#114235] text-white">
        <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/20 ring-1 ring-emerald-300/40">
                <Headset className="h-5 w-5 text-emerald-200" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-black tracking-wider text-emerald-950 uppercase">
                    {CS_STATUS_LABEL}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      adminOnline
                        ? 'bg-mint-400/20 text-mint-200 ring-1 ring-mint-400/40'
                        : 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${adminOnline ? 'bg-mint-300' : 'bg-amber-300'}`} />
                    {adminOnline ? 'Online' : 'Standby'}
                  </span>
                </div>
                <h1 className="mt-1 text-base font-extrabold tracking-tight sm:text-lg">
                  {user.namaLengkap} · Pusat Layanan &amp; Penanganan Seluruh Laporan
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full bg-white/10 p-0.5 text-[11px] font-bold ring-1 ring-white/15">
                {(['online', 'auto', 'standby'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={presenceBusy}
                    onClick={() => void handleSetPresence(m)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 capitalize transition-colors ${
                      presenceMode === m ? 'bg-emerald-400 text-emerald-950' : 'text-emerald-100 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshAll()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/15 hover:bg-white/20"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
              <Link
                to="/pengaturan"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/15 hover:bg-white/20"
              >
                <Settings className="h-3.5 w-3.5" />
                Akun
              </Link>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-rose-500/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Chat Menunggu', val: kpi.waitingChats, tone: kpi.waitingChats > 0 ? 'text-amber-300' : 'text-white' },
              { label: 'Chat Aktif', val: kpi.activeChats, tone: 'text-mint-300' },
              { label: 'Pesan Belum Dibaca', val: kpi.unreadChats, tone: kpi.unreadChats > 0 ? 'text-amber-300' : 'text-white' },
              { label: 'Aduan Aktif', val: kpi.activeReportsCount, tone: 'text-white' },
              { label: 'Darurat Aktif', val: kpi.urgentReports, tone: kpi.urgentReports > 0 ? 'text-rose-300' : 'text-white' },
              { label: 'Tolak Disposisi', val: kpi.pendingRejects, tone: kpi.pendingRejects > 0 ? 'text-amber-300' : 'text-white' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-xs"
              >
                <p className="text-[10px] font-semibold text-emerald-200/80 uppercase">{item.label}</p>
                <p className={`mt-0.5 font-mono text-lg font-black ${item.tone}`}>{item.val}</p>
              </div>
            ))}
          </div>

          {/* Horizontal Helpdesk Tabs */}
          <nav className="mt-4 flex flex-wrap items-center gap-2">
            {[
              { id: 'chat' as const, label: 'Live Chat Masuk', icon: MessageSquare, badge: kpi.unreadChats || kpi.waitingChats },
              { id: 'laporan' as const, label: 'Semua Pengaduan Masyarakat', icon: Inbox, badge: kpi.activeReportsCount },
              { id: 'rekap' as const, label: 'Rekap & Performa CS', icon: Sparkles, badge: kpi.pendingRejects },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setView(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-t-2xl px-4 py-2.5 text-xs font-extrabold transition-colors ${
                    active
                      ? 'bg-[#eef2f0] text-emerald-950 shadow-sm'
                      : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                        active ? 'bg-emerald-700 text-white' : 'bg-amber-400 text-emerald-950'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pt-5 sm:px-6">
        {(statusNotice || errorNotice) && (
          <div
            className={`mb-4 flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
              errorNotice
                ? 'border-rose-300 bg-rose-50 text-rose-900'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
            }`}
          >
            <span>{errorNotice || statusNotice}</span>
            <button
              type="button"
              onClick={() => {
                setStatusNotice('');
                setErrorNotice('');
              }}
              className="cursor-pointer rounded-full p-1 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* ==================== VIEW 1: LIVE CHAT OMNICHANNEL ==================== */}
        {view === 'chat' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Chat Queue */}
            <aside className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-4 lg:max-h-[760px]">
              <div className="space-y-2.5 pb-3 border-b border-slate-100">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder="Cari nama pelapor, pesan, kelurahan..."
                    className="field py-2 pl-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={chatFilterStatus}
                    onChange={(e) => setChatFilterStatus(e.target.value as typeof chatFilterStatus)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="aktif_all">Menunggu &amp; Aktif</option>
                    <option value="menunggu">Menunggu</option>
                    <option value="aktif">Aktif</option>
                    <option value="ditutup">Arsip Ditutup</option>
                  </select>
                  <select
                    value={chatFilterTarget}
                    onChange={(e) => setChatFilterTarget(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Tujuan</option>
                    <option value="Kecamatan">Kecamatan</option>
                    {KELURAHAN_LIST.map((k) => (
                      <option key={k} value={k}>
                        Kel. {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                {filteredSessions.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    Belum ada percakapan sesuai filter.
                  </p>
                ) : (
                  filteredSessions.map((sess) => {
                    const active = selectedSessionId === sess.sessionId;
                    const st = sess.status || 'menunggu';
                    return (
                      <button
                        key={sess.sessionId}
                        type="button"
                        onClick={() => setSelectedSessionId(sess.sessionId)}
                        className={`w-full cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/80 shadow-sm'
                            : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-slate-900">
                              {sess.wargaName}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                                  sess.targetType === 'kelurahan'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {sess.targetType === 'kelurahan' && sess.targetKelurahan
                                  ? `Kel. ${sess.targetKelurahan}`
                                  : 'Kecamatan'}
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  st === 'menunggu'
                                    ? 'bg-amber-100 text-amber-900'
                                    : st === 'ditutup'
                                      ? 'bg-slate-200 text-slate-600'
                                      : 'bg-sky-100 text-sky-900'
                                }`}
                              >
                                {st}
                              </span>
                            </div>
                          </div>
                          {sess.unreadByAdmin > 0 && (
                            <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
                              {sess.unreadByAdmin}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-600">
                          {sess.lastMessageText || 'Belum ada pesan'}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatDateIndo(sess.lastMessageAt, true)}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Chat Conversation Pane */}
            <section className="flex flex-col rounded-3xl border border-slate-200/80 bg-white shadow-sm lg:col-span-8 lg:min-h-[680px] lg:max-h-[760px]">
              {!selectedSession ? (
                <div className="flex flex-1 flex-col items-center justify-center p-10 text-center text-slate-500">
                  <Headset className="h-12 w-12 text-emerald-300" />
                  <p className="mt-3 text-sm font-bold text-slate-800">
                    Pilih percakapan di sebelah kiri
                  </p>
                  <p className="mt-1 text-xs">
                    Semua pesan warga untuk Kecamatan maupun 4 Kelurahan masuk langsung ke meja CS ini.
                  </p>
                </div>
              ) : (
                <>
                  {/* Conversation Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-5 py-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-extrabold text-slate-900">
                          {selectedSession.wargaName}
                        </h2>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                          {selectedSession.targetType === 'kelurahan' && selectedSession.targetKelurahan
                            ? `Kel. ${selectedSession.targetKelurahan}`
                            : 'Kecamatan Mandalajati'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {selectedSession.wargaEmail || 'Pengunjung tanpa email'} · Status:{' '}
                        <strong className="uppercase">{selectedSession.status || 'menunggu'}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedSession.status === 'menunggu' && (
                        <button
                          type="button"
                          disabled={chatBusy}
                          onClick={() => void handleAcceptChat()}
                          className="cursor-pointer rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                        >
                          Terima Chat
                        </button>
                      )}
                      {selectedSession.status !== 'ditutup' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConvertKel(selectedSession.targetKelurahan || 'Jatihandap');
                              setShowConvertModal(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                          >
                            <FilePlus2 className="h-3.5 w-3.5" />
                            Jadikan Laporan
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowFollowUpModal(true)}
                            className="cursor-pointer rounded-full border border-sky-300 bg-sky-50 px-3 py-1.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
                          >
                            Follow Up
                          </button>
                          <button
                            type="button"
                            disabled={chatBusy}
                            onClick={() => void handleCloseChat()}
                            className="cursor-pointer rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                          >
                            Tutup
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={chatBusy}
                        onClick={() => void handleDeleteChatSession()}
                        title="Hapus sesi chat"
                        className="cursor-pointer rounded-full border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Messages */}
                  <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
                    {chatMessages.map((msg) => {
                      const isCsMsg = msg.senderRole === 'admin';
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isCsMsg ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`group relative max-w-[82%] rounded-2xl px-4 py-2.5 text-xs shadow-xs ${
                              isCsMsg
                                ? 'bg-emerald-800 text-white'
                                : 'border border-slate-200 bg-white text-slate-800'
                            }`}
                          >
                            <p
                              className={`text-[10px] font-bold ${
                                isCsMsg ? 'text-emerald-200' : 'text-emerald-800'
                              }`}
                            >
                              {msg.senderName}
                            </p>
                            {msg.imageUrl && (
                              <img
                                src={msg.imageUrl}
                                alt="Lampiran chat"
                                className="mt-1.5 max-h-56 rounded-xl object-cover"
                              />
                            )}
                            {msg.text && <p className="mt-1 whitespace-pre-line leading-relaxed">{msg.text}</p>}
                            <div className="mt-1 flex items-center justify-end gap-2 text-[9px] opacity-70">
                              <span>{formatDateIndo(msg.timestamp, true)}</span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteChatMessage(msg.id)}
                                className="cursor-pointer opacity-0 group-hover:opacity-100 hover:underline"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={msgsEndRef} />
                  </div>

                  {/* Reply Composer */}
                  {selectedSession.status === 'ditutup' ? (
                    <div className="border-t border-slate-200 px-5 py-3 text-center text-xs font-semibold text-slate-500">
                      Percakapan telah ditutup dan masuk arsip.
                    </div>
                  ) : (
                    <div className="border-t border-slate-200 p-3 sm:p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setShowQuickReplies((v) => !v)}
                          className="cursor-pointer text-[11px] font-bold text-emerald-800 hover:underline"
                        >
                          {showQuickReplies ? 'Sembunyikan Template Jawaban Cepat' : 'Tampilkan Template Jawaban Cepat'}
                        </button>
                        {chatImage && (
                          <button
                            type="button"
                            onClick={() => setChatImage('')}
                            className="cursor-pointer text-[11px] font-semibold text-rose-700 hover:underline"
                          >
                            Hapus foto lampiran
                          </button>
                        )}
                      </div>
                      {showQuickReplies && (
                        <LiveChatQuickReplies
                          canManage
                          onSelect={(txt) => setChatInput((prev) => (prev ? `${prev}\n${txt}` : txt))}
                        />
                      )}
                      {chatImage && (
                        <img
                          src={chatImage}
                          alt="Pratinjau lampiran"
                          className="h-16 w-16 rounded-xl border border-slate-200 object-cover"
                        />
                      )}
                      <form onSubmit={(e) => void handleSendChat(e)} className="flex items-center gap-2">
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handlePickChatPhoto(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-emerald-800 hover:bg-emerald-50"
                          title="Lampirkan foto"
                        >
                          <ImagePlus className="h-4 w-4" />
                        </button>
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          placeholder="Tulis balasan resmi Customer Service..."
                          className="field flex-1 py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={chatSending || (!chatInput.trim() && !chatImage)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Kirim
                        </button>
                      </form>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* ==================== VIEW 2: SEMUA PENGADUAN MASYARAKAT ==================== */}
        {view === 'laporan' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Reports Queue */}
            <aside className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm lg:col-span-4 lg:max-h-[780px]">
              <div className="space-y-2 pb-3 border-b border-slate-100">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Cari tiket, judul, lokasi, pelapor..."
                    className="field py-2 pl-9 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={filterKel}
                    onChange={(e) => setFilterKel(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Kelurahan</option>
                    {KELURAHAN_LIST.map((k) => (
                      <option key={k} value={k}>
                        Kel. {k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterUrg}
                    onChange={(e) => setFilterUrg(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="Semua">Semua Urgensi</option>
                    {URGENSI_LIST.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  value={filterTahap}
                  onChange={(e) => setFilterTahap(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="Aktif">Semua Laporan Aktif</option>
                  <option value="Semua">Semua (Aktif + Selesai)</option>
                  <option value="MenungguTolak">Menunggu Persetujuan Tolak ({kpi.pendingRejects})</option>
                  {TAHAPAN_TRANSPARANSI.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                  <option value="Spam">Terdeteksi Spam</option>
                </select>
              </div>

              <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                {filteredReports.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    Tidak ada laporan sesuai filter.
                  </p>
                ) : (
                  filteredReports.map((rep) => {
                    const active = selectedReport?.id === rep.id;
                    const sla = computeReportSla(rep);
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => setSelectedReport(rep)}
                        className={`w-full cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/80 shadow-sm'
                            : 'border-slate-200/80 bg-slate-50/60 hover:bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-mono text-xs font-extrabold text-emerald-900">
                            {rep.ticketNumber}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {rep.isSpam && (
                              <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                SPAM
                              </span>
                            )}
                            {hasPendingRejection(rep) && (
                              <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-950">
                                TOLAK DISP.
                              </span>
                            )}
                            {sla.state !== 'completed' && !rep.isSpam && (
                              <span
                                className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                  sla.state === 'overdue'
                                    ? 'bg-rose-100 text-rose-800'
                                    : sla.state === 'warning'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {sla.shortLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 line-clamp-1 text-xs font-bold text-slate-900">{rep.judul}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Kel. {rep.kelurahan} · {rep.urgensi} · {rep.tahap}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Report Detail Workbench */}
            <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm lg:col-span-8 space-y-5">
              {!selectedReport ? (
                <div className="flex min-h-[420px] flex-col items-center justify-center text-slate-500">
                  <Inbox className="h-12 w-12 text-emerald-300" />
                  <p className="mt-2 text-sm font-bold text-slate-800">Pilih laporan untuk ditangani</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-black text-emerald-900">
                          {selectedReport.ticketNumber}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                          Kel. {selectedReport.kelurahan}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                          {selectedReport.urgensi}
                        </span>
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                          {selectedReport.kasusDitutup ? 'Kasus Ditutup' : selectedReport.tahap}
                        </span>
                      </div>
                      <h2 className="mt-2 text-base font-extrabold text-slate-900">
                        {selectedReport.judul}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Pelapor: <strong>{selectedReport.isAnonim ? 'Anonim' : selectedReport.namaPelapor}</strong> ·{' '}
                        {selectedReport.lokasi} · {formatDateIndo(selectedReport.createdAt, true)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Link
                        to={`/cek-status/${encodeURIComponent(selectedReport.ticketNumber)}`}
                        className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        Cek Status
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleToggleSpam()}
                        className="cursor-pointer rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                      >
                        {selectedReport.isSpam ? 'Bukan Spam' : 'Tandai Spam'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCloseCase()}
                        className="cursor-pointer rounded-full border border-slate-800 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                      >
                        {selectedReport.kasusDitutup ? 'Buka Kasus' : 'Tutup Kasus'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-slate-700">
                    <p className="whitespace-pre-line leading-relaxed">{selectedReport.isiLaporan}</p>
                    {(selectedReport.fotoUrls?.length || selectedReport.fotoUrl) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {(selectedReport.fotoUrls?.length
                          ? selectedReport.fotoUrls
                          : selectedReport.fotoUrl
                            ? [selectedReport.fotoUrl]
                            : []
                        ).map((src, i) => (
                          <img
                            key={i}
                            src={src}
                            alt={`Bukti ${i + 1}`}
                            className="h-28 w-36 rounded-2xl border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Disposisi & Persetujuan Tolak */}
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-emerald-950">
                          Disposisi Petugas Lapangan
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {selectedReport.assignedNames?.length
                            ? `Ditugaskan ke: ${selectedReport.assignedNames.join(', ')}`
                            : 'Belum ada petugas yang ditugaskan.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Boolean(selectedReport.assignedUserIds?.length) && !selectedReport.kasusDitutup && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowCancelDisp((v) => !v);
                              setShowDisposisiPicker(false);
                            }}
                            className="cursor-pointer rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                          >
                            {showCancelDisp ? 'Batal' : 'Batalkan Disposisi'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowDisposisiPicker((v) => !v);
                            setShowCancelDisp(false);
                          }}
                          className="cursor-pointer rounded-full border border-emerald-300 bg-white px-3 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
                        >
                          {showDisposisiPicker ? 'Tutup Pilihan' : 'Pilih Disposisi'}
                        </button>
                        {showDisposisiPicker && (
                          <button
                            type="button"
                            disabled={assignBusy}
                            onClick={() => void handleSaveAssign()}
                            className="cursor-pointer rounded-full bg-emerald-800 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-900"
                          >
                            Simpan Disposisi
                          </button>
                        )}
                      </div>
                    </div>

                    {showCancelDisp && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-2">
                        <input
                          type="text"
                          value={cancelDispReason}
                          onChange={(e) => setCancelDispReason(e.target.value)}
                          placeholder="Alasan pembatalan (opsional)"
                          className="field py-1.5 text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={assignBusy}
                            onClick={() => void handleCancelDisp()}
                            className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700"
                          >
                            Ya, Batalkan Disposisi
                          </button>
                        </div>
                      </div>
                    )}

                    {showDisposisiPicker && (
                      <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                        {officers.map((ag) => {
                          const checked = assignedIds.includes(ag.id);
                          return (
                            <label
                              key={ag.id}
                              className={`flex cursor-pointer items-center gap-2 rounded-xl border p-2 text-xs ${
                                checked ? 'border-emerald-600 bg-white' : 'border-slate-200 bg-white/80'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setAssignedIds((prev) =>
                                    e.target.checked
                                      ? Array.from(new Set([...prev, ag.id]))
                                      : prev.filter((id) => id !== ag.id)
                                  )
                                }
                                className="h-4 w-4 accent-emerald-700"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-bold text-slate-900">{ag.namaLengkap}</p>
                                <p className="truncate text-[10px] text-slate-500">
                                  {ag.unitTugas || ag.kelurahan || 'Satgas Linmas'}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {selectedReport.dispositionResponses &&
                      Object.values(selectedReport.dispositionResponses).map((resp) => {
                        const isPending =
                          resp.status === 'Ditolak' &&
                          (!resp.approvalStatus || resp.approvalStatus === 'Menunggu');
                        return (
                          <div
                            key={`${resp.userId}-${resp.respondedAt}`}
                            className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${
                              isPending
                                ? 'border-amber-300 bg-amber-50 text-amber-950'
                                : resp.status === 'Diterima'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                  : 'border-rose-200 bg-rose-50 text-rose-900'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span>
                                <strong>{resp.userName}</strong> —{' '}
                                {isPending
                                  ? 'Ajukan Tolak (Menunggu Persetujuan)'
                                  : resp.status === 'Ditolak'
                                    ? `Tolak ${resp.approvalStatus || ''}`
                                    : resp.status}
                              </span>
                              <span className="text-[10px] opacity-70">
                                {formatDateIndo(resp.respondedAt, true)}
                              </span>
                            </div>
                            {resp.reason && <p>Alasan: {resp.reason}</p>}
                            {isPending && (
                              <div className="flex flex-col gap-1.5 pt-1 sm:flex-row">
                                <input
                                  type="text"
                                  value={rejectNotes[resp.userId] || ''}
                                  onChange={(e) =>
                                    setRejectNotes((prev) => ({
                                      ...prev,
                                      [resp.userId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Catatan keputusan CS (opsional)"
                                  className="field flex-1 py-1 text-[11px]"
                                />
                                <button
                                  type="button"
                                  disabled={rejectBusyId === resp.userId}
                                  onClick={() => void handleRejectDecision(resp.userId, 'Setujui')}
                                  className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-[10px] font-bold text-white hover:bg-rose-700"
                                >
                                  Setujui &amp; Lepas
                                </button>
                                <button
                                  type="button"
                                  disabled={rejectBusyId === resp.userId}
                                  onClick={() => void handleRejectDecision(resp.userId, 'Tolak')}
                                  className="cursor-pointer rounded-full bg-emerald-700 px-3 py-1 text-[10px] font-bold text-white hover:bg-emerald-800"
                                >
                                  Tolak (Tetap Tugas)
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>

                  {/* Update Progres */}
                  {!selectedReport.kasusDitutup && (
                    <form
                      onSubmit={(e) => void handleUpdateProgress(e)}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                    >
                      <p className="text-xs font-extrabold text-slate-900">
                        Update Tahap / Progres Laporan
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <select
                          value={nextTahap}
                          onChange={(e) => setNextTahap(e.target.value as TahapLaporan)}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                        >
                          {TAHAPAN_TRANSPARANSI.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={progressNote}
                          onChange={(e) => setProgressNote(e.target.value)}
                          placeholder="Catatan tindak lanjut CS..."
                          className="field py-2 text-xs sm:col-span-2"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={progressBusy}
                        className="cursor-pointer rounded-full bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-60"
                      >
                        {progressBusy ? 'Menyimpan...' : 'Simpan Progres'}
                      </button>
                    </form>
                  )}

                  {/* Balas Ulasan Warga */}
                  {Array.isArray(selectedReport.reviews) && selectedReport.reviews.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
                      <p className="text-xs font-extrabold text-slate-900">Ulasan Warga</p>
                      <div className="space-y-1.5 text-xs">
                        {selectedReport.reviews.map((rv) => (
                          <div key={rv.id} className="rounded-xl bg-slate-50 px-3 py-2">
                            <p className="font-bold text-slate-800">
                              {rv.authorName}{' '}
                              <span className="text-[10px] font-medium text-slate-500">
                                ({rv.authorRole})
                              </span>
                            </p>
                            <p className="text-slate-600">{rv.komentar}</p>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={(e) => void handleReplyReview(e)} className="flex gap-2">
                        <input
                          type="text"
                          value={reviewReply}
                          onChange={(e) => setReviewReply(e.target.value)}
                          placeholder="Balas ulasan warga sebagai CS..."
                          className="field flex-1 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={reviewBusy || !reviewReply.trim()}
                          className="cursor-pointer rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          Balas
                        </button>
                      </form>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {/* ==================== VIEW 3: REKAP & PERFORMA CS ==================== */}
        {view === 'rekap' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Disposisi Diterima', val: dispStats?.summary.totalDiterima ?? 0, icon: CheckCircle2, cls: 'text-emerald-700' },
                { label: 'Menunggu Konfirmasi', val: dispStats?.summary.totalMenungguKonfirmasi ?? 0, icon: UserCheck, cls: 'text-sky-700' },
                { label: 'Menunggu Persetujuan Tolak', val: dispStats?.summary.totalMenungguApprovalTolak ?? 0, icon: ShieldAlert, cls: 'text-amber-700' },
                { label: 'Tolak Disetujui', val: dispStats?.summary.totalTolakDisetujui ?? 0, icon: XCircle, cls: 'text-rose-700' },
                { label: 'Tolak Ditolak', val: dispStats?.summary.totalTolakDitolak ?? 0, icon: Archive, cls: 'text-slate-700' },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <Icon className={`h-5 w-5 ${s.cls}`} />
                    <p className="mt-2 font-mono text-2xl font-black text-slate-900">{s.val}</p>
                    <p className="text-[11px] font-semibold text-slate-500">{s.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Rekap Respon Disposisi per Anggota (Seluruh Wilayah)
                </h2>
                <button
                  type="button"
                  disabled={!dispStats?.officers?.length}
                  onClick={handleExportCsv}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                      <th className="py-2 pr-3">Nama Anggota</th>
                      <th className="py-2 px-3 text-center">Diterima</th>
                      <th className="py-2 px-3 text-center">Menunggu</th>
                      <th className="py-2 px-3 text-center">Ajukan Tolak</th>
                      <th className="py-2 pl-3 text-center">Tolak Disetujui</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dispStats?.officers || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          Belum ada data respons disposisi.
                        </td>
                      </tr>
                    ) : (
                      (dispStats?.officers || []).map((row) => (
                        <tr key={row.userId} className="border-b border-slate-100 last:border-0">
                          <td className="py-2.5 pr-3 font-bold text-slate-900">{row.userName}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-emerald-700">{row.diterima}</td>
                          <td className="py-2.5 px-3 text-center text-slate-700">{row.menungguKonfirmasi}</td>
                          <td className="py-2.5 px-3 text-center text-amber-800">{row.ajukanTolak}</td>
                          <td className="py-2.5 pl-3 text-center text-rose-700">{row.tolakDisetujui}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modal: Convert Live Chat to Report */}
      {showConvertModal && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => void handleConvertChat(e)}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-3"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Konversi Chat ke Tiket Laporan Resmi
            </h3>
            <input
              type="text"
              required
              value={convertJudul}
              onChange={(e) => setConvertJudul(e.target.value)}
              placeholder="Judul laporan..."
              className="field text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={convertKel}
                onChange={(e) => setConvertKel(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {KELURAHAN_LIST.map((k) => (
                  <option key={k} value={k}>
                    Kel. {k}
                  </option>
                ))}
              </select>
              <select
                value={convertUrgensi}
                onChange={(e) => setConvertUrgensi(e.target.value as Urgensi)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                {URGENSI_LIST.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={convertLokasi}
              onChange={(e) => setConvertLokasi(e.target.value)}
              placeholder="Alamat / lokasi kejadian"
              className="field text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConvertModal(false)}
                className="cursor-pointer rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={convertBusy}
                className="cursor-pointer rounded-full bg-emerald-800 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-900"
              >
                {convertBusy ? 'Membuat...' : 'Buat Tiket'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Follow Up Report from Chat */}
      {showFollowUpModal && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={(e) => void handleFollowUp(e)}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-3"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Follow Up Tiket dari Live Chat
            </h3>
            <input
              type="text"
              value={followUpTicket}
              onChange={(e) => setFollowUpTicket(e.target.value)}
              placeholder="Nomor Tiket (opsional jika otomatis terdeteksi)"
              className="field text-xs"
            />
            <textarea
              rows={3}
              value={followUpNote}
              onChange={(e) => setFollowUpNote(e.target.value)}
              placeholder="Catatan follow up CS..."
              className="field text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowFollowUpModal(false)}
                className="cursor-pointer rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={followUpBusy}
                className="cursor-pointer rounded-full bg-sky-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-sky-800"
              >
                {followUpBusy ? 'Mengirim...' : 'Kirim Follow Up'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
