import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Image as ImageIcon,
  Printer,
  X,
} from 'lucide-react';
import {
  downloadKtaPdf,
  downloadKtaSideImage,
  renderKtaSideImages,
} from '../lib/pdfGenerator';
import { type KtaCard } from '../types';
import { ModalPortal } from './ModalPortal';

interface Props {
  kta: KtaCard;
  onClose: () => void;
  onEdit?: () => void;
}

type ViewSide = 'front' | 'back' | 'both';

export function KtaCardModal({ kta, onClose, onEdit }: Props) {
  const [viewSide, setViewSide] = useState<ViewSide>('front');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);
  const [frontImgUrl, setFrontImgUrl] = useState<string>('');
  const [backImgUrl, setBackImgUrl] = useState<string>('');
  const [renderLoading, setRenderLoading] = useState(true);
  const [printMode, setPrintMode] = useState<ViewSide>('both');

  const isLinmasRw = kta.memberCategory === 'linmas_rw';

  useEffect(() => {
    let active = true;
    setRenderLoading(true);
    renderKtaSideImages(kta)
      .then(({ frontDataUrl, backDataUrl }) => {
        if (!active) return;
        setFrontImgUrl(frontDataUrl);
        setBackImgUrl(backDataUrl);
      })
      .catch(() => {
        if (!active) return;
        setDownloadErr('Gagal merender pratinjau kartu KTA.');
      })
      .finally(() => {
        if (active) setRenderLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kta]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-kta');
    };
  }, []);

  const handleDownloadPdfSide = async (side: 'front' | 'back' | 'both') => {
    if (busyAction) return;
    setBusyAction(`pdf-${side}`);
    setDownloadMsg(null);
    setDownloadErr(null);
    try {
      const filename = await downloadKtaPdf(kta, side);
      const label =
        side === 'front' ? 'Kartu Depan (CR80)' : side === 'back' ? 'Kartu Belakang (CR80)' : 'Kartu 2 Sisi (CR80)';
      setDownloadMsg(`PDF ${label} berhasil diunduh: ${filename}`);
    } catch (err) {
      setDownloadErr((err as Error)?.message || 'Gagal mengunduh PDF kartu KTA.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPngSide = async (side: 'front' | 'back') => {
    if (busyAction) return;
    setBusyAction(`png-${side}`);
    setDownloadMsg(null);
    setDownloadErr(null);
    try {
      const filename = await downloadKtaSideImage(kta, side);
      setDownloadMsg(
        `Gambar PNG Sisi ${side === 'front' ? 'Depan' : 'Belakang'} berhasil diunduh: ${filename}`
      );
    } catch (err) {
      setDownloadErr((err as Error)?.message || 'Gagal mengunduh gambar PNG kartu KTA.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintKta = async (side: ViewSide) => {
    if (busyAction) return;
    setBusyAction(`print-${side}`);
    setDownloadMsg(null);
    setDownloadErr(null);
    try {
      if (!frontImgUrl || !backImgUrl) {
        const rendered = await renderKtaSideImages(kta);
        setFrontImgUrl(rendered.frontDataUrl);
        setBackImgUrl(rendered.backDataUrl);
      }
      setPrintMode(side);
      document.body.classList.add('printing-kta');

      const cleanup = () => {
        document.body.classList.remove('printing-kta');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          try {
            window.print();
            setDownloadMsg(
              `Dialog cetak kartu ukuran standar (85,6 × 54 mm) sisi ${
                side === 'front' ? 'Depan' : side === 'back' ? 'Belakang' : 'Depan & Belakang'
              } siap.`
            );
          } catch {
            cleanup();
            setDownloadErr(
              'Browser memblokir dialog cetak otomatis. Silakan unduh PDF atau Gambar PNG lalu cetak manual.'
            );
          } finally {
            setBusyAction(null);
            window.setTimeout(cleanup, 3500);
          }
        });
      });
    } catch {
      document.body.classList.remove('printing-kta');
      setDownloadErr('Gagal menyiapkan lembar cetak KTA.');
      setBusyAction(null);
    }
  };

  const printPortal =
    typeof document !== 'undefined' && (frontImgUrl || backImgUrl)
      ? createPortal(
          <div id="kta-print-sheet" aria-hidden="true">
            {(printMode === 'front' || printMode === 'both') && frontImgUrl && (
              <div
                className={`kta-print-item ${printMode === 'both' ? 'kta-print-break' : ''}`}
              >
                <p className="kta-print-label">Sisi Depan · KTA {kta.nomorKta}</p>
                <div className="kta-print-card">
                  <img
                    src={frontImgUrl}
                    alt={`KTA Depan ${kta.nomorKta}`}
                    className="kta-print-card-img"
width={640} height={400} />
                </div>
              </div>
            )}
            {(printMode === 'back' || printMode === 'both') && backImgUrl && (
              <div className="kta-print-item">
                <p className="kta-print-label">Sisi Belakang · KTA {kta.nomorKta}</p>
                <div className="kta-print-card">
                  <img
                    src={backImgUrl}
                    alt={`KTA Belakang ${kta.nomorKta}`}
                    className="kta-print-card-img"
width={640} height={400} />
                </div>
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <ModalPortal>
        <div
          className="no-print fixed inset-0 z-[120] flex items-center justify-center bg-ink-950/75 p-2.5 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Kartu Tanda Anggota Resmi"
        >
          <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-[calc(100vw-1.25rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_32px_80px_-28px_rgba(4,11,9,0.75)] sm:max-h-[90dvh] sm:max-w-[480px] sm:rounded-3xl">
          {/* Dark Solid Command Header */}
          <div className="shrink-0 border-b border-white/10 bg-ink-950 px-3 py-2.5 text-white sm:px-4 sm:py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-mint-400/35 bg-mint-400/15 text-mint-300">
                  <BadgeCheck className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-display truncate text-xs font-extrabold text-white sm:text-sm">
                      {isLinmasRw ? 'KTA Linmas RW' : 'Kartu Tanda Anggota'}
                    </h3>
                    {isLinmasRw && (
                      <span className="rounded-full border border-sky-400/40 bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                        Linmas RW{kta.rw ? ` ${kta.rw}` : ''}
                      </span>
                    )}
                  </div>
                  <p className="truncate font-mono text-[10px] font-semibold text-lime-glow">
                    No. {kta.nomorKta}
                    {kta.tahunPengangkatan ? ` · Thn. ${kta.tahunPengangkatan}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {onEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    aria-label="Edit NIK dan KTA"
                    className="inline-flex h-11 sm:h-8 cursor-pointer items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-500/20 px-2.5 text-[11px] font-bold text-amber-100 transition-colors hover:bg-amber-500/30"
                  >
                    <Edit3 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup modal KTA"
                  className="inline-flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/25 bg-white/15 text-white hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Interactive Side View Switcher */}
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-white/10 p-1">
              {(
                [
                  { id: 'front', label: 'Depan' },
                  { id: 'back', label: 'Belakang' },
                  { id: 'both', label: '2 Sisi' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewSide(tab.id)}
                  className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                    viewSide === tab.id
                      ? 'bg-mint-400 text-ink-950 shadow-xs'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {(downloadMsg || downloadErr) && (
            <div
              className={`flex shrink-0 items-center gap-2 border-b px-3 py-1.5 text-[11px] font-semibold sm:px-4 ${
                downloadErr
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{downloadErr || downloadMsg}</span>
            </div>
          )}

          {/* Card Canvas Preview Area */}
          <div className="theme-page-bg flex-1 space-y-3 overflow-y-auto overscroll-contain p-2.5 sm:p-4">
            {renderLoading ? (
              <div className="mx-auto aspect-[85.6/54] w-full max-w-[300px] animate-pulse rounded-xl border border-slate-200 bg-slate-200 sm:max-w-[385px]" />
            ) : (
              <>
                {(viewSide === 'front' || viewSide === 'both') && frontImgUrl && (
                  <div className="mx-auto w-full max-w-[300px] space-y-1 sm:max-w-[385px]">
                    <div className="flex items-center justify-between gap-2 px-1 text-[10px] font-bold text-slate-600">
                      <span className="truncate">Sisi Depan · CR80</span>
                      <span className="shrink-0 font-mono text-emerald-700">Foto Profil</span>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
                      <img
                        src={frontImgUrl}
                        alt={`Pratinjau KTA Depan ${kta.namaLengkap}`}
                        className="aspect-[85.6/54] w-full object-cover"
width={640} height={400} />
                    </div>
                  </div>
                )}

                {(viewSide === 'back' || viewSide === 'both') && backImgUrl && (
                  <div className="mx-auto w-full max-w-[300px] space-y-1 sm:max-w-[385px]">
                    <div className="flex items-center justify-between gap-2 px-1 text-[10px] font-bold text-slate-600">
                      <span className="truncate">Sisi Belakang · Tata Tertib &amp; TTE</span>
                      <span className="shrink-0 font-mono text-emerald-700">CR80</span>
                    </div>
                    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
                      <img
                        src={backImgUrl}
                        alt={`Pratinjau KTA Belakang ${kta.namaLengkap}`}
                        className="aspect-[85.6/54] w-full object-cover"
width={640} height={400} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Solid High-Contrast Download & Print Action Dock */}
          <div className="shrink-0 space-y-2 border-t border-slate-200 bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleDownloadPdfSide('front')}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl bg-mint-400 px-2 py-2 text-[11px] font-extrabold text-ink-950 shadow-xs transition-colors hover:bg-mint-300 disabled:opacity-60 sm:text-xs"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {busyAction === 'pdf-front' ? 'Proses...' : 'PDF Depan'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleDownloadPdfSide('back')}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl bg-emerald-700 px-2 py-2 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60 sm:text-xs"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {busyAction === 'pdf-back' ? 'Proses...' : 'PDF Belakang'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleDownloadPdfSide('both')}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl bg-ink-950 px-2 py-2 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-ink-800 disabled:opacity-60 sm:text-xs"
              >
                <CreditCard className="h-3.5 w-3.5 shrink-0 text-mint-300" />
                <span className="truncate">
                  {busyAction === 'pdf-both' ? 'Proses...' : 'PDF 2 Sisi'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleDownloadPngSide('front')}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-emerald-700 bg-emerald-50 px-2 py-2 text-[11px] font-bold text-emerald-950 transition-colors hover:bg-emerald-100 disabled:opacity-60 sm:text-xs"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                <span className="truncate">
                  {busyAction === 'png-front' ? 'Proses...' : 'PNG Depan'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleDownloadPngSide('back')}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-100 px-2 py-2 text-[11px] font-bold text-slate-900 transition-colors hover:bg-slate-200 disabled:opacity-60 sm:text-xs"
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-700" />
                <span className="truncate">
                  {busyAction === 'png-back' ? 'Proses...' : 'PNG Belakang'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handlePrintKta(viewSide)}
                className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl bg-amber-500 px-2 py-2 text-[11px] font-extrabold text-ink-950 shadow-xs transition-colors hover:bg-amber-400 disabled:opacity-60 sm:text-xs"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {viewSide === 'front'
                    ? 'Cetak Depan'
                    : viewSide === 'back'
                      ? 'Cetak Blkg'
                      : 'Cetak Kartu'}
                </span>
              </button>
            </div>
          </div>
          </div>
        </div>
      </ModalPortal>
      {printPortal}
    </>
  );
}
