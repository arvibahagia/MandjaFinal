import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  apiFetch,
  getDashboardRouteForRole,
  processPostCoverImage,
  type ProcessedPostImage,
} from '../lib/api';
import { PublicPost } from '../types';

export function AdminEditPostPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();

  const [judul, setJudul] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [isi, setIsi] = useState('');
  const [gambarUrl, setGambarUrl] = useState('');
  const [rawImageFile, setRawImageFile] = useState<File | null>(null);
  const [imageFitMode, setImageFitMode] = useState<'auto' | 'cover'>('auto');
  const [imageMeta, setImageMeta] = useState<ProcessedPostImage | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [tags, setTags] = useState('');
  const [slug, setSlug] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [published, setPublished] = useState(true);

  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'super_admin' || !id) return;
    setFetching(true);
    apiFetch<{ post: PublicPost }>(`/api/posts/${encodeURIComponent(id)}`)
      .then((res) => {
        const p = res.post;
        setJudul(p.judul);
        setDeskripsi(p.deskripsi);
        setIsi(p.isi);
        setGambarUrl(p.gambarUrl || '');
        setTags(p.tags.join(', '));
        setSlug(p.slug);
        setSeoTitle(p.seoTitle || '');
        setSeoDescription(p.seoDescription || '');
        setPublished(p.published);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setFetching(false));
  }, [user, id]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: `/admin/edit-postingan/${id}` }} replace />;
  if (user.role !== 'super_admin') return <Navigate to={getDashboardRouteForRole(user.role)} replace />;

  const runImageProcessing = async (file: File, fitMode: 'auto' | 'cover') => {
    setError('');
    setProcessingImage(true);
    try {
      const processed = await processPostCoverImage(file, { fitMode });
      setGambarUrl(processed.dataUrl);
      setImageMeta(processed);
    } catch (err) {
      setError((err as Error).message || 'Gagal memproses gambar postingan.');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setRawImageFile(f);
    await runImageProcessing(f, imageFitMode);
  };

  const handleChangeFitMode = async (mode: 'auto' | 'cover') => {
    setImageFitMode(mode);
    if (rawImageFile) {
      await runImageProcessing(rawImageFile, mode);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await apiFetch<{ post: PublicPost }>(`/api/posts/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          judul,
          deskripsi,
          isi,
          gambarUrl: gambarUrl || '',
          tags,
          slug,
          seoTitle: seoTitle || undefined,
          seoDescription: seoDescription || undefined,
          published,
        }),
      });
      setSlug(res.post.slug);
      setMessage('Perubahan postingan berhasil disimpan.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/postingan"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 hover:text-emerald-950"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Daftar Postingan
        </Link>
        <Link
          to="/admin"
          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Ke Komando Admin →
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
            Editor Informasi Publik
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 mt-1">
            Edit Postingan Resmi
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Perbarui isi berita, status publikasi, gambar, atau metadata SEO postingan ini.
          </p>
        </div>

        {message && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {fetching ? (
          <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Postingan
              </label>
              <input
                type="text"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi di Bawah Judul
              </label>
              <input
                type="text"
                required
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Isi Postingan Lengkap
              </label>
              <textarea
                required
                rows={7}
                value={isi}
                onChange={(e) => setIsi(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tag (pisahkan dengan koma)
                </label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Gambar Utama (Otomatis Pas 16:10 &amp; Terkompresi)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl cursor-pointer">
                    <Camera className="w-4 h-4" />
                    {processingImage ? 'Menyesuaikan...' : gambarUrl ? 'Ganti Gambar' : 'Pilih Gambar'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={processingImage}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {rawImageFile && (
                    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => handleChangeFitMode('auto')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer ${
                          imageFitMode === 'auto'
                            ? 'bg-emerald-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Pas Otomatis
                      </button>
                      <button
                        type="button"
                        disabled={processingImage}
                        onClick={() => handleChangeFitMode('cover')}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer ${
                          imageFitMode === 'cover'
                            ? 'bg-emerald-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Penuh (Crop)
                      </button>
                    </div>
                  )}
                  {gambarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setGambarUrl('');
                        setRawImageFile(null);
                        setImageMeta(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                {gambarUrl && (
                  <div className="space-y-1.5 pt-1">
                    <div className="aspect-[16/10] w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                      <img
                        src={gambarUrl}
                        alt="Pratinjau gambar postingan"
                        className="h-full w-full object-cover"
width={640} height={400} />
                    </div>
                    {imageMeta && (
                      <p className="text-[11px] text-emerald-800 font-medium">
                        Otomatis disesuaikan ke {imageMeta.width}×{imageMeta.height} px · Terkompresi{' '}
                        {imageMeta.originalSizeKb >= 1024
                          ? `${(imageMeta.originalSizeKb / 1024).toFixed(1)} MB`
                          : `${imageMeta.originalSizeKb} KB`}{' '}
                        → <strong>{imageMeta.compressedSizeKb} KB</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* SEO & Publication Status */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Status Publikasi &amp; SEO
              </h2>
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700 rounded"
                />
                <span>Terbitkan ke publik (jika tidak dicentang, disimpan sebagai Draft)</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Slug URL
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    SEO Meta Title
                  </label>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  SEO Meta Description
                </label>
                <input
                  type="text"
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || processingImage}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving
                  ? 'Menyimpan...'
                  : processingImage
                    ? 'Memproses Gambar...'
                    : 'Simpan Perubahan Postingan'}
              </button>
              <Link
                to="/admin/postingan"
                className="px-4 py-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Lihat Semua Postingan
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
