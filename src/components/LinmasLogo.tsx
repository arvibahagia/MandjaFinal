export const OFFICIAL_LOGO_HORIZONTAL = '/assets/logo-simandja.png';
export const OFFICIAL_LOGO_HORIZONTAL_LIGHT = '/assets/logo-simandja-light.png';
export const OFFICIAL_LOGO_CREST = '/assets/logo-simandja-crest.png?v=5';

export function LinmasEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <img
      src={OFFICIAL_LOGO_CREST}
      alt="Logo Satgas Linmas Kecamatan Mandalajati"
      width={256}
      height={256}
      loading="eager"
      decoding="sync"
      fetchPriority="high"
      className={`object-contain ${className}`}
    />
  );
}

export function HorizontalLogo({
  dark = false,
  light = false,
  className = '',
}: {
  dark?: boolean;
  light?: boolean;
  className?: string;
}) {
  const isLightText = light && !dark;
  return (
    <div
      className={`inline-flex shrink-0 items-center gap-2.5 sm:gap-3 ${
        dark ? 'rounded-lg bg-white px-3 py-1.5' : ''
      } ${className}`}
    >
      <img
        src={OFFICIAL_LOGO_CREST}
        alt="Logo Satgas Linmas Kecamatan Mandalajati"
        width={256}
        height={256}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
        className="h-12 w-12 shrink-0 object-contain sm:h-[52px] sm:w-[52px]"
      />
      <div className="flex min-w-0 flex-col justify-center leading-none">
        <span
          className={`font-display text-[1.06rem] leading-[1.05] font-extrabold tracking-tight whitespace-nowrap sm:text-[1.16rem] ${
            isLightText ? 'text-white' : 'text-ink-950'
          }`}
        >
          LAPOR SiMandja
        </span>
        <span
          className={`mt-[3px] text-[0.52rem] leading-tight font-bold tracking-[0.03em] whitespace-nowrap uppercase sm:text-[0.57rem] ${
            isLightText ? 'text-emerald-100' : 'text-emerald-800'
          }`}
        >
          Satgas Linmas Kecamatan Mandalajati
        </span>
        <span
          className={`mt-[2px] text-[0.47rem] leading-tight font-medium tracking-[0.04em] whitespace-nowrap uppercase sm:text-[0.51rem] ${
            isLightText ? 'text-slate-200/90' : 'text-slate-600'
          }`}
        >
          Kota Bandung • Provinsi Jawa Barat
        </span>
        <span
          aria-hidden="true"
          className={`mt-[3px] h-px w-full ${
            isLightText ? 'bg-white/25' : 'bg-slate-300'
          }`}
        />
      </div>
    </div>
  );
}
