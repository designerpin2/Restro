interface KasaQrLogoProps {
  tone?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_HEIGHT: Record<NonNullable<KasaQrLogoProps['size']>, string> = {
  sm: 'h-6 sm:h-7',
  md: 'h-7 sm:h-8',
  lg: 'h-8 sm:h-9',
};

const LIGHT_SURFACE_LOGO = '/assets/aistudio/kasaqr_logo_8fbe0a15.png';
const DARK_SURFACE_LOGO = '/assets/aistudio/KasaQR_white_logo_78394a91.png';

export function KasaQrLogo({
  tone = 'light',
  size = 'md',
  className = '',
}: KasaQrLogoProps) {
  const isDark = tone === 'dark';
  const heightClass = SIZE_HEIGHT[size];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${className}`}
    >
      <img
        src={isDark ? DARK_SURFACE_LOGO : LIGHT_SURFACE_LOGO}
        alt="KasaQR"
        className={`${heightClass} w-auto object-contain block`}
      />
    </span>
  );
}
