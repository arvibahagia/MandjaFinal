import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDateIndo } from '../lib/api';
import { downloadReceiptPdf } from '../lib/pdfGenerator';
import { Report } from '../types';
import { LinmasEmblem, OFFICIAL_LOGO_CREST } from './LinmasLogo';
import { ModalPortal } from './ModalPortal';

interface ReceiptModalProps {
  report: Report;
  mode: 'receipt' | 'full';
  onClose: () => void;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImageWithTimeout(src: string, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 4000);
}

function drawEmblemOnCanvas(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 64;
  ctx.scale(s, s);

  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.lineTo(56, 13.5);
  ctx.lineTo(56, 30.5);
  ctx.bezierCurveTo(56, 44.8, 45.8, 56.8, 32, 60);
  ctx.bezierCurveTo(18.2, 56.8, 8, 44.8, 8, 30.5);
  ctx.lineTo(8, 13.5);
  ctx.closePath();
  ctx.fillStyle = '#071310';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#5eeab4';
  ctx.stroke();

  ctx.beginPath();
  const pts = [
    [32, 15],
    [35.1, 23.2],
    [43.8, 23.6],
    [37, 29],
    [39.3, 37.5],
    [32, 32.7],
    [24.7, 37.5],
    [27, 29],
    [20.2, 23.6],
    [28.9, 23.2],
  ];
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = '#d3f56b';
  ctx.fill();
  ctx.restore();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeMediaSrc(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^\/assets\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return trimmed;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return '';
}

export function ReceiptModal({ report, mode, onClose }: ReceiptModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const formatActorRole = (role?: string) => {
    if (role === 'cs') return 'CS Layanan Pengaduan';
    if (role === 'admin_kelurahan') return 'Admin Kelurahan';
    if (role === 'super_admin') return 'Admin Kecamatan';
    if (role === 'anggota') return 'Petugas Lapangan';
    return 'Petugas';
  };
  const statusUrl = `${window.location.origin}/cek-status/${report.ticketNumber}`;

  useEffect(() => {
    QRCode.toDataURL(statusUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#040b09', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [statusUrl]);

  const handlePrint = () => {
    setDownloadStatus('');
    try {
      const inIframe = window.self !== window.top;
      if (inIframe) {
        setDownloadStatus(
          'Mode pratinjau membatasi cetak langsung. Silakan klik tombol "Unduh PDF" atau "Unduh PNG" untuk menyimpan/mencetak.'
        );
        return;
      }
      document.body.classList.add('printing-modal');
      const cleanup = () => {
        document.body.classList.remove('printing-modal');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.print();
      window.setTimeout(cleanup, 3500);
    } catch {
      document.body.classList.remove('printing-modal');
      setDownloadStatus(
        'Browser membatasi cetak langsung. Silakan klik "Unduh PDF" untuk mencetak resi.'
      );
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setDownloadStatus('');
    try {
      const filename = await downloadReceiptPdf(report, mode, statusUrl);
      setDownloadStatus(`Berhasil mengunduh ${filename}`);
    } catch (err) {
      setDownloadStatus((err as Error).message || 'Gagal membuat dokumen PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const displayName =
    mode === 'full'
      ? report.isAnonim
        ? `${report.namaPelapor} (Anonim di Publik)`
        : report.namaPelapor
      : report.isAnonim
        ? 'Anonim (Identitas Dilindungi)'
        : report.namaPelapor;

  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    setDownloadStatus('');
    try {
      const width = 940;
      const measureCanvas = document.createElement('canvas');
      measureCanvas.width = width;
      const mCtx = measureCanvas.getContext('2d');
      if (!mCtx) throw new Error('Canvas tidak tersedia di browser ini.');

      mCtx.font = '14px sans-serif';
      const uraianLines =
        mode === 'full' ? wrapCanvasText(mCtx, report.isiLaporan, 796) : [];

      const progressLines: { header: string; notes: string[]; officer: string }[] = [];
      if (mode === 'full') {
        mCtx.font = '13px sans-serif';
        for (const item of report.progressHistory) {
          progressLines.push({
            header: `${item.tahap} · ${formatDateIndo(item.timestamp, true)}`,
            notes: wrapCanvasText(mCtx, item.catatan, 772),
            officer: `Diubah oleh: ${item.updatedBy} (${formatActorRole(item.updatedByRole)})`,
          });
        }
      }

      const reportPhotoUrls =
        Array.isArray(report.fotoUrls) && report.fotoUrls.length > 0
          ? report.fotoUrls.slice(0, 3)
          : report.fotoUrl
            ? [report.fotoUrl]
            : [];
      const loadedPhotoImgs =
        mode === 'full' && reportPhotoUrls.length > 0
          ? (await Promise.all(reportPhotoUrls.map((u) => loadImageWithTimeout(u)))).filter(
              (img): img is HTMLImageElement => Boolean(img)
            )
          : [];

      let dynamicHeight = mode === 'full' ? 700 : 540;
      if (mode === 'full') {
        dynamicHeight += uraianLines.length * 22 + 54;
        if (loadedPhotoImgs.length > 0) dynamicHeight += 245;
        for (const p of progressLines) {
          dynamicHeight += 56 + p.notes.length * 20;
        }
        dynamicHeight += 60;
      }

      const logoImg = await loadImageWithTimeout(OFFICIAL_LOGO_CREST);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = Math.max(540, dynamicHeight);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Gagal membuat konteks gambar.');

      // Modern soft sage canvas outer background (#f3f6f3)
      ctx.fillStyle = '#f3f6f3';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cardX = 24;
      const cardY = 24;
      const cardW = canvas.width - 48;
      const cardH = canvas.height - 48;

      roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#d5dfd9';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Dark obsidian ink header banner (#040b09 -> #0e231d)
      const bannerH = 228;
      ctx.save();
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.clip();

      const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + bannerH);
      grad.addColorStop(0, '#040b09');
      grad.addColorStop(0.65, '#071310');
      grad.addColorStop(1, '#0e231d');
      ctx.fillStyle = grad;
      ctx.fillRect(cardX, cardY, cardW, bannerH);

      // Subtle emerald glow orb
      const rad = ctx.createRadialGradient(
        cardX + cardW - 140,
        cardY + 35,
        10,
        cardX + cardW - 140,
        cardY + 35,
        240
      );
      rad.addColorStop(0, 'rgba(94, 234, 180, 0.22)');
      rad.addColorStop(1, 'rgba(94, 234, 180, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(cardX, cardY, cardW, bannerH);

      // Bottom mint-lime ribbon inside dark header
      const ribbonGrad = ctx.createLinearGradient(cardX, cardY + bannerH - 4, cardX + cardW, cardY + bannerH);
      ribbonGrad.addColorStop(0, '#12b57d');
      ribbonGrad.addColorStop(0.6, '#5eeab4');
      ribbonGrad.addColorStop(1, '#d3f56b');
      ctx.fillStyle = ribbonGrad;
      ctx.fillRect(cardX, cardY + bannerH - 4, cardW, 4);
      ctx.restore();

      const innerX = cardX + 36;
      const innerRight = cardX + cardW - 36;

      // Logo + Header label
      if (logoImg) {
        const logoH = 50;
        const logoW = Math.round((logoImg.width / Math.max(1, logoImg.height)) * logoH);
        ctx.drawImage(logoImg, innerX, cardY + 26, logoW, logoH);
        const textX = innerX + logoW + 14;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('SATGAS LINMAS KECAMATAN MANDALAJATI', textX, cardY + 46);
        ctx.fillStyle = '#9df3cd';
        ctx.font = '12px sans-serif';
        ctx.fillText('Kota Bandung · Portal Resmi LAPOR SiMandja', textX, cardY + 66);
      } else {
        drawEmblemOnCanvas(ctx, innerX, cardY + 26, 48);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('SATGAS LINMAS KECAMATAN MANDALAJATI', innerX + 62, cardY + 46);
        ctx.fillStyle = '#9df3cd';
        ctx.font = '12px sans-serif';
        ctx.fillText('Kota Bandung · Portal Resmi LAPOR SiMandja', innerX + 62, cardY + 66);
      }

      // Eyebrow + Big Ticket Number inside dark header
      ctx.fillStyle = '#5eeab4';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(
        mode === 'full' ? 'ARSIP DIGITAL RESMI LAPORAN' : 'RESI BUKTI PELAPORAN DIGITAL',
        innerX,
        cardY + 114
      );

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(report.ticketNumber, innerX, cardY + 154, 560);

      // Status Pill inside dark banner
      const statusText = `STATUS: ${report.tahap.toUpperCase()}`;
      ctx.font = 'bold 12px sans-serif';
      const pillW = Math.min(440, ctx.measureText(statusText).width + 28);
      roundRectPath(ctx, innerX, cardY + 172, pillW, 30, 15);
      ctx.fillStyle = 'rgba(94, 234, 180, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(94, 234, 180, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#d3f56b';
      ctx.fillText(statusText, innerX + 14, cardY + 191);

      // QR Box floating on top-right of dark header
      const qrBoxSize = 154;
      const qrBoxX = innerRight - qrBoxSize;
      const qrBoxY = cardY + 26;
      roundRectPath(ctx, qrBoxX, qrBoxY, qrBoxSize, 174, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, statusUrl, {
        width: 128,
        margin: 1,
        color: { dark: '#040b09', light: '#FFFFFF' },
      });
      ctx.drawImage(qrCanvas, qrBoxX + 13, qrBoxY + 12, 128, 128);
      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#071310';
      ctx.textAlign = 'center';
      ctx.fillText('PINDAI VERIFIKASI QR', qrBoxX + qrBoxSize / 2, qrBoxY + 159);
      ctx.textAlign = 'left';

      // Body Metadata Grid
      const gridItems: [string, string][] = [
        ['NAMA PELAPOR', displayName],
        ['WAKTU MASUK', formatDateIndo(report.createdAt, true)],
        ['WILAYAH KELURAHAN', report.kelurahan],
        ['UNIT PENANGANAN', 'Satgas Linmas Kec. Mandalajati'],
      ];

      if (mode === 'full') {
        gridItems.push(
          ['JUDUL LAPORAN', report.judul.slice(0, 52)],
          [
            'KATEGORI & URGENSI',
            `${report.jenisLaporan}${report.jenisLainnya ? ` (${report.jenisLainnya})` : ''} · ${report.urgensi}`.slice(
              0,
              52
            ),
          ],
          ['LOKASI KEJADIAN', report.lokasi.slice(0, 52)],
          [
            'WAKTU KEJADIAN',
            `${report.tanggalKejadian}${report.jamKejadian ? ` · ${report.jamKejadian} WIB` : ''}`,
          ]
        );
      }

      let y = cardY + bannerH + 34;
      const colWidth = 400;
      for (let i = 0; i < gridItems.length; i += 2) {
        const left = gridItems[i];
        const right = gridItems[i + 1];

        roundRectPath(ctx, innerX, y - 10, colWidth - 16, 56, 12);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = '#64748b';
        ctx.fillText(left[0], innerX + 14, y + 8);
        ctx.font = 'bold 14px sans-serif';
        ctx.fillStyle = '#040b09';
        ctx.fillText(left[1], innerX + 14, y + 30, colWidth - 44);

        if (right) {
          const col2X = innerX + colWidth;
          roundRectPath(ctx, col2X, y - 10, colWidth - 16, 56, 12);
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.font = 'bold 10px monospace';
          ctx.fillStyle = '#64748b';
          ctx.fillText(right[0], col2X + 14, y + 8);
          ctx.font = 'bold 14px sans-serif';
          ctx.fillStyle = '#040b09';
          ctx.fillText(right[1], col2X + 14, y + 30, colWidth - 44);
        }

        y += 68;
      }

      if (mode === 'full') {
        y += 8;
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#12b57d';
        ctx.fillText('URAIAN KEJADIAN', innerX, y);
        y += 18;

        ctx.font = '14px sans-serif';
        ctx.fillStyle = '#0f172a';
        for (const line of uraianLines) {
          ctx.fillText(line, innerX, y);
          y += 22;
        }

        if (loadedPhotoImgs.length > 0) {
          y += 14;
          ctx.font = 'bold 11px monospace';
          ctx.fillStyle = '#12b57d';
          ctx.fillText(`DOKUMENTASI FOTO (${loadedPhotoImgs.length} FOTO)`, innerX, y);
          y += 14;
          const totalW = innerRight - innerX;
          const gap = 12;
          const count = loadedPhotoImgs.length;
          const drawH = 190;
          if (count === 1) {
            const img = loadedPhotoImgs[0];
            const aspect = img.width / Math.max(1, img.height);
            const drawW = Math.min(460, drawH * aspect);
            ctx.drawImage(img, innerX, y, drawW, drawH);
          } else {
            const slotW = Math.floor((totalW - gap * (count - 1)) / count);
            loadedPhotoImgs.forEach((img, idx) => {
              const slotX = innerX + idx * (slotW + gap);
              ctx.save();
              roundRectPath(ctx, slotX, y, slotW, drawH, 12);
              ctx.clip();
              const imgRatio = img.width / Math.max(1, img.height);
              const boxRatio = slotW / drawH;
              let sx = 0;
              let sy = 0;
              let sw = img.width;
              let sh = img.height;
              if (imgRatio > boxRatio) {
                sw = img.height * boxRatio;
                sx = (img.width - sw) / 2;
              } else {
                sh = img.width / boxRatio;
                sy = (img.height - sh) / 2;
              }
              ctx.drawImage(img, sx, sy, sw, sh, slotX, y, slotW, drawH);
              ctx.restore();
            });
          }
          y += drawH + 24;
        }

        y += 14;
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#12b57d';
        ctx.fillText('RIWAYAT PENANGANAN', innerX, y);
        y += 20;

        for (const p of progressLines) {
          const boxH = 42 + p.notes.length * 20;
          roundRectPath(ctx, innerX, y - 14, innerRight - innerX, boxH, 12);
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.font = 'bold 12px sans-serif';
          ctx.fillStyle = '#071310';
          ctx.fillText(p.header, innerX + 14, y + 5);
          let py = y + 24;
          ctx.font = '13px sans-serif';
          ctx.fillStyle = '#1e293b';
          for (const nl of p.notes) {
            ctx.fillText(nl, innerX + 14, py);
            py += 20;
          }
          ctx.font = '11px sans-serif';
          ctx.fillStyle = '#64748b';
          ctx.fillText(p.officer, innerX + 14, py);
          y += boxH + 10;
        }
      }

      // Dashed tear-line & Footer
      ctx.strokeStyle = '#cbd5e1';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(innerX, cardY + cardH - 54);
      ctx.lineTo(innerRight, cardY + cardH - 54);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#071310';
      ctx.fillText('Dokumen digital resmi terverifikasi · LAPOR SiMandja', innerX, cardY + cardH - 25);
      ctx.textAlign = 'right';
      ctx.font = '11px monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText(statusUrl, innerRight, cardY + cardH - 25, 440);
      ctx.textAlign = 'left';

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Gagal mengonversi gambar resi.'))),
          'image/png'
        );
      });

      const filename = `${mode === 'full' ? 'Laporan-Lengkap' : 'Resi'}-${report.ticketNumber}.png`;
      triggerBlobDownload(blob, filename);
      setDownloadStatus(`Berhasil mengunduh ${filename}`);
    } catch (err) {
      setDownloadStatus((err as Error).message || 'Gagal mengunduh gambar PNG.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleDownloadHtmlDoc = async () => {
    const qrSrc =
      qrDataUrl ||
      (await QRCode.toDataURL(statusUrl, {
        width: 220,
        margin: 1,
        color: { dark: '#040b09', light: '#FFFFFF' },
      }).catch(() => ''));

    const safePhotoSrcs = (
      Array.isArray(report.fotoUrls) && report.fotoUrls.length > 0
        ? report.fotoUrls.slice(0, 3)
        : report.fotoUrl
          ? [report.fotoUrl]
          : []
    )
      .map((u) => sanitizeMediaSrc(u))
      .filter((u): u is string => Boolean(u));
    const safeQrSrc = sanitizeMediaSrc(qrSrc);
    const safeLogoSrc = sanitizeMediaSrc(OFFICIAL_LOGO_CREST);
    const fullSection =
      mode === 'full'
        ? `
        <div class="divider"></div>
        <div class="meta-grid">
          <div class="meta-tile"><span class="lbl">Judul Laporan</span><span class="val">${escapeHtml(report.judul)}</span></div>
          <div class="meta-tile"><span class="lbl">Kategori &amp; Urgensi</span><span class="val">${escapeHtml(report.jenisLaporan)}${report.jenisLainnya ? ` (${escapeHtml(report.jenisLainnya)})` : ''} · ${escapeHtml(report.urgensi)}</span></div>
          <div class="meta-tile"><span class="lbl">Lokasi Kejadian</span><span class="val">${escapeHtml(report.lokasi)}</span></div>
          <div class="meta-tile"><span class="lbl">Waktu Kejadian</span><span class="val">${escapeHtml(report.tanggalKejadian)}${report.jamKejadian ? ` · ${escapeHtml(report.jamKejadian)} WIB` : ''}</span></div>
        </div>
        <div style="margin-top:18px;">
          <span class="lbl" style="color:#12b57d;font-weight:700;">URAIAN KEJADIAN</span>
          <div class="note-box">${escapeHtml(report.isiLaporan)}</div>
        </div>
        ${
          safePhotoSrcs.length > 0
            ? `<div style="margin-top:18px;"><span class="lbl" style="color:#12b57d;font-weight:700;">DOKUMENTASI FOTO (${safePhotoSrcs.length} FOTO)</span><div class="photo-grid" style="display:grid;grid-template-columns:repeat(${Math.min(3, safePhotoSrcs.length)}, minmax(0, 1fr));gap:10px;margin-top:6px;">${safePhotoSrcs
                .map(
                  (src, idx) =>
                    `<img src="${escapeHtml(src)}" alt="Foto ${idx + 1}" style="width:100%;height:${safePhotoSrcs.length === 1 ? '260px' : '180px'};object-fit:cover;border-radius:14px;border:1px solid #e2e8f0;display:block;" />`
                )
                .join('')}</div></div>`
            : ''
        }
        <div style="margin-top:20px;">
          <span class="lbl" style="margin-bottom:8px;color:#12b57d;font-weight:700;">RIWAYAT PENANGANAN</span>
          ${report.progressHistory
            .map(
              (item) => `
              <div class="hist-card">
                <div class="hist-head">
                  <span>${escapeHtml(item.tahap)}</span>
                  <span class="hist-date">${escapeHtml(formatDateIndo(item.timestamp, true))}</span>
                </div>
                <p style="margin:4px 0;color:#334155;">${escapeHtml(item.catatan)}</p>
                <p style="margin:0;color:#64748b;font-size:11px;">Diubah oleh: <strong>${escapeHtml(item.updatedBy)}</strong> (${escapeHtml(formatActorRole(item.updatedByRole))})</p>
              </div>`
            )
            .join('')}
        </div>`
        : '';

    const htmlDoc = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${mode === 'full' ? 'Laporan Lengkap' : 'Resi'} ${escapeHtml(report.ticketNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #040b09; margin: 16px; background: #f3f6f3; }
    .card { max-width: 760px; margin: 0 auto; background: #fff; border: 1px solid #d5dfd9; border-radius: 22px; overflow: hidden; box-shadow: 0 24px 60px -30px rgba(4,11,9,0.28); }
    .hero-dark { background: linear-gradient(135deg, #040b09 0%, #071310 60%, #0e231d 100%); color: #fff; padding: 24px 28px; border-bottom: 4px solid #5eeab4; display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    .kop { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
    .eyebrow { font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #5eeab4; text-transform: uppercase; }
    .ticket { font-size: 28px; font-weight: 800; font-family: ui-monospace, monospace; letter-spacing: -0.02em; margin: 4px 0 8px; color: #fff; }
    .pill { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #d3f56b; background: rgba(94,234,180,0.14); border: 1px solid rgba(94,234,180,0.4); }
    .qr-box { background: #fff; padding: 10px; border-radius: 16px; text-align: center; flex-shrink: 0; color: #040b09; }
    .inner { padding: 24px 28px; }
    .divider { border-top: 1px dashed #cbd5e1; margin: 18px 0; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .meta-tile { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px 14px; }
    .lbl { display: block; font-size: 10px; font-family: ui-monospace, monospace; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 3px; }
    .val { display: block; font-size: 13.5px; font-weight: 700; color: #040b09; word-break: break-word; }
    .note-box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 12px; font-size: 13px; white-space: pre-line; margin-top: 6px; }
    .hist-card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 12px; border-radius: 12px; margin-bottom: 8px; font-size: 12.5px; }
    .hist-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px; font-weight: 700; color: #071310; }
    .hist-date { font-weight: 500; color: #64748b; font-size: 11px; }
    .footer { margin-top: 22px; padding-top: 14px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px; }
    @media (max-width: 600px) {
      .hero-dark { flex-direction: column; align-items: stretch; padding: 20px; }
      .inner { padding: 18px; }
      .meta-grid { grid-template-columns: 1fr; }
      .photo-grid { grid-template-columns: 1fr !important; }
      .ticket { font-size: 22px; }
    }
    @media print {
      @page { size: A4 portrait; margin: 6mm; }
      .no-print { display: none !important; }
      body { margin: 0 !important; background: #fff !important; font-size: 10px !important; }
      .card { max-width: 100% !important; border-radius: 12px !important; box-shadow: none !important; break-inside: avoid; page-break-inside: avoid; }
      .hero-dark { padding: 12px 16px !important; gap: 12px !important; border-bottom-width: 3px !important; }
      .kop { margin-bottom: 8px !important; gap: 8px !important; }
      .kop img { height: 32px !important; }
      .eyebrow { font-size: 9px !important; }
      .ticket { font-size: 20px !important; margin: 2px 0 4px !important; }
      .pill { padding: 3px 9px !important; font-size: 10px !important; }
      .qr-box { padding: 6px !important; border-radius: 10px !important; }
      .qr-box img { width: 78px !important; height: 78px !important; }
      .inner { padding: 12px 16px !important; }
      .divider { margin: 10px 0 !important; }
      .meta-grid { gap: 6px !important; }
      .meta-tile { padding: 6px 9px !important; border-radius: 8px !important; }
      .lbl { font-size: 8px !important; margin-bottom: 1.5px !important; }
      .val { font-size: 10.5px !important; }
      .note-box { padding: 7px 9px !important; font-size: 10px !important; border-radius: 8px !important; }
      .photo-grid img { height: 110px !important; border-radius: 8px !important; }
      .hist-card { padding: 5px 8px !important; margin-bottom: 4px !important; font-size: 9.5px !important; border-radius: 7px !important; }
      .footer { margin-top: 10px !important; padding-top: 8px !important; font-size: 9px !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="max-width:760px;margin:0 auto 12px;text-align:right;">
    <button onclick="window.print()" style="padding:10px 18px;background:#040b09;color:#fff;border:none;border-radius:999px;cursor:pointer;font-weight:700;font-size:13px;">Cetak / Simpan PDF</button>
  </div>
  <div class="card">
    <div class="hero-dark">
      <div style="min-width:0;">
        <div class="kop">
          <img src="${escapeHtml(window.location.origin + safeLogoSrc)}" alt="Logo Satgas Linmas" style="height:44px;width:auto;object-fit:contain;" />
          <div>
            <div style="font-size:14px;font-weight:800;color:#fff;">Satgas Linmas Kec. Mandalajati</div>
            <div style="font-size:11px;color:#9df3cd;">Kota Bandung · Portal Resmi LAPOR SiMandja</div>
          </div>
        </div>
        <div class="eyebrow">${mode === 'full' ? 'Arsip Resmi Laporan Lengkap' : 'Resi Tanda Terima Digital'}</div>
        <div class="ticket">${escapeHtml(report.ticketNumber)}</div>
        <span class="pill">Status: ${escapeHtml(report.tahap)}</span>
      </div>
      ${
        safeQrSrc
          ? `<div class="qr-box">
               <img src="${escapeHtml(safeQrSrc)}" width="112" height="112" alt="QR Code" />
               <div style="font-size:10px;font-weight:700;font-family:monospace;margin-top:4px;">PINDAI STATUS QR</div>
             </div>`
          : ''
      }
    </div>
    <div class="inner">
      <div class="meta-grid">
        <div class="meta-tile"><span class="lbl">Pelapor</span><span class="val">${escapeHtml(displayName)}</span></div>
        <div class="meta-tile"><span class="lbl">Tanggal Masuk</span><span class="val">${escapeHtml(formatDateIndo(report.createdAt, true))}</span></div>
        <div class="meta-tile"><span class="lbl">Wilayah Kelurahan</span><span class="val">${escapeHtml(report.kelurahan)}</span></div>
        <div class="meta-tile"><span class="lbl">Unit Penanganan</span><span class="val">Satgas Linmas Kec. Mandalajati</span></div>
      </div>
      ${fullSection}
      <div class="footer">
        <span style="font-weight:700;color:#071310;">Dokumen digital terverifikasi · LAPOR SiMandja</span>
        <span style="font-family:monospace;word-break:break-all;">${escapeHtml(statusUrl)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const filename = `${mode === 'full' ? 'Laporan-Lengkap' : 'Resi'}-${report.ticketNumber}.html`;
    triggerBlobDownload(blob, filename);
    setDownloadStatus(`Berhasil mengunduh dokumen ${filename}`);
  };

  return (
    <ModalPortal>
      <div className="print-modal-backdrop fixed inset-0 z-[120] bg-ink-950/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="print-modal-card bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-w-2xl w-full shadow-[0_40px_100px_-30px_rgba(4,11,9,0.75)] overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Dark Modern Command Header Toolbar */}
        <div className="no-print shrink-0 px-3.5 py-2.5 sm:px-6 sm:py-4 bg-ink-950 text-white border-b border-white/10 space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-mint-400/15 border border-mint-400/30 text-mint-300">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-[13px] sm:text-base font-bold text-white truncate">
                  {mode === 'full' ? 'Arsip & Resi Laporan Lengkap' : 'Resi Digital SiMandja'}
                </h3>
                <p className="text-[11px] sm:text-xs text-mint-300 font-mono tabular-nums mt-0.5 truncate">
                  {report.ticketNumber}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal resi"
              className="sm:hidden shrink-0 w-8 h-8 inline-flex items-center justify-center text-slate-300 hover:text-white rounded-xl bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="btn-shine inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[38px] px-2 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold text-ink-950 bg-mint-400 hover:bg-mint-300 rounded-full cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{downloadingPdf ? 'Proses...' : 'Unduh PDF'}</span>
            </button>
            <button
              type="button"
              disabled={downloadingPng}
              onClick={handleDownloadPng}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[38px] px-2 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-full cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{downloadingPng ? 'Proses...' : 'Unduh PNG'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[38px] px-2 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-full cursor-pointer whitespace-nowrap transition-colors"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal resi"
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 text-slate-300 hover:text-white rounded-full bg-white/10 hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {downloadStatus && (
          <div className="no-print shrink-0 px-3.5 sm:px-6 py-2 sm:py-2.5 bg-emerald-50 border-b border-emerald-200 text-[11px] sm:text-xs font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span className="break-words">{downloadStatus}</span>
          </div>
        )}

        {/* Scrollable Modern Obsidian-Mint Receipt Sheet */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-[#f3f6f3] p-2.5 sm:p-6">
          <div className="print-container bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 overflow-hidden shadow-[0_24px_60px_-35px_rgba(4,11,9,0.35)]">
            {/* Dark Obsidian & Mint Signature Banner */}
            <div className="relative overflow-hidden bg-gradient-to-br from-ink-950 via-ink-900 to-ink-800 px-4 py-4 sm:px-7 sm:py-7 text-white border-b-4 border-mint-400">
              <div className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-mint-400/20 blur-3xl" />
              <div className="pointer-events-none absolute inset-0 bg-grid-mint opacity-35" />

              <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-5">
                <div className="min-w-0 space-y-2.5 sm:space-y-4">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <LinmasEmblem className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 drop-shadow" />
                    <div className="min-w-0">
                      <h2 className="font-display text-[13px] sm:text-base font-extrabold text-white leading-tight">
                        Satgas Linmas Kec. Mandalajati
                      </h2>
                      <p className="text-[10.5px] sm:text-xs text-mint-300 mt-0.5 truncate">
                        Kota Bandung · Portal Resmi LAPOR SiMandja
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-mint-400">
                      {mode === 'full' ? 'Arsip Resmi Laporan Lengkap' : 'Bukti Tanda Terima Digital'}
                    </p>
                    <h4 className="font-display text-lg sm:text-[28px] font-extrabold text-white font-mono tabular-nums tracking-tight break-all mt-0.5 sm:mt-1">
                      {report.ticketNumber}
                    </h4>
                    <div className="mt-2 sm:mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full border border-mint-400/35 bg-mint-400/15 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-[11px] font-bold text-lime-glow">
                        <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-mint-300" />
                        Status: {report.tahap}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-slate-200">
                        {report.urgensi}
                      </span>
                    </div>
                  </div>
                </div>

                {/* High-contrast QR Card */}
                <div className="flex flex-row sm:flex-col items-center justify-between sm:justify-center gap-2.5 sm:gap-3 p-2 sm:p-3 rounded-xl sm:rounded-2xl bg-white text-ink-950 shadow-lg shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code Status ${report.ticketNumber}`}
                      className="w-16 h-16 sm:w-24 sm:h-24 object-contain rounded-lg shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 sm:w-24 sm:h-24 bg-slate-200 animate-pulse rounded-lg shrink-0" />
                  )}
                  <div className="flex-1 sm:flex-none text-left sm:text-center">
                    <p className="text-[11px] font-bold text-ink-950 sm:hidden">
                      Verifikasi QR Tiket
                    </p>
                    <span className="font-mono text-[10px] font-bold tracking-wide text-ink-700 block uppercase leading-tight">
                      Pindai Cek Status
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3.5 sm:p-7 space-y-4 sm:space-y-5">
              {/* Structured Metadata Tiles */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs sm:text-sm">
                <div className="rounded-xl sm:rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:px-4 sm:py-3">
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Pelapor
                  </dt>
                  <dd className="font-bold text-ink-950 mt-0.5 break-words">{displayName}</dd>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:px-4 sm:py-3">
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Tanggal Masuk
                  </dt>
                  <dd className="font-bold text-ink-950 mt-0.5 tabular-nums">
                    {formatDateIndo(report.createdAt, true)}
                  </dd>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:px-4 sm:py-3">
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Wilayah Kelurahan
                  </dt>
                  <dd className="font-bold text-ink-950 mt-0.5">{report.kelurahan}</dd>
                </div>
                <div className="rounded-xl sm:rounded-2xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 sm:px-4 sm:py-3">
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Unit Penanganan
                  </dt>
                  <dd className="font-bold text-ink-950 mt-0.5">
                    Satgas Linmas Kec. Mandalajati
                  </dd>
                </div>
              </dl>

              {/* Extended Full Report Section for Admin Mode */}
              {mode === 'full' && (
                <div className="pt-4 border-t border-dashed border-slate-200 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Judul Laporan
                      </p>
                      <p className="font-bold text-ink-950 mt-0.5 break-words">{report.judul}</p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Kategori &amp; Urgensi
                      </p>
                      <p className="font-semibold text-ink-950 mt-0.5 break-words">
                        {report.jenisLaporan}
                        {report.jenisLainnya ? ` (${report.jenisLainnya})` : ''} · {report.urgensi}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Lokasi Kejadian
                      </p>
                      <p className="font-semibold text-ink-950 mt-0.5 break-words">
                        {report.lokasi}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 px-4 py-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Waktu Kejadian
                      </p>
                      <p className="font-semibold text-ink-950 mt-0.5 tabular-nums">
                        {report.tanggalKejadian}
                        {report.jamKejadian ? ` · ${report.jamKejadian} WIB` : ''}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                      Uraian Kejadian
                    </p>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line break-words bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
                      {report.isiLaporan}
                    </p>
                  </div>

                  {(() => {
                    const modalPhotos =
                      Array.isArray(report.fotoUrls) && report.fotoUrls.length > 0
                        ? report.fotoUrls.slice(0, 3)
                        : report.fotoUrl
                          ? [report.fotoUrl]
                          : [];
                    if (modalPhotos.length === 0) return null;
                    return (
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                          Dokumentasi Foto ({modalPhotos.length} Foto)
                        </p>
                        <div
                          className={`grid gap-2.5 ${
                            modalPhotos.length === 1
                              ? 'grid-cols-1'
                              : modalPhotos.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-1 sm:grid-cols-3'
                          }`}
                        >
                          {modalPhotos.map((src, idx) => (
                            <img
                              key={`${idx}-${src.slice(0, 24)}`}
                              src={src}
                              alt={`Foto Kejadian ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className={`${
                                modalPhotos.length === 1 ? 'w-full sm:w-auto max-h-56' : 'w-full h-40'
                              } rounded-2xl border border-slate-200 object-cover`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    {Array.isArray(report.assignedNames) && report.assignedNames.length > 0 && (
                      <div className="mb-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                          Status Disposisi Aktif
                        </p>
                        <p className="mt-0.5">
                          Didisposisikan ke: <strong>{report.assignedNames.join(', ')}</strong>
                          {report.assignedBy ? (
                            <> · Oleh: <strong>{report.assignedBy}</strong></>
                          ) : null}
                        </p>
                      </div>
                    )}
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-2.5">
                      Riwayat Penanganan
                    </p>
                    <div className="space-y-2.5">
                      {report.progressHistory.map((item) => (
                        <div
                          key={item.id}
                          className="text-xs p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-ink-950">
                            <span>{item.tahap}</span>
                            <span className="font-mono text-[11px] font-normal text-slate-500 tabular-nums">
                              {formatDateIndo(item.timestamp, true)}
                            </span>
                          </div>
                          <p className="text-slate-700 break-words">{item.catatan}</p>
                          <p className="text-slate-500 text-[11px]">
                            Diubah oleh: <strong className="text-slate-700">{item.updatedBy}</strong>{' '}
                            <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                              {formatActorRole(item.updatedByRole)}
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Dashed Ticket Footer */}
              <div className="pt-4 border-t border-dashed border-slate-200 text-[11px] text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="font-semibold text-ink-900">
                  Dokumen digital terverifikasi · LAPOR SiMandja
                </span>
                <span className="font-mono text-[10px] break-all text-slate-400">
                  {statusUrl}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
