import React from 'react';
import type { CartItem } from '../types/order';

interface OrderItemListInlineProps {
  items: CartItem[];
  className?: string;
}

/**
 * Renders order items with a small, distinct Offer / Combo / B1G1 tag badge
 * beside any promotional order item name (for Admin Order History & Reports).
 */
export const OrderItemListInline: React.FC<OrderItemListInlineProps> = ({
  items,
  className = '',
}) => {
  return (
    <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 leading-relaxed ${className}`}>
      {items.map((item, idx) => (
        <span key={item.cartItemId || `${item.menuItemId}-${idx}`} className="inline-flex items-center gap-1 flex-wrap">
          <span>
            {item.quantity}x {item.name}
          </span>
          {item.promoTag && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C] text-[10px] font-bold uppercase tracking-wide leading-none">
              {item.promoTag}
            </span>
          )}
          {idx < items.length - 1 && <span className="text-[#8E8E87]">,</span>}
        </span>
      ))}
    </div>
  );
};
