import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ShieldCheck, QrCode, Search, CheckCircle2, XCircle, ArrowRight } from 'lucide-react';
import { PageHero } from '../components/ui/PageHero';
import QrScannerModal from '../components/QrScannerModal';

interface VerifyResult {
  valid: boolean;
  type?: 'ticket' | 'kta';
  code?: string;
  label?: string;
  details?: Record<string, string>;
  message?: string;
}

export function VerifyDocPage() {
  const { kode } = useParams<{ kode?: string }>();
  const navigate = useNavigate();
  const [inputCode, setInputCode] = useState(kode ? decodeURIComponent(kode) : '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const runVerify = async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch(`/api/verify/${encodeURIComponent(cleaned)}`);
      const data = (await res.json()) as VerifyResult;
      setResult(data);
    } catch {
      setResult({ valid: false, message: 'Gagal menghubungi server verifikasi. Coba lagi.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (kode) {
      const decoded = decodeURIComponent(kode);
      setInputCode(decoded);
      void runVerify(decoded);
    }
  }, [kode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputCode.trim();
    if (!cleaned) return;
    navigate(`/verifikasi/${encodeURIComponent(cleaned)}`);
    void runVerify(cleaned);
  };

  return (
    <div className="min-h-screen theme-page-bg pb-16">
      <PageHero
        eyebrow="Keaslian Dokumen Resmi"
        title={
          <>
            Verifikasi <span className="text-mint-300">QR &amp; Dokumen</span>
          </>
        }
        description="Periksa keaslian Nomor Tiket Laporan (Resi PDF) maupun Nomor KTA Satgas Linmas Kecamatan Mandalajati secara langsung dari database resmi."
        icon={ShieldCheck}
      />

      <div className="mx-auto -mt-8 max-w-2xl px-4 sm:px-6 relative z-10 space-y-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-4"
        >
          <label className="block text-xs font-extrabold uppercase tracking-wider text-emerald-950">
            Masukkan Nomor Tiket atau Nomor KTA
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Contoh: SMJ-20261227-001 atau KTA-2024-..."
                className="field pl-10 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <QrCode className="h-4 w-4" />
              Scan QR
            </button>
            <button
              type="submit"
              disabled={loading || !inputCode.trim()}
              className="cursor-pointer rounded-full bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {loading ? 'Memeriksa...' : 'Verifikasi'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Demi privasi warga, halaman ini hanya menampilkan status keaslian dokumen dan informasi non-sensitif.
          </p>
        </form>

        {result && (
          <div
            className={`rounded-3xl border p-6 shadow-sm space-y-4 ${
              result.valid
                ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950'
                : 'border-rose-300 bg-rose-50/80 text-rose-950'
            }`}
          >
            <div className="flex items-start gap-3">
              {result.valid ? (
                <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="h-7 w-7 shrink-0 text-rose-600" />
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-extrabold">
                  {result.valid ? result.label || 'Dokumen Terverifikasi Resmi' : 'Dokumen Tidak Ditemukan'}
                </h2>
                <p className="mt-0.5 text-xs opacity-90">
                  {result.message ||
                    (result.valid
                      ? 'Kode tercatat resmi pada sistem LAPOR SiMandja Kecamatan Mandalajati.'
                      : 'Nomor dokumen tidak ditemukan dalam database resmi.')}
                </p>
              </div>
            </div>

            {result.valid && result.details && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-2xl border border-emerald-200 bg-white p-4">
                {Object.entries(result.details).map(([k, v]) => (
                  <div key={k} className="text-xs">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k}</p>
                    <p className="font-semibold text-slate-900">{v}</p>
                  </div>
                ))}
              </div>
            )}

            {result.valid && result.type === 'ticket' && result.code && (
              <Link
                to={`/cek-status/${encodeURIComponent(result.code)}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-900"
              >
                Lihat Progres Tiket
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}
      </div>

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Scan QR Dokumen / KTA"
        onScan={(raw) => {
          setScannerOpen(false);
          const cleaned = raw.trim();
          const ticketMatch = cleaned.match(/SMJ-[A-Z0-9-]+/i);
          const value = ticketMatch ? ticketMatch[0] : cleaned;
          setInputCode(value);
          navigate(`/verifikasi/${encodeURIComponent(value)}`);
          void runVerify(value);
        }}
      />
    </div>
  );
}
