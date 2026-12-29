import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Mail,
  MessageSquare,
  Newspaper,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, formatDateIndo } from '../lib/api';
import { getPublicCategoryMeta } from '../lib/publicInfoCategories';
import { PostComment, PublicPost } from '../types';
import { PageHero } from '../components/ui/PageHero';
import { Reveal } from '../components/ui/motion';

export function PublicInfoPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, subscribeWsEvent } = useAuth();

  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [activePost, setActivePost] = useState<PublicPost | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [search, setSearch] = useState('');
  const selectedTag = searchParams.get('tag') || 'Semua';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Comment form states
  const [commentName, setCommentName] = useState('');
  const [commentEmail, setCommentEmail] = useState('');
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [commentSuccess, setCommentSuccess] = useState('');
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setCommentName((prev) => prev || user.namaLengkap || '');
      setCommentEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  useEffect(() => {
    setLoading(true);
    setError('');
    setCommentError('');
    setCommentSuccess('');
    if (slug) {
      apiFetch<{ post: PublicPost; comments: PostComment[] }>(
        `/api/posts/${encodeURIComponent(slug)}`
      )
        .then((res) => {
          setActivePost(res.post);
          setComments(Array.isArray(res.comments) ? res.comments : []);
        })
        .catch((err) => setError((err as Error).message))
        .finally(() => setLoading(false));
    } else {
      setActivePost(null);
      setComments([]);
      apiFetch<{ posts: PublicPost[] }>('/api/posts')
        .then((res) => setPosts(res.posts))
        .catch((err) => setError((err as Error).message))
        .finally(() => setLoading(false));
    }
  }, [slug]);

  useEffect(() => {
    if (!activePost) return;
    const prevTitle = document.title;
    const setMeta = (attr: 'property' | 'name', key: string, value: string) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      const prev = el?.getAttribute('content') ?? null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
      return () => {
        if (prev === null) el?.remove();
        else el?.setAttribute('content', prev);
      };
    };

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const pageUrl = `${origin}/informasi/${encodeURIComponent(activePost.slug)}`;
    const pageTitle = activePost.seoTitle?.trim() || `${activePost.judul} | LAPOR SiMandja`;
    const desc = (activePost.seoDescription || activePost.deskripsi || activePost.isi || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    const rawImg = activePost.gambarUrl || '/assets/logo-simandja.png';
    const absImg =
      rawImg.startsWith('http://') || rawImg.startsWith('https://')
        ? rawImg
        : `${origin}${rawImg.startsWith('/') ? '' : '/'}${rawImg}`;

    document.title = pageTitle;
    const cleanups = [
      setMeta('property', 'og:title', pageTitle),
      setMeta('property', 'og:description', desc || 'Informasi publik resmi Kecamatan Mandalajati.'),
      setMeta('property', 'og:url', pageUrl),
      setMeta('property', 'og:image', absImg),
      setMeta('name', 'twitter:image', absImg),
    ];
    return () => {
      document.title = prevTitle;
      cleanups.forEach((fn) => fn());
    };
  }, [activePost]);

  useEffect(() => {
    if (!activePost) return;
    const currentPostId = activePost.id;
    return subscribeWsEvent((evt) => {
      if (evt.type === 'post:comment_added') {
        const incoming = evt.payload as PostComment;
        if (incoming?.postId === currentPostId) {
          setComments((prev) =>
            prev.some((c) => c.id === incoming.id) ? prev : [incoming, ...prev]
          );
        }
      }
      if (evt.type === 'post:comment_deleted') {
        const payload = evt.payload as { postId?: string; commentId?: string };
        if (payload?.postId === currentPostId && payload?.commentId) {
          setComments((prev) => prev.filter((c) => c.id !== payload.commentId));
        }
      }
    });
  }, [activePost, subscribeWsEvent]);

  const handleSelectTag = (tag: string) => {
    if (tag === 'Semua') {
      const next = new URLSearchParams(searchParams);
      next.delete('tag');
      setSearchParams(next, { replace: true });
    } else {
      setSearchParams({ tag }, { replace: true });
    }
  };

  const categoryEntries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const rawTag of post.tags) {
        const clean = rawTag.trim();
        if (clean) {
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      }
    }
    const sortedTags = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'id'))
      .map(([tag, count]) => ({ tag, count }));
    return [{ tag: 'Semua', count: posts.length }, ...sortedTags];
  }, [posts]);

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePost) return;
    setCommentError('');
    setCommentSuccess('');

    const cleanName = commentName.trim();
    const cleanEmail = commentEmail.trim();
    const cleanText = commentText.trim();

    if (cleanName.length < 2) {
      setCommentError('Nama wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setCommentError('Masukkan alamat email yang valid untuk mengirim komentar.');
      return;
    }
    if (cleanText.length < 3) {
      setCommentError('Isi komentar minimal 3 karakter.');
      return;
    }

    setSubmittingComment(true);
    try {
      const res = await apiFetch<{ comment: PostComment }>(
        `/api/posts/${encodeURIComponent(activePost.slug)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({
            nama: cleanName,
            email: cleanEmail,
            komentar: cleanText,
          }),
        }
      );
      setComments((prev) =>
        prev.some((c) => c.id === res.comment.id) ? prev : [res.comment, ...prev]
      );
      setCommentText('');
      setCommentSuccess('Komentar Anda berhasil dikirim dan dipublikasikan.');
    } catch (err) {
      setCommentError((err as Error).message || 'Gagal mengirim komentar.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!activePost || user?.role !== 'super_admin') return;
    setDeletingCommentId(commentId);
    try {
      await apiFetch(
        `/api/posts/${encodeURIComponent(activePost.slug)}/comments/${encodeURIComponent(commentId)}`,
        { method: 'DELETE' }
      );
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      setCommentError((err as Error).message || 'Gagal menghapus komentar.');
    } finally {
      setDeletingCommentId(null);
    }
  };

  if (slug) {
    return (
      <div className="page-canvas">
        <div className="relative container-shell max-w-4xl py-10 sm:py-12">
          <Link
            to="/informasi-publik"
            className="group mb-6 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-emerald-300 hover:text-emerald-900"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            Kembali ke Informasi Publik
          </Link>

          {loading ? (
            <div className="animate-pulse space-y-4 rounded-3xl border border-slate-200 bg-white p-8">
              <div className="h-6 w-3/4 rounded bg-slate-200" />
              <div className="h-4 w-1/2 rounded bg-slate-200" />
              <div className="h-48 rounded-2xl bg-slate-200" />
              <div className="h-4 rounded bg-slate-200" />
              <div className="h-4 w-5/6 rounded bg-slate-200" />
            </div>
          ) : error || !activePost ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Newspaper className="h-6 w-6" />
              </span>
              <p className="mt-4 text-sm font-semibold text-red-700">
                {error || 'Artikel tidak ditemukan.'}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <article className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_30px_80px_-50px_rgba(4,35,27,0.35)]">
                {activePost.gambarUrl && (
                  <div className="relative aspect-[16/10] w-full max-h-[460px] overflow-hidden bg-slate-900">
                    <img
                      src={activePost.gambarUrl}
                      alt={activePost.judul}
                      width={960}
                      height={540}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950/45 via-transparent to-transparent" />
                  </div>
                )}

                <div className="p-6 sm:p-10">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold tracking-wider text-emerald-800 uppercase">
                      <Newspaper className="h-3 w-3" />
                      Informasi Publik
                    </span>
                    {activePost.tags[0] && (
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                        {activePost.tags[0]}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-500">
                    <span>{formatDateIndo(activePost.createdAt, true)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Oleh {activePost.authorName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                      {comments.length} Komentar
                    </span>
                    <div className="ml-auto flex flex-wrap items-center gap-1.5">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`${activePost.judul}\n${window.location.href}`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100"
                      >
                        Bagikan WA
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(window.location.href);
                          const btn = document.getElementById('copy-article-link-btn');
                          if (btn) {
                            btn.textContent = 'Tersalin!';
                            window.setTimeout(() => {
                              btn.textContent = 'Salin Tautan';
                            }, 1800);
                          }
                        }}
                        id="copy-article-link-btn"
                        className="cursor-pointer rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        Salin Tautan
                      </button>
                    </div>
                  </div>

                  <h1 className="font-display mt-3 text-2xl leading-[1.15] font-extrabold tracking-tight text-ink-950 text-balance sm:text-[2.35rem]">
                    {activePost.judul}
                  </h1>
                  <p className="mt-3 text-base leading-relaxed text-slate-600 sm:text-lg">
                    {activePost.deskripsi}
                  </p>

                  <div className="mt-8 max-w-none space-y-4 border-t border-slate-200/80 pt-7 text-[15px] leading-relaxed whitespace-pre-line text-slate-800">
                    {activePost.isi}
                  </div>

                  {activePost.tags.length > 0 && (
                    <div className="mt-8 border-t border-slate-200/80 pt-6">
                      <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                        <Tag className="h-3.5 w-3.5 text-emerald-700" />
                        Kategori &amp; Topik Terkait
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {activePost.tags.map((tag) => {
                          const meta = getPublicCategoryMeta(tag);
                          const CatIcon = meta.icon;
                          return (
                            <Link
                              key={tag}
                              to={`/informasi-publik?tag=${encodeURIComponent(tag)}`}
                              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-ink-950 transition-all hover:border-emerald-300 hover:bg-emerald-50/70"
                            >
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-md ${meta.accentBg} ${meta.accentText}`}
                              >
                                <CatIcon className="h-3 w-3" />
                              </span>
                              <span>{tag}</span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </article>

              {/* Comments */}
              <section
                aria-labelledby="komentar-heading"
                className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-9"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-5">
                  <div>
                    <h2
                      id="komentar-heading"
                      className="font-display flex items-center gap-2 text-xl font-bold text-ink-950 sm:text-2xl"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
                        <MessageSquare className="h-4 w-4" />
                      </span>
                      Komentar
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                      Bagikan tanggapan atau pertanyaan Anda terkait informasi ini.
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-[10px] font-bold text-slate-600">
                    {comments.length} KOMENTAR
                  </span>
                </div>

                <form onSubmit={handleSubmitComment} className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="comment-name" className="field-label">
                        Nama Lengkap <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <User className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="comment-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={commentName}
                          onChange={(e) => setCommentName(e.target.value)}
                          placeholder="Masukkan nama Anda"
                          className="auth-input pl-10"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="comment-email" className="field-label">
                        Alamat Email <span className="text-red-600">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="comment-email"
                          type="email"
                          required
                          maxLength={160}
                          value={commentEmail}
                          onChange={(e) => setCommentEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="auth-input pl-10"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="comment-text" className="field-label">
                      Tulis Komentar <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      id="comment-text"
                      required
                      minLength={3}
                      maxLength={1500}
                      rows={3}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Tulis komentar, saran, atau pertanyaan Anda..."
                      className="field resize-y"
                    />
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        Email untuk verifikasi pengirim, tidak ditampilkan ke publik.
                      </span>
                      <span className="tabular-nums">{commentText.length}/1500</span>
                    </div>
                  </div>

                  {commentError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                    >
                      {commentError}
                    </div>
                  )}

                  {commentSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{commentSuccess}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingComment}
                      className="btn-shine group inline-flex cursor-pointer items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Send className="h-4 w-4 text-mint-300" />
                      {submittingComment ? 'Mengirim...' : 'Kirim Komentar'}
                    </button>
                  </div>
                </form>

                <div className="mt-8 border-t border-slate-200/80 pt-6">
                  {comments.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      Belum ada komentar pada postingan ini. Jadilah yang pertama berkomentar.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {comments.map((comment) => {
                        const initial =
                          comment.authorName.trim().charAt(0).toUpperCase() || 'W';
                        return (
                          <li key={comment.id} className="py-5 first:pt-1 last:pb-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-start gap-3">
                                <div
                                  aria-hidden="true"
                                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-700 to-mint-500 text-sm font-bold text-white"
                                >
                                  {initial}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="text-sm font-bold text-ink-950">
                                      {comment.authorName}
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                      {formatDateIndo(comment.createdAt, true)}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-sm leading-relaxed break-words whitespace-pre-line text-slate-700">
                                    {comment.text}
                                  </p>
                                </div>
                              </div>

                              {user?.role === 'super_admin' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment.id)}
                                  disabled={deletingCommentId === comment.id}
                                  title="Hapus komentar"
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Hapus</span>
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeCategoryMeta = getPublicCategoryMeta(selectedTag);
  const ActiveCategoryIcon = activeCategoryMeta.icon;
  const hasActiveFilter = selectedTag !== 'Semua' || search.trim().length > 0;

  const filtered = posts.filter((p) => {
    const matchesTag = selectedTag === 'Semua' || p.tags.includes(selectedTag);
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      p.judul.toLowerCase().includes(q) ||
      p.deskripsi.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q));
    return matchesTag && matchesQuery;
  });

  const handleResetFilters = () => {
    setSearch('');
    handleSelectTag('Semua');
  };

  return (
    <div className="theme-page-bg">
      <PageHero
        eyebrow="Publikasi Resmi Satgas Linmas"
        title={
          <>
            Informasi publik untuk{' '}
            <span className="text-gradient-mint">warga Mandalajati.</span>
          </>
        }
        description="Berita lapangan, pengumuman kewaspadaan bencana, jadwal patroli Trantibum, dan sosialisasi layanan masyarakat."
        icon={Newspaper}
        meta={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-300">
            <span className="inline-flex items-center gap-2">
              <Newspaper className="h-3.5 w-3.5 text-mint-400" />
              <strong className="font-mono font-bold text-white tabular-nums">{posts.length}</strong>{' '}
              publikasi
            </span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-mint-400" />
              <strong className="font-mono font-bold text-white tabular-nums">
                {Math.max(0, categoryEntries.length - 1)}
              </strong>{' '}
              kategori topik
            </span>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">
              ·
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5 text-mint-400" />
              Sumber resmi terverifikasi
            </span>
          </div>
        }
      />

      <div className="container-shell pt-8 pb-24 sm:py-12">
        {/* Modern Category Explorer & Search Command Deck */}
        <section
          aria-label="Eksplorasi Kategori Informasi Publik"
          className="relative overflow-hidden rounded-[26px] border border-slate-200/90 bg-white shadow-[0_24px_60px_-38px_rgba(4,11,9,0.28)]"
        >
          {/* Top dark-ink command bar */}
          <div className="relative overflow-hidden bg-ink-950 px-5 py-4 text-white sm:px-6 sm:py-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-12 h-48 w-48 rounded-full bg-emerald-500/20 blur-[70px]"
            />
            <div className="bg-grid-mint pointer-events-none absolute inset-0 opacity-20" />

            <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5 sm:items-center">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-mint-400/25 bg-mint-400/12 text-mint-300">
                  <ActiveCategoryIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-[10px] font-bold tracking-[0.16em] text-mint-300 uppercase">
                      Kategori Informasi
                    </span>
                    <span aria-hidden="true" className="text-white/20">
                      ·
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                      {filtered.length} dari {posts.length} publikasi
                    </span>
                  </div>
                  <h2 className="font-display mt-0.5 truncate text-base font-bold text-white sm:text-lg">
                    {selectedTag === 'Semua' ? 'Semua Topik Publikasi' : selectedTag}
                    <span className="ml-2 hidden text-xs font-normal text-slate-400 sm:inline">
                      : {activeCategoryMeta.subtitle}
                    </span>
                  </h2>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
                <div className="relative w-full sm:w-72 lg:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari judul, topik, atau ringkasan..."
                    aria-label="Cari informasi publik"
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-white/[0.07] py-2.5 pr-10 pl-10 text-sm text-white placeholder:text-slate-400 transition-all focus:border-mint-400/60 focus:bg-white/[0.11] focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Hapus pencarian"
                      className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-mint-400/30 bg-mint-400/10 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-mint-300 transition-colors hover:bg-mint-400/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Category Deck: Horizontal snap-scroll rail on mobile, sleek adaptive wrap on desktop */}
          <div className="bg-gradient-to-b from-slate-50/80 to-white px-4 py-4 sm:px-6 sm:py-5">
            <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0">
              <div
                role="tablist"
                aria-label="Daftar kategori informasi publik"
                className="flex items-stretch gap-2.5 sm:flex-wrap"
              >
                {categoryEntries.map(({ tag, count }) => {
                  const meta = getPublicCategoryMeta(tag);
                  const CatIcon = meta.icon;
                  const isActive = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectTag(tag)}
                      className={`group relative flex min-h-[48px] shrink-0 cursor-pointer items-center gap-2.5 overflow-hidden rounded-2xl border px-3.5 py-2.5 text-left whitespace-nowrap transition-all duration-200 ${
                        isActive
                          ? 'border-ink-950 bg-ink-950 text-white shadow-[0_14px_30px_-16px_rgba(4,11,9,0.85)]'
                          : 'border-slate-200/90 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-ink-950 hover:shadow-xs'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          isActive
                            ? 'bg-mint-400 text-ink-950'
                            : `${meta.accentBg} ${meta.accentText} group-hover:scale-105`
                        }`}
                      >
                        <CatIcon className="h-4 w-4" />
                      </span>
                      <span className="flex flex-col leading-tight">
                        <span className="text-xs font-bold">{tag}</span>
                        <span
                          className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                            isActive ? 'text-mint-300' : 'text-slate-400'
                          }`}
                        >
                          {count} artikel
                        </span>
                      </span>
                      {isActive && (
                        <motion.span
                          layoutId="public-info-category-indicator"
                          className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-full bg-gradient-to-r from-mint-400 to-lime-glow"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-3xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-7 rounded-3xl border border-red-200 bg-red-50/80 p-8 text-center sm:p-10">
            <p className="text-sm font-bold text-red-900">
              Gagal memuat daftar informasi publik.
            </p>
            <p className="mt-1 text-xs text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center justify-center rounded-xl bg-ink-950 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-7 rounded-3xl border border-dashed border-slate-300 bg-white/80 p-10 text-center sm:p-12">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Search className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-bold text-ink-950">
              Belum ada informasi yang cocok.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Coba kata kunci lain atau pilih kategori topik yang berbeda.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-ink-950 px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-ink-800"
              >
                <RotateCcw className="h-3.5 w-3.5 text-mint-300" />
                Tampilkan Semua Informasi
              </button>
            )}
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((post, index) => {
              const primaryTag = post.tags[0];
              const primaryMeta = primaryTag ? getPublicCategoryMeta(primaryTag) : null;
              const PrimaryIcon = primaryMeta?.icon || Newspaper;
              return (
                <Reveal key={post.id} delay={Math.min(index * 0.05, 0.25)} className="h-full">
                  <Link
                    to={`/informasi-publik/${post.slug}`}
                    className="card-lift group flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/85 bg-white shadow-xs transition-all hover:border-emerald-300"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900">
                      {post.gambarUrl ? (
                        <img
                          src={post.gambarUrl}
                          alt={post.judul}
                          width={640}
                          height={400}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-900 via-ink-900 to-ink-950 text-mint-300">
                          <Newspaper className="h-9 w-9 opacity-70" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-ink-950/65 via-ink-950/10 to-transparent" />
                      {primaryTag && (
                        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-ink-950/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md">
                          <PrimaryIcon className="h-3 w-3 text-mint-300" />
                          {primaryTag}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                          <span>{formatDateIndo(post.createdAt)}</span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <MessageSquare className="h-3 w-3" />
                            {post.commentCount ?? 0}
                          </span>
                          {post.tags.length > 1 && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="truncate font-medium text-emerald-800">
                                {post.tags.slice(1, 3).join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-base leading-snug font-bold text-ink-950 transition-colors group-hover:text-emerald-900 sm:text-[17px]">
                          {post.judul}
                        </h3>
                        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                          {post.deskripsi}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                          Baca Artikel
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition-all group-hover:bg-ink-950 group-hover:text-white">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
