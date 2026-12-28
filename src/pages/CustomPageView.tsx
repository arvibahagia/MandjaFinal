import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, FileText } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';
import { apiFetch, formatDateIndo } from '../lib/api';
import type { CustomPageItem } from '../types';

function renderSafeBlocks(content: string) {
  const lines = content.split(/\r?\n/);
  const blocks: Array<
    | { type: 'h2'; text: string }
    | { type: 'ul'; items: string[] }
    | { type: 'p'; text: string }
  > = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      blocks.push({ type: 'h2', text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      const itemText = line.slice(2).trim();
      const prev = blocks[blocks.length - 1];
      if (prev && prev.type === 'ul') {
        prev.items.push(itemText);
      } else {
        blocks.push({ type: 'ul', items: [itemText] });
      }
      continue;
    }
    blocks.push({ type: 'p', text: line });
  }

  return blocks.map((b, idx) => {
    if (b.type === 'h2') {
      return (
        <h2 key={idx} className="mt-6 font-display text-lg font-extrabold text-ink-950">
          {b.text}
        </h2>
      );
    }
    if (b.type === 'ul') {
      return (
        <ul key={idx} className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-700">
          {b.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-700">
        {b.text}
      </p>
    );
  });
}

export function CustomPageView() {
  const { slug } = useParams<{ slug: string }>();
  const [page, setPage] = useState<CustomPageItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    apiFetch<{ page: CustomPageItem }>(
      `/api/custom-pages/public/${encodeURIComponent(slug || '')}`
    )
      .then((res) => {
        if (!active) return;
        setPage(res.page);
      })
      .catch(() => {
        if (!active) return;
        setNotFound(true);
        setPage(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center theme-page-bg px-4 py-16">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-700" />
      </div>
    );
  }

  if (notFound || !page) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center theme-page-bg px-4 py-16">
        <div className="max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="font-display text-xl font-extrabold text-ink-950">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-sm text-slate-600">
            Halaman yang Anda buka belum dipublikasikan atau sudah dipindahkan.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="theme-page-bg">
      <PageHero
        eyebrow={page.category || 'Informasi Resmi'}
        title={page.title}
        description={page.summary || 'Informasi resmi Satgas Linmas Kecamatan Mandalajati.'}
        icon={FileText}
      />
      <div className="container-shell max-w-5xl py-5 sm:py-7">
        <article className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 pb-4 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-emerald-700" />
              Diperbarui {formatDateIndo(page.updatedAt)}
            </span>
            <span>·</span>
            <span>{page.createdBy}</span>
          </div>
          <div className="space-y-3">{renderSafeBlocks(page.content)}</div>
          <div className="border-t border-slate-100 pt-5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:text-emerald-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Beranda
            </Link>
          </div>
        </article>
      </div>
    </div>
  );
}
