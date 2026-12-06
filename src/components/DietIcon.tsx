interface DietIconProps {
  isVeg: boolean;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

/**
 * Standard Indian FSSAI dietary indicator:
 * - Veg: Green square frame with solid green circle
 * - Non-Veg / Egg: Red-brown square frame with solid triangle
 */
export function DietIcon({ isVeg, showLabel = false, size = 'sm' }: DietIconProps) {
  const boxClass = size === 'md' ? 'w-4 h-4 rounded-[3px]' : 'w-3.5 h-3.5 rounded-[3px]';
  const dotClass = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5';

  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian / Contains Egg'}
    >
      <span
        aria-hidden="true"
        className={`${boxClass} border-[1.5px] flex items-center justify-center bg-white ${
          isVeg ? 'border-[#15803D]' : 'border-[#B91C1C]'
        }`}
      >
        {isVeg ? (
          <span className={`${dotClass} rounded-full bg-[#15803D]`} />
        ) : (
          <svg
            viewBox="0 0 10 10"
            className={size === 'md' ? 'w-2.5 h-2.5 fill-[#B91C1C]' : 'w-2 h-2 fill-[#B91C1C]'}
          >
            <polygon points="5,1.5 9,8.5 1,8.5" />
          </svg>
        )}
      </span>
      {showLabel ? (
        <span
          className={`text-[11px] font-medium ${
            isVeg ? 'text-[#15803D]' : 'text-[#B91C1C]'
          }`}
        >
          {isVeg ? 'Veg' : 'Non-Veg'}
        </span>
      ) : (
        <span className="sr-only">{isVeg ? 'Vegetarian' : 'Non-Vegetarian'}</span>
      )}
    </span>
  );
}
