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

export function KasaQrLogo({
  tone = 'light',
  size = 'md',
  className = '',
}: KasaQrLogoProps) {
  const isDark = tone === 'dark';
  const heightClass = SIZE_HEIGHT[size];

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${
        isDark ? 'rounded-lg bg-white/95 px-2.5 py-1 shadow-xs' : ''
      } ${className}`}
    >
      <img
        src="/assets/aistudio/kasaqr_logo_8fbe0a15.png"
        alt="KasaQR"
        className={`${heightClass} w-auto object-contain block`}
      />
    </span>
  );
}
