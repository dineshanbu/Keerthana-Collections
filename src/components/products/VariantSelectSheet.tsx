import React, { useEffect, useState } from 'react';
import { Check, Loader2, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import { SareeImage } from '../common/BrandElements';

export const VariantSelectSheet: React.FC = () => {
  const {
    variantSheetProduct,
    closeVariantSheet,
    addToCart,
    addingToCartIds,
    setMobileSheetOpen,
  } = useApp();

  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setMobileSheetOpen(Boolean(variantSheetProduct));
    if (variantSheetProduct) {
      const first = variantSheetProduct.variants?.[0];
      setSelectedLabel(
        first
          ? `${first.sareeLength} • ${first.blouseOption}`
          : `${variantSheetProduct.sareeLength} • ${
              variantSheetProduct.blouseAvailable ? 'With Blouse' : 'No Blouse'
            }`
      );
      setQuantity(1);
    }
    return () => setMobileSheetOpen(false);
  }, [variantSheetProduct, setMobileSheetOpen]);

  if (!variantSheetProduct) return null;

  const variants = variantSheetProduct.variants || [];
  const activeVariant = variants.find(
    (v) => `${v.sareeLength} • ${v.blouseOption}` === selectedLabel
  );
  const priceDelta = activeVariant ? Number(activeVariant.priceDelta || 0) : 0;
  const effectivePrice = Number(variantSheetProduct.sellingPrice) + priceDelta;
  const maxStock = Math.max(1, activeVariant?.stockQuantity ?? variantSheetProduct.stockQuantity ?? 1);
  const isBusy = addingToCartIds.includes(variantSheetProduct.id);

  const handleConfirmAdd = async () => {
    const ok = await addToCart(variantSheetProduct.id, quantity, selectedLabel || undefined, false);
    if (ok) closeVariantSheet();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeVariantSheet}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        />
        <motion.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="relative w-full sm:max-w-md bg-white rounded-t-[20px] sm:rounded-2xl border-t sm:border border-[#E5D1BA] shadow-2xl z-10 overflow-hidden"
        >
          <div className="w-10 h-1 rounded-full bg-[#D9C2B6] mx-auto mt-2.5 sm:hidden" />

          <div className="p-4 flex items-start gap-3 border-b border-[#EFE3D9]">
            <div className="w-16 h-20 rounded-lg overflow-hidden border border-[#E5D1BA] bg-[#F4E9DF] shrink-0">
              <SareeImage src={variantSheetProduct.primaryImage} alt={variantSheetProduct.name} />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-[15px] font-semibold text-[#292020] line-clamp-2 leading-snug">
                {variantSheetProduct.name}
              </h3>
              <div className="text-[12px] text-[#75645E] mt-0.5">
                {variantSheetProduct.fabricType} • {variantSheetProduct.color}
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-[16px] font-bold text-[#800E30] tabular-nums">
                  {formatINR(effectivePrice)}
                </span>
                {variantSheetProduct.regularPrice > effectivePrice && (
                  <span className="text-[12px] text-[#9C848B] line-through tabular-nums">
                    {formatINR(variantSheetProduct.regularPrice)}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={closeVariantSheet}
              aria-label="Close variant picker"
              className="w-9 h-9 rounded-full flex items-center justify-center text-[#75645E] hover:bg-[#FAEEE7] hover:text-[#800E30]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {variants.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#5B4048]">
                  Select Drape &amp; Finishing
                </div>
                <div className="space-y-2">
                  {variants.map((v) => {
                    const label = `${v.sareeLength} • ${v.blouseOption}`;
                    const selected = selectedLabel === label;
                    const out = v.stockQuantity <= 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={out}
                        onClick={() => setSelectedLabel(label)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                          selected
                            ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30]'
                            : 'bg-white border-[#E2D5CE] text-[#292020] hover:border-[#800E30]'
                        } disabled:opacity-45`}
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium truncate">{v.sareeLength}</div>
                          <div className="text-[11px] text-[#75645E]">{v.blouseOption}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[13px] font-semibold tabular-nums">
                            {v.priceDelta > 0 ? `+${formatINR(v.priceDelta)}` : 'Included'}
                          </span>
                          {selected && <Check className="w-4 h-4 text-[#800E30]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#292020]">Quantity</span>
              <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7]"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-3 text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                  className="w-9 h-9 flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7]"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#FCF7F2] border-t border-[#EFE3D9]">
            <button
              type="button"
              disabled={isBusy || variantSheetProduct.stockQuantity <= 0}
              onClick={handleConfirmAdd}
              className="w-full aarini-btn-primary h-11 text-[14px] font-semibold inline-flex items-center justify-center gap-2"
            >
              {isBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShoppingCart className="w-4 h-4" />
              )}
              <span>
                {isBusy
                  ? 'Adding to Cart...'
                  : `Add to Cart • ${formatINR(effectivePrice * quantity)}`}
              </span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
