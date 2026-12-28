import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, Search } from 'lucide-react';

export function NotFoundPage() {
  return (
    <section className="flex min-h-[58vh] items-center justify-center theme-page-bg px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_24px_60px_-42px_rgba(4,35,27,0.3)] sm:rounded-3xl sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
          <Compass className="h-7 w-7" />
        </span>
        <p className="mt-5 font-mono text-xs font-extrabold tracking-[0.2em] text-emerald-700 uppercase">
          Error 404
        </p>
        <h1 className="mt-1.5 font-display text-2xl font-extrabold text-ink-950 sm:text-3xl">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
          Alamat yang Anda buka mungkin sudah dipindahkan, salah ketik, atau tidak tersedia lagi.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink-950 px-5 py-3 text-xs font-bold text-white transition-colors hover:bg-emerald-800"
          >
            <Home className="h-4 w-4 text-mint-300" />
            Kembali ke Beranda
          </Link>
          <Link
            to="/cek-status"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-ink-950 transition-colors hover:bg-slate-50"
          >
            <Search className="h-4 w-4 text-emerald-700" />
            Cek Status Laporan
          </Link>
        </div>
      </div>
    </section>
  );
}
