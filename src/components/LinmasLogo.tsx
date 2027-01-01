export const OFFICIAL_LOGO_HORIZONTAL = '/assets/logo-simandja.png';
export const OFFICIAL_LOGO_HORIZONTAL_LIGHT = '/assets/logo-simandja-light.png';
export const OFFICIAL_LOGO_CREST = '/assets/logo-simandja-crest.png';

export function LinmasEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <img
      src={OFFICIAL_LOGO_CREST}
      alt="Logo Satgas Linmas Kecamatan Mandalajati"
      width={282}
      height={272}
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
        width={282}
        height={272}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
        className="h-11 w-auto shrink-0 object-contain sm:h-12"
      />
      <div className="flex min-w-0 flex-col leading-none">
        <span
          className={`font-display text-[1.08rem] font-extrabold tracking-tight whitespace-nowrap sm:text-[1.28rem] ${
            isLightText ? 'text-white' : 'text-ink-950'
          }`}
        >
          LAPOR SiMandja
        </span>
        <span
          className={`mt-1 text-[0.55rem] font-bold tracking-[0.04em] whitespace-nowrap uppercase sm:text-[0.64rem] ${
            isLightText ? 'text-emerald-200/95' : 'text-emerald-800'
          }`}
        >
          Satgas Linmas Kecamatan Mandalajati
        </span>
        <span
          className={`mt-0.5 text-[0.49rem] font-medium tracking-[0.05em] whitespace-nowrap uppercase sm:text-[0.56rem] ${
            isLightText ? 'text-slate-200/85' : 'text-slate-600'
          }`}
        >
          Kota Bandung • Provinsi Jawa Barat
        </span>
        <span
          aria-hidden="true"
          className={`mt-1 h-px w-full ${
            isLightText ? 'bg-white/25' : 'bg-slate-300'
          }`}
        />
      </div>
    </div>
  );
}
