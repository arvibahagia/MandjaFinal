import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Mail,
  Maximize2,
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
import { useConfirm } from '../components/ConfirmProvider';
import {
  CitizenChatConnectionBanner,
  type CitizenChatSessionInfo,
} from '../components/ChatTransferModal';
import { apiFetch, compressImageFile } from '../lib/api';
import { ChatMessage } from '../types';

const LEGACY_SESSION_KEY = 'simandja_live_chat_session';
const LEGACY_SESSION_SECRET_KEY = 'simandja_live_chat_key';
const IDENTITY_KEY = 'simandja_live_chat_identity';

interface StoredIdentity {
  name: string;
  email: string;
}

function getSessionIdentity(): StoredIdentity | null {
  try {
    const raw = sessionStorage.getItem(IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredIdentity;
    if (parsed.name?.trim() && parsed.email?.trim()) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function LiveAgentPage() {
  const { user, loading, presence, refreshPresence, wsRef, subscribeWsEvent } = useAuth();
  // Kept strictly in memory; persisted across reloads via HttpOnly cookies issued by /api/chat/session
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
  const [targetType, setTargetType] = useState<'kecamatan' | 'kelurahan'>('kecamatan');
  const [targetKelurahan, setTargetKelurahan] = useState<string>(user?.kelurahan || 'Jatihandap');
  const [gateError, setGateError] = useState('');
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [pendingImageUrl, setPendingImageUrl] = useState('');
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [adminTyping, setAdminTyping] = useState(false);
  const [adminTypingLabel, setAdminTypingLabel] = useState('Petugas');
  const confirmAction = useConfirm();
  const [chatStatus, setChatStatus] = useState<'menunggu' | 'aktif' | 'ditutup' | null>(null);
  const [chatSessionInfo, setChatSessionInfo] = useState<CitizenChatSessionInfo>({});
  const [closingSession, setClosingSession] = useState(false);
  const [isFullSize, setIsFullSize] = useState(false);

  useEffect(() => {
    if (!isFullSize) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullSize(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullSize]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current !== undefined) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = undefined;
      }
    };
  }, []);
  const sessionIdRef = useRef(sessionId);
  const chatKeyRef = useRef(chatKey);
  const sessionPromiseRef = useRef<Promise<{ sessionId: string; sessionKey: string }> | null>(null);

  sessionIdRef.current = sessionId;
  chatKeyRef.current = chatKey;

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
    const reqPromise = apiFetch<{ sessionId: string; sessionKey: string; targetType?: 'kecamatan' | 'kelurahan'; targetKelurahan?: string }>('/api/chat/session', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: forceFresh ? undefined : sessionIdRef.current || undefined,
        sessionKey: forceFresh ? undefined : chatKeyRef.current || undefined,
        ...(forceFresh ? { forceNew: true } : {}),
        targetType,
        ...(targetType === 'kelurahan' ? { targetKelurahan } : {}),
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

  // Sync live presence status on mount & gently in background (WebSocket pushes updates live)
  useEffect(() => {
    refreshPresence();
    const timer = window.setInterval(() => {
      if (!document.hidden) refreshPresence();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refreshPresence]);

  // Obtain / validate server-signed chat sessionId & sessionKey
  useEffect(() => {
    if (!isChatUnlocked) return;
    ensureSession(false).catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isChatUnlocked]);

  useEffect(() => {
    if (!isChatUnlocked || !sessionId || !chatKey) return;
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
  }, [sessionId, chatKey, isChatUnlocked]);

  useEffect(() => {
    if (!isChatUnlocked || !activeName || !sessionId || !chatKey) return;
    sendWsJoin(sessionId, chatKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, chatKey, activeName, activeEmail, isChatUnlocked]);

  useEffect(() => {
    return subscribeWsEvent((evt) => {
      if (evt.type === 'ws:open') {
        const sid = sessionIdRef.current;
        const skey = chatKeyRef.current;
        if (sid && skey) {
          sendWsJoin(sid, skey);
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
        return;
      }
      if (evt.type === 'chat:message') {
        const msg = evt.payload as ChatMessage;
        if (msg.sessionId === sessionIdRef.current) {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.senderRole === 'admin') {
            setAdminTyping(false);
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
          senderName?: string;
          senderRoleLabel?: string;
          isTyping: boolean;
        };
        if (payload.sessionId === sessionIdRef.current && payload.senderRole === 'admin') {
          setAdminTyping(payload.isTyping);
          if (payload.isTyping) {
            setAdminTypingLabel(
              payload.senderRoleLabel || payload.senderName || 'Petugas Layanan'
            );
          }
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribeWsEvent]);

  useEffect(() => {
    if (messages.length === 0 && !adminTyping) return;
    const container = messagesEndRef.current?.parentElement;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, [messages, adminTyping]);

  if (loading) {
    return (
      <div className="page-canvas">
        <div className="container-shell max-w-4xl py-10">
          <div className="h-[540px] animate-pulse rounded-3xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  const handleEnterChat = (e: React.FormEvent) => {
    e.preventDefault();
    setGateError('');
    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim().toLowerCase();
    if (cleanName.length < 2) {
      setGateError('Harap masukkan nama lengkap Anda (minimal 2 karakter).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setGateError('Pastikan email yang Anda masukkan benar');
      return;
    }
    setSenderName(cleanName);
    setSenderEmail(cleanEmail);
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

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputText.trim();
    const imgToSend = pendingImageUrl;
    if ((!clean && !imgToSend) || sending) return;
    setSending(true);
    setSendError('');
    setInputText('');
    setPendingImageUrl('');
    sendTyping(false);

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
          targetType,
          ...(targetType === 'kelurahan' ? { targetKelurahan } : {}),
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
        setMessages((prev) =>
          prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
        );
      }
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      const ws = wsRef.current;
      const sid = sessionIdRef.current;
      const skey = chatKeyRef.current;
      if (status === 409) {
        setChatStatus('ditutup');
        setSendError('Percakapan ini telah diakhiri dan ditutup oleh Admin.');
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
      } else {
        setInputText(clean);
        if (imgToSend) setPendingImageUrl(imgToSend);
        setSendError((err as Error).message || 'Pesan gagal dikirim. Silakan coba lagi.');
      }
    } finally {
      setSending(false);
    }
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

  if (!isChatUnlocked) {
    return (
      <div className="page-canvas relative">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        </div>

        <div className="relative container-shell max-w-lg py-10 sm:py-14">
          <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_40px_100px_-50px_rgba(4,35,27,0.45)]">
            <div className="relative overflow-hidden bg-ink-950 px-6 py-6 text-white">
              <div className="relative flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-mint-400/15 text-mint-300 ring-1 ring-mint-400/25">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-mint-300 uppercase">
                    Live Chat Resmi
                  </p>
                  <h1 className="font-display mt-0.5 text-lg leading-tight font-bold">
                    Layanan Pengaduan Langsung
                  </h1>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>Status:</span>
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full ${
                        presence.adminOnline ? 'bg-mint-400' : 'bg-amber-400'
                      }`}
                    />
                    <strong className={presence.adminOnline ? 'text-mint-300' : 'text-amber-300'}>
                      {presence.statusLabel}
                    </strong>
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleEnterChat} className="space-y-5 p-6 sm:p-7">
              <div>
                <p className="eyebrow text-emerald-700">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Verifikasi Identitas
                </p>
                <h2 className="font-display mt-2 text-base font-bold text-ink-950">
                  Isi identitas terlebih dahulu
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Karena Anda belum masuk ke akun, isi nama lengkap dan email sebelum menggunakan
                  layanan pengaduan langsung.
                </p>
              </div>

              {gateError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-800">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{gateError}</span>
                </div>
              )}

              <div>
                <label htmlFor="live-name" className="field-label">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <UserIcon className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="live-name"
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Masukkan nama lengkap Anda"
                    className="auth-input pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="live-email" className="field-label">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="live-email"
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="auth-input pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="field-label">Tujuan Layanan</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetType('kecamatan')}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      targetType === 'kecamatan'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Kecamatan
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetType('kelurahan')}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      targetType === 'kelurahan'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Kelurahan
                  </button>
                </div>
                {targetType === 'kelurahan' && (
                  <select
                    value={targetKelurahan}
                    onChange={(e) => setTargetKelurahan(e.target.value)}
                    className="auth-input text-xs"
                    aria-label="Pilih Kelurahan Tujuan"
                  >
                    <option value="Jatihandap">Kelurahan Jatihandap</option>
                    <option value="Pasir Impun">Kelurahan Pasir Impun</option>
                    <option value="Sindangjaya">Kelurahan Sindangjaya</option>
                    <option value="Karangpamulang">Kelurahan Karangpamulang</option>
                  </select>
                )}
              </div>

              <button
                type="submit"
                className="group flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-ink-950 px-5 py-3.5 text-sm font-bold text-white transition-all hover:bg-ink-800"
              >
                <MessageSquare className="h-4 w-4 text-mint-300" />
                Mulai Layanan Pengaduan Langsung
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Percakapan ini terenkripsi dan hanya diakses admin resmi.
              </p>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={isFullSize ? 'fixed inset-0 z-[80] bg-white' : 'page-canvas'}>
      <div
        className={
          isFullSize
            ? 'h-[100dvh] w-full'
            : 'relative container-shell max-w-5xl py-4 sm:py-7'
        }
      >
        <div
          className={
            isFullSize
              ? 'flex h-full w-full flex-col overflow-hidden bg-white'
              : 'flex h-[calc(100dvh-9.5rem)] min-h-[540px] max-h-[820px] flex-col overflow-hidden rounded-[28px] border border-emerald-200/70 bg-white shadow-[0_32px_90px_-40px_rgba(4,47,36,0.45)]'
          }
        >
          {/* Ultra-Modern Ambient Header */}
          <div className="theme-hero-panel relative overflow-hidden px-5 py-4 text-white sm:px-6">
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/25 to-mint-300/15 text-mint-200 ring-1 ring-mint-300/35 shadow-inner">
                  <ShieldCheck className="h-5 w-5" />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#082c23] ${
                      presence.adminOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-sm leading-tight font-black tracking-tight sm:text-base">
                      Layanan Pengaduan Langsung
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ring-1 ${
                        presence.adminOnline
                          ? 'bg-emerald-400/20 text-mint-200 ring-emerald-300/40'
                          : 'bg-amber-400/20 text-amber-200 ring-amber-300/40'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          presence.adminOnline ? 'bg-mint-300' : 'bg-amber-300'
                        }`}
                      />
                      {presence.adminOnline ? 'Online' : 'Siap Siaga'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-100/80">
                    <span className="font-medium">
                      Tujuan:{' '}
                      <strong className="text-white">
                        {targetType === 'kelurahan' ? `Kel. ${targetKelurahan}` : 'Kecamatan Mandalajati'}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-emerald-300/40">
                      •
                    </span>
                    <span className="truncate text-emerald-100/70">
                      {activeName}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {sessionId && chatStatus !== 'ditutup' && messages.length > 0 && (
                  <button
                    type="button"
                    disabled={closingSession}
                    onClick={() => void handleCloseSession()}
                    title="Akhiri percakapan ini"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-[11px] font-bold text-red-100 transition-colors hover:bg-red-500/35 disabled:opacity-60"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{closingSession ? 'Mengakhiri...' : 'Akhiri Chat'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullSize((prev) => !prev)}
                  title={isFullSize ? 'Kembali ke ukuran normal (Esc)' : 'Tampilkan layar penuh'}
                  aria-label={isFullSize ? 'Kembali ke ukuran normal' : 'Tampilkan layar penuh'}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-mint-200 transition-colors hover:border-mint-400/40 hover:bg-white/[0.12] hover:text-white"
                >
                  {isFullSize ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Normal</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Layar Penuh</span>
                    </>
                  )}
                </button>

                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsFullSize(false);
                      setHasEnteredChat(false);
                    }}
                    className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    Ubah Identitas
                  </button>
                )}
              </div>
            </div>
          </div>

          <CitizenChatConnectionBanner
            info={{
              ...chatSessionInfo,
              status: chatStatus,
              targetType: chatSessionInfo.targetType || targetType,
              targetKelurahan:
                chatSessionInfo.targetKelurahan ||
                (targetKelurahan as CitizenChatSessionInfo['targetKelurahan']),
            }}
            hasMessages={messages.length > 0}
          />

          {/* Messages Canvas */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-auto bg-[radial-gradient(#cbd5e1_0.85px,transparent_0.85px)] bg-[#f4f7f5] [background-size:18px_18px] p-4 sm:p-6">
            {messages.length === 0 && (
              <div className="mx-auto flex max-w-lg flex-col items-center justify-center rounded-3xl border border-emerald-200/70 bg-white/90 p-6 text-center shadow-[0_20px_60px_-35px_rgba(4,47,36,0.28)] sm:p-8 my-6">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-600 text-white shadow-lg shadow-emerald-900/20">
                  <MessageSquare className="h-7 w-7" />
                </span>
                <p className="font-display mt-4 text-base font-black tracking-tight text-ink-950">
                  Halo, ada yang bisa kami bantu?
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Sampaikan keluhan, pertanyaan, atau nomor tiket laporan Anda untuk terhubung
                  langsung dengan <strong>CS / Admin {targetType === 'kelurahan' ? `Kel. ${targetKelurahan}` : 'Kecamatan Mandalajati'}</strong>.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    'Halo, saya ingin menanyakan status laporan saya.',
                    'Saya ingin melaporkan gangguan ketertiban di sekitar lokasi.',
                    'Ada kondisi darurat yang perlu segera ditindaklanjuti.',
                    'Info layanan & prosedur pengaduan Kecamatan Mandalajati.',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setInputText(chip)}
                      className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-900 transition-all hover:border-emerald-400 hover:bg-emerald-100"
                    >
                      {chip.slice(0, 34)}{chip.length > 34 ? '…' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isWarga = msg.senderRole === 'warga';
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isWarga ? 'justify-end' : 'justify-start'}`}
                >
                  {!isWarga && (
                    <div className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-800 to-teal-600 text-[9px] font-black text-white shadow-xs">
                      CS
                    </div>
                  )}
                  <div className={`flex max-w-[82%] flex-col sm:max-w-[72%] ${isWarga ? 'items-end' : 'items-start'}`}>
                    <div className="mb-1 px-1 text-[10px] font-medium text-slate-500">
                      {msg.senderName} ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(msg.timestamp).toLocaleTimeString('id-ID', {
                          timeZone: 'Asia/Jakarta',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                        })}
                      </span>
                    </div>
                    <div
                      className={`w-full space-y-2 px-4 py-2.5 text-sm leading-relaxed ${
                        isWarga
                          ? 'theme-bubble-sent rounded-2xl rounded-br-sm text-white'
                          : 'rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white text-slate-900 shadow-[0_10px_24px_-16px_rgba(15,23,42,0.22)]'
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
                          className="max-h-64 w-full object-cover"
width={640} height={400} />
                      </button>
                    )}
                    {msg.text && <p className="whitespace-pre-line break-words">{msg.text}</p>}
                    </div>
                  </div>
                  {isWarga && (
                    <div className="mb-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-black text-slate-700">
                      {(activeName || 'W')[0]?.toUpperCase()}
                    </div>
                  )}
                </div>
              );
            })}

            {adminTyping && (
              <div className="flex items-end gap-2 justify-start">
                <div className="mb-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-800 to-teal-600 text-[9px] font-black text-white shadow-xs">
                  CS
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-emerald-200/80 bg-white px-4 py-2.5 text-xs font-medium text-emerald-900 shadow-xs">
                  <span>{adminTypingLabel} sedang mengetik</span>
                  <span className="inline-flex gap-0.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <div className="border-t border-slate-200 bg-white p-3.5 sm:p-4">
            {sendError && (
              <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{sendError}</span>
              </div>
            )}
            {pendingImageUrl && (
              <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/75 p-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={pendingImageUrl}
                    alt="Pratinjau foto lampiran"
                    className="h-12 w-12 rounded-lg object-cover border border-emerald-300 shrink-0"
width={48} height={48} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-950 truncate">
                      Foto lampiran siap dikirim
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Tambahkan keterangan atau langsung klik Kirim.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImageUrl('')}
                  aria-label="Hapus foto lampiran"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-red-600 cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            {chatStatus === 'ditutup' ? (
              <div className="flex flex-col items-center justify-center gap-2.5 py-2 text-center sm:flex-row sm:justify-between">
                <p className="text-xs font-semibold text-slate-600">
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
                  className="inline-flex cursor-pointer items-center justify-center rounded-full bg-ink-950 px-4 py-2 text-xs font-semibold text-white hover:bg-ink-800"
                >
                  Mulai Chat Baru
                </button>
              </div>
            ) : (
              <>
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-slate-500">Tujuan:</span>
                <button
                  type="button"
                  onClick={() => setTargetType('kecamatan')}
                  className={`cursor-pointer rounded-xl border px-2.5 py-0.5 font-bold transition-colors ${
                    targetType === 'kecamatan'
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Kecamatan
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType('kelurahan')}
                  className={`cursor-pointer rounded-xl border px-2.5 py-0.5 font-bold transition-colors ${
                    targetType === 'kelurahan'
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Kelurahan
                </button>
                {targetType === 'kelurahan' && (
                  <select
                    value={targetKelurahan}
                    onChange={(e) => setTargetKelurahan(e.target.value)}
                    aria-label="Pilih Kelurahan Tujuan Chat"
                    className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 focus:outline-none"
                  >
                    <option value="Jatihandap">Jatihandap</option>
                    <option value="Pasir Impun">Pasir Impun</option>
                    <option value="Sindangjaya">Sindangjaya</option>
                    <option value="Karangpamulang">Karangpamulang</option>
                  </select>
                )}
              </div>
              <div className="chat-scroll mb-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                {[
                  { label: 'Cek Status', text: 'Saya ingin menanyakan status / progres laporan saya.' },
                  { label: 'Ketertiban Umum', text: 'Saya ingin melaporkan gangguan ketertiban umum di lingkungan kami.' },
                  { label: 'Keamanan', text: 'Saya ingin melaporkan kejadian keamanan / aktivitas mencurigakan.' },
                  { label: 'Sampah / Kebersihan', text: 'Saya ingin melaporkan masalah sampah / kebersihan lingkungan.' },
                  { label: 'Bencana / Banjir', text: 'Saya ingin melaporkan bencana / pohon tumbang / genangan banjir.' },
                  { label: 'Kendala Bansos', text: 'Saya ingin menanyakan kendala bantuan sosial (bansos).' },
                  { label: 'Koreksi Lokasi', text: 'Saya ingin menambahkan atau mengoreksi detail lokasi/patokan laporan.' },
                  { label: 'Sudah Selesai', text: 'Terima kasih, permasalahan di lokasi saya sudah selesai ditangani.' },
                ].map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => setInputText(tpl.text)}
                    title={tpl.text}
                    className="shrink-0 cursor-pointer rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-900 transition-colors hover:border-emerald-400 hover:bg-emerald-100"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <form onSubmit={handleSend} className="flex items-center gap-2 sm:gap-2.5">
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
                  title="Kirim foto bukti atau lokasi"
                  aria-label="Kirim foto lampiran"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-emerald-700 transition-colors hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-50"
                >
                  <ImagePlus className="h-5 w-5" />
                </button>
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => handleInputChange(e.target.value)}
                  aria-label="Tulis pesan untuk Admin Satgas Linmas"
                  placeholder={
                    pendingImageUrl
                      ? 'Tambah keterangan foto (opsional)...'
                      : 'Tulis pesan atau lampirkan foto untuk Admin Satgas Linmas...'
                  }
                  className="auth-input min-w-0 flex-1"
                />
                <button
                  type="submit"
                  disabled={(!inputText.trim() && !pendingImageUrl) || sending || compressingPhoto}
                  className="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-ink-950 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60 sm:px-5"
                >
                  <Send className="h-4 w-4 text-mint-300" />
                  <span className="hidden sm:inline">{sending ? 'Mengirim...' : 'Kirim'}</span>
                </button>
              </form>
              </>
            )}
          </div>
        </div>
      </div>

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
