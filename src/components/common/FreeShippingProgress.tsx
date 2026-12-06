import React from 'react';
import { Sparkles, Truck } from 'lucide-react';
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

  return (
    <div
      data-free-shipping-progress="true"
      className={`rounded-xl border transition-colors ${
        qualified
          ? 'bg-[#EEF9F1] border-[#B6DFC2]'
          : 'bg-[#FDF4EF] border-[#E5D1BA]'
      } ${compact ? 'p-3 space-y-1.5' : 'p-4 space-y-2 shadow-2xs'}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <span className={`inline-flex items-center gap-1.5 ${qualified ? 'text-[#1F6E3D]' : 'text-[#800E30]'}`}>
          {qualified ? (
            <Sparkles className="w-4 h-4 text-[#D4A15A] animate-pulse shrink-0" />
          ) : (
            <Truck className="w-4 h-4 text-[#D4A15A] shrink-0" />
          )}
          <span>
            {qualified
              ? "Congratulations! You've unlocked FREE shipping."
              : `Add ${formatINR(remaining)} more to unlock FREE shipping.`}
          </span>
        </span>
        <span className={`tabular-nums shrink-0 ${qualified ? 'text-[#1F6E3D]' : 'text-[#800E30]'}`}>
          {progress}%
        </span>
      </div>
      <div className={`h-2 rounded-full overflow-hidden ${qualified ? 'bg-[#D5EEDB]' : 'bg-[#EFE0D7]'}`}>
        <div
          className={`h-full transition-all duration-500 rounded-full ${
            qualified
              ? 'bg-gradient-to-r from-[#2D8B55] via-[#1F6E3D] to-[#D4A15A]'
              : 'bg-gradient-to-r from-[#D4A15A] via-[#A64253] to-[#800E30]'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
