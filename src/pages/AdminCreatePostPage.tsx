import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, FilePlus2, ListChecks, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  apiFetch,
  getDashboardRouteForRole,
  processPostCoverImage,
  type ProcessedPostImage,
} from '../lib/api';
import { PublicPost } from '../types';

export function AdminCreatePostPage() {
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
  const [createdPost, setCreatedPost] = useState<PublicPost | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="h-72 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!user) return <Navigate to="/masuk" state={{ from: '/admin/tambah-postingan' }} replace />;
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
    setSubmitting(true);
    setMessage('');
    setError('');
    setCreatedPost(null);
    try {
      const res = await apiFetch<{ post: PublicPost }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          judul,
          deskripsi,
          isi,
          gambarUrl: gambarUrl || undefined,
          tags,
          slug: slug || undefined,
          seoTitle: seoTitle || undefined,
          seoDescription: seoDescription || undefined,
        }),
      });
      setCreatedPost(res.post);
      setJudul('');
      setDeskripsi('');
      setIsi('');
      setGambarUrl('');
      setRawImageFile(null);
      setImageMeta(null);
      setTags('');
      setSlug('');
      setSeoTitle('');
      setSeoDescription('');
      setMessage('Postingan Informasi Publik berhasil diterbitkan.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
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
          Daftar Postingan
        </Link>
        <Link
          to="/admin"
          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Kembali ke Komando Admin →
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Publikasi Informasi Resmi
            </p>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 mt-1">
              Tambah Postingan Informasi Publik
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Halaman khusus pembuatan berita &amp; pengumuman agar tidak menumpuk dengan daftar
              postingan lainnya.
            </p>
          </div>
          <Link
            to="/admin/postingan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl shrink-0"
          >
            <ListChecks className="w-4 h-4" />
            Kelola Postingan
          </Link>
        </div>

        {message && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {message}
            </span>
            {createdPost && (
              <div className="flex items-center gap-2">
                <Link
                  to={`/informasi-publik/${encodeURIComponent(createdPost.slug)}`}
                  className="underline hover:text-emerald-950"
                >
                  Lihat Artikel
                </Link>
                <span className="text-emerald-400">·</span>
                <Link
                  to={`/admin/edit-postingan/${encodeURIComponent(createdPost.id)}`}
                  className="underline hover:text-emerald-950"
                >
                  Edit
                </Link>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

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
              placeholder="Judul berita atau pengumuman resmi"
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
              placeholder="Ringkasan singkat satu sampai dua kalimat di bawah judul"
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
              placeholder="Tulis isi informasi publik secara lengkap..."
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
                placeholder="Kebencanaan, Trantibum, Mandalajati"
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

          {/* Kebutuhan Publikasi / SEO */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Kebutuhan Publikasi &amp; SEO
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Slug URL (Opsional)
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="judul-postingan-seo"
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
                  placeholder="Judul untuk mesin pencari"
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
                placeholder="Deskripsi ringkas untuk pratinjau pencarian"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || processingImage}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 rounded-xl cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            {submitting
              ? 'Menerbitkan...'
              : processingImage
                ? 'Memproses Gambar...'
                : 'Terbitkan Postingan Informasi Publik'}
          </button>
        </form>
      </div>
    </div>
  );
}
