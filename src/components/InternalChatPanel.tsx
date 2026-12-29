import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCheck,
  ChevronDown,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Minimize2,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, compressImageFile } from '../lib/api';
import type {
  InternalChatGroupInfo,
  InternalChatMessage,
  InternalChatParticipant,
  InternalChatThreadMeta,
  UserRole,
} from '../types';
import { ModalPortal } from './ModalPortal';
import { useConfirm } from './ConfirmProvider';

interface BootstrapResponse {
  canUseGroup: boolean;
  group: InternalChatGroupInfo | null;
  groups?: InternalChatGroupInfo[];
  contacts: InternalChatParticipant[];
  totalUnread: number;
}

type SelectedConversation =
  | { type: 'group'; key: string }
  | { type: 'direct'; peerId: string };

interface InternalChatPanelProps {
  onUnreadChange?: (count: number) => void;
  focusChannel?: 'group' | 'direct';
  focusPeerName?: string;
  focusNonce?: number;
}

function getRoleBadge(role: UserRole, kelurahan?: string) {
  if (role === 'super_admin') {
    return {
      label: 'Super Admin',
      short: 'Kecamatan',
      cls: 'bg-ink-950 text-mint-300 border-ink-800',
    };
  }
  if (role === 'admin_kelurahan') {
    return {
      label: kelurahan ? `Admin ${kelurahan}` : 'Admin Kelurahan',
      short: kelurahan || 'Kelurahan',
      cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    };
  }
  return {
    label: kelurahan ? `Anggota · ${kelurahan}` : 'Anggota',
    short: kelurahan || 'Satgas',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatClock(iso?: string): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(new Date(iso))
      .replace('.', ':');
  } catch {
    return '';
  }
}

