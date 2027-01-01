export const OFFICIAL_LOGO_HORIZONTAL = '/assets/logo-simandja.png';
export const OFFICIAL_LOGO_HORIZONTAL_LIGHT = '/assets/logo-simandja-light.webp';
export const OFFICIAL_LOGO_CREST = '/assets/logo-simandja-crest.webp';

export function LinmasEmblem({ className = 'w-14 h-14' }: { className?: string }) {
  return (
    <img
      src={OFFICIAL_LOGO_CREST}
      alt="Logo Satgas Linmas Kecamatan Mandalajati"
      width={128}
      height={123}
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
  return (
    <div
      className={`inline-flex items-center shrink-0 ${
        dark ? 'bg-white rounded-lg px-3 py-1.5' : ''
      } ${className}`}
    >
      <img
        src={light ? OFFICIAL_LOGO_HORIZONTAL_LIGHT : OFFICIAL_LOGO_HORIZONTAL}
        alt="LAPOR SiMandja - Satgas Linmas Kecamatan Mandalajati"
        width={light ? 280 : 400}
        height={light ? 84 : 120}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
        className="h-12 sm:h-14 w-auto object-contain"
      />
    </div>
  );
}
