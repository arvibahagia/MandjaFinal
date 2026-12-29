import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FilePlus2,
  Newspaper,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmProvider';
import { apiFetch, formatDateIndo, getDashboardRouteForRole } from '../lib/api';
import { PublicPost } from '../types';

export function AdminPostsPage() {
  const { user, loading } = useAuth();
  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [fetching, setFetching] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Terbit' | 'Draft'>('Semua');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadPosts = () => {
    setFetching(true);
    setErrorMsg('');
    apiFetch<{ posts: PublicPost[] }>('/api/admin/posts')
      .then((res) => setPosts(res.posts))
      .catch((err) =>
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat daftar postingan informasi publik.'
        )
      )
      .finally(() => setFetching(false));
  };

  useEffect(() => {
    if (user?.role === 'super_admin') {
      loadPosts();
    }
  }, [user]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter === 'Terbit' && !p.published) return false;
      if (statusFilter === 'Draft' && p.published) return false;
      if (!q) return true;
      return (
        p.judul.toLowerCase().includes(q) ||
        p.deskripsi.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [posts, search, statusFilter]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: '/admin/postingan' }} replace />;
  if (user.role !== 'super_admin') return <Navigate to={getDashboardRouteForRole(user.role)} replace />;

  const handleTogglePublish = async (post: PublicPost) => {
    setBusyId(post.id);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ post: PublicPost }>(
        `/api/posts/${encodeURIComponent(post.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ published: !post.published }),
        }
      );
      setPosts((prev) => prev.map((p) => (p.id === res.post.id ? res.post : p)));
      setNotice(
        res.post.published
          ? `Postingan "${res.post.judul}" sekarang diterbitkan.`
          : `Postingan "${res.post.judul}" dipindahkan ke Draft.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui status terbit postingan.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (post: PublicPost) => {
    setBusyId(post.id);
    setNotice('');
    setErrorMsg('');
    try {
      await apiFetch(`/api/posts/${encodeURIComponent(post.id)}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
      setConfirmDeleteId(null);
      setNotice(`Postingan "${post.judul}" berhasil dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus postingan.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Komando Admin
        </Link>

        <Link
          to="/admin/tambah-postingan"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
        >
          <FilePlus2 className="w-4 h-4" />
          Tambah Postingan Baru
        </Link>
      </div>

      {/* Header */}
      <div className="bg-slate-950 text-white rounded-2xl p-6 sm:p-7 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400">
            Manajemen Redaksi Publik
          </p>
          <h1 className="font-display text-2xl font-extrabold mt-1">
            Daftar Postingan Informasi Publik
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Kelola berita, pengumuman resmi, status terbit/draft, dan metadata SEO di halaman
            terpisah agar dasbor tetap rapi.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Total:</span>{' '}
            <strong className="text-white tabular-nums">{posts.length}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800">
            <span className="text-slate-400">Terbit:</span>{' '}
            <strong className="text-emerald-400 tabular-nums">
              {posts.filter((p) => p.published).length}
            </strong>
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, ringkasan, atau tag postingan..."
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-xl text-xs focus:outline-none focus:border-emerald-700"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 w-fit">
          {(['Semua', 'Terbit', 'Draft'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                statusFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Posts Table / Cards */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {fetching ? (
          <div className="p-10 text-center text-xs text-slate-500">Memuat daftar postingan...</div>
        ) : filteredPosts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Newspaper className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600">Tidak ada postingan yang sesuai filter.</p>
            <Link
              to="/admin/tambah-postingan"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-xl"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Buat Postingan Pertama
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredPosts.map((post) => (
              <div
                key={post.id}
                className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-4 min-w-0">
                  {post.gambarUrl ? (
                    <img
                      src={post.gambarUrl}
                      alt={post.judul}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
width={64} height={64} />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <Newspaper className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[11px] border ${
                          post.published
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {post.published ? 'Terbit' : 'Draft'}
                      </span>
                      <span className="font-mono text-slate-500">
                        {formatDateIndo(post.createdAt)}
                      </span>
                      {post.tags.length > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600 font-medium">{post.tags.join(', ')}</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-base font-bold text-slate-900 truncate">
                      {post.judul}
                    </h2>
                    <p className="text-xs text-slate-600 line-clamp-2">{post.deskripsi}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/informasi-publik/${post.slug}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Lihat
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === post.id}
                    onClick={() => handleTogglePublish(post)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 disabled:opacity-60 border border-slate-300 rounded-xl cursor-pointer"
                  >
                    {post.published ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Draftkan
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Terbitkan
                      </>
                    )}
                  </button>
                  <Link
                    to={`/admin/edit-postingan/${encodeURIComponent(post.id)}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </Link>
                  {confirmDeleteId === post.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => void handleDelete(post)}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-xl cursor-pointer"
                      >
                        {busyId === post.id ? 'Menghapus...' : 'Yakin Hapus'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === post.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === post.id}
                      onClick={() => setConfirmDeleteId(post.id)}
                      aria-label={`Hapus ${post.judul}`}
                      className="p-2 text-red-700 hover:bg-red-50 disabled:opacity-60 border border-red-200 rounded-xl cursor-pointer"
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
  );
}
