export const OFFICIAL_LOGO_HORIZONTAL = '/assets/logo-simandja.png';
export const OFFICIAL_LOGO_HORIZONTAL_LIGHT = '/assets/logo-simandja-light.png';
export const OFFICIAL_LOGO_CREST = '/assets/logo-simandja-crest.png?v=5';
export const OFFICIAL_LOGO_BANDUNG = '/assets/logo-kota-bandung.png?v=2';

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
      className={`inline-flex max-w-full min-w-0 items-center gap-2 sm:gap-2.5 ${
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
        className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11 lg:h-12 lg:w-12"
      />
      <div className="flex min-w-0 flex-col justify-center overflow-hidden leading-none">
        <span
          className={`font-display truncate text-[0.98rem] leading-[1.05] font-extrabold tracking-tight sm:text-[1.1rem] lg:text-[1.15rem] ${
            isLightText ? 'text-white' : 'text-ink-950'
          }`}
        >
          LAPOR SiMandja
        </span>
        <span
          className={`mt-[2px] text-[0.37rem] leading-tight font-bold tracking-normal whitespace-nowrap uppercase sm:mt-[3px] sm:truncate sm:text-[0.53rem] sm:tracking-[0.03em] ${
            isLightText ? 'text-emerald-100' : 'text-emerald-800'
          }`}
        >
          Satgas Linmas Kecamatan Mandalajati
        </span>
        <span
          className={`mt-[2px] hidden truncate text-[0.48rem] leading-tight font-medium tracking-[0.035em] uppercase sm:block ${
            isLightText ? 'text-slate-200/90' : 'text-slate-600'
          }`}
        >
          Kota Bandung • Provinsi Jawa Barat
        </span>
        <span
          aria-hidden="true"
          className={`mt-[2px] h-px w-full sm:mt-[3px] ${
            isLightText ? 'bg-white/25' : 'bg-slate-300'
          }`}
        />
      </div>
    </div>
  );
}
