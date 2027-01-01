import React, { useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { PAGE_CONTENT_GROUPS } from '../lib/pageContentRegistry';
import { DEFAULT_HIDDEN_SECTIONS, isSectionVisible } from '../lib/siteConfig';
import type { SiteConfig } from '../types';

interface Props {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig>>;
}

export function PageTextsEditorPanel({ config, setConfig }: Props) {
  const [selectedGroup, setSelectedGroup] = useState<string>('home');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();
  const visibleGroups = q
    ? PAGE_CONTENT_GROUPS.filter(
        (g) =>
          g.pageLabel.toLowerCase().includes(q) ||
          g.texts.some(
            (t) => t.label.toLowerCase().includes(q) || t.placeholder.toLowerCase().includes(q)
          ) ||
          g.toggles.some((t) => t.label.toLowerCase().includes(q))
      )
    : PAGE_CONTENT_GROUPS.filter((g) => g.id === selectedGroup);

  const setText = (key: string, value: string) => {
    setConfig((prev) => {
      const nextTexts = { ...(prev.pageTexts || {}) };
      if (!value) {
        delete nextTexts[key];
      } else {
        nextTexts[key] = value;
      }
      return { ...prev, pageTexts: nextTexts };
    });
  };

  const setHidden = (key: string, hidden: boolean) => {
    setConfig((prev) => {
      const nextHidden = { ...(prev.hiddenSections || {}) };
      if (DEFAULT_HIDDEN_SECTIONS[key] === true) {
        if (hidden) {
          delete nextHidden[key];
        } else {
          nextHidden[key] = false;
        }
      } else {
        if (hidden) {
          nextHidden[key] = true;
        } else {
          delete nextHidden[key];
        }
      }
      return { ...prev, hiddenSections: nextHidden };
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
          Edit Teks &amp; Tampil/Sembunyikan Bagian Halaman
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Ubah teks utama atau sembunyikan bagian tertentu di seluruh halaman publik. Kosongkan
          kolom teks untuk kembali memakai teks bawaan. Klik <strong>Simpan Pengaturan</strong> di
          atas untuk menerapkan perubahan ke semua pengunjung.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PAGE_CONTENT_GROUPS.map((g) => {
              const active = !q && selectedGroup === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedGroup(g.id);
                  }}
                  className={`min-h-[38px] cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  {g.pageLabel}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari teks atau bagian..."
              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>

      {visibleGroups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Tidak ada teks atau bagian yang cocok dengan pencarian &ldquo;{search}&rdquo;.
        </div>
      ) : (
        visibleGroups.map((group) => (
          <div
            key={group.id}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-900">
                  {group.pageLabel}
                </h4>
                <p className="font-mono text-[11px] text-slate-500">{group.routeHint}</p>
              </div>
            </div>

            {group.toggles.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  Tampilkan / Sembunyikan Bagian
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {group.toggles.map((tog) => {
                    const visible = isSectionVisible(config, tog.key);
                    return (
                      <div
                        key={tog.key}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <span className="text-xs font-medium text-slate-800">{tog.label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={visible}
                          onClick={() => setHidden(tog.key, visible)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            visible ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              visible ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {group.texts.length > 0 && (
              <div className="space-y-3">
                <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                  Edit Teks
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.texts.map((field) => {
                    const val = config.pageTexts?.[field.key] ?? '';
                    return (
                      <div
                        key={field.key}
                        className={`space-y-1.5 ${field.multiline ? 'sm:col-span-2' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`page-text-${field.key}`}
                            className="text-xs font-semibold text-slate-700"
                          >
                            {field.label}
                          </label>
                          {val && (
                            <button
                              type="button"
                              onClick={() => setText(field.key, '')}
                              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-700"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Reset
                            </button>
                          )}
                        </div>
                        {field.multiline ? (
                          <textarea
                            id={`page-text-${field.key}`}
                            rows={3}
                            maxLength={1000}
                            value={val}
                            onChange={(e) => setText(field.key, e.target.value)}
                            placeholder={field.placeholder}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                          />
                        ) : (
                          <input
                            id={`page-text-${field.key}`}
                            type="text"
                            maxLength={240}
                            value={val}
                            onChange={(e) => setText(field.key, e.target.value)}
                            placeholder={field.placeholder}
                            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                          />
                        )}
                        {field.hint && (
                          <p className="text-[11px] text-slate-500">{field.hint}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
