import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  Clock,
  ExternalLink,
  Headset,
  ImagePlus,
  Mail,
  MessageSquare,
  Minimize2,
  Power,
  Send,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useConfirm } from './ConfirmProvider';
import {
  CitizenChatConnectionBanner,
  type CitizenChatSessionInfo,
} from './ChatTransferModal';
import { apiFetch, compressImageFile } from '../lib/api';
import { ChatMessage } from '../types';

const LEGACY_SESSION_KEY = 'simandja_live_chat_session';
const LEGACY_SESSION_SECRET_KEY = 'simandja_live_chat_key';
const IDENTITY_KEY = 'simandja_live_chat_identity';

const QUICK_PROMPTS = [
  'Saya ingin menanyakan status / progres laporan saya.',
  'Saya ingin melaporkan gangguan ketertiban umum di lingkungan kami.',
  'Saya ingin melaporkan kejadian keamanan / aktivitas mencurigakan.',
  'Saya ingin melaporkan masalah sampah / kebersihan lingkungan.',
  'Saya ingin melaporkan bencana / pohon tumbang / genangan banjir.',
  'Saya ingin menanyakan kendala bantuan sosial (bansos).',
  'Saya ingin menambahkan atau mengoreksi detail lokasi/patokan laporan.',
  'Terima kasih, permasalahan di lokasi saya sudah selesai ditangani.',
];

interface StoredIdentity {
  name: string;
  email: string;
}

