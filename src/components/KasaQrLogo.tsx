interface KasaQrLogoProps {
  tone?: 'light' | 'dark';
  size?: 'sm' | 'md';
  className?: string;
}

export function KasaQrLogo({
  tone = 'light',
  size = 'md',
  className = '',
}: KasaQrLogoProps) {
  const isDark = tone === 'dark';
  const iconBox = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-lg' : 'text-xl';

  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${iconBox} shrink-0`}
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={isDark ? '#166534' : '#14532D'}
        />
        {/* Top-left QR finder */}
        <rect x="6" y="6" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="2.2" />
        <rect x="9.5" y="9.5" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        {/* Top-right QR finder */}
        <rect x="20" y="6" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="2.2" />
        <rect x="23.5" y="9.5" width="3" height="3" rx="0.6" fill="#F59E0B" />
        {/* Bottom-left QR finder */}
        <rect x="6" y="20" width="10" height="10" rx="2" stroke="#FFFFFF" strokeWidth="2.2" />
        <rect x="9.5" y="23.5" width="3" height="3" rx="0.6" fill="#FFFFFF" />
        {/* Bottom-right QR data blocks */}
        <rect x="20" y="20" width="4" height="4" rx="1" fill="#86EFAC" />
        <rect x="26" y="20" width="4" height="4" rx="1" fill="#FFFFFF" />
        <rect x="20" y="26" width="4" height="4" rx="1" fill="#FFFFFF" />
        <rect x="26" y="26" width="4" height="4" rx="1" fill="#F59E0B" />
      </svg>
      <span
        className={`font-display ${textSize} font-bold tracking-tight leading-none ${
          isDark ? 'text-white' : 'text-[#141413]'
        }`}
      >
        Kasa
        <span className={isDark ? 'text-[#86EFAC]' : 'text-[#166534]'}>QR</span>
      </span>
    </span>
  );
}
