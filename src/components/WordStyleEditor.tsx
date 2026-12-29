import React, { useMemo, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Columns2,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  Calendar,
} from 'lucide-react';

interface WordStyleEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  required?: boolean;
  minRows?: number;
}

type ViewMode = 'edit' | 'split' | 'preview';

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
}

function renderInlineSafe(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('__') && token.endsWith('__')) {
      nodes.push(
        <span key={key++} className="underline underline-offset-2">
          {token.slice(2, -2)}
        </span>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<del key={key++}>{token.slice(2, -2)}</del>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-emerald-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const mLink = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (mLink && isSafeUrl(mLink[2])) {
        nodes.push(
          <a
            key={key++}
            href={mLink[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
          >
            {mLink[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function SafeDocumentPreview({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const out: React.ReactNode[] = [];
    let i = 0;
    let key = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (trimmed.startsWith('```')) {
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        out.push(
          <pre
            key={key++}
            className="my-3 overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-emerald-200"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        continue;
      }

      if (trimmed === '---' || trimmed === '***') {
        out.push(<hr key={key++} className="my-4 border-slate-200" />);
        i += 1;
        continue;
      }

      if (/^!\[[^\]]*\]\([^)]+\)$/.test(trimmed)) {
        const mImg = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
        if (mImg && isSafeUrl(mImg[2])) {
          out.push(
            <figure key={key++} className="my-4">
              <img
                src={mImg[2]}
                alt={mImg[1] || 'Gambar postingan'}
                className="max-h-96 w-full rounded-xl border border-slate-200 object-cover"
              />
              {mImg[1] && (
                <figcaption className="mt-1.5 text-center text-xs text-slate-500">
                  {mImg[1]}
                </figcaption>
              )}
            </figure>
          );
          i += 1;
          continue;
        }
      }

      if (trimmed.startsWith('### ')) {
        out.push(
          <h3 key={key++} className="mt-4 mb-1.5 text-base font-bold text-slate-900">
            {renderInlineSafe(trimmed.slice(4))}
          </h3>
        );
        i += 1;
        continue;
      }
      if (trimmed.startsWith('## ')) {
        out.push(
          <h2 key={key++} className="mt-5 mb-2 text-lg font-extrabold text-slate-900">
            {renderInlineSafe(trimmed.slice(3))}
          </h2>
        );
        i += 1;
        continue;
      }
      if (trimmed.startsWith('# ')) {
        out.push(
          <h1 key={key++} className="mt-5 mb-2 text-xl font-extrabold text-slate-900">
            {renderInlineSafe(trimmed.slice(2))}
          </h1>
        );
        i += 1;
        continue;
      }

      if (trimmed.startsWith('> ')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('> ')) {
          quoteLines.push(lines[i].trim().slice(2));
          i += 1;
        }
        out.push(
          <blockquote
            key={key++}
            className="my-3 border-l-4 border-emerald-600 bg-emerald-50/50 px-4 py-2 text-sm italic text-slate-700"
          >
            {quoteLines.map((ql, qi) => (
              <p key={qi}>{renderInlineSafe(ql)}</p>
            ))}
          </blockquote>
        );
        continue;
      }

      if (trimmed.includes('|') && i + 1 < lines.length && /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())) {
        const parseRow = (row: string) =>
          row
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((cell) => cell.trim());
        const header = parseRow(lines[i]);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseRow(lines[i]));
          i += 1;
        }
        out.push(
          <div key={key++} className="my-4 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 font-bold text-slate-800">
                <tr>
                  {header.map((h, hi) => (
                    <th key={hi} className="border-b border-slate-200 px-3 py-2">
                      {renderInlineSafe(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {header.map((_, ci) => (
                      <td key={ci} className="px-3 py-2 text-slate-700">
                        {renderInlineSafe(r[ci] || '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      if (/^[-*] /.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*] /.test(lines[i].trim())) {
          items.push(lines[i].trim().slice(2));
          i += 1;
        }
        out.push(
          <ul key={key++} className="my-2 list-disc space-y-1 pl-6 text-sm text-slate-700">
            {items.map((it, ii) => (
              <li key={ii}>{renderInlineSafe(it)}</li>
            ))}
          </ul>
        );
        continue;
      }

      if (/^\d+\. /.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\. /.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\. /, ''));
          i += 1;
        }
        out.push(
          <ol key={key++} className="my-2 list-decimal space-y-1 pl-6 text-sm text-slate-700">
            {items.map((it, ii) => (
              <li key={ii}>{renderInlineSafe(it)}</li>
            ))}
          </ol>
        );
        continue;
      }

      out.push(
        <p key={key++} className="my-2 text-sm leading-relaxed text-slate-700">
          {renderInlineSafe(line)}
        </p>
      );
      i += 1;
    }

    return out;
  }, [content]);

  if (!content.trim()) {
    return (
      <p className="py-12 text-center text-xs text-slate-400">
        Pratinjau dokumen akan muncul di sini saat Anda mulai menulis...
      </p>
    );
  }

  return <div className="space-y-1">{blocks}</div>;
}

export function WordStyleEditor({
  value,
  onChange,
  placeholder = 'Tulis isi informasi publik secara lengkap...',
  required = false,
  minRows = 12,
}: WordStyleEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const stats = useMemo(() => {
    const trimmed = value.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = value.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    return { words, chars, readMin };
  }, [value]);

  const applyChange = (next: string, selStart?: number, selEnd?: number) => {
    setUndoStack((prev) => [...prev.slice(-39), value]);
    setRedoStack([]);
    onChange(next);
    if (selStart !== undefined && selEnd !== undefined) {
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(selStart, selEnd);
      });
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevVal = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r.slice(-39), value]);
    onChange(prevVal);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextVal = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s.slice(-39), value]);
    onChange(nextVal);
  };

  const wrapSelection = (before: string, after: string, fallbackText: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    applyChange(next, start + before.length, start + before.length + selected.length);
  };

  const prefixLines = (prefix: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndRaw = value.indexOf('\n', end);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const transformed = lines
      .map((line, idx) => {
        const p = prefix === '1. ' ? `${idx + 1}. ` : prefix;
        return line.startsWith(p) ? line.slice(p.length) : `${p}${line}`;
      })
      .join('\n');
    const next = value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    applyChange(next, lineStart, lineStart + transformed.length);
  };

  const insertBlock = (snippet: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const needsLeadingNl = start > 0 && value[start - 1] !== '\n' ? '\n\n' : '';
    const needsTrailingNl = end < value.length && value[end] !== '\n' ? '\n\n' : '';
    const next =
      value.slice(0, start) + needsLeadingNl + snippet + needsTrailingNl + value.slice(end);
    const pos = start + needsLeadingNl.length + snippet.length;
    applyChange(next, pos, pos);
  };

  const handleInsertLink = () => {
    const url = window.prompt('Masukkan alamat tautan (contoh: https://bandung.go.id):', 'https://');
    if (!url || !isSafeUrl(url)) return;
    wrapSelection('[', `](${url.trim()})`, 'teks tautan');
  };

  const handleInsertImage = () => {
    const url = window.prompt('Masukkan URL gambar (https://...):', 'https://');
    if (!url || !isSafeUrl(url)) return;
    const alt = window.prompt('Keterangan gambar (opsional):', 'Dokumentasi kegiatan') || '';
    insertBlock(`![${alt.trim()}](${url.trim()})`);
  };

  const handleInsertTable = () => {
    insertBlock(
      '| Kolom 1 | Kolom 2 | Kolom 3 |\n| --- | --- | --- |\n| Data 1 | Data 2 | Data 3 |\n| Data 4 | Data 5 | Data 6 |'
    );
  };

  const handleInsertDate = () => {
    const today = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
    wrapSelection('', '', today);
  };

  const handleClearFormatting = () => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === end) return;
    const cleaned = value
      .slice(start, end)
      .replace(/(\*\*|__|~~|\*|`)/g, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s+/gm, '');
    const next = value.slice(0, start) + cleaned + value.slice(end);
    applyChange(next, start, start + cleaned.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    if (k === 'b') {
      e.preventDefault();
      wrapSelection('**', '**', 'teks tebal');
    } else if (k === 'i') {
      e.preventDefault();
      wrapSelection('*', '*', 'teks miring');
    } else if (k === 'u') {
      e.preventDefault();
      wrapSelection('__', '__', 'teks bergaris bawah');
    } else if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      handleUndo();
    } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      handleRedo();
    }
  };

  const toolBtn =
    'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-slate-700 transition-colors hover:border-slate-200 hover:bg-white hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/10">
      {/* Ribbon Toolbar (Microsoft Word style) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-0.5">
          {/* Undo / Redo */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="Urungkan (Ctrl+Z)"
            className={toolBtn}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Ulangi (Ctrl+Y)"
            className={toolBtn}
          >
            <Redo2 className="h-4 w-4" />
          </button>

          <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Headings */}
          <button type="button" onClick={() => prefixLines('# ')} title="Judul 1" className={toolBtn}>
            <Heading1 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => prefixLines('## ')} title="Judul 2" className={toolBtn}>
            <Heading2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => prefixLines('### ')} title="Judul 3" className={toolBtn}>
            <Heading3 className="h-4 w-4" />
          </button>

          <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Font style */}
          <button
            type="button"
            onClick={() => wrapSelection('**', '**', 'teks tebal')}
            title="Tebal (Ctrl+B)"
            className={toolBtn}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => wrapSelection('*', '*', 'teks miring')}
            title="Miring (Ctrl+I)"
            className={toolBtn}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => wrapSelection('__', '__', 'teks bergaris bawah')}
            title="Garis Bawah (Ctrl+U)"
            className={toolBtn}
          >
            <Underline className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => wrapSelection('~~', '~~', 'teks dicoret')}
            title="Coret Teks"
            className={toolBtn}
          >
            <Strikethrough className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleClearFormatting}
            title="Hapus Format Teks Terpilih"
            className={toolBtn}
          >
            <RemoveFormatting className="h-4 w-4" />
          </button>

          <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Lists & Blocks */}
          <button type="button" onClick={() => prefixLines('- ')} title="Daftar Poin" className={toolBtn}>
            <List className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => prefixLines('1. ')} title="Daftar Bernomor" className={toolBtn}>
            <ListOrdered className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => prefixLines('> ')} title="Kutipan" className={toolBtn}>
            <Quote className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => insertBlock('---\n')}
            title="Garis Pemisah"
            className={toolBtn}
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => wrapSelection('`', '`', 'kode')}
            title="Kode"
            className={toolBtn}
          >
            <Code className="h-4 w-4" />
          </button>

          <span className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

          {/* Insert objects */}
          <button type="button" onClick={handleInsertLink} title="Sisipkan Tautan" className={toolBtn}>
            <LinkIcon className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleInsertImage} title="Sisipkan Gambar URL" className={toolBtn}>
            <ImageIcon className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleInsertTable} title="Sisipkan Tabel" className={toolBtn}>
            <Table2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleInsertDate} title="Sisipkan Tanggal Hari Ini" className={toolBtn}>
            <Calendar className="h-4 w-4" />
          </button>
        </div>

        {/* View Mode Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
          {[
            { id: 'edit' as const, label: 'Tulis', icon: FileText },
            { id: 'split' as const, label: 'Split', icon: Columns2 },
            { id: 'preview' as const, label: 'Pratinjau', icon: Eye },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                viewMode === id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Document Canvas */}
      <div
        className={`bg-slate-100/70 p-3 sm:p-5 ${
          viewMode === 'split' ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : ''
        }`}
      >
        {viewMode !== 'preview' && (
          <div className="mx-auto w-full rounded-xl border border-slate-200 bg-white shadow-xs">
            <textarea
              ref={textareaRef}
              required={required}
              rows={minRows}
              value={value}
              onKeyDown={handleKeyDown}
              onChange={(e) => {
                setUndoStack((prev) => [...prev.slice(-39), value]);
                setRedoStack([]);
                onChange(e.target.value);
              }}
              placeholder={placeholder}
              className="w-full resize-y rounded-xl bg-white p-4 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none sm:p-6"
            />
          </div>
        )}

        {viewMode !== 'edit' && (
          <div className="mx-auto min-h-[280px] w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="mb-3 border-b border-slate-100 pb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Pratinjau Dokumen
            </div>
            <SafeDocumentPreview content={value} />
          </div>
        )}
      </div>

      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2 font-mono text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span>{stats.words} kata</span>
          <span>{stats.chars} karakter</span>
          <span>~{stats.readMin} mnt baca</span>
        </div>
        <span className="hidden text-[10px] text-slate-400 sm:inline">
          Pintasan: Ctrl+B Tebal · Ctrl+I Miring · Ctrl+U Garis Bawah · Ctrl+Z Urungkan
        </span>
      </div>
    </div>
  );
}