function getSessionIdentity(): StoredIdentity | null {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY) || sessionStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredIdentity;
    if (parsed.name?.trim() && parsed.email?.trim()) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function FloatingLiveChat() {
  const { user, presence, refreshPresence, wsRef, subscribeWsEvent } = useAuth();
  const { activeResolved } = useTheme();
  const isLinmasTheme = activeResolved.theme === 'linmas-mendagri';
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Kept strictly in memory; persisted across page reloads via HttpOnly cookies issued by /api/chat/session
  const [sessionId, setSessionId] = useState<string>('');
  const [chatKey, setChatKey] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY);
      localStorage.removeItem(LEGACY_SESSION_SECRET_KEY);
    } catch {
      // ignore
    }
  }, []);

  const existingIdentity = getSessionIdentity();
  const [hasEnteredChat, setHasEnteredChat] = useState<boolean>(() => Boolean(existingIdentity));
  const [senderName, setSenderName] = useState<string>(existingIdentity?.name || '');
  const [senderEmail, setSenderEmail] = useState<string>(existingIdentity?.email || '');
  const [gateError, setGateError] = useState('');
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [deliveryStatusMap, setDeliveryStatusMap] = useState<Record<string, 'sending' | 'sent' | 'failed'>>({});
  const [inputText, setInputText] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [adminTyping, setAdminTyping] = useState(false);
  const confirmAction = useConfirm();
  const [chatStatus, setChatStatus] = useState<'menunggu' | 'aktif' | 'ditutup' | null>(null);
  const [chatSessionInfo, setChatSessionInfo] = useState<CitizenChatSessionInfo>({});
  const [closingSession, setClosingSession] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | undefined>(undefined);
  const sessionIdRef = useRef(sessionId);
  const chatKeyRef = useRef(chatKey);
  const openRef = useRef(open);
  const sessionPromiseRef = useRef<Promise<{ sessionId: string; sessionKey: string }> | null>(null);

  sessionIdRef.current = sessionId;
  chatKeyRef.current = chatKey;
  openRef.current = open;

  const isChatUnlocked = Boolean(user) || hasEnteredChat;
  const activeName = (user ? user.namaLengkap : senderName).trim();
  const activeEmail = (user ? user.email : senderEmail).trim();

  const ensureSession = async (
    forceFresh = false
  ): Promise<{ sessionId: string; sessionKey: string }> => {
    if (!forceFresh && sessionIdRef.current && chatKeyRef.current) {
      return { sessionId: sessionIdRef.current, sessionKey: chatKeyRef.current };
    }
    if (!forceFresh && sessionPromiseRef.current) {
      return sessionPromiseRef.current;
    }
    const reqPromise = apiFetch<{ sessionId: string; sessionKey: string }>('/api/chat/session', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: forceFresh ? undefined : sessionIdRef.current || undefined,
        sessionKey: forceFresh ? undefined : chatKeyRef.current || undefined,
        ...(forceFresh ? { forceNew: true } : {}),
      }),
    }).then((res) => {
      sessionIdRef.current = res.sessionId;
      chatKeyRef.current = res.sessionKey;
      setSessionId(res.sessionId);
      setChatKey(res.sessionKey);
      return { sessionId: res.sessionId, sessionKey: res.sessionKey };
    });
    sessionPromiseRef.current = reqPromise;
    try {
      return await reqPromise;
    } finally {
      if (sessionPromiseRef.current === reqPromise) {
        sessionPromiseRef.current = null;
      }
    }
  };

  const sendWsJoin = (sid: string, skey: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && sid && skey) {
      ws.send(
        JSON.stringify({
          type: 'chat:join',
          sessionId: sid,
          sessionKey: skey,
          senderName: activeName || 'Warga Mandalajati',
          senderEmail: activeEmail || undefined,
        })
      );
    }
  };

  // Sync / acquire chat session once opened and unlocked
  useEffect(() => {
    if (!open || !isChatUnlocked) return;
    refreshPresence();
    ensureSession(false).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isChatUnlocked]);

  useEffect(() => {
    if (!open || !isChatUnlocked || !sessionId || !chatKey) return;
    let active = true;
    const pullMessages = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      apiFetch<{ messages: ChatMessage[]; session?: CitizenChatSessionInfo | null }>(
        `/api/chat/messages/${encodeURIComponent(sessionId)}`,
        { cache: 'no-store', headers: { 'x-chat-key': chatKey } }
      )
        .then((res) => {
          if (active) {
            setMessages(res.messages);
            setChatStatus(res.session?.status ?? null);
            setChatSessionInfo(res.session ?? {});
          }
        })
        .catch(() => null);
    };
    pullMessages();
    const timer = window.setInterval(pullMessages, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, sessionId, chatKey, isChatUnlocked]);

  useEffect(() => {
    if (!isChatUnlocked || !sessionId || !chatKey) return;
    sendWsJoin(sessionId, chatKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId, chatKey, activeName, activeEmail, isChatUnlocked]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'ws:open') {
        const sid = sessionIdRef.current;
        const skey = chatKeyRef.current;
        if (sid && skey) {
          sendWsJoin(sid, skey);
          if (openRef.current) {
            apiFetch<{ messages: ChatMessage[]; session?: CitizenChatSessionInfo | null }>(
              `/api/chat/messages/${encodeURIComponent(sid)}`,
              { headers: { 'x-chat-key': skey } }
            )
              .then((res) => {
                setMessages(res.messages);
                setChatStatus(res.session?.status ?? null);
                setChatSessionInfo(res.session ?? {});
              })
              .catch(() => null);
          }
        }
        return;
      }
      if (evt.type === 'chat:message') {
        const msg = evt.payload as ChatMessage;
        if (msg.sessionId === sessionIdRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.senderRole === 'admin') {
            setAdminTyping(false);
            if (!openRef.current) setUnreadCount((c) => c + 1);
          }
        }
      }
      if (evt.type === 'chat:session_updated') {
        const sess = evt.payload as CitizenChatSessionInfo & { sessionId?: string };
        if (sess?.sessionId === sessionIdRef.current) {
          setChatStatus(sess.status ?? null);
          setChatSessionInfo((prev) => ({ ...prev, ...sess }));
          if (sess.status === 'ditutup') setAdminTyping(false);
        }
      }
      if (evt.type === 'chat:session_deleted') {
        const payload = evt.payload as { sessionId?: string };
        if (payload?.sessionId === sessionIdRef.current) {
          setMessages([]);
          setChatStatus(null);
          setChatSessionInfo({});
          setAdminTyping(false);
        }
      }
      if (evt.type === 'chat:message_deleted') {
        const payload = evt.payload as { id?: string; sessionId?: string };
        if (payload?.id && payload.sessionId === sessionIdRef.current) {
          setMessages((prev) => prev.filter((m) => m.id !== payload.id));
        }
      }
      if (evt.type === 'chat:typing') {
        const payload = evt.payload as {
          sessionId: string;
          senderRole: string;
          isTyping: boolean;
        };
        if (payload.sessionId === sessionIdRef.current && payload.senderRole === 'admin') {
          setAdminTyping(payload.isTyping);
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeWsEvent]);

  useEffect(() => {
    if (open) {
      setUnreadCount(0);
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages, adminTyping]);

  const handleEnterChat = (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim().toLowerCase();
    if (cleanName.length < 2) {
      setGateError('Masukkan nama lengkap Anda (min. 2 karakter).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setGateError('Pastikan email yang Anda masukkan benar');
      return;
    }
    setSenderName(cleanName);
    setSenderEmail(cleanEmail);
    try {
      localStorage.setItem(
        IDENTITY_KEY,
        JSON.stringify({ name: cleanName, email: cleanEmail })
      );
    } catch {
      // ignore storage errors
    }
    sessionStorage.setItem(
      IDENTITY_KEY,
      JSON.stringify({ name: cleanName, email: cleanEmail })
    );
    setHasEnteredChat(true);
  };

  const sendTyping = (isTyping: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && sessionId && chatKey) {
      ws.send(
        JSON.stringify({
          type: 'chat:typing',
          sessionId,
          sessionKey: chatKey,
          senderRole: 'warga',
          senderName: activeName,
          isTyping,
        })
      );
    }
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    sendTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      sendTyping(false);
    }, 1500);
  };

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSendError('File harus berupa gambar (JPG, PNG, atau WebP).');
      return;
    }
    setSendError('');
    setCompressingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 960, 0.78);
      setPendingImageUrl(compressed);
    } catch (err) {
      setSendError((err as Error).message || 'Gagal memproses foto.');
    } finally {
      setCompressingPhoto(false);
    }
  };

  const dispatchMessage = async (rawText: string, explicitImageUrl?: string) => {
    const clean = rawText.trim();
    const imgToSend = explicitImageUrl !== undefined ? explicitImageUrl : pendingImageUrl;
    if ((!clean && !imgToSend) || !isChatUnlocked || sending) return;
    setSending(true);
    setSendError('');
    setInputText('');
    setPendingImageUrl('');
    sendTyping(false);

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      sessionId: sessionIdRef.current || 'pending',
      senderName: activeName || 'Warga Mandalajati',
      senderEmail: activeEmail || undefined,
      senderRole: 'warga',
      text: clean,
      ...(imgToSend ? { imageUrl: imgToSend } : {}),
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);
    setDeliveryStatusMap((prev) => ({ ...prev, [tempId]: 'sending' }));

    const postMsg = async (creds: { sessionId: string; sessionKey: string }) => {
      return apiFetch<{ message: ChatMessage }>('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: creds.sessionId,
          sessionKey: creds.sessionKey,
          senderName: activeName || 'Warga Mandalajati',
          senderEmail: activeEmail || undefined,
          senderRole: 'warga',
          text: clean,
          ...(imgToSend ? { imageUrl: imgToSend } : {}),
        }),
      });
    };

    try {
      let creds = await ensureSession(false);
      let res: { message: ChatMessage };
      try {
        res = await postMsg(creds);
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (status === 403) {
          creds = await ensureSession(true);
          res = await postMsg(creds);
        } else {
          throw err;
        }
      }
      sendWsJoin(creds.sessionId, creds.sessionKey);
      if (res.message) {
        setMessages((prev) => {
          const filtered = prev.filter((m) => m.id !== tempId);
          return filtered.some((m) => m.id === res.message.id)
            ? filtered
            : [...filtered, res.message];
        });
        setDeliveryStatusMap((prev) => {
          const next = { ...prev };
          delete next[tempId];
          next[res.message.id] = 'sent';
          return next;
        });
      }
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      const ws = wsRef.current;
      const sid = sessionIdRef.current;
      const skey = chatKeyRef.current;
      if (status === 409) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setChatStatus('ditutup');
        setSendError('Percakapan ini telah ditutup oleh Admin.');
      } else if (status !== 403 && status !== 503 && ws && ws.readyState === WebSocket.OPEN && sid && skey) {
        ws.send(
          JSON.stringify({
            type: 'chat:message',
            sessionId: sid,
            sessionKey: skey,
            senderName: activeName || 'Warga Mandalajati',
            senderEmail: activeEmail || undefined,
            senderRole: 'warga',
            text: clean,
            ...(imgToSend ? { imageUrl: imgToSend } : {}),
          })
        );
        setDeliveryStatusMap((prev) => ({ ...prev, [tempId]: 'sent' }));
      } else {
        setDeliveryStatusMap((prev) => ({ ...prev, [tempId]: 'failed' }));
        setSendError((err as Error).message || 'Pesan gagal dikirim. Silakan coba lagi.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    dispatchMessage(inputText);
  };

  const handleCloseSession = async () => {
    const sid = sessionIdRef.current || sessionId;
    const skey = chatKeyRef.current || chatKey;
    if (!sid || !skey || chatStatus === 'ditutup' || closingSession) return;
    const ok = await confirmAction({
      title: 'Akhiri Percakapan?',
      message: 'Sesi layanan pengaduan langsung ini akan diakhiri dan disimpan ke arsip.',
      confirmLabel: 'Ya, Akhiri Chat',
      variant: 'danger',
    });
    if (!ok) return;
    setClosingSession(true);
    setSendError('');
    try {
      const res = await apiFetch<{ message?: ChatMessage }>(
        `/api/chat/sessions/${encodeURIComponent(sid)}/close`,
        {
          method: 'POST',
          headers: { 'x-chat-key': skey },
          body: JSON.stringify({ sessionKey: skey }),
        }
      );
      setChatStatus('ditutup');
      setAdminTyping(false);
      if (res?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!]
        );
      }
    } catch (err) {
      setSendError((err as Error).message || 'Gagal mengakhiri percakapan.');
    } finally {
      setClosingSession(false);
    }
  };

  return (
    <div className="no-print fixed right-3 bottom-3 z-50 flex flex-col items-end gap-1.5 sm:right-5 sm:bottom-5 sm:gap-2">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex h-[min(350px,52dvh)] min-h-[240px] w-[min(300px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[20px] border border-slate-200/90 bg-white shadow-[0_20px_56px_-16px_rgba(4,11,9,0.55)] sm:h-[380px] sm:w-[310px] lg:h-[395px] lg:w-[320px] sm:rounded-[22px]"
            role="dialog"
            aria-label="Gelembung Chat Posko SiMandja"
          >
            {/* Compact Dark Emerald-Obsidian Header */}
            <div className="bg-chat-header shrink-0 border-b border-white/10 px-3 pt-2.5 pb-2 text-white sm:px-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                  <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-[1.5px] border-mint-400/75 bg-[#072019] shadow-[0_0_16px_-4px_rgba(46,217,154,0.45)] sm:h-9 sm:w-9">
                    <Headset className="h-4 w-4 text-mint-300" />
                    <span
                      className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full border-2 border-[#061813] sm:h-2.5 sm:w-2.5 ${
                        presence.adminOnline ? 'bg-mint-400' : 'bg-amber-400'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                      <h3 className="font-display whitespace-nowrap text-[13px] font-extrabold tracking-tight text-white sm:text-[14px]">
                        Posko SiMandja
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-mint-300">
                        <ShieldCheck className="h-2.5 w-2.5" />
                        RESMI
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 flex items-center gap-1 text-[10px] font-semibold ${
                        presence.adminOnline ? 'text-mint-300' : 'text-amber-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                          presence.adminOnline ? 'bg-mint-400' : 'bg-amber-400'
                        }`}
                      />
                      <span className="truncate">
                        {presence.adminOnline
                          ? 'Online · Balas Cepat'
                          : presence.statusLabel || 'Siap Siaga Untuk Anda'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  {isChatUnlocked && sessionId && chatStatus !== 'ditutup' && messages.length > 0 && (
                    <button
                      type="button"
                      disabled={closingSession}
                      onClick={() => void handleCloseSession()}
                      title="Akhiri percakapan ini"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-red-400/35 bg-red-500/20 px-2 py-1 text-[10px] font-bold text-red-100 transition-colors hover:bg-red-500/35 disabled:opacity-60"
                    >
                      <Power className="h-3 w-3" />
                      <span>{closingSession ? '...' : 'Akhiri'}</span>
                    </button>
                  )}
                  <Link
                    to="/layanan-pengaduan-langsung"
                    onClick={() => setOpen(false)}
                    title="Buka halaman penuh"
                    className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Perkecil jendela chat"
                    className="cursor-pointer rounded-lg p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint-400" aria-hidden="true" />
                  Aktif
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-200">
                  <ShieldCheck className="h-2.5 w-2.5 text-mint-400" />
                  Terlindungi
                </span>
              </div>
            </div>

            {!isChatUnlocked ? (
              <div className="bg-chat-dots flex-1 overflow-y-auto px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-2.5">
                <div className="flex flex-col items-center text-center pt-0.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-emerald-700 shadow-xs">
                    <MessageSquare className="h-4 w-4" />
                  </span>
                  <h4 className="font-display mt-1.5 text-[13px] font-extrabold text-ink-950">
                    Halo, ada yang bisa kami bantu?
                  </h4>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-slate-500">
                    Isi nama &amp; email aktif untuk membuka layanan pengaduan langsung.
                  </p>
                </div>

                <form
                  onSubmit={handleEnterChat}
                  className="space-y-2 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-xs"
                >
                  {gateError && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 p-1.5 text-[10.5px] font-medium text-red-800">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      <span>{gateError}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="floating-chat-name" className="field-label text-[10.5px]">
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="floating-chat-name"
                        type="text"
                        required
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        placeholder="Nama Anda"
                        className="field py-1.5 pl-8 text-[11.5px]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="floating-chat-email" className="field-label text-[10.5px]">
                      Email Aktif
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="floating-chat-email"
                        type="email"
                        required
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="field py-1.5 pl-8 text-[11.5px]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full cursor-pointer rounded-xl bg-ink-950 py-2 text-[11.5px] font-bold text-white transition-colors hover:bg-ink-800"
                  >
                    Mulai Pengaduan Langsung
                  </button>
                </form>
              </div>
            ) : (
              <>
                <CitizenChatConnectionBanner
                  compact
                  info={{
                    ...chatSessionInfo,
                    status: chatStatus,
                  }}
                  hasMessages={messages.length > 0}
                />
                {/* Message Thread */}
                <div className="bg-chat-dots flex-1 overflow-y-auto px-3 py-2.5 sm:px-3.5 sm:py-3 space-y-2">
                  {messages.length === 0 ? (
                    <div className="flex min-h-full flex-col items-center justify-center py-1 text-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-emerald-700 shadow-xs">
                        <MessageSquare className="h-4 w-4" />
                      </span>
                      <p className="font-display mt-2 text-[13px] font-extrabold text-ink-950">
                        Halo{activeName && activeName.trim().toLowerCase() !== 'warga' ? ` ${activeName}` : ''}, ada yang bisa kami bantu?
                      </p>
                      <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-slate-500">
                        Kirim pertanyaan atau laporan Anda. Petugas Posko siap merespons.
                      </p>

                      <div className="mt-2.5 w-full space-y-1.5">
                        {QUICK_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => dispatchMessage(prompt)}
                            className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 text-left text-[11px] font-medium text-slate-800 transition-all hover:border-emerald-300 hover:bg-emerald-50/40"
                          >
                            <span className="truncate">{prompt}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderRole === 'warga';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                        >
                          <span className="mb-0.5 px-1 text-[10px] font-semibold text-slate-500">
                            {isMe ? 'Anda' : `${msg.senderName} (Petugas)`}
                          </span>
                          <div
                            className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-[11.5px] leading-relaxed shadow-xs space-y-1.5 ${
                              isMe
                                ? 'rounded-br-sm bg-ink-950 text-white'
                                : 'rounded-bl-sm border border-slate-200/90 bg-white text-slate-800'
                            }`}
                          >
                            {msg.imageUrl && (
                              <button
                                type="button"
                                onClick={() => setLightboxImage(msg.imageUrl || null)}
                                className="block overflow-hidden rounded-xl border border-black/10 cursor-pointer"
                                title="Perbesar foto"
                              >
                                <img
                                  src={msg.imageUrl}
                                  alt="Lampiran foto pengaduan"
                                  width={320}
                                  height={200}
                                  className="max-h-40 w-full object-cover"
                                />
                              </button>
                            )}
                            {msg.text && (
                              <p className="whitespace-pre-line break-words">{msg.text}</p>
                            )}
                          </div>
                          {isMe && (() => {
                            const status = deliveryStatusMap[msg.id] || 'sent';
                            return (
                              <span
                                className={`mt-0.5 flex items-center gap-1 px-1 text-[9.5px] font-medium ${
                                  status === 'failed'
                                    ? 'text-red-600'
                                    : status === 'sending'
                                      ? 'text-slate-400'
                                      : 'text-emerald-700'
                                }`}
                                title={
                                  status === 'failed'
                                    ? 'Gagal terkirim'
                                    : status === 'sending'
                                      ? 'Sedang mengirim...'
                                      : 'Terkirim'
                                }
                              >
                                {status === 'sending' || status === 'failed' ? (
                                  <Clock className="h-3 w-3 shrink-0" />
                                ) : (
                                  <Check className="h-3 w-3 shrink-0" />
                                )}
                                <span>
                                  {status === 'failed'
                                    ? 'Belum terkirim'
                                    : status === 'sending'
                                      ? 'Mengirim...'
                                      : 'Terkirim'}
                                </span>
                              </span>
                            );
                          })()}
                        </div>
                      );
                    })
                  )}
                  {adminTyping && (
                    <div className="flex items-start">
                      <span className="rounded-2xl border border-slate-200 bg-white px-2.5 py-1 text-[10.5px] text-slate-500 italic shadow-xs">
                        Petugas sedang mengetik...
                      </span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Emerald Input Bar + Photo Attachment + Official Micro-Footer */}
                <div className="shrink-0 border-t border-slate-200/80 bg-white px-2.5 pt-2 pb-1.5">
                  {sendError && (
                    <p className="mb-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[10.5px] font-medium text-red-700">
                      {sendError}
                    </p>
                  )}
                  {pendingImageUrl && (
                    <div className="mb-1.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={pendingImageUrl}
                          alt="Pratinjau foto"
                          width={40}
                          height={40}
                          className="h-10 w-10 rounded-lg object-cover border border-emerald-300 shrink-0"
                        />
                        <span className="truncate text-[10.5px] font-semibold text-emerald-900">
                          Foto siap dikirim
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingImageUrl('')}
                        aria-label="Hapus foto lampiran"
                        className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-red-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  {chatStatus === 'ditutup' ? (
                    <div className="space-y-1.5 text-center py-0.5">
                      <p className="text-[10.5px] font-semibold text-slate-600">
                        Percakapan ini telah diakhiri.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSendError('');
                          setMessages([]);
                          setChatStatus(null);
                          setChatSessionInfo({});
                          setPendingImageUrl('');
                          setInputText('');
                          ensureSession(true)
                            .then((creds) => sendWsJoin(creds.sessionId, creds.sessionKey))
                            .catch(() => null);
                        }}
                        className="inline-flex cursor-pointer items-center justify-center rounded-full bg-emerald-700 px-3 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-800"
                      >
                        Mulai Chat Baru
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="chat-scroll mb-1.5 flex items-center gap-1.5 overflow-x-auto pb-1">
                        {QUICK_PROMPTS.map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onClick={() => setInputText(tpl)}
                            title={tpl}
                            className="shrink-0 cursor-pointer rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-900 transition-colors hover:border-emerald-400 hover:bg-emerald-100"
                          >
                            {tpl.length > 28 ? `${tpl.slice(0, 26)}…` : tpl}
                          </button>
                        ))}
                      </div>
                      <form onSubmit={handleSend} className="flex items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleSelectPhoto}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={compressingPhoto || sending}
                        onClick={() => fileInputRef.current?.click()}
                        title="Kirim foto lampiran"
                        aria-label="Kirim foto lampiran"
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-emerald-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="text"
                        value={inputText}
                        onChange={(e) => handleInputChange(e.target.value)}
                        placeholder={
                          pendingImageUrl
                            ? 'Tambah keterangan foto (opsional)...'
                            : 'Tulis pesan atau kirim foto...'
                        }
                        className="min-w-0 flex-1 rounded-full border-[1.5px] border-emerald-500/75 bg-white px-3 py-1.5 text-[11.5px] text-ink-950 placeholder:text-slate-400 transition-colors focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={(!inputText.trim() && !pendingImageUrl) || sending || compressingPhoto}
                        aria-label="Kirim pesan"
                        className={`relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors before:absolute before:-inset-1.5 sm:before:hidden ${
                          (inputText.trim() || pendingImageUrl) && !sending && !compressingPhoto
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'bg-slate-400/75 text-white cursor-not-allowed'
                        }`}
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                    </>
                  )}
                  <p className="mt-1 flex items-center justify-center gap-1 text-[10px] font-medium text-slate-400">
                    <ShieldCheck className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                    <span>Resmi · Satgas Linmas Kec. Mandalajati</span>
                  </p>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Chat Bubble Trigger */}
      {isLinmasTheme && !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka Posko SiMandja Live Chat"
          className="group relative inline-flex cursor-pointer items-end focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f5c43d] focus-visible:ring-offset-2 rounded-[26px]"
        >
          {/* Real speech-bubble body containing the Satlinmas officer seamlessly */}
          <span className="relative flex h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-[22px] rounded-br-[6px] border-[3px] border-white bg-[#2e343c] shadow-[0_14px_28px_-6px_rgba(18,22,28,0.62),0_4px_10px_-2px_rgba(18,22,28,0.4),inset_0_2px_6px_rgba(255,255,255,0.22)] ring-1 ring-[#f5c43d]/70 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-[1.04] group-active:scale-95 sm:h-[70px] sm:w-[70px]">
            <img
              src="/assets/linmas-mendagri-avatar.jpg"
              alt="Petugas Linmas SiMandja"
              className="h-full w-full scale-[1.08] object-cover object-top"
            />
            {/* Subtle top glass gloss so the portrait sits physically inside the bubble */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[19px] rounded-br-[4px] bg-gradient-to-b from-white/18 via-transparent to-black/22"
            />
          </span>

          {/* Integrated seamless speech-bubble tail */}
          <svg
            aria-hidden="true"
            viewBox="0 0 14 12"
            className="pointer-events-none -ml-2 -mb-[1px] h-3 w-3.5 shrink-0 drop-shadow-[0_3px_3px_rgba(18,22,28,0.35)]"
            fill="none"
          >
            <path d="M0 0 H10 L13 11 L0 8 Z" fill="#ffffff" />
            <path d="M0 1 H8.5 L10.5 8.5 L0 6.5 Z" fill="#2e343c" />
          </svg>

          {/* Online/offline status dot */}
          <span className="absolute -top-0.5 right-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#262b32] shadow-xs">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                presence.adminOnline ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </span>

          {/* Unread badge */}
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -left-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-[#b91c1c] px-1.5 font-mono text-[10px] font-extrabold text-white shadow-sm">
              {unreadCount}
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label={open ? 'Tutup gelembung chat pengaduan' : 'Buka Posko SiMandja Live Chat'}
          className="group relative inline-flex cursor-pointer items-center gap-2.5 rounded-xl bg-ink-950 p-2 text-white ring-1 ring-mint-400/45 transition-all hover:bg-ink-800 sm:px-4 sm:py-2.5"
        >
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-mint-400 text-ink-950 shadow-[0_0_20px_-4px_rgba(94,234,180,0.65)] sm:h-9 sm:w-9">
            {open ? <X className="h-5 w-5" /> : <Headset className="h-5 w-5" />}
            {!open && (
              <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                {presence.adminOnline ? (
                  <>
                    <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-ink-950 bg-lime-glow" />
                  </>
                ) : (
                  <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-ink-950 bg-amber-400" />
                )}
              </span>
            )}
          </span>
          <span className="hidden pr-1 text-xs font-bold tracking-tight sm:inline">
            {open ? 'Tutup Chat' : 'Posko SiMandja'}
          </span>
          {unreadCount > 0 && !open && (
            <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-lime-glow px-1.5 font-mono text-[10px] font-extrabold text-ink-950">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          role="dialog"
          aria-label="Pratinjau foto pengaduan"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Tutup pratinjau foto"
            className="absolute top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Foto lampiran pengaduan"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
