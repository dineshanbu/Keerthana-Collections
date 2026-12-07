import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Edit2,
  Gift,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { CartAvailableCoupon, CartItem, Product, ProductVariant } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { FreeShippingProgress } from '../../components/common/FreeShippingProgress';
import { ProductCard } from '../../components/products/ProductCard';

function formatFinishingDisplay(rawLabel?: string | null): string {
  const s = String(rawLabel || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (/fall|pico|ready finishing|edge finishing/i.test(low)) return 'With Fall & Pico';
  if (/standard|with blouse|without fall/i.test(low)) return 'Standard Saree';
  return s;
}

function formatVariantOptionTitle(v: ProductVariant): { title: string; subtitle: string } {
  const combined = `${v.sareeLength} ${v.blouseOption}`.toLowerCase();
  const isFallPico = /fall|pico|ready finishing|edge finishing/i.test(combined);
  if (isFallPico) {
    return {
      title: 'With Fall & Pico',
      subtitle: 'Fall stitching and edge finishing included',
    };
  }
  if (Number(v.priceDelta || 0) <= 0) {
    return {
      title: 'Standard Saree',
      subtitle: 'Without Fall & Pico',
    };
  }
  return {
    title: v.blouseOption || v.sareeLength,
    subtitle: v.blouseOption && v.sareeLength ? v.sareeLength : '',
  };
}

function summarizeCoupon(c: CartAvailableCoupon): string {
  if (c.description?.trim()) return c.description.trim();
  if (c.discountType === 'fixed') return `Flat ${formatINR(c.discountValue)} off`;
  return `${c.discountValue}% off${c.maxDiscountAmount ? ` (up to ${formatINR(c.maxDiscountAmount)})` : ''}`;
}

export const CartPage: React.FC = () => {
  const {
    user,
    cart,
    updateCartItemQty,
    updateCartItemVariant,
    removeCartItem,
    toggleSaveForLater,
    updatingCartItemIds,
    addToCart,
    clearCart,
    applyCoupon,
    saveGiftNote,
    recentlyViewedIds,
    setMobileSheetOpen,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  // Coupon bottom sheet / modal
  const [couponSheetOpen, setCouponSheetOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Edit finishing option bottom sheet / modal
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [selectedVariantChoice, setSelectedVariantChoice] = useState('');

  // Clear all confirmation dialog
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [clearingCart, setClearingCart] = useState(false);

  // Gift note expandable row
  const [giftExpanded, setGiftExpanded] = useState(false);
  const [giftNote, setGiftNote] = useState(cart?.giftNote || '');
  const [savingGift, setSavingGift] = useState(false);

  // Saved for Later collapsible
  const [savedOpen, setSavedOpen] = useState(true);

  // Undo remove banner
  const [lastRemoved, setLastRemoved] = useState<{
    productId: number;
    name: string;
    quantity: number;
    variantLabel?: string | null;
  } | null>(null);

  // Recently viewed products for empty cart state
  const [recentProducts, setRecentProducts] = useState<Product[]>([]);

  useEffect(() => {
    setGiftNote(cart?.giftNote || '');
  }, [cart?.giftNote]);

  useEffect(() => {
    const anyModal = couponSheetOpen || Boolean(editingItem) || clearConfirmOpen;
    setMobileSheetOpen(anyModal);
    document.body.style.overflow = anyModal ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [couponSheetOpen, editingItem, clearConfirmOpen, setMobileSheetOpen]);

  const activeItems = cart?.items || [];
  const savedItems = cart?.savedItems || [];
  const hasActiveItems = activeItems.length > 0;
  const isCompletelyEmpty = !cart || (activeItems.length === 0 && savedItems.length === 0);

  useEffect(() => {
    if (activeItems.length > 0 || recentlyViewedIds.length === 0) {
      setRecentProducts([]);
      return;
    }
    const idsParam = recentlyViewedIds.slice(0, 4).join(',');
    api
      .get('/products', { params: { ids: idsParam, limit: 4 } })
      .then(({ data }) => {
        if (data?.success && Array.isArray(data.products)) {
          setRecentProducts(data.products);
        }
      })
      .catch(() => {});
  }, [activeItems.length, recentlyViewedIds]);

  const handleRemoveWithUndo = async (item: CartItem) => {
    setLastRemoved({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      variantLabel: item.variantLabel,
    });
    await removeCartItem(item.id);
  };

  const handleUndoRemove = async () => {
    if (!lastRemoved) return;
    const item = lastRemoved;
    setLastRemoved(null);
    await addToCart(item.productId, item.quantity, item.variantLabel || undefined, false);
  };

  const handleApplyCouponCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code || couponBusy) return;
    setCouponBusy(true);
    setCouponFeedback(null);
    try {
      const res = await applyCoupon(code);
      setCouponFeedback(res);
      if (res.ok) {
        setCouponInput('');
        showToast(res.message, 'success');
        setCouponSheetOpen(false);
      } else {
        showToast(res.message, 'error');
      }
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = async () => {
    if (couponBusy) return;
    setCouponBusy(true);
    try {
      const res = await applyCoupon('');
      setCouponFeedback(null);
      showToast(res.message || 'Coupon removed.', 'info');
    } finally {
      setCouponBusy(false);
    }
  };

  const openVariantEditor = (item: CartItem) => {
    setEditingItem(item);
    setSelectedVariantChoice(item.variantLabel || '');
  };

  const handleSaveVariant = async () => {
    if (!editingItem || !selectedVariantChoice) return;
    const ok = await updateCartItemVariant(editingItem.id, selectedVariantChoice);
    if (ok) {
      setEditingItem(null);
    }
  };

  const handleConfirmClearAll = async () => {
    if (clearingCart) return;
    setClearingCart(true);
    try {
      await clearCart();
      setClearConfirmOpen(false);
      setLastRemoved(null);
    } finally {
      setClearingCart(false);
    }
  };

  const handleSaveGiftNote = async () => {
    if (savingGift) return;
    setSavingGift(true);
    try {
      const ok = await saveGiftNote(giftNote.trim());
      if (ok) {
        showToast(giftNote.trim() ? 'Gift message saved.' : 'Gift message cleared.', 'success');
        setGiftExpanded(false);
      } else {
        showToast('Could not save gift message.', 'error');
      }
    } finally {
      setSavingGift(false);
    }
  };

  const proceedToCheckout = () => {
    if (!cart || cart.items.length === 0 || cart.hasInvalidItems) return;
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }
    navigate('/checkout');
  };

  const scrollToPriceDetails = () => {
    document.getElementById('price-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const originalSubtotal = Number(cart?.originalSubtotal ?? cart?.subtotal ?? 0);
  const productDiscountAmount = Number(cart?.productDiscountAmount ?? 0);
  const couponDiscountAmount = Number(cart?.discountAmount ?? 0);
  const totalSavings = Number(cart?.totalSavings ?? productDiscountAmount + couponDiscountAmount);
  const availableCoupons = cart?.availableCoupons || [];

  const renderCouponRow = () => (
    <div className="rounded-[10px] bg-white border border-[#EAE0D8] p-3 space-y-2">
      {cart?.couponCode ? (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-cart-coupon-trigger="true"
            onClick={() => {
              setCouponFeedback(null);
              setCouponSheetOpen(true);
            }}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <Tag className="w-4 h-4 text-[#1F6E3D] shrink-0" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#1F6E3D] truncate">
                {cart.couponCode} applied
              </div>
              <div className="text-[12px] text-[#5B4048] tabular-nums">
                Saving {formatINR(couponDiscountAmount)}
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={couponBusy}
              onClick={() => void handleRemoveCoupon()}
              className="text-[12px] font-semibold text-[#B3263A] hover:underline px-1.5 py-1 cursor-pointer"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          data-cart-coupon-trigger="true"
          onClick={() => {
            setCouponFeedback(null);
            setCouponSheetOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Tag className="w-4 h-4 text-[#800E30] shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[#292020]">Apply Coupon</div>
              <div className="text-[12px] text-[#75645E]">
                {availableCoupons.length > 0
                  ? `${availableCoupons.length} available offer${availableCoupons.length === 1 ? '' : 's'}`
                  : 'Check available offers'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#75645E] shrink-0" />
        </button>
      )}
    </div>
  );

  const renderPriceDetails = () => (
    <div id="price-details" data-price-details="true" className="rounded-[10px] bg-white border border-[#EAE0D8] p-3 sm:p-4 space-y-3">
      <h2 className="font-sans text-[16px] font-semibold text-[#292020]">Price Details</h2>

      <div className="space-y-2 text-[13px] border-t border-[#EFE6DF] pt-2.5">
        <div className="flex justify-between text-[#4B3138]">
          <span>
            {productDiscountAmount > 0
              ? `Original Price (${cart?.itemCount || 0} ${(cart?.itemCount || 0) === 1 ? 'item' : 'items'})`
              : `Price (${cart?.itemCount || 0} ${(cart?.itemCount || 0) === 1 ? 'item' : 'items'})`}
          </span>
          <span className="font-medium tabular-nums">
            {formatINR(productDiscountAmount > 0 ? originalSubtotal : cart?.subtotal || 0)}
          </span>
        </div>

        {productDiscountAmount > 0 && (
          <div className="flex justify-between text-[#1F6E3D]">
            <span>Product Discount</span>
            <span className="font-medium tabular-nums">– {formatINR(productDiscountAmount)}</span>
          </div>
        )}

        {productDiscountAmount > 0 && (
          <div className="flex justify-between text-[#4B3138]">
            <span>Subtotal</span>
            <span className="font-medium tabular-nums">{formatINR(cart?.subtotal || 0)}</span>
          </div>
        )}

        {couponDiscountAmount > 0 && (
          <div className="flex justify-between text-[#1F6E3D]">
            <span>Coupon Discount ({cart?.couponCode})</span>
            <span className="font-medium tabular-nums">– {formatINR(couponDiscountAmount)}</span>
          </div>
        )}

        <div className="flex justify-between text-[#4B3138]">
          <span>Shipping Charges</span>
          <span className={`font-medium tabular-nums ${cart?.shippingFee === 0 ? 'text-[#1F6E3D]' : ''}`}>
            {cart?.shippingFee === 0 ? 'FREE' : formatINR(cart?.shippingFee || 0)}
          </span>
        </div>

        <div className="flex justify-between text-[12px] text-[#75645E]">
          <span>Included GST</span>
          <span className="tabular-nums">{formatINR(cart?.taxAmount || 0)}</span>
        </div>

        <div className="flex justify-between items-baseline pt-2.5 border-t border-[#EFE6DF]">
          <span className="text-[15px] font-semibold text-[#292020]">Total Payable</span>
          <span className="text-[20px] font-bold text-[#800E30] tabular-nums">
            {formatINR(cart?.totalAmount || 0)}
          </span>
        </div>
      </div>

      {totalSavings > 0 && (
        <div
          data-cart-savings-banner="true"
          className="rounded-[8px] bg-[#EEF8F1] border border-[#CBE7D3] px-3 py-2 text-[12.5px] font-semibold text-[#1F6E3D]"
        >
          You will save {formatINR(totalSavings)} on this order.
        </div>
      )}
    </div>
  );

  return (
    <StoreLayout fullFooter cartMinimalFooter hideMobileBottomNav={hasActiveItems} hideMobileSearch>
      {/* Clean Desktop Breadcrumb */}
      <div className="hidden lg:block border-b border-[#EFE6DF] bg-white/80">
        <div className="max-w-[1240px] mx-auto px-6 py-2.5 flex items-center gap-1.5 text-[12px] text-[#6B535A]">
          <Link to="/" className="hover:text-[#800E30]">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[#800E30] font-semibold">My Cart</span>
        </div>
      </div>

      {/* Unified Simplified Cart Header */}
      <div className="bg-[#FCF7F2] border-b border-[#EFE3DB]">
        <div className="max-w-[1240px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/sarees'))}
              aria-label="Go back"
              className="w-9 h-9 -ml-1 rounded-lg text-[#292020] hover:bg-[#FAEEE7] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-sans text-[20px] sm:text-[22px] font-semibold text-[#292020] truncate">
              My Cart {cart?.itemCount ? `(${cart.itemCount} ${cart.itemCount === 1 ? 'Item' : 'Items'})` : ''}
            </h1>
          </div>

          {activeItems.length > 1 && (
            <button
              type="button"
              data-cart-remove-all="true"
              onClick={() => setClearConfirmOpen(true)}
              className="text-[12.5px] font-semibold text-[#B3263A] hover:underline shrink-0 cursor-pointer"
            >
              Remove All
            </button>
          )}
        </div>
      </div>

      <div
        className={`max-w-[1240px] mx-auto px-3 sm:px-6 py-3 sm:py-6 ${
          hasActiveItems ? 'pb-24 lg:pb-8' : 'pb-10 lg:pb-8'
        }`}
      >
        {isCompletelyEmpty ? (
          <div className="space-y-6">
            <div className="rounded-[10px] bg-white border border-[#EAE0D8] p-8 sm:p-10 text-center space-y-3.5 max-w-xl mx-auto">
              <div className="w-14 h-14 rounded-full bg-[#FAEEE7] text-[#800E30] mx-auto flex items-center justify-center">
                <ShoppingBag className="w-7 h-7" strokeWidth={1.75} />
              </div>
              <h2 className="font-sans text-[20px] font-semibold text-[#292020]">Your cart is empty</h2>
              <p className="text-[13px] text-[#6B535A] max-w-sm mx-auto">
                Discover handwoven Banarasi, Kanchipuram, Paithani, and Chanderi sarees curated for every occasion.
              </p>
              <div>
                <Link
                  to="/sarees"
                  className="aarini-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-[14px] font-semibold"
                >
                  <span>Explore Sarees</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {recentProducts.length > 0 && (
              <section className="space-y-3">
                <h3 className="font-sans text-[16px] font-semibold text-[#292020]">Recently Viewed Products</h3>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
                  {recentProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-start">
            {/* LEFT COLUMN: Shipping Notice + Items + Gift + Saved for Later */}
            <div className="lg:col-span-8 space-y-3">
              {/* Undo Remove Banner */}
              {lastRemoved && (
                <div className="rounded-[10px] bg-[#292020] text-white px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="truncate">
                    Removed <strong>{lastRemoved.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleUndoRemove()}
                    className="inline-flex items-center gap-1 font-semibold text-[#F6E1B7] hover:underline shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Undo
                  </button>
                </div>
              )}

              {/* Coupon Expiration / Eligibility Notice */}
              {cart?.couponNotice && (
                <div
                  role="alert"
                  className="rounded-[10px] bg-[#FFF5E8] border border-[#E7CB91] px-3 py-2 text-[12px] text-[#8A5A17] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{cart.couponNotice}</span>
                </div>
              )}

              {/* Cart Validation Warning */}
              {cart?.hasInvalidItems && (
                <div
                  role="alert"
                  className="rounded-[10px] bg-[#FFF2F2] border border-[#F3C6C9] px-3 py-2.5 text-[12.5px] font-medium text-[#B3263A] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>
                    One or more sarees need your attention below before proceeding to checkout.
                  </span>
                </div>
              )}

              {/* Compact Free Shipping Notice */}
              <FreeShippingProgress cart={cart} />

              {/* Active Cart Product Cards */}
              {activeItems.length === 0 ? (
                <div className="rounded-[10px] bg-white border border-[#EAE0D8] p-5 text-center space-y-2.5">
                  <p className="text-[14px] font-medium text-[#292020]">No active items in your cart.</p>
                  <p className="text-[12px] text-[#6B535A]">
                    Move a saved saree back to your cart below or continue browsing.
                  </p>
                  <Link to="/sarees" className="aarini-btn-outline inline-flex px-4 py-2 text-[13px] font-semibold">
                    Explore Sarees
                  </Link>
                </div>
              ) : (
                <div className="rounded-[10px] bg-white border border-[#EAE0D8] divide-y divide-[#EFE6DF]">
                  {activeItems.map((item) => {
                    const isUpdating = updatingCartItemIds.includes(item.id);
                    const finishingLabel = formatFinishingDisplay(item.variantLabel);
                    const itemSavings = Math.max(0, (item.regularPrice - item.unitPrice) * item.quantity);
                    const hasVariants = Boolean(item.availableVariants && item.availableVariants.length > 1);
                    return (
                      <article
                        key={item.id}
                        data-cart-item={item.id}
                        className={`p-3 flex items-start gap-3 transition-opacity ${isUpdating ? 'opacity-65' : ''}`}
                      >
                        {/* Thumbnail Left (90-100px width, 3:4 portrait, no cropping) */}
                        <Link
                          to={`/product/${item.slug}`}
                          className="w-[92px] sm:w-[100px] aspect-[3/4] rounded-[8px] overflow-hidden border border-[#EAE0D8] shrink-0 bg-[#FCF9F6] flex items-center justify-center"
                        >
                          <img
                            src={item.primaryImage || ''}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                        </Link>

                        {/* Details Right */}
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <Link
                            to={`/product/${item.slug}`}
                            className="block text-[14px] font-medium sm:font-semibold text-[#292020] hover:text-[#800E30] line-clamp-2 leading-snug"
                          >
                            {item.name}
                          </Link>

                          {/* Selected Finishing Option + Blouse Info + Stock */}
                          <div className="space-y-0.5 text-[12px]">
                            {finishingLabel && (
                              <div className="text-[#5B4048]">
                                <span className="font-medium text-[#800E30]">{finishingLabel}</span>
                                {item.blouseAvailable !== undefined && (
                                  <span className="text-[#6B535A]">
                                    {' '}
                                    • {item.blouseAvailable ? 'Includes blouse piece' : 'No blouse piece'}
                                  </span>
                                )}
                              </div>
                            )}

                            {item.unavailableReason ? (
                              <div className="font-semibold text-[#B3263A]">{item.unavailableReason}</div>
                            ) : (
                              <div
                                className={`font-medium ${
                                  item.stockQuantity <= 3 ? 'text-[#B8561A]' : 'text-[#1F6E3D]'
                                }`}
                              >
                                {item.stockQuantity <= 3 ? `Only ${item.stockQuantity} left` : 'In Stock'}
                              </div>
                            )}
                          </div>

                          {/* Pricing below title & options */}
                          <div className="flex flex-wrap items-baseline gap-2 pt-0.5">
                            <span className="text-[17px] sm:text-[18px] font-bold text-[#800E30] tabular-nums leading-none">
                              {formatINR(item.lineTotal)}
                            </span>
                            {item.regularPrice > item.unitPrice && (
                              <span className="text-[12px] text-[#8C777C] line-through tabular-nums">
                                {formatINR(item.regularPrice * item.quantity)}
                              </span>
                            )}
                            {itemSavings > 0 && (
                              <span className="text-[12px] font-semibold text-[#1F6E3D] tabular-nums">
                                Save {formatINR(itemSavings)}
                              </span>
                            )}
                          </div>

                          {item.quantity > 1 && (
                            <div className="text-[12px] text-[#75645E] tabular-nums">
                              {formatINR(item.unitPrice)} each
                            </div>
                          )}

                          {/* Quantity & Edit Option Row */}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <div className="inline-flex items-center border border-[#DED2CA] rounded-[8px] bg-white h-9">
                              <button
                                type="button"
                                disabled={isUpdating || item.quantity <= 1}
                                onClick={() => void updateCartItemQty(item.id, Math.max(1, item.quantity - 1))}
                                className="w-9 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-l-[8px] cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span
                                data-cart-qty={item.id}
                                className="w-8 text-center text-[14px] font-semibold tabular-nums"
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={isUpdating || item.quantity >= item.stockQuantity || item.stockQuantity <= 0}
                                onClick={() => void updateCartItemQty(item.id, item.quantity + 1)}
                                className="w-9 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-r-[8px] cursor-pointer"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {hasVariants && (
                              <button
                                type="button"
                                data-edit-option-btn={item.id}
                                disabled={isUpdating}
                                onClick={() => openVariantEditor(item)}
                                className="h-9 px-2.5 rounded-[8px] border border-[#DED2CA] bg-[#FCF7F2] hover:border-[#800E30] text-[12px] font-semibold text-[#800E30] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit Option</span>
                              </button>
                            )}
                          </div>

                          {/* Clean 2-Action Row: Save for Later + Remove */}
                          <div className="flex items-center gap-4 pt-1 border-t border-[#F5ECE7]">
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => void toggleSaveForLater(item.id, true)}
                              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#4B3138] hover:text-[#800E30] py-1 cursor-pointer"
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              <span>Save for Later</span>
                            </button>
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => void handleRemoveWithUndo(item)}
                              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#B3263A] hover:underline py-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Optional Expandable Gift Message Row */}
              {hasActiveItems && (
                <div className="rounded-[10px] bg-white border border-[#EAE0D8] p-3">
                  {!giftExpanded ? (
                    <button
                      type="button"
                      data-gift-expand-trigger="true"
                      onClick={() => setGiftExpanded(true)}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Gift className="w-4 h-4 text-[#800E30] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-[#292020] truncate">
                            {cart?.giftNote ? 'Gift Message Added' : 'Add a Gift Message — Optional'}
                          </div>
                          {cart?.giftNote && (
                            <div className="text-[12px] text-[#6B535A] truncate">"{cart.giftNote}"</div>
                          )}
                        </div>
                      </div>
                      <span className="text-[12px] font-semibold text-[#800E30] shrink-0">
                        {cart?.giftNote ? 'Edit' : 'Add'}
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[13.5px] font-semibold text-[#292020] inline-flex items-center gap-1.5">
                          <Gift className="w-4 h-4 text-[#800E30]" />
                          <span>Gift Message (Optional)</span>
                        </span>
                        <span className="text-[11px] text-[#75645E] tabular-nums">{giftNote.length}/300</span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={giftNote}
                        onChange={(e) => setGiftNote(e.target.value)}
                        placeholder="Write a personal message printed on Keerthana Collections stationery..."
                        className="w-full px-3 py-2 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[13px] text-[#292020] focus:outline-none focus:border-[#800E30]"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setGiftNote(cart?.giftNote || '');
                            setGiftExpanded(false);
                          }}
                          className="h-9 px-3 rounded-[8px] border border-[#DED2CA] text-[12.5px] font-medium text-[#4B3138] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingGift}
                          onClick={() => void handleSaveGiftNote()}
                          className="aarini-btn-primary h-9 px-4 text-[12.5px] font-semibold cursor-pointer"
                        >
                          {savingGift ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Mobile Coupon Row & Price Details (Desktop shows them sticky on right column) */}
              {hasActiveItems && (
                <div className="lg:hidden space-y-3">
                  {renderCouponRow()}
                  {renderPriceDetails()}
                </div>
              )}

              {/* Saved for Later (Below Price Details on mobile, collapsible) */}
              {savedItems.length > 0 && (
                <div
                  data-saved-for-later="true"
                  className="rounded-[10px] bg-white border border-[#EAE0D8] p-3 space-y-2.5"
                >
                  <button
                    type="button"
                    aria-expanded={savedOpen}
                    onClick={() => setSavedOpen((o) => !o)}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                  >
                    <h3 className="font-sans text-[15px] font-semibold text-[#292020]">
                      Saved for Later ({savedItems.length})
                    </h3>
                    <ChevronDown
                      className={`w-4 h-4 text-[#75645E] transition-transform duration-150 ${
                        savedOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {savedOpen && (
                    <div className="divide-y divide-[#EFE6DF] border-t border-[#EFE6DF]">
                      {savedItems.map((item) => {
                        const isUpdating = updatingCartItemIds.includes(item.id);
                        return (
                          <div key={item.id} className="pt-2.5 pb-2.5 first:pt-2.5 last:pb-0 flex items-center gap-3">
                            <Link
                              to={`/product/${item.slug}`}
                              className="w-16 h-20 rounded-[8px] overflow-hidden border border-[#EAE0D8] bg-[#FCF9F6] shrink-0"
                            >
                              <img
                                src={item.primaryImage || ''}
                                alt={item.name}
                                className="w-full h-full object-contain"
                              />
                            </Link>
                            <div className="flex-1 min-w-0 space-y-1">
                              <Link
                                to={`/product/${item.slug}`}
                                className="block text-[13.5px] font-medium text-[#292020] hover:text-[#800E30] truncate"
                              >
                                {item.name}
                              </Link>
                              <div className="flex items-center gap-2 text-[13px]">
                                <span className="font-bold text-[#800E30] tabular-nums">
                                  {formatINR(item.unitPrice)}
                                </span>
                                {item.stockQuantity <= 0 && (
                                  <span className="text-[11px] font-semibold text-[#B3263A]">Out of stock</span>
                                )}
                              </div>
                              <div className="flex items-center gap-4 pt-0.5 text-[12.5px]">
                                <button
                                  type="button"
                                  disabled={isUpdating || item.stockQuantity <= 0 || item.productStatus !== 'published'}
                                  onClick={() => void toggleSaveForLater(item.id, false)}
                                  className="text-[#800E30] font-semibold hover:underline disabled:opacity-45 cursor-pointer"
                                >
                                  Move to Cart
                                </button>
                                <button
                                  type="button"
                                  disabled={isUpdating}
                                  onClick={() => void removeCartItem(item.id)}
                                  className="text-[#B3263A] font-medium hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* DESKTOP RIGHT COLUMN: Sticky Coupon + Price Details + Single Checkout Button */}
            {hasActiveItems && (
              <aside className="hidden lg:block lg:col-span-4 space-y-3 lg:sticky lg:top-24">
                {renderCouponRow()}
                {renderPriceDetails()}
                <button
                  type="button"
                  disabled={!hasActiveItems || Boolean(cart?.hasInvalidItems)}
                  onClick={proceedToCheckout}
                  className="w-full h-12 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </aside>
            )}
          </div>
        )}
      </div>

      {/* Single Fixed Sticky Mobile Checkout Bar (Mobile bottom nav is hidden while active) */}
      {hasActiveItems && (
        <div
          data-mobile-cart-checkout-bar="true"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EBD9CF] shadow-[0_-4px_16px_rgba(41,32,32,0.08)] px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 no-print"
        >
          <div className="min-w-0">
            <div className="text-[11px] text-[#75645E]">Total Payable</div>
            <div className="text-[18px] font-bold text-[#800E30] tabular-nums leading-tight">
              {formatINR(cart?.totalAmount || 0)}
            </div>
            <button
              type="button"
              onClick={scrollToPriceDetails}
              className="text-[11.5px] font-semibold text-[#800E30] underline underline-offset-2 cursor-pointer"
            >
              View Price Details
            </button>
          </div>
          <button
            type="button"
            disabled={Boolean(cart?.hasInvalidItems)}
            onClick={proceedToCheckout}
            className="flex-1 max-w-[215px] h-12 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14.5px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-45"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Coupon Bottom Sheet / Modal */}
      <AnimatePresence>
        {couponSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Apply Coupon"
            data-cart-coupon-sheet="true"
            className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          >
            <motion.button
              type="button"
              aria-label="Close coupon sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCouponSheetOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%', opacity: 0.9 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '100%', opacity: 0.9 }}
              transition={{ duration: 0.2 }}
              className="relative w-full sm:max-w-md bg-white rounded-t-[20px] sm:rounded-[16px] border border-[#EAE0D8] max-h-[84dvh] flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-[#EFE6DF] flex items-center justify-between">
                <h3 className="font-sans text-[16px] font-semibold text-[#292020]">Apply Coupon</h3>
                <button
                  type="button"
                  onClick={() => setCouponSheetOpen(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-full bg-[#FAEEE7] text-[#800E30]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleApplyCouponCode(couponInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Enter coupon code"
                    className="flex-1 h-11 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[13.5px] uppercase focus:outline-none focus:border-[#800E30]"
                  />
                  <button
                    type="submit"
                    disabled={couponBusy || !couponInput.trim()}
                    className="aarini-btn-primary h-11 px-4 text-[14px] font-semibold shrink-0 disabled:opacity-45 cursor-pointer"
                  >
                    {couponBusy ? 'Applying...' : 'Apply'}
                  </button>
                </form>

                {couponFeedback && (
                  <p
                    role="alert"
                    className={`text-[12.5px] font-medium ${
                      couponFeedback.ok ? 'text-[#1F6E3D]' : 'text-[#B3263A]'
                    }`}
                  >
                    {couponFeedback.message}
                  </p>
                )}

                <div className="space-y-2.5">
                  <div className="text-[13px] font-semibold text-[#5B4048]">Available Offers</div>
                  {availableCoupons.length === 0 ? (
                    <p className="text-[12.5px] text-[#75645E] py-2">
                      No additional coupon offers are currently active.
                    </p>
                  ) : (
                    availableCoupons.map((c) => {
                      const applied = cart?.couponCode === c.code;
                      return (
                        <div
                          key={c.code}
                          className="rounded-[10px] border border-[#EAE0D8] bg-[#FCF7F2]/60 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded bg-white border border-[#DEC9C3] text-[#800E30] text-[12px] font-bold tracking-wide">
                              {c.code}
                            </span>
                            {applied ? (
                              <span className="text-[12px] font-semibold text-[#1F6E3D] inline-flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" /> Applied
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!c.isEligible || couponBusy}
                                onClick={() => void handleApplyCouponCode(c.code)}
                                className="text-[12.5px] font-semibold text-[#800E30] hover:underline disabled:opacity-45 cursor-pointer"
                              >
                                Apply
                              </button>
                            )}
                          </div>
                          <div className="text-[13px] font-medium text-[#292020]">{summarizeCoupon(c)}</div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-[#6B535A]">
                            {c.minOrderAmount > 0 && (
                              <span>Min order: {formatINR(c.minOrderAmount)}</span>
                            )}
                            {c.expiresAt && (
                              <span>
                                Expires:{' '}
                                {new Date(c.expiresAt).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            )}
                          </div>
                          {!c.isEligible && c.amountNeeded > 0 && (
                            <div className="text-[11.5px] font-medium text-[#B8561A]">
                              Add {formatINR(c.amountNeeded)} more to unlock this coupon
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Saree Finishing Option Bottom Sheet / Modal */}
      <AnimatePresence>
        {editingItem && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose Saree Finishing"
            data-cart-variant-sheet="true"
            className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          >
            <motion.button
              type="button"
              aria-label="Close variant selector"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingItem(null)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.2 }}
              className="relative w-full sm:max-w-md bg-white rounded-t-[20px] sm:rounded-[16px] border border-[#EAE0D8] p-4 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#EFE6DF]">
                <div>
                  <h3 className="font-sans text-[16px] font-semibold text-[#292020]">Choose Saree Finishing</h3>
                  <p className="text-[12px] text-[#75645E] truncate max-w-[260px]">{editingItem.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="p-1.5 rounded-full bg-[#FAEEE7] text-[#800E30]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div role="radiogroup" className="space-y-2">
                {(editingItem.availableVariants || []).map((v) => {
                  const backendLabel = `${v.sareeLength} • ${v.blouseOption}`;
                  const selected = selectedVariantChoice === backendLabel;
                  const meta = formatVariantOptionTitle(v);
                  const delta = Number(v.priceDelta || 0);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedVariantChoice(backendLabel)}
                      className={`w-full flex items-center justify-between gap-2.5 p-3 rounded-[10px] border text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#FAEEE7] border-[#800E30]' : 'bg-white border-[#DED2CA]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#800E30]' : 'border-[#B6A59E]'
                          }`}
                        >
                          {selected && <span className="w-2 h-2 rounded-full bg-[#800E30]" />}
                        </span>
                        <div>
                          <div className="text-[13.5px] font-semibold text-[#292020]">{meta.title}</div>
                          {meta.subtitle && <div className="text-[12px] text-[#6B535A]">{meta.subtitle}</div>}
                        </div>
                      </div>
                      <span className={`text-[12px] font-semibold tabular-nums ${delta > 0 ? 'text-[#800E30]' : 'text-[#1F6E3D]'}`}>
                        {delta > 0 ? `+${formatINR(delta)}` : 'No extra charge'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={updatingCartItemIds.includes(editingItem.id)}
                onClick={() => void handleSaveVariant()}
                className="w-full h-11 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {updatingCartItemIds.includes(editingItem.id) && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Update Option</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Clear All Confirmation Modal */}
      <AnimatePresence>
        {clearConfirmOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Remove all items confirmation"
            data-cart-clear-dialog="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.button
              type="button"
              aria-label="Cancel clear cart"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setClearConfirmOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm rounded-[14px] bg-white border border-[#EAE0D8] p-5 space-y-4 shadow-2xl"
            >
              <div className="space-y-1">
                <h3 className="font-sans text-[16px] font-semibold text-[#292020]">Remove all items?</h3>
                <p className="text-[13px] text-[#6B535A]">
                  Are you sure you want to remove all sarees from your cart? Items saved for later will stay safe.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setClearConfirmOpen(false)}
                  className="h-10 px-4 rounded-[8px] border border-[#DED2CA] text-[13px] font-semibold text-[#4B3138] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearingCart}
                  onClick={() => void handleConfirmClearAll()}
                  className="h-10 px-4 rounded-[8px] bg-[#B3263A] hover:bg-[#921D2E] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  {clearingCart ? 'Removing...' : 'Remove All'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </StoreLayout>
  );
};