function getDayKeyWib(iso: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(iso));
    return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}-${parts.find((p) => p.type === 'day')?.value}`;
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDayLabel(iso: string): string {
  const key = getDayKeyWib(iso);
  const today = getDayKeyWib(new Date().toISOString());
  const yesterday = getDayKeyWib(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return 'Hari Ini';
  if (key === yesterday) return 'Kemarin';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return key;
  }
}

export function InternalChatPanel({
  onUnreadChange,
  focusChannel,
  focusPeerName,
  focusNonce,
}: InternalChatPanelProps) {
  const { user, subscribeWsEvent, notifications, markNotificationsReadBy } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const isAdminKel = user?.role === 'admin_kelurahan';

  const [canUseGroup, setCanUseGroup] = useState(false);
  const [group, setGroup] = useState<InternalChatGroupInfo | null>(null);
  const [groups, setGroups] = useState<InternalChatGroupInfo[]>([]);
  const [contacts, setContacts] = useState<InternalChatParticipant[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [contactFilter, setContactFilter] = useState<'all' | 'anggota' | 'admin'>('all');

  const [selected, setSelected] = useState<SelectedConversation | null>(null);
  const [messages, setMessages] = useState<InternalChatMessage[]>([]);
  const [threadMeta, setThreadMeta] = useState<InternalChatThreadMeta | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [showGroupMembers, setShowGroupMembers] = useState(false);

  const [draftText, setDraftText] = useState('');
  const [draftImage, setDraftImage] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [confirmClearThread, setConfirmClearThread] = useState(false);
  const [clearingThread, setClearingThread] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [pendingNewCount, setPendingNewCount] = useState(0);
  const [scrollMode, setScrollMode] = useState<'chat' | 'web'>('chat');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    document.body.classList.add('chat-fullpage-mode');
    return () => {
      document.body.classList.remove('chat-fullpage-mode');
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const savedMessagesScrollTopRef = useRef<number | null>(null);
  const savedListScrollTopRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const selectedRef = useRef<SelectedConversation | null>(null);
  const isAtBottomRef = useRef(true);
  selectedRef.current = selected;

  const switchScrollMode = useCallback((nextMode: 'chat' | 'web') => {
    if (nextMode === 'web') {
      if (messagesContainerRef.current) {
        savedMessagesScrollTopRef.current = messagesContainerRef.current.scrollTop;
      }
      if (listContainerRef.current) {
        savedListScrollTopRef.current = listContainerRef.current.scrollTop;
      }
      setScrollMode('web');
      return;
    }
    setScrollMode('chat');
    window.requestAnimationFrame(() => {
      if (messagesContainerRef.current && savedMessagesScrollTopRef.current !== null) {
        messagesContainerRef.current.scrollTop = savedMessagesScrollTopRef.current;
      }
      if (listContainerRef.current && savedListScrollTopRef.current !== null) {
        listContainerRef.current.scrollTop = savedListScrollTopRef.current;
      }
    });
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    savedMessagesScrollTopRef.current = container.scrollTop;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const atBottom = distanceFromBottom <= 80;
    isAtBottomRef.current = atBottom;
    setIsScrolledUp(!atBottom);
    if (atBottom) {
      setPendingNewCount(0);
    }
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    isAtBottomRef.current = true;
    setIsScrolledUp(false);
    setPendingNewCount(0);
    window.requestAnimationFrame(() => {
      const container = messagesContainerRef.current;
      if (!container) return;
      container.scrollTo({
        top: container.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }, []);

  const loadBootstrap = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingList(true);
      try {
        const res = await apiFetch<BootstrapResponse>('/api/internal-chat/bootstrap', {
          cache: 'no-store',
        });
        const nextGroups = Array.isArray(res.groups)
          ? res.groups
          : res.group
            ? [res.group]
            : [];
        setCanUseGroup(Boolean(res.canUseGroup) && nextGroups.length > 0);
        setGroups(nextGroups);
        setGroup(nextGroups[0] || res.group || null);
        setContacts(Array.isArray(res.contacts) ? res.contacts : []);
        onUnreadChange?.(Number(res.totalUnread) || 0);

        // Auto-select first group on desktop when nothing selected yet
        if (
          !silent &&
          !selectedRef.current &&
          typeof window !== 'undefined' &&
          window.innerWidth >= 1024
        ) {
          if (nextGroups.length > 0) {
            setSelected({ type: 'group', key: nextGroups[0].channelKey });
          } else if (res.contacts && res.contacts.length > 0) {
            setSelected({ type: 'direct', peerId: res.contacts[0].id });
          }
        }
      } catch (err) {
        if (!silent) setErrorMsg((err as Error).message);
      } finally {
        if (!silent) setLoadingList(false);
      }
    },
    [onUnreadChange]
  );

  const loadMessages = useCallback(
    async (conv: SelectedConversation, silent = false) => {
      if (!silent) setLoadingMessages(true);
      setErrorMsg('');
      try {
        const qs =
          conv.type === 'group'
            ? `type=group&channelKey=${encodeURIComponent(conv.key)}`
            : `type=direct&peerId=${encodeURIComponent(conv.peerId)}`;
        const res = await apiFetch<{
          messages: InternalChatMessage[];
          threadMeta: InternalChatThreadMeta | null;
        }>(`/api/internal-chat/messages?${qs}`, { cache: 'no-store' });
        setMessages(Array.isArray(res.messages) ? res.messages : []);
        setThreadMeta(res.threadMeta || null);
        if (!silent || isAtBottomRef.current) {
          scrollToBottom(!silent);
        }
        if (!silent) {
          void loadBootstrap(true);
        }
      } catch (err) {
        setErrorMsg((err as Error).message);
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [scrollToBottom, loadBootstrap]
  );

  useEffect(() => {
    void loadBootstrap(false);
  }, [loadBootstrap]);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      setThreadMeta(null);
      setIsScrolledUp(false);
      setPendingNewCount(0);
      isAtBottomRef.current = true;
      return;
    }
    setShowGroupMembers(false);
    setConfirmDeleteId(null);
    setIsScrolledUp(false);
    setPendingNewCount(0);
    isAtBottomRef.current = true;
    void loadMessages(selected, false);
  }, [selected, loadMessages]);

  useEffect(() => {
    if (!selected || messages.length === 0) return;
    const msgIds = new Set(messages.map((m) => m.id));
    void markNotificationsReadBy((n) => n.type === 'internal_chat' && msgIds.has(n.reportId));
  }, [selected, messages, notifications, markNotificationsReadBy]);

  useEffect(() => {
    if (!focusChannel) return;
    if (focusChannel === 'group' && canUseGroup && group) {
      setSelected({ type: 'group', key: group.channelKey });
      return;
    }
    if (focusChannel === 'direct' && focusPeerName && contacts.length > 0) {
      const targetName = focusPeerName.trim().toLowerCase();
      const matched = contacts.find(
        (c) => (c.namaLengkap || '').trim().toLowerCase() === targetName
      );
      if (matched) {
        setSelected({ type: 'direct', peerId: matched.id });
      }
    }
  }, [focusChannel, focusPeerName, focusNonce, canUseGroup, group, contacts]);

  // Real-time WebSocket updates
  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'ws:open') {
        void loadBootstrap(true);
        if (selectedRef.current) {
          void loadMessages(selectedRef.current, true);
        }
        return;
      }
      if (evt.type === 'internal_chat:message') {
        const payload = evt.payload as { message?: InternalChatMessage; peerId?: string } & Partial<InternalChatMessage>;
        const incoming = payload?.message || (payload?.channelKey ? (payload as InternalChatMessage) : undefined);
        if (!incoming) return;

        const curr = selectedRef.current;
        const matchesCurrent =
          curr &&
          ((curr.type === 'group' &&
            incoming.channelType === 'group' &&
            (incoming.channelKey === curr.key ||
              (curr.key === 'group:semuanya' && incoming.channelKey === 'group:koordinasi'))) ||
            (curr.type === 'direct' &&
              incoming.channelType === 'direct' &&
              incoming.channelKey ===
                `dm:${[user?.id || '', curr.peerId].sort().join(':')}`));

        if (matchesCurrent) {
          let wasAdded = false;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            wasAdded = true;
            return [...prev, incoming];
          });
          if (incoming.senderId === user?.id || isAtBottomRef.current) {
            scrollToBottom(true);
          } else if (wasAdded) {
            setPendingNewCount((c) => c + 1);
            setIsScrolledUp(true);
          }
          if (incoming.senderId !== user?.id) {
            void apiFetch('/api/internal-chat/read', {
              method: 'POST',
              body: JSON.stringify(
                curr.type === 'group'
                  ? { type: 'group', channelKey: curr.key }
                  : { type: 'direct', peerId: curr.peerId }
              ),
            }).catch(() => null);
          }
        }
        void loadBootstrap(true);
      } else if (evt.type === 'internal_chat:read') {
        const payload = evt.payload as {
          channelKey?: string;
          readerId?: string;
        };
        if (payload?.channelKey && payload?.readerId) {
          setMessages((prev) =>
            prev.map((m) => {
              const keyMatches =
                m.channelKey === payload.channelKey ||
                (payload.channelKey === 'group:semuanya' && m.channelKey === 'group:koordinasi');
              return keyMatches && !m.readByIds.includes(payload.readerId!)
                ? { ...m, readByIds: [...m.readByIds, payload.readerId!] }
                : m;
            })
          );
        }
        void loadBootstrap(true);
      } else if (evt.type === 'internal_chat:deleted') {
        const payload = evt.payload as { id?: string };
        if (payload?.id) {
          setMessages((prev) => prev.filter((m) => m.id !== payload.id));
        }
        void loadBootstrap(true);
      } else if (evt.type === 'internal_chat:cleared') {
        const payload = evt.payload as { channelType?: string; channelKey?: string };
        const curr = selectedRef.current;
        const matchesCurrent =
          curr &&
          ((curr.type === 'group' &&
            payload?.channelType === 'group' &&
            (payload?.channelKey === curr.key ||
              (curr.key === 'group:semuanya' && payload?.channelKey === 'group:koordinasi'))) ||
            (curr.type === 'direct' &&
              payload?.channelType === 'direct' &&
              payload?.channelKey ===
                `dm:${[user?.id || '', curr.peerId].sort().join(':')}`));
        if (matchesCurrent) {
          setMessages([]);
          setThreadMeta(null);
        }
        void loadBootstrap(true);
      } else if (evt.type === 'internal_chat:thread_updated') {
        const updated = evt.payload as InternalChatThreadMeta;
        if (updated?.channelKey) {
          setThreadMeta((prev) =>
            prev && prev.channelKey === updated.channelKey ? updated : prev
          );
          void loadBootstrap(true);
        }
      }
    });
  }, [subscribeWsEvent, user?.id, scrollToBottom, loadBootstrap]);

  const activePeer = useMemo(() => {
    if (!selected || selected.type !== 'direct') return null;
    return contacts.find((c) => c.id === selected.peerId) || null;
  }, [selected, contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (contactFilter === 'anggota' && c.role !== 'anggota') return false;
      if (contactFilter === 'admin' && c.role === 'anggota') return false;
      if (!q) return true;
      return (
        c.namaLengkap.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.kelurahan || '').toLowerCase().includes(q) ||
        (c.unitTugas || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, searchQuery, contactFilter]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setCompressingImage(true);
    try {
      const compressed = await compressImageFile(file, 1100, 0.8);
      setDraftImage(compressed);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal memproses gambar.');
    } finally {
      setCompressingImage(false);
      e.target.value = '';
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected || sending) return;
    const text = draftText.trim();
    if (!text && !draftImage) return;

    setSending(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        message: InternalChatMessage;
        threadMeta: InternalChatThreadMeta | null;
      }>('/api/internal-chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          type: selected.type,
          channelKey: selected.type === 'group' ? selected.key : undefined,
          peerId: selected.type === 'direct' ? selected.peerId : undefined,
          text,
          imageUrl: draftImage || undefined,
        }),
      });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      if (res.threadMeta) setThreadMeta(res.threadMeta);
      setDraftText('');
      setDraftImage('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      scrollToBottom(true);
      void loadBootstrap(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleThreadStatus = async (action: 'start' | 'end') => {
    if (!isSuperAdmin || !selected || selected.type !== 'direct' || togglingStatus) return;
    setTogglingStatus(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<{ threadMeta: InternalChatThreadMeta }>(
        `/api/internal-chat/threads/${encodeURIComponent(selected.peerId)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action }),
        }
      );
      setThreadMeta(res.threadMeta);
      void loadBootstrap(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (deletingMsgId) return;
    setDeletingMsgId(msgId);
    setErrorMsg('');
    try {
      await apiFetch(`/api/internal-chat/messages/${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
      });
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setConfirmDeleteId(null);
      void loadBootstrap(true);
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 404) {
        setMessages((prev) => prev.filter((m) => m.id !== msgId));
        setConfirmDeleteId(null);
        void loadBootstrap(true);
      } else {
        setErrorMsg((err as Error).message || 'Gagal menghapus pesan.');
      }
    } finally {
      setDeletingMsgId(null);
    }
  };

  const handleClearThread = async () => {
    if (!selected || !isSuperAdmin || clearingThread) return;
    setClearingThread(true);
    setErrorMsg('');
    try {
      const qs =
        selected.type === 'group'
          ? `type=group&channelKey=${encodeURIComponent(selected.key)}`
          : `type=direct&peerId=${encodeURIComponent(selected.peerId)}`;
      await apiFetch(`/api/internal-chat/threads?${qs}`, {
        method: 'DELETE',
      });
      setMessages([]);
      setThreadMeta(null);
      setConfirmClearThread(false);
      void loadBootstrap(true);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal menghapus riwayat chat.');
    } finally {
      setClearingThread(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const isEndedThread =
    selected?.type === 'direct' && threadMeta?.status === 'ended';
  const isLockedForCurrentUser = isEndedThread && !isSuperAdmin;

  const groupedMessages = useMemo(() => {
    const out: Array<{ dayKey: string; label: string; items: InternalChatMessage[] }> = [];
    for (const msg of messages) {
      const key = getDayKeyWib(msg.createdAt);
      const last = out[out.length - 1];
      if (!last || last.dayKey !== key) {
        out.push({ dayKey: key, label: formatDayLabel(msg.createdAt), items: [msg] });
      } else {
        last.items.push(msg);
      }
    }
    return out;
  }, [messages]);

  return (
    <>
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-[95] flex h-[100dvh] w-screen flex-col bg-[#f4f7f5]'
            : 'space-y-2'
        }
      >
        {/* Compact Modern Control Bar: Scroll Chat vs Scroll Web + Fullscreen */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border border-slate-200/85 bg-white/95 px-3 py-1.5 ${
            isFullscreen ? 'shrink-0 border-x-0 border-t-0 shadow-xs' : 'rounded-2xl shadow-xs'
          }`}
        >
          <div className="flex items-center gap-2">
            {!isFullscreen ? (
              <div
                role="group"
                aria-label="Mode gulir halaman atau chat"
                className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100/90 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => switchScrollMode('chat')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all ${
                    scrollMode === 'chat'
                      ? 'bg-emerald-800 text-white shadow-xs'
                      : 'text-slate-600 hover:text-ink-950'
                  }`}
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Scroll Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchScrollMode('web')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all ${
                    scrollMode === 'web'
                      ? 'bg-ink-950 text-mint-300 shadow-xs'
                      : 'text-slate-600 hover:text-ink-950'
                  }`}
                >
                  <ArrowUpDown className="h-3 w-3" />
                  <span>Scroll Web</span>
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 text-xs font-extrabold text-ink-950">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-800 text-mint-300">
                  <MessageSquare className="h-3.5 w-3.5" />
                </span>
                <span>{canUseGroup ? 'Chat Koordinasi: Layar Penuh' : 'Chat Pimpinan: Layar Penuh'}</span>
              </div>
            )}

            {!isFullscreen && (
              <span className="hidden text-[11px] font-medium text-slate-500 xl:inline">
                {scrollMode === 'chat'
                  ? 'Geser di dalam kotak untuk chat; mentok atas/bawah otomatis lanjut scroll web.'
                  : 'Scroll chat dikunci. Geser di mana saja untuk menggulir halaman web.'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isFullscreen && (
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
                title="Gulir halaman web ke paling atas"
              >
                <ArrowUp className="h-3 w-3" />
                <span className="hidden sm:inline">Atas Web</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!isFullscreen && scrollMode !== 'chat') {
                  switchScrollMode('chat');
                }
                setIsFullscreen((v) => !v);
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition-colors ${
                isFullscreen
                  ? 'border-ink-950 bg-ink-950 text-mint-300 hover:bg-emerald-950'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-100'
              }`}
              title={isFullscreen ? 'Keluar mode layar penuh (Esc)' : 'Perbesar chat penuh 1 layar'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3 w-3" />
                  <span>Keluar Penuh</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3" />
                  <span>Layar Penuh</span>
                </>
              )}
            </button>
          </div>
        </div>

      <div
        className={`flex w-full overflow-hidden bg-white transition-colors ${
          isFullscreen
            ? 'min-h-0 flex-1 border-0 rounded-none shadow-none'
            : `h-[calc(100dvh-10.5rem)] min-h-[460px] rounded-2xl border shadow-[0_24px_60px_-38px_rgba(4,35,27,0.35)] sm:h-[calc(100dvh-9.75rem)] sm:rounded-3xl lg:h-[calc(100dvh-7.75rem)] lg:min-h-[560px] ${
                scrollMode === 'web'
                  ? 'border-emerald-400/70 ring-2 ring-emerald-500/15'
                  : 'border-slate-200/85'
              }`
        }`}
      >
        {/* Left pane: conversation list */}
        <aside
          className={`flex w-full shrink-0 flex-col border-r border-slate-200/80 bg-slate-50/70 lg:w-[320px] xl:w-[340px] ${
            selected ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Sidebar Header */}
          <div className="theme-hero-panel shrink-0 space-y-3 border-b p-4 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint-400/30 bg-mint-400/15 text-mint-300">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-sm font-extrabold">
                    {canUseGroup ? 'Koordinasi & Chat' : 'Chat Pimpinan'}
                  </h2>
                  <p className="truncate text-[10px] text-mint-300/85">
                    {isSuperAdmin
                      ? 'Grup 4 Kelurahan & Semua Anggota'
                      : isAdminKel
                        ? `Grup Koordinasi & Anggota ${user?.kelurahan || ''}`
                        : 'Super Admin & Admin Kelurahan Anda'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadBootstrap(false)}
                title="Segarkan daftar chat"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 transition-colors hover:bg-white/20 hover:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau kelurahan..."
                className="w-full rounded-xl border border-white/15 bg-white/10 py-2 pr-3 pl-9 text-xs text-white placeholder-slate-400 outline-none focus:border-mint-400/50 focus:bg-white/15"
              />
            </div>

            {/* Filter Chips (Super Admin has Admin + Anggota) */}
            {isSuperAdmin && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'admin', label: 'Admin Kel.' },
                    { id: 'anggota', label: 'Anggota' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setContactFilter(chip.id)}
                    className={`cursor-pointer rounded-xl px-2.5 py-1 text-[10px] font-bold transition-colors ${
                      contactFilter === chip.id
                        ? 'bg-mint-400 text-ink-950'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Conversation List */}
          <div
            ref={listContainerRef}
            onScroll={(e) => {
              savedListScrollTopRef.current = e.currentTarget.scrollTop;
            }}
            className={`chat-scroll min-h-0 flex-1 p-2.5 space-y-3 ${
              scrollMode === 'chat'
                ? 'overflow-y-auto overscroll-auto'
                : 'overflow-y-hidden touch-pan-y'
            }`}
          >
            {/* Coordination Groups (Semuanya, Kecamatan, Kelurahan) */}
            {canUseGroup && groups.length > 0 && (
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Grup Koordinasi ({groups.length})
                </p>
                {groups.map((g) => {
                  const isActiveGroup =
                    selected?.type === 'group' && selected.key === g.channelKey;
                  return (
                    <button
                      key={g.channelKey}
                      type="button"
                      onClick={() => {
                        setGroup(g);
                        setSelected({ type: 'group', key: g.channelKey });
                      }}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                        isActiveGroup
                          ? 'border-emerald-700 bg-emerald-800 text-white shadow-lg shadow-emerald-950/20'
                          : 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white text-ink-950 hover:border-emerald-400'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                            isActiveGroup
                              ? 'border border-mint-300/30 bg-mint-400/20 text-mint-300'
                              : g.groupScope === 'kecamatan'
                                ? 'bg-slate-800 text-mint-300'
                                : g.groupScope === 'kelurahan'
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-emerald-900 text-lime-glow'
                          }`}
                        >
                          <Users className="h-4.5 w-4.5" />
                        </span>
                        <span
                          className={`absolute -right-0.5 -bottom-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 px-1 text-[10px] leading-none font-extrabold ${
                            isActiveGroup
                              ? 'border-emerald-800 bg-mint-400 text-ink-950'
                              : 'border-white bg-emerald-600 text-white'
                          }`}
                        >
                          {g.onlineCount}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-xs font-extrabold">{g.name}</span>
                          {g.lastMessageAt && (
                            <span
                              className={`shrink-0 font-mono text-[10px] ${
                                isActiveGroup ? 'text-mint-200' : 'text-slate-400'
                              }`}
                            >
                              {formatClock(g.lastMessageAt)}
                            </span>
                          )}
                        </div>
                        <p
                          className={`mt-0.5 truncate text-[11px] ${
                            isActiveGroup ? 'text-emerald-100' : 'text-slate-500'
                          }`}
                        >
                          {g.lastMessagePreview
                            ? `${g.lastSenderName?.split(' ')[0] || ''}: ${g.lastMessagePreview}`
                            : `${g.memberCount} anggota`}
                        </p>
                      </div>

                      {g.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 px-1.5 text-[10px] font-extrabold text-ink-950">
                          {g.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Direct Chats */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-2">
                <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Chat Pribadi ({filteredContacts.length})
                </p>
              </div>

              {loadingList ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat kontak...
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-xs text-slate-500">
                  Tidak ada kontak yang sesuai.
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredContacts.map((person) => {
                    const isActive =
                      selected?.type === 'direct' && selected.peerId === person.id;
                    const badge = getRoleBadge(person.role, person.kelurahan);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => setSelected({ type: 'direct', peerId: person.id })}
                        className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-all ${
                          isActive
                            ? 'border-ink-950 bg-ink-950 text-white shadow-md'
                            : 'border-transparent bg-white text-ink-950 hover:border-emerald-200 hover:bg-emerald-50/50'
                        }`}
                      >
                        <div className="relative shrink-0">
                          {person.avatarUrl ? (
                            <img
                              src={person.avatarUrl}
                              alt={person.namaLengkap}
                              width={40}
                              height={40}
                              className="h-10 w-10 rounded-xl object-cover border border-black/10"
                            />
                          ) : (
                            <span
                              className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-extrabold ${
                                isActive
                                  ? 'bg-mint-400/20 text-mint-300'
                                  : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              {getInitials(person.namaLengkap)}
                            </span>
                          )}
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 ${
                              isActive ? 'border-ink-950' : 'border-white'
                            } ${person.online ? 'bg-emerald-500' : 'bg-slate-300'}`}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-bold">
                              {person.namaLengkap}
                            </span>
                            {person.lastMessageAt && (
                              <span
                                className={`shrink-0 font-mono text-[10px] ${
                                  isActive ? 'text-slate-400' : 'text-slate-400'
                                }`}
                              >
                                {formatClock(person.lastMessageAt)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span
                              className={`inline-flex shrink-0 rounded-full border px-1.5 py-0 text-[10px] font-bold ${
                                isActive
                                  ? 'border-mint-400/30 bg-mint-400/15 text-mint-300'
                                  : badge.cls
                              }`}
                            >
                              {badge.short}
                            </span>
                            {person.threadStatus === 'ended' && (
                              <span className="inline-flex shrink-0 rounded-full bg-amber-100 px-1.5 text-[10px] font-bold text-amber-900">
                                Diakhiri
                              </span>
                            )}
                          </div>
                          {person.lastMessagePreview && (
                            <p
                              className={`mt-0.5 truncate text-[11px] ${
                                isActive ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {person.lastMessagePreview}
                            </p>
                          )}
                        </div>

                        {person.unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-extrabold text-white">
                            {person.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right pane: active conversation */}
        <section
          className={`flex min-w-0 flex-1 flex-col bg-[#f4f7f5] ${
            selected ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                <MessageSquare className="h-7 w-7" />
              </span>
              <h3 className="font-display text-base font-extrabold text-ink-950">
                Pilih percakapan untuk mulai koordinasi
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {canUseGroup
                  ? 'Gunakan Grup 4 Kelurahan untuk koordinasi bersama atau pilih kontak untuk chat pribadi secara langsung.'
                  : 'Pilih Super Admin atau Admin Kelurahan Anda untuk memulai chat pribadi.'}
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/85 bg-white px-3 py-2.5 sm:px-4 sm:py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    aria-label="Kembali ke daftar chat"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>

                  {selected.type === 'group' && group ? (
                    <>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-mint-300">
                        <Users className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display truncate text-sm font-extrabold text-ink-950">
                          {group.name}
                        </h3>
                        <p className="truncate text-[11px] text-emerald-700 font-semibold">
                          {(() => {
                            const membersList = Array.isArray(group.members) ? group.members : [];
                            const anggotaCount = membersList.filter((m) => m.role === 'anggota').length;
                            const adminCount = membersList.filter((m) => m.role !== 'anggota').length;
                            const summary =
                              membersList.length > 0
                                ? [
                                    anggotaCount > 0 ? `${anggotaCount} Anggota` : '',
                                    adminCount > 0 ? `${adminCount} Admin` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(', ')
                                : `${group.memberCount} Anggota`;
                            return `${summary} · ${group.onlineCount} online`;
                          })()}
                        </p>
                      </div>
                    </>
                  ) : activePeer ? (
                    <>
                      <div className="relative shrink-0">
                        {activePeer.avatarUrl ? (
                          <img
                            src={activePeer.avatarUrl}
                            alt={activePeer.namaLengkap}
                            width={40}
                            height={40}
                            className="h-10 w-10 rounded-xl object-cover border border-slate-200"
                          />
                        ) : (
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-xs font-extrabold text-emerald-900">
                            {getInitials(activePeer.namaLengkap)}
                          </span>
                        )}
                        <span
                          className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-white ${
                            activePeer.online ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display truncate text-sm font-extrabold text-ink-950">
                          {activePeer.namaLengkap}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={activePeer.online ? 'font-semibold text-emerald-700' : 'text-slate-400'}>
                            {activePeer.online ? 'Online' : 'Offline'}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="truncate text-slate-500">
                            {getRoleBadge(activePeer.role, activePeer.kelurahan).label}
                          </span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500">Memuat...</span>
                  )}
                </div>

                {/* Header Right Actions */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {selected.type === 'group' && group && (
                    <button
                      type="button"
                      onClick={() => setShowGroupMembers((v) => !v)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        showGroupMembers
                          ? 'border-emerald-700 bg-emerald-800 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:text-emerald-900'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Anggota</span>
                    </button>
                  )}

                  {/* Optional start/end button (super admin only on direct chats) */}
                  {isSuperAdmin && selected.type === 'direct' && (
                    isEndedThread ? (
                      <button
                        type="button"
                        disabled={togglingStatus}
                        onClick={() => void handleThreadStatus('start')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-800 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-900 disabled:opacity-60"
                      >
                        <Play className="h-3 w-3" />
                        <span>Awali Chat</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={togglingStatus}
                        onClick={() => void handleThreadStatus('end')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        <Square className="h-3 w-3" />
                        <span className="hidden sm:inline">Akhiri Chat</span>
                        <span className="sm:hidden">Akhiri</span>
                      </button>
                    )
                  )}

                  {/* Clear or delete conversation (super admin only) */}
                  {isSuperAdmin && messages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearThread(true)}
                      title="Hapus seluruh isi chat ini"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Hapus Chat</span>
                    </button>
                  )}
                </div>

                {/* Group Member Dropdown */}
                {selected.type === 'group' && group && showGroupMembers && (
                  <div className="absolute top-full right-3 z-20 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-extrabold text-ink-950">
                        Anggota Grup ({group.members.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGroupMembers(false)}
                        className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-ink-950"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                      {group.members.map((m) => {
                        const badge = getRoleBadge(m.role, m.kelurahan);
                        return (
                          <div
                            key={m.id}
                            className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-2.5 py-2"
                          >
                            <div className="relative shrink-0">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-[10px] font-extrabold text-emerald-900">
                                {getInitials(m.namaLengkap)}
                              </span>
                              <span
                                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-50 ${
                                  m.online ? 'bg-emerald-500' : 'bg-slate-300'
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-ink-950">
                                {m.namaLengkap}
                              </p>
                              <span
                                className={`inline-flex rounded-full border px-1.5 text-[10px] font-semibold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Thread Status Banner */}
              {isEndedThread && (
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] text-amber-950">
                  <div className="flex min-w-0 items-center gap-2">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span className="truncate">
                      Percakapan diakhiri oleh{' '}
                      <strong>{threadMeta?.endedByName || 'Super Admin'}</strong>.
                      {isSuperAdmin
                        ? ' Kirim pesan atau tekan Awali Chat untuk membuka kembali.'
                        : ' Tunggu Super Admin membuka kembali chat.'}
                    </span>
                  </div>
                </div>
              )}

              {/* Messages Feed + Modern Floating Scroll Badge */}
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                <div
                  ref={messagesContainerRef}
                  onScroll={handleMessagesScroll}
                  className={`chat-scroll bg-chat-dots min-h-0 flex-1 px-3 py-4 sm:px-5 space-y-4 ${
                    scrollMode === 'chat'
                      ? 'overflow-y-auto overscroll-auto'
                      : 'overflow-y-hidden touch-pan-y'
                  }`}
                >
                  {loadingMessages ? (
                    <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memuat percakapan...
                    </div>
                  ) : groupedMessages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                      <span className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm border border-emerald-100">
                        <ShieldCheck className="h-6 w-6" />
                      </span>
                      <p className="text-xs font-bold text-slate-700">
                        Belum ada pesan di percakapan ini
                      </p>
                      <p className="mt-1 max-w-xs text-[11px] text-slate-500">
                        {selected.type === 'group'
                          ? 'Mulai koordinasi cepat antara Super Admin dan Admin 4 Kelurahan di sini.'
                          : 'Ketik pesan di bawah untuk langsung memulai chat pribadi.'}
                      </p>
                    </div>
                  ) : (
                    groupedMessages.map((groupDay) => (
                      <div key={groupDay.dayKey} className="space-y-2.5">
                        <div className="sticky top-1.5 z-10 flex justify-center pointer-events-none">
                          <span className="rounded-full border border-slate-200/80 bg-white/85 px-3 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 shadow-xs">
                            {groupDay.label}
                          </span>
                        </div>

                      {groupDay.items.map((msg) => {
                        const isMine = msg.senderId === user?.id;
                        const roleBadge = getRoleBadge(msg.senderRole, msg.senderKelurahan);
                        const canDelete = isSuperAdmin || isMine;
                        const isReadByOther = msg.readByIds.some((id) => id !== msg.senderId);

                        return (
                          <div
                            key={msg.id}
                            className={`group/msg flex items-end gap-2 ${
                              isMine ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {!isMine && selected.type === 'group' && (
                              <span
                                title={msg.senderName}
                                className="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[10px] font-extrabold text-emerald-900"
                              >
                                {getInitials(msg.senderName)}
                              </span>
                            )}

                            <div
                              className={`relative max-w-[82%] space-y-1 sm:max-w-[70%] ${
                                isMine ? 'items-end' : 'items-start'
                              }`}
                            >
                              {!isMine && selected.type === 'group' && (
                                <div className="flex flex-wrap items-center gap-1.5 px-1">
                                  <span className="text-[11px] font-bold text-slate-800">
                                    {msg.senderName}
                                  </span>
                                  <span
                                    className={`inline-flex rounded-full border px-1.5 text-[10px] font-semibold ${roleBadge.cls}`}
                                  >
                                    {roleBadge.short}
                                  </span>
                                </div>
                              )}

                              <div
                                className={`overflow-hidden rounded-2xl px-3.5 py-2.5 shadow-xs ${
                                  isMine
                                    ? 'theme-bubble-sent rounded-br-md text-white'
                                    : 'rounded-bl-md border border-slate-200/85 bg-white text-slate-900'
                                }`}
                              >
                                {msg.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setLightboxUrl(msg.imageUrl!)}
                                    className="mb-1.5 block w-full cursor-pointer overflow-hidden rounded-xl border border-black/10"
                                  >
                                    <img
                                      src={msg.imageUrl}
                                      alt="Lampiran chat"
                                      width={480}
                                      height={320}
                                      className="max-h-60 w-full object-cover"
                                    />
                                  </button>
                                )}

                                {msg.text && (
                                  <p className="whitespace-pre-wrap break-words text-xs leading-relaxed sm:text-[13px]">
                                    {msg.text}
                                  </p>
                                )}

                                <div
                                  className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                    isMine ? 'text-mint-200/85' : 'text-slate-400'
                                  }`}
                                >
                                  <span className="font-mono">{formatClock(msg.createdAt)}</span>
                                  {isMine &&
                                    (isReadByOther ? (
                                      <CheckCheck className="h-3 w-3 text-mint-300" />
                                    ) : (
                                      <Check className="h-3 w-3" />
                                    ))}
                                </div>
                              </div>

                              {canDelete && (
                                <div
                                  className={`flex items-center gap-1 px-1 ${
                                    isMine ? 'justify-end' : 'justify-start'
                                  }`}
                                >
                                  {confirmDeleteId === msg.id ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px]">
                                      <button
                                        type="button"
                                        disabled={deletingMsgId === msg.id}
                                        onClick={() => void handleDeleteMessage(msg.id)}
                                        className="cursor-pointer font-bold text-red-700 hover:underline disabled:opacity-60"
                                      >
                                        {deletingMsgId === msg.id ? 'Menghapus...' : 'Ya, Hapus'}
                                      </button>
                                      <span className="text-slate-300">·</span>
                                      <button
                                        type="button"
                                        disabled={deletingMsgId === msg.id}
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="cursor-pointer font-medium text-slate-600"
                                      >
                                        Batal
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(msg.id)}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-slate-400 opacity-85 transition-colors hover:bg-red-50 hover:text-red-600 hover:opacity-100 focus:opacity-100"
                                      title="Hapus pesan"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      Hapus
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      </div>
                    ))
                  )}
                </div>

                {/* Modern Floating Scroll Badge (Scroll Web indicator or Scroll-to-Bottom Chat badge) */}
                {scrollMode === 'web' && (
                  <div className="pointer-events-none absolute top-2.5 right-3 z-20 flex items-center justify-end sm:right-4">
                    <button
                      type="button"
                      onClick={() => switchScrollMode('chat')}
                      className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-mint-400/40 bg-ink-950/90 px-3 py-1 text-[10px] font-bold text-mint-300 shadow-lg transition-transform hover:scale-[1.02] active:scale-95"
                    >
                      <ArrowUpDown className="h-3 w-3" />
                      <span>Mode Scroll Web · Ketuk untuk Scroll Chat</span>
                    </button>
                  </div>
                )}

                <div
                  className={`pointer-events-none absolute right-3.5 bottom-3.5 z-20 flex items-center justify-end transition-all duration-300 ease-out sm:right-5 sm:bottom-4 ${
                    isScrolledUp || pendingNewCount > 0
                      ? 'translate-y-0 scale-100 opacity-100'
                      : 'translate-y-3 scale-90 opacity-0'
                  }`}
                >
                  <button
                    type="button"
                    tabIndex={isScrolledUp || pendingNewCount > 0 ? 0 : -1}
                    aria-label={
                      pendingNewCount > 0
                        ? `Loncat ke ${pendingNewCount} pesan baru`
                        : 'Gulir ke pesan terbaru'
                    }
                    onClick={() => {
                      if (scrollMode !== 'chat') switchScrollMode('chat');
                      scrollToBottom(true);
                    }}
                    className={`pointer-events-auto group flex cursor-pointer items-center gap-2 rounded-full border transition-all duration-200 active:translate-y-0 active:scale-95 ${
                      pendingNewCount > 0
                        ? 'theme-btn-primary border-mint-400/45 py-1.5 pr-2 pl-3 text-white'
                        : 'border-slate-200/90 bg-white/92 py-1.5 pr-2 pl-3 text-ink-950 shadow-[0_12px_28px_-10px_rgba(4,35,27,0.32)] hover:border-emerald-300 hover:bg-ink-950 hover:text-white'
                    }`}
                  >
                    {pendingNewCount > 0 ? (
                      <>
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-mint-400" />
                        </span>
                        <span className="font-mono text-[11px] font-extrabold tabular-nums text-mint-300">
                          +{pendingNewCount}
                        </span>
                        <span className="text-[11px] font-bold tracking-tight text-white">
                          pesan baru
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mint-400 text-ink-950 transition-transform duration-200 group-hover:translate-y-0.5">
                          <ChevronDown className="h-3.5 w-3.5 stroke-[2.6]" />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[11px] font-bold tracking-tight">
                          Terbaru
                        </span>
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-900 transition-all duration-200 group-hover:translate-y-0.5 group-hover:bg-mint-400 group-hover:text-ink-950">
                          <ChevronDown className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-red-200 bg-red-50 px-4 py-2 text-[11px] font-semibold text-red-800">
                  <span className="truncate">{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMsg('')}
                    className="cursor-pointer rounded p-0.5 hover:bg-red-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Image Preview Strip */}
              {draftImage && (
                <div className="flex shrink-0 items-center gap-3 border-t border-slate-200 bg-white px-4 py-2">
                  <div className="relative h-14 w-14 overflow-hidden rounded-xl border border-slate-200">
                    <img
                      src={draftImage}
                      alt="Pratinjau lampiran"
                      className="h-full w-full object-cover"
width={640} height={400} />
                    <button
                      type="button"
                      onClick={() => setDraftImage('')}
                      aria-label="Hapus foto"
                      className="absolute top-0.5 right-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-ink-950/80 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="text-xs font-medium text-slate-600">
                    Foto siap dikirim bersama pesan Anda.
                  </p>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={(e) => void handleSend(e)}
                className="flex shrink-0 items-end gap-2 border-t border-slate-200/85 bg-white p-2.5 sm:p-3"
              >
                <label
                  title="Lampirkan foto"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors ${
                    isLockedForCurrentUser || compressingImage
                      ? 'cursor-not-allowed opacity-50'
                      : 'cursor-pointer hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800'
                  }`}
                >
                  {compressingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isLockedForCurrentUser || compressingImage}
                    onChange={(e) => void handleImagePick(e)}
                    className="sr-only"
                  />
                </label>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  disabled={isLockedForCurrentUser || sending}
                  value={draftText}
                  onChange={(e) => {
                    setDraftText(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={
                    isLockedForCurrentUser
                      ? 'Percakapan diakhiri oleh Super Admin...'
                      : selected.type === 'group'
                        ? 'Kirim pesan ke Grup 4 Kelurahan...'
                        : `Tulis pesan untuk ${activePeer?.namaLengkap || 'penerima'}...`
                  }
                  className="max-h-[120px] min-h-[40px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-snug text-ink-950 placeholder-slate-400 outline-none focus:border-emerald-500 focus:bg-white sm:text-[13px] disabled:opacity-60"
                />

                <button
                  type="submit"
                  disabled={
                    isLockedForCurrentUser || sending || (!draftText.trim() && !draftImage)
                  }
                  aria-label="Kirim pesan"
                  className="flex h-11 sm:h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 text-xs font-bold text-white shadow-md shadow-emerald-950/15 transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-45 sm:px-4"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Kirim</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
      </div>

      {/* Confirm Clear Entire Thread Modal */}
      {confirmClearThread && selected && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold tracking-wider text-red-700 uppercase">
                    Konfirmasi Hapus Chat
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {selected.type === 'group'
                      ? 'Hapus seluruh pesan Grup Koordinasi?'
                      : `Hapus seluruh chat dengan ${activePeer?.namaLengkap || 'kontak ini'}?`}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmClearThread(false)}
                  disabled={clearingThread}
                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Seluruh riwayat pesan di percakapan ini akan dihapus permanen untuk semua peserta.
              </p>
              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {errorMsg}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearThread(false)}
                  disabled={clearingThread}
                  className="cursor-pointer rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearThread()}
                  disabled={clearingThread}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {clearingThread ? 'Menghapus...' : 'Ya, Hapus Chat'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Image Lightbox */}
      {lightboxUrl && (
        <ModalPortal>
          <div
            onClick={() => setLightboxUrl(null)}
            className="fixed inset-0 z-[140] flex items-center justify-center bg-ink-950/85 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Tutup gambar"
              className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxUrl}
              alt="Lampiran diperbesar"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[86dvh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </ModalPortal>
      )}
    </>
  );
}
