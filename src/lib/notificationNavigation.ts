import { getDashboardRouteForRole } from './api';
import type { ReportNotification, UserRole } from '../types';

export interface NotificationNavState {
  focusTab?: string;
  focusReportId?: string;
  focusItemId?: string;
  focusChannel?: 'group' | 'direct';
  focusPeerName?: string;
  navNonce: number;
}

export interface NotificationNavTarget {
  pathname: string;
  search: string;
  url: string;
  state: NotificationNavState;
}

export function resolveNotificationTarget(
  notif: ReportNotification,
  role?: UserRole
): NotificationNavTarget {
  const base = getDashboardRouteForRole(role);
  const navNonce = Date.now();
  const ticket = (notif.ticketNumber || '').trim().toUpperCase();
  const rid = notif.reportId || '';

  const build = (pathname: string, params: Record<string, string | undefined>, state: Omit<NotificationNavState, 'navNonce'>): NotificationNavTarget => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) sp.set(k, v);
    });
    const qs = sp.toString();
    const search = qs ? `?${qs}` : '';
    return {
      pathname,
      search,
      url: `${pathname}${search}`,
      state: { ...state, navNonce },
    };
  };

  if (notif.type === 'internal_chat') {
    if (ticket === 'LIVE CHAT') {
      if (role === 'super_admin') {
        return build(
          '/admin',
          { tab: 'chat', sessionId: rid || undefined },
          { focusTab: 'chat', focusItemId: rid || undefined }
        );
      }
      return build('/layanan-pengaduan-langsung', {}, {});
    }
    const isGroup = ticket === 'GRUP';
    const focusChannel: 'group' | 'direct' = isGroup ? 'group' : 'direct';
    const focusPeerName = !isGroup && notif.actorName ? notif.actorName : undefined;
    if (role === 'anggota') {
      return build(
        '/anggota',
        { tab: 'chat_pimpinan', channel: focusChannel, peerName: focusPeerName },
        { focusTab: 'chat_pimpinan', focusItemId: rid || undefined, focusChannel, focusPeerName }
      );
    }
    return build(
      base,
      { tab: 'koordinasi', channel: focusChannel, peerName: focusPeerName },
      { focusTab: 'koordinasi', focusItemId: rid || undefined, focusChannel, focusPeerName }
    );
  }

  if (notif.type === 'attendance_dinas_luar') {
    return build(base, { tab: 'absensi' }, { focusTab: 'absensi' });
  }

  if (notif.type === 'leave' || ticket === 'IZIN' || rid.startsWith('lve-')) {
    return build(base, { tab: 'izin' }, { focusTab: 'izin', focusItemId: rid || undefined });
  }

  if (notif.type === 'event' || ticket === 'ACARA' || rid.startsWith('evt-')) {
    if (role === 'anggota') {
      return build('/anggota', { tab: 'absensi' }, { focusTab: 'absensi', focusItemId: rid || undefined });
    }
    return build(base, { tab: 'acara' }, { focusTab: 'acara', focusItemId: rid || undefined });
  }

  if (ticket === 'PATROLI' || rid.startsWith('ptr-')) {
    if (role === 'anggota') {
      return build('/anggota', { tab: 'patroli' }, { focusTab: 'patroli', focusItemId: rid || undefined });
    }
    return build(base, { tab: 'kinerja' }, { focusTab: 'kinerja', focusItemId: rid || undefined });
  }

  if (ticket === 'INFO KHUSUS' || rid.startsWith('ann-')) {
    if (role === 'admin_kelurahan') {
      return build(base, { tab: 'laporan' }, { focusTab: 'laporan' });
    }
    return build(base, { tab: 'info_khusus' }, { focusTab: 'info_khusus', focusItemId: rid || undefined });
  }

  if (rid.startsWith('emg-') || (notif.type === 'emergency' && !ticket.startsWith('SMJ-'))) {
    if (role === 'super_admin') {
      return build('/admin', { tab: 'darurat' }, { focusTab: 'darurat' });
    }
    if (role === 'anggota') {
      return build('/anggota', { tab: 'pengaduan' }, { focusTab: 'pengaduan' });
    }
    return build(base, { tab: 'laporan' }, { focusTab: 'laporan' });
  }

  // Default: report-based notification (SMJ-...)
  return build(
    base,
    rid ? { reportId: rid } : {},
    { focusReportId: rid || undefined }
  );
}

export function getNotificationBadgeHeading(notif: ReportNotification): string {
  const ticket = (notif.ticketNumber || '').trim().toUpperCase();
  const rid = notif.reportId || '';
  if (notif.type === 'internal_chat') {
    if (ticket === 'LIVE CHAT') return 'Chat Layanan Langsung';
    return ticket === 'GRUP' ? 'Chat Grup Koordinasi' : 'Chat Pribadi';
  }
  if (notif.type === 'attendance_dinas_luar') {
    return 'Absensi Dinas Luar';
  }
  if (notif.type === 'leave' || ticket === 'IZIN' || rid.startsWith('lve-')) {
    return 'Pengajuan & Status Izin';
  }
  if (notif.type === 'event' || ticket === 'ACARA' || rid.startsWith('evt-')) {
    return 'Penugasan Acara Khusus';
  }
  if (ticket === 'PATROLI' || rid.startsWith('ptr-')) {
    return 'Temuan Patroli Rutin';
  }
  if (ticket === 'INFO KHUSUS' || rid.startsWith('ann-')) {
    return 'Informasi Khusus';
  }
  if (rid.startsWith('emg-') || (notif.type === 'emergency' && !ticket.startsWith('SMJ-'))) {
    return 'Siaga Darurat Massal';
  }
  return `${notif.ticketNumber} · ${notif.tahap}`;
}

export function getNotificationActionLabel(notif: ReportNotification, role?: UserRole): string {
  const ticket = (notif.ticketNumber || '').trim().toUpperCase();
  const rid = notif.reportId || '';
  if (notif.type === 'internal_chat') {
    return ticket === 'LIVE CHAT' ? 'Buka Live Chat' : 'Buka Chat';
  }
  if (notif.type === 'attendance_dinas_luar') return 'Buka Absensi';
  if (notif.type === 'leave' || ticket === 'IZIN' || rid.startsWith('lve-')) return 'Buka Halaman Izin';
  if (notif.type === 'event' || ticket === 'ACARA' || rid.startsWith('evt-')) {
    return role === 'anggota' ? 'Buka Absen Acara' : 'Buka Penugasan Acara';
  }
  if (ticket === 'PATROLI' || rid.startsWith('ptr-')) return 'Buka Patroli';
  if (ticket === 'INFO KHUSUS' || rid.startsWith('ann-')) return 'Buka Info Khusus';
  if (rid.startsWith('emg-')) return 'Lihat Instruksi';
  return role === 'anggota' ? 'Buka Tugas' : 'Lihat Laporan';
}
