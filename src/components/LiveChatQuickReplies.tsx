import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Zap } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { ChatQuickReply } from '../types';

interface Props {
  onSelect: (text: string) => void;
  canManage: boolean;
}

export default function LiveChatQuickReplies({ onSelect, canManage }: Props) {
  const [items, setItems] = useState<ChatQuickReply[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ items: ChatQuickReply[] }>('/api/chat/quick-replies');
        setItems(res.items || []);
      } catch {
        // silent fallback
      }
    })();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    try {
      const res = await apiFetch<{ item: ChatQuickReply }>('/api/chat/quick-replies', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), message: message.trim() }),
      });
      setItems((prev) => [res.item, ...prev]);
      setTitle('');
      setMessage('');
      setOpenAdd(false);
    } catch {
      // handled silently
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/chat/quick-replies/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch {
      // handled silently
    }
  };

  return (
    <div className="space-y-1.5 mb-2">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
          <Zap className="w-3 h-3 text-amber-500" /> Cepat:
        </span>
        {items.map((qr) => (
          <div key={qr.id} className="inline-flex items-center shrink-0 rounded-lg border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-200 transition-colors">
            <button
              type="button"
              onClick={() => onSelect(qr.message)}
              title={qr.message}
              className="px-2 py-1 text-[11px] font-semibold text-ink-700 hover:text-amber-900 cursor-pointer"
            >
              {qr.title}
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => handleDelete(qr.id)}
                className="pr-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                title="Hapus template"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        ))}
        {canManage && (
          <button
            type="button"
            onClick={() => setOpenAdd((v) => !v)}
            className="inline-flex items-center gap-0.5 shrink-0 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Template
          </button>
        )}
      </div>

      {openAdd && canManage && (
        <form onSubmit={handleAdd} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul singkat (misal: Minta Foto Lokasi)"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          />
          <textarea
            required
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Isi pesan balasan cepat..."
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
          />
          <div className="flex items-center gap-2 justify-end">
            <button type="button" onClick={() => setOpenAdd(false)} className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 cursor-pointer">Batal</button>
            <button type="submit" className="rounded-lg bg-ink-900 px-3 py-1 text-[11px] font-bold text-white cursor-pointer">Simpan</button>
          </div>
        </form>
      )}
    </div>
  );
}
