import React from 'react';
import { CheckCircle2, Truck } from 'lucide-react';
import { formatINR } from '../../services/api';
import type { CartSummary } from '../../types';

export const FreeShippingProgress: React.FC<{
  cart: CartSummary | null;
  compact?: boolean;
}> = ({ cart, compact = false }) => {
  if (!cart || cart.items.length === 0) return null;
  if (cart.freeShippingEnabled === false || cart.freeShippingAvailable === false) return null;

  const threshold = Number(cart.freeShippingThreshold || 2500);
  const eligible = Number(cart.eligibleShippingSubtotal ?? Math.max(0, cart.subtotal - (cart.discountAmount || 0)));
  const remaining =
    cart.remainingForFreeShipping !== undefined
      ? Math.max(0, Number(cart.remainingForFreeShipping))
      : Math.max(0, threshold - eligible);
  const qualified = cart.freeShippingQualified ?? remaining <= 0;
  const progress =
    cart.progressPercent !== undefined
      ? Math.min(100, Math.max(0, Number(cart.progressPercent)))
      : threshold > 0
      ? Math.min(100, Math.round((eligible / threshold) * 100))
      : 100;

  if (qualified) {
    return (
      <div
        data-free-shipping-progress="true"
        data-free-shipping-qualified="true"
        className={`rounded-[10px] border border-[#B6DFC2] bg-[#EEF9F1] flex items-center gap-2 text-[12.5px] font-semibold text-[#1F6E3D] ${
          compact ? 'px-3 py-2' : 'px-3 py-2.5'
        }`}
      >
        <Truck className="w-4 h-4 text-[#1F6E3D] shrink-0" />
        <CheckCircle2 className="w-4 h-4 text-[#1F6E3D] shrink-0" />
        <span>You&apos;ve unlocked FREE delivery!</span>
      </div>
    );
  }

  return (
    <div
      data-free-shipping-progress="true"
      data-free-shipping-qualified="false"
      className={`rounded-[10px] border border-[#E5D1BA] bg-[#FCF7F2] ${
        compact ? 'p-2.5 space-y-1.5' : 'p-3 space-y-1.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#800E30]">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Truck className="w-4 h-4 text-[#D4A15A] shrink-0" />
          <span className="truncate">
            Add {formatINR(remaining)} more to unlock FREE delivery
          </span>
        </span>
        <span className="tabular-nums shrink-0 text-[11px]">{progress}%</span>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden bg-[#EFE0D7]">
        <div
          className="h-full transition-all duration-300 rounded-full bg-gradient-to-r from-[#D4A15A] to-[#800E30]"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
