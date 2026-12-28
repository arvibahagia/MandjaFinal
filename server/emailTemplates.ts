/**
 * Template Email HTML Kelas Corporate & Instansi Pemerintah
 * Dirancang khusus dengan table-layout & inline CSS agar tampil presisi di Gmail
 * (Desktop, Android, iOS), Outlook, dan Apple Mail.
 */

export function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface CorporateEmailOptions {
  preheader: string;
  badgeText: string;
  badgeTone?: 'emerald' | 'amber' | 'sky';
  heading: string;
  recipientName: string;
  introParagraphs: string[];
  otpCode?: string;
  otpLabel?: string;
  otpExpiryText?: string;
  ctaButton?: {
    label: string;
    url: string;
    expiryText?: string;
  };
  metaRows?: Array<{ label: string; value: string }>;
  securityNotice?: string;
  footerNote?: string;
}

const BADGE_STYLES = {
  emerald: { bg: '#064e3b', border: '#10b981', text: '#a7f3d0' },
  amber: { bg: '#451a03', border: '#f59e0b', text: '#fde68a' },
  sky: { bg: '#0c4a6e', border: '#38bdf8', text: '#bae6fd' },
} as const;

export function buildCorporateEmailHtml(opts: CorporateEmailOptions): string {
  const safeName = escapeEmailHtml(opts.recipientName || 'Bapak/Ibu');
  const safePreheader = escapeEmailHtml(opts.preheader);
  const safeBadge = escapeEmailHtml(opts.badgeText);
  const safeHeading = escapeEmailHtml(opts.heading);
  const badge = BADGE_STYLES[opts.badgeTone || 'emerald'];
  const year = new Date().getFullYear();

  const introHtml = opts.introParagraphs
    .map(
      (p) =>
        `<p style="margin:0 0 12px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.6;color:#334155;word-break:normal;overflow-wrap:break-word;">${p}</p>`
    )
    .join('');

  const rawOtpCode = String(opts.otpCode ?? '').trim();
  const isShortOtp = rawOtpCode.length > 0 && rawOtpCode.length <= 8 && !/\s/.test(rawOtpCode);

  const otpBlock = rawOtpCode
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 18px 0;">
        <tr>
          <td align="center" class="otp-box" style="background-color:#f0fdf7;border:1.5px solid #86efac;border-radius:12px;padding:18px 14px;">
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#047857;margin-bottom:8px;">
              ${escapeEmailHtml(opts.otpLabel || 'KODE VERIFIKASI SEKALI PAKAI (OTP)')}
            </div>
            <div class="${isShortOtp ? 'otp-code' : 'otp-code-text'}" style="${
              isShortOtp
                ? "font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:26px;font-weight:800;letter-spacing:6px;color:#052e16;padding-left:6px;line-height:1.25;white-space:nowrap;"
                : "font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:20px;font-weight:800;letter-spacing:0.4px;color:#052e16;line-height:1.3;word-break:break-word;overflow-wrap:break-word;"
            }">
              ${escapeEmailHtml(rawOtpCode)}
            </div>
            <div style="margin-top:10px;">
              <span style="display:inline-block;background-color:#dcfce7;border:1px solid #86efac;border-radius:999px;padding:3px 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;color:#166534;">
                &#9201; ${escapeEmailHtml(opts.otpExpiryText || 'Berlaku 30 menit · Sekali pakai')}
              </span>
            </div>
          </td>
        </tr>
      </table>`
    : '';

  const ctaBlock = opts.ctaButton
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 18px 0;">
        <tr>
          <td align="center" style="background-color:#f0fdf7;border:1.5px solid #86efac;border-radius:12px;padding:20px 16px;">
            <a href="${escapeEmailHtml(opts.ctaButton.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#047857;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:700;text-decoration:none;padding:12px 26px;border-radius:999px;line-height:1.2;">
              ${escapeEmailHtml(opts.ctaButton.label)}
            </a>
            ${
              opts.ctaButton.expiryText
                ? `<div style="margin-top:12px;">
                    <span style="display:inline-block;background-color:#dcfce7;border:1px solid #86efac;border-radius:999px;padding:3px 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;color:#166534;">
                      &#9201; ${escapeEmailHtml(opts.ctaButton.expiryText)}
                    </span>
                  </div>`
                : ''
            }
            <p style="margin:12px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.45;color:#64748b;word-break:break-all;overflow-wrap:anywhere;">
              Atau salin tautan ini ke browser Anda:<br />
              <a href="${escapeEmailHtml(opts.ctaButton.url)}" style="color:#047857;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${escapeEmailHtml(opts.ctaButton.url)}</a>
            </p>
          </td>
        </tr>
      </table>`
    : '';

  const metaBlock =
    opts.metaRows && opts.metaRows.length > 0
      ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        ${opts.metaRows
          .map(
            (row, idx) => `
          <tr>
            <td valign="top" style="padding:9px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#64748b;font-weight:600;width:38%;word-break:normal;${idx > 0 ? 'border-top:1px solid #e2e8f0;' : ''}">
              ${escapeEmailHtml(row.label)}
            </td>
            <td valign="top" style="padding:9px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#0f172a;font-weight:700;width:62%;text-align:right;word-break:break-word;overflow-wrap:anywhere;${idx > 0 ? 'border-top:1px solid #e2e8f0;' : ''}">
              ${escapeEmailHtml(row.value)}
            </td>
          </tr>`
          )
          .join('')}
      </table>`
      : '';

  const securityBlock = opts.securityNotice
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0 0;">
        <tr>
          <td style="background-color:#fffbeb;border-left:3.5px solid #d97706;border-top:1px solid #fde68a;border-right:1px solid #fde68a;border-bottom:1px solid #fde68a;border-radius:0 10px 10px 0;padding:10px 12px;">
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;font-weight:800;letter-spacing:0.5px;text-transform:uppercase;color:#92400e;margin-bottom:3px;">
              Peringatan Keamanan Resmi
            </div>
            <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;line-height:1.5;color:#78350f;">
              ${escapeEmailHtml(opts.securityNotice)}
            </p>
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${safeHeading} — LAPOR SiMandja</title>
  <style>
    @media only screen and (max-width: 560px) {
      .email-outer { padding: 12px 8px !important; }
      .email-header { padding: 16px 16px !important; }
      .email-body { padding: 20px 18px 18px 18px !important; }
      .email-divider { padding: 0 18px !important; }
      .email-footer { padding: 14px 18px 18px 18px !important; }
      .email-title { font-size: 18px !important; }
      .email-brand { font-size: 19px !important; }
      .otp-box { padding: 16px 10px !important; }
      .otp-code { font-size: 24px !important; letter-spacing: 5px !important; padding-left: 5px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#eaf0ec;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <!-- Hidden preheader preview text in Gmail inbox -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${safePreheader}
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-outer" style="width:100%;background-color:#eaf0ec;padding:20px 10px;">
    <tr>
      <td align="center" style="width:100%;">
        <!-- Main Container max-width 560px (responsif & terpusat di Gmail Desktop & Mobile) -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;margin:0 auto;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #d1dcd6;box-shadow:0 8px 24px rgba(4,11,9,0.07);">
          
          <!-- Accent Bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#10b981 0%,#34d399 60%,#f59e0b 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Government / Corporate Header -->
          <tr>
            <td class="email-header" style="background-color:#051611;padding:18px 22px;">
              <!-- Row 1: Logo Kota Bandung di kiri + Badge di kanan (aman di semua lebar layar mobile) -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" align="left" width="52" style="padding-right:10px;">
                    <img
                      src="cid:kota-bandung-logo"
                      alt="Lambang Pemerintah Kota Bandung"
                      width="42"
                      height="36"
                      draggable="false"
                      style="display:block;width:42px;height:36px;border:0;background:transparent;pointer-events:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none;outline:none;text-decoration:none;"
                    />
                  </td>
                  <td valign="middle" align="right" style="padding-left:8px;">
                    <span style="display:inline-block;background-color:${badge.bg};border:1px solid ${badge.border};color:${badge.text};border-radius:999px;padding:4px 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:9px;font-weight:800;letter-spacing:0.7px;text-transform:uppercase;white-space:nowrap;">
                      ${safeBadge}
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Row 2: Identitas instansi & nama aplikasi penuh 100% lebar (anti-terjepit di Gmail Android) -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
                <tr>
                  <td align="left" valign="top" style="word-break:normal;overflow-wrap:normal;">
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:9.5px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#6ee7b7;line-height:1.4;word-break:normal;overflow-wrap:normal;">
                      PEMERINTAH KOTA BANDUNG &bull; MANDALAJATI
                    </div>
                    <div class="email-brand" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;font-weight:800;letter-spacing:-0.3px;color:#ffffff;line-height:1.2;text-align:left;margin-top:4px;word-break:normal;overflow-wrap:normal;">
                      LAPOR <span style="color:#5eeab4;">SiMandja</span>
                    </div>
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11.5px;color:#cbd5e1;margin-top:3px;text-align:left;line-height:1.4;word-break:normal;overflow-wrap:normal;">
                      Satgas Linmas Kecamatan Mandalajati
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-body" style="padding:22px 22px 20px 22px;">
              <h1 class="email-title" style="margin:0 0 12px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;font-weight:800;color:#0f172a;letter-spacing:-0.2px;line-height:1.3;">
                ${safeHeading}
              </h1>

              <p style="margin:0 0 12px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13.5px;line-height:1.55;color:#1e293b;">
                Yth. Bapak/Ibu <strong>${safeName}</strong>,
              </p>

              ${introHtml}
              ${otpBlock}
              ${ctaBlock}
              ${metaBlock}
              ${securityBlock}

              <p style="margin:18px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12.5px;line-height:1.55;color:#475569;">
                Hormat kami,<br />
                <strong style="color:#0f172a;">Tim Pengelola LAPOR SiMandja</strong><br />
                <span style="font-size:11.5px;color:#64748b;">Kecamatan Mandalajati &bull; Kota Bandung</span>
              </p>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td class="email-divider" style="padding:0 22px;">
              <div style="height:1px;background-color:#e2e8f0;font-size:0;line-height:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- Official Footer -->
          <tr>
            <td class="email-footer" style="background-color:#f8fafc;padding:14px 22px 18px 22px;text-align:center;">
              <p style="margin:0 0 5px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;line-height:1.5;color:#64748b;">
                ${escapeEmailHtml(
                  opts.footerNote ||
                    'Email ini dikirim secara otomatis oleh sistem resmi LAPOR SiMandja. Mohon tidak membalas email ini.'
                )}
              </p>
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10.5px;color:#94a3b8;">
                &copy; ${year} Satgas Linmas Kecamatan Mandalajati, Kota Bandung &bull; Jawa Barat<br />
                Dikelola oleh <strong style="color:#047857;">Bahagia Digital Group</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildVerifyEmailTemplate(params: {
  namaLengkap: string;
  email: string;
  kelurahan?: string;
  otpCode: string;
  isResend?: boolean;
}) {
  const safeEmail = escapeEmailHtml(params.email);
  const wibNow = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    subject: params.isResend
      ? 'Kode Verifikasi Email Baru — LAPOR SiMandja'
      : 'Verifikasi Email Akun Pelapor — LAPOR SiMandja',
    text: `Halo ${params.namaLengkap},\n\nTerima kasih telah mendaftar pada layanan resmi LAPOR SiMandja Kecamatan Mandalajati.\nKode OTP Verifikasi Email Anda: ${params.otpCode}\n\nBerlaku 30 menit dan hanya dapat digunakan satu kali.\nJangan bagikan kode ini kepada siapa pun.`,
    html: buildCorporateEmailHtml({
      preheader: `Kode OTP verifikasi email LAPOR SiMandja Anda: ${params.otpCode} (berlaku 30 menit).`,
      badgeText: 'Verifikasi Akun',
      badgeTone: 'emerald',
      heading: params.isResend
        ? 'Kode Verifikasi Email Baru Anda'
        : 'Konfirmasi & Verifikasi Alamat Email',
      recipientName: params.namaLengkap,
      introParagraphs: [
        params.isResend
          ? `Sesuai permintaan Anda, berikut kami kirimkan kembali kode verifikasi terbaru untuk mengaktifkan akun <strong>LAPOR SiMandja</strong> dengan email <strong>${safeEmail}</strong>.`
          : `Terima kasih telah mendaftar pada layanan pengaduan masyarakat resmi <strong>LAPOR SiMandja</strong> Kecamatan Mandalajati. Untuk memastikan keamanan data pelapor, mohon selesaikan verifikasi alamat email <strong>${safeEmail}</strong> dengan memasukkan kode OTP berikut:`,
      ],
      otpCode: params.otpCode,
      otpLabel: 'Kode Verifikasi Email (OTP)',
      otpExpiryText: 'Berlaku 30 menit · Hanya sekali pakai',
      metaRows: [
        { label: 'Alamat Email', value: params.email },
        ...(params.kelurahan ? [{ label: 'Wilayah Domisili', value: `Kelurahan ${params.kelurahan}` }] : []),
        { label: 'Waktu Permintaan', value: `${wibNow} WIB` },
      ],
      securityNotice:
        'Demi keamanan akun Anda, jangan pernah membagikan kode OTP ini kepada siapa pun, termasuk pihak yang mengatasnamakan petugas Satgas Linmas atau Pemerintah Kecamatan Mandalajati.',
    }),
  };
}

export function buildPasswordResetEmailTemplate(params: {
  namaLengkap: string;
  email: string;
  otpCode?: string;
  resetUrl?: string;
}) {
  const safeEmail = escapeEmailHtml(params.email);
  const wibNow = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (params.resetUrl) {
    return {
      subject: 'Tautan Reset Kata Sandi — LAPOR SiMandja',
      text: `Halo ${params.namaLengkap},\n\nKami menerima permintaan untuk mengatur ulang kata sandi akun LAPOR SiMandja (${params.email}).\n\nSilakan buka tautan berikut untuk membuat kata sandi baru langsung di website:\n${params.resetUrl}\n\nTautan berlaku 30 menit dan hanya dapat digunakan satu kali.\nAbaikan email ini jika Anda tidak meminta reset kata sandi.`,
      html: buildCorporateEmailHtml({
        preheader: 'Klik tautan resmi untuk langsung mengatur ulang kata sandi akun LAPOR SiMandja Anda (berlaku 30 menit).',
        badgeText: 'Keamanan Akun',
        badgeTone: 'amber',
        heading: 'Permintaan Reset Kata Sandi',
        recipientName: params.namaLengkap,
        introParagraphs: [
          `Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>LAPOR SiMandja</strong> yang terdaftar dengan email <strong>${safeEmail}</strong>. Klik tombol di bawah ini untuk langsung membuat kata sandi baru di website:`,
        ],
        ctaButton: {
          label: 'Ubah Kata Sandi Sekarang',
          url: params.resetUrl,
          expiryText: 'Berlaku 30 menit · Hanya sekali pakai',
        },
        metaRows: [
          { label: 'Akun Terkait', value: params.email },
          { label: 'Jenis Permintaan', value: 'Pemulihan Kata Sandi' },
          { label: 'Waktu Permintaan', value: `${wibNow} WIB` },
        ],
        securityNotice:
          'Jika Anda tidak merasa mengajukan reset kata sandi, abaikan email ini. Akun Anda tetap aman dan seluruh sesi akan otomatis dicabut bila kata sandi berhasil diperbarui.',
      }),
    };
  }

  return {
    subject: 'Kode OTP Reset Kata Sandi — LAPOR SiMandja',
    text: `Halo ${params.namaLengkap},\n\nKami menerima permintaan reset kata sandi untuk akun LAPOR SiMandja (${params.email}).\nKode OTP Anda: ${params.otpCode || ''}\n\nBerlaku 30 menit dan hanya dapat digunakan satu kali.\nAbaikan email ini jika Anda tidak meminta reset kata sandi.`,
    html: buildCorporateEmailHtml({
      preheader: `Kode OTP reset kata sandi LAPOR SiMandja Anda: ${params.otpCode || ''} (berlaku 30 menit).`,
      badgeText: 'Keamanan Akun',
      badgeTone: 'amber',
      heading: 'Permintaan Reset Kata Sandi',
      recipientName: params.namaLengkap,
      introParagraphs: [
        `Kami menerima permintaan untuk mengatur ulang kata sandi akun <strong>LAPOR SiMandja</strong> yang terdaftar dengan email <strong>${safeEmail}</strong>. Masukkan kode OTP di bawah ini pada halaman reset kata sandi:`,
      ],
      otpCode: params.otpCode || '',
      otpLabel: 'Kode OTP Reset Kata Sandi',
      otpExpiryText: 'Berlaku 30 menit · Hanya sekali pakai',
      metaRows: [
        { label: 'Akun Terkait', value: params.email },
        { label: 'Jenis Permintaan', value: 'Pemulihan Kata Sandi' },
        { label: 'Waktu Permintaan', value: `${wibNow} WIB` },
      ],
      securityNotice:
        'Jika Anda tidak merasa mengajukan reset kata sandi, abaikan email ini. Akun Anda tetap aman dan seluruh sesi akan otomatis dicabut bila kata sandi berhasil diperbarui.',
    }),
  };
}

export function buildSmtpTestEmailTemplate(params: { toEmail: string; host: string; port: number }) {
  const wibNow = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    subject: 'Tes Koneksi SMTP Berhasil — LAPOR SiMandja',
    text: `Halo,\n\nPengujian koneksi SMTP dari Dashboard Super Admin LAPOR SiMandja berhasil.\nHost: ${params.host}:${params.port}\nTujuan: ${params.toEmail}\nWaktu: ${wibNow} WIB`,
    html: buildCorporateEmailHtml({
      preheader: 'Koneksi SMTP Gmail LAPOR SiMandja berhasil terhubung dan siap mengirim email OTP.',
      badgeText: 'Uji Sistem',
      badgeTone: 'sky',
      heading: 'Koneksi Email SMTP Berhasil',
      recipientName: 'Super Admin',
      introParagraphs: [
        'Pengujian koneksi server email SMTP dari <strong>Dashboard Super Admin LAPOR SiMandja</strong> telah berhasil dilakukan. Konfigurasi Anda siap digunakan untuk mengirim kode OTP <strong>Verifikasi Email Pelapor</strong> dan <strong>Reset Kata Sandi</strong> secara otomatis.',
      ],
      metaRows: [
        { label: 'Server SMTP', value: `${params.host}:${params.port}` },
        { label: 'Alamat Tujuan Uji', value: params.toEmail },
        { label: 'Status Koneksi', value: 'Terhubung & Terverifikasi' },
        { label: 'Waktu Pengujian', value: `${wibNow} WIB` },
      ],
      securityNotice:
        'Pastikan Sandi Aplikasi (App Password) disimpan dengan aman dan tidak dibagikan kepada pihak yang tidak berwenang.',
    }),
  };
}

export function buildReportReceiptEmailTemplate(params: {
  namaPelapor: string;
  ticketNumber: string;
  judul: string;
  kelurahan: string;
  jenisLaporan: string;
  lokasi: string;
  urgensi: string;
  status: string;
}) {
  const wibNow = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    subject: `Bukti Laporan [${params.ticketNumber}] — LAPOR SiMandja`,
    text: `Halo ${params.namaPelapor},\n\nTerima kasih, laporan Anda telah diterima oleh layanan resmi LAPOR SiMandja Kecamatan Mandalajati.\n\nNomor Resi: ${params.ticketNumber}\nJudul: ${params.judul}\nJenis: ${params.jenisLaporan}\nWilayah: Kelurahan ${params.kelurahan}\nLokasi: ${params.lokasi}\nUrgensi: ${params.urgensi}\nStatus: ${params.status}\nWaktu: ${wibNow} WIB\n\nSimpan nomor resi ini untuk melacak progres penanganan melalui halaman Lacak Status LAPOR SiMandja.`,
    html: buildCorporateEmailHtml({
      preheader: `Bukti penerimaan laporan ${params.ticketNumber}: ${params.judul}.`,
      badgeText: 'Bukti Resi',
      badgeTone: params.urgensi === 'Darurat' ? 'amber' : 'emerald',
      heading: 'Laporan Anda Telah Diterima',
      recipientName: params.namaPelapor,
      introParagraphs: [
        'Terima kasih telah berpartisipasi menjaga keamanan dan ketertiban lingkungan melalui layanan resmi <strong>LAPOR SiMandja</strong> Kecamatan Mandalajati. Berikut adalah bukti penerimaan laporan Anda:',
      ],
      otpCode: params.ticketNumber,
      otpLabel: 'Nomor Resi / Tiket Laporan',
      otpExpiryText: `Status saat ini: ${params.status}`,
      metaRows: [
        { label: 'Judul Laporan', value: params.judul },
        { label: 'Jenis Laporan', value: params.jenisLaporan },
        { label: 'Wilayah', value: `Kelurahan ${params.kelurahan}` },
        { label: 'Lokasi', value: params.lokasi || '-' },
        { label: 'Tingkat Urgensi', value: params.urgensi },
        { label: 'Waktu Diterima', value: `${wibNow} WIB` },
      ],
      securityNotice:
        'Simpan nomor resi ini untuk memantau progres penanganan kapan saja melalui menu Lacak Status pada website LAPOR SiMandja.',
    }),
  };
}

export function buildReportStatusUpdateEmailTemplate(params: {
  namaPelapor: string;
  ticketNumber: string;
  judul: string;
  kelurahan: string;
  status: string;
  catatan: string;
  updatedBy: string;
  updatedByRoleLabel: string;
  disposisiKe?: string;
  disposisiOleh?: string;
  urgensi?: string;
}) {
  const wibNow = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const metaRows: Array<{ label: string; value: string }> = [
    { label: 'Nomor Tiket', value: params.ticketNumber },
    { label: 'Judul Laporan', value: params.judul },
    { label: 'Wilayah', value: `Kelurahan ${params.kelurahan}` },
    { label: 'Status Terbaru', value: params.status },
    { label: 'Diperbarui Oleh', value: `${params.updatedBy} (${params.updatedByRoleLabel})` },
    ...(params.disposisiKe
      ? [{ label: 'Didisposisikan Ke', value: params.disposisiKe }]
      : []),
    ...(params.disposisiOleh
      ? [{ label: 'Didisposisikan Oleh', value: params.disposisiOleh }]
      : []),
    { label: 'Catatan', value: params.catatan || '-' },
    { label: 'Waktu Update', value: `${wibNow} WIB` },
  ];
  return {
    subject: `Update Status [${params.ticketNumber}] — ${params.status}`,
    text: [
      `Halo ${params.namaPelapor},`,
      ``,
      `Ada pembaruan status pada laporan Anda (${params.ticketNumber}):`,
      `Status Terbaru: ${params.status}`,
      `Diperbarui Oleh: ${params.updatedBy} (${params.updatedByRoleLabel})`,
      params.disposisiKe ? `Didisposisikan Ke: ${params.disposisiKe}` : null,
      params.disposisiOleh ? `Didisposisikan Oleh: ${params.disposisiOleh}` : null,
      `Catatan: ${params.catatan || '-'}`,
      `Waktu: ${wibNow} WIB`,
      ``,
      `Pantau progres lengkap laporan Anda di menu Cek Status LAPOR SiMandja.`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n'),
    html: buildCorporateEmailHtml({
      preheader: `Update status tiket ${params.ticketNumber}: ${params.status} oleh ${params.updatedByRoleLabel}.`,
      badgeText: 'Update Status',
      badgeTone: params.urgensi === 'Darurat' ? 'amber' : 'emerald',
      heading: `Status Laporan: ${params.status}`,
      recipientName: params.namaPelapor,
      introParagraphs: [
        `Terdapat pembaruan terbaru pada laporan Anda dengan nomor resi <strong>${params.ticketNumber}</strong> oleh <strong>${params.updatedBy} (${params.updatedByRoleLabel})</strong>.`,
      ],
      otpCode: params.status,
      otpLabel: `Status Terbaru · ${params.ticketNumber}`,
      otpExpiryText: `Diperbarui pada ${wibNow} WIB`,
      metaRows,
      securityNotice:
        'Pesan ini dikirim otomatis oleh sistem resmi LAPOR SiMandja Kecamatan Mandalajati. Anda dapat memantau riwayat lengkap di halaman Cek Status.',
    }),
  };
}
