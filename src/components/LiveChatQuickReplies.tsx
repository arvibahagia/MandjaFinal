import React, { useEffect, useState } from 'react';
import { Edit3, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useConfirm } from './ConfirmProvider';
import type { ChatQuickReply } from '../types';

const DEFAULT_CS_TEMPLATES: { id: string; title: string; message: string }[] = [
  {
    id: 'builtin-sapaan',
    title: 'Sapaan Pembuka',
    message: 'Halo, terima kasih telah menghubungi Posko SiMandja Kecamatan Mandalajati. Ada yang bisa kami bantu hari ini?',
  },
  {
    id: 'builtin-gps',
    title: 'Minta Titik GPS',
    message: 'Mohon kirimkan titik lokasi GPS atau patokan terdekat (nama jalan, RT/RW, atau bangunan di sekitar kejadian) agar petugas mudah menuju lokasi.',
  },
  {
    id: 'builtin-foto',
    title: 'Minta Foto Bukti',
    message: 'Apabila kondisi aman, mohon lampirkan foto kondisi terkini di lokasi untuk mempercepat verifikasi dan penanganan tim lapangan.',
  },
  {
    id: 'builtin-resi',
    title: 'Konfirmasi Resi',
    message: 'Laporan Anda sudah kami terima dan terdaftar resmi. Mohon simpan Nomor Resi untuk memantau perkembangan penanganan.',
  },
  {
    id: 'builtin-otw',
    title: 'Petugas Menuju Lokasi',
    message: 'Petugas piket Satgas Linmas saat ini sedang menuju lokasi kejadian. Mohon tetap waspada dan hubungi 112 jika situasi darurat.',
  },
  {
    id: 'builtin-proses',
    title: 'Sedang Ditangani',
    message: 'Tim lapangan telah tiba dan sedang melakukan penanganan di lokasi. Perkembangan akan segera kami sampaikan.',
  },
  {
    id: 'builtin-koordinasi',
    title: 'Koordinasi Lintas Instansi',
    message: 'Laporan Anda sedang kami koordinasikan bersama kelurahan terkait dan instansi berwenang agar dapat ditindaklanjuti dengan tepat.',
  },
  {
    id: 'builtin-maaf',
    title: 'Maaf Keterlambatan',
    message: 'Mohon maaf atas keterlambatan respons kami. Pesan Anda sudah kami baca dan sedang segera kami tindak lanjuti.',
  },
  {
    id: 'builtin-cek-resi',
    title: 'Panduan Cek Resi',
    message: 'Anda dapat memantau status penanganan laporan secara berkala melalui menu Cek Resi di website Lapor SiMandja.',
  },
  {
    id: 'builtin-selesai',
    title: 'Laporan Selesai',
    message: 'Penanganan laporan Anda telah selesai dilakukan. Terima kasih atas partisipasi Anda menjaga lingkungan Kecamatan Mandalajati.',
  },
  {
    id: 'builtin-identitas',
    title: 'Konfirmasi Kontak',
    message: 'Apakah ada nomor telepon/WhatsApp aktif yang dapat dihubungi petugas apabila membutuhkan petunjuk arah tambahan?',
  },
  {
    id: 'builtin-tutup',
    title: 'Salam Penutup',
    message: 'Baik, terima kasih telah menggunakan layanan Lapor SiMandja. Semoga hari Anda lancar dan tetap sehat.',
  },
];

interface Props {
  onSelect: (text: string) => void;
  canManage: boolean;
}

export default function LiveChatQuickReplies({ onSelect, canManage }: Props) {
  const confirm = useConfirm();
  const [items, setItems] = useState<ChatQuickReply[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');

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

  const closeForm = () => {
    setOpenAdd(false);
    setEditingId(null);
    setTitle('');
    setMessage('');
    setErr('');
  };

  const startEdit = (qr: ChatQuickReply) => {
    setEditingId(qr.id);
    setTitle(qr.title);
    setMessage(qr.message);
    setErr('');
    setOpenAdd(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setErr('');
    try {
      if (editingId) {
        const res = await apiFetch<{ item: ChatQuickReply }>(`/api/chat/quick-replies/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ title: title.trim(), message: message.trim() }),
        });
        setItems((prev) => prev.map((x) => (x.id === editingId ? res.item : x)));
      } else {
        const res = await apiFetch<{ item: ChatQuickReply }>('/api/chat/quick-replies', {
          method: 'POST',
          body: JSON.stringify({ title: title.trim(), message: message.trim() }),
        });
        setItems((prev) => [res.item, ...prev]);
      }
      closeForm();
    } catch (e) {
      setErr((e as Error).message || 'Gagal menyimpan template.');
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: 'Hapus Template Jawaban?',
      message: 'Apakah Anda yakin ingin menghapus template jawaban cepat ini?',
      confirmLabel: 'Yakin, Hapus',
      cancelLabel: 'Tidak',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiFetch(`/api/chat/quick-replies/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((x) => x.id !== id));
      if (editingId === id) closeForm();
    } catch {
      // handled silently
    }
  };

  return (
    <div className="mb-1.5 space-y-1">
      <div className="chat-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-0.5">
          <MessageSquare className="w-3 h-3 text-emerald-700" /> Cepat:
        </span>
        {DEFAULT_CS_TEMPLATES.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onSelect(tpl.message)}
            title={tpl.message}
            className="shrink-0 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 transition-colors hover:border-emerald-400 hover:bg-emerald-100 cursor-pointer"
          >
            {tpl.title}
          </button>
        ))}
        {items.map((qr) => (
          <div key={qr.id} className="inline-flex items-center shrink-0 rounded-lg border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-200 transition-colors">
            <button
              type="button"
              onClick={() => onSelect(qr.message)}
              title={qr.message}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-ink-700 hover:text-amber-900 cursor-pointer"
            >
              {qr.title}
            </button>
            {canManage && (
              <div className="inline-flex items-center gap-1 pr-1.5">
                <button
                  type="button"
                  onClick={() => startEdit(qr)}
                  className="text-slate-400 hover:text-blue-600 cursor-pointer"
                  title="Edit template"
                >
                  <Edit3 className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(qr.id)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Hapus template"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              </div>
            )}
          </div>
        ))}
        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (openAdd && !editingId) {
                closeForm();
              } else {
                setEditingId(null);
                setTitle('');
                setMessage('');
                setErr('');
                setOpenAdd(true);
              }
            }}
            className="inline-flex items-center gap-0.5 shrink-0 rounded-lg border border-dashed border-slate-300 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Template
          </button>
        )}
      </div>

      {openAdd && canManage && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
          <div className="text-[10.5px] font-bold text-slate-600">
            {editingId ? 'Edit Template Balasan Cepat' : 'Tambah Template Balasan Cepat'}
          </div>
          {err && <p className="text-[11px] font-semibold text-rose-600">{err}</p>}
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
            <button type="button" onClick={closeForm} className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 cursor-pointer">Batal</button>
            <button type="submit" className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1 text-[11px] font-bold text-white cursor-pointer">
              {editingId ? 'Simpan Perubahan' : 'Simpan'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
