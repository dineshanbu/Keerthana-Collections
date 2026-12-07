import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Gift,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Tag,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, SAREE_ASSETS, SareeImage } from '../../components/common/BrandElements';
import { FreeShippingProgress } from '../../components/common/FreeShippingProgress';

export const CartPage: React.FC = () => {
  const {
    user,
    cart,
    updateCartItemQty,
    removeCartItem,
    toggleSaveForLater,
    toggleWishlist,
    wishlistIds,
    addToCart,
    clearCart,
    applyCoupon,
    saveGiftNote,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState(cart?.couponCode || '');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [giftNote, setGiftNote] = useState(cart?.giftNote || '');
  const [lastRemoved, setLastRemoved] = useState<{
    productId: number;
    name: string;
    quantity: number;
    variantLabel?: string | null;
  } | null>(null);

  const handleRemoveWithUndo = async (item: {
    id: number;
    productId: number;
    name: string;
    quantity: number;
    variantLabel?: string | null;
  }) => {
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

  const handleMoveToWishlist = async (item: { id: number; productId: number }) => {
    if (!wishlistIds.has(item.productId)) {
      await toggleWishlist(item.productId);
    }
    await removeCartItem(item.id);
    showToast('Moved to your Wishlist', 'success');
  };

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await applyCoupon(couponInput.trim());
    setCouponFeedback(res);
    showToast(res.message, res.ok ? 'success' : 'error');
  };

  const proceedToCheckout = () => {
    if (!cart || cart.items.length === 0) return;
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }
    navigate('/checkout');
  };

  const subtotal = cart?.subtotal || 0;
  const threshold = cart?.freeShippingThreshold || 2500;
  const remaining = Math.max(0, threshold - subtotal);
  const progress = Math.min(100, Math.round((subtotal / threshold) * 100));

  return (
    <StoreLayout fullFooter>
      <div className="hidden md:block">
        <PageBanner
          eyebrow="YOUR SAREE BAG"
          title="Shopping Cart"
          subtitle="Review your handwoven selections before insured checkout"
          imageUrl={SAREE_ASSETS.tussarGold}
        />
      </div>

      <div className="md:hidden px-3 pt-3 pb-2 bg-[#FCF7F2] border-b border-[#EFE3DB] flex items-center justify-between">
        <h1 className="text-[20px] font-semibold text-[#292020]">
          Shopping Cart {cart?.itemCount ? `(${cart.itemCount})` : ''}
        </h1>
        {cart && cart.items.length > 0 && (
          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-semibold text-[#B3263A]"
          >
            Clear Bag
          </button>
        )}
      </div>

      <div className="max-w-[1260px] mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-20 lg:pb-8">
        {!cart || (cart.items.length === 0 && cart.savedItems.length === 0) ? (
          <div className="rounded-xl bg-white border border-[#EAE0D8] p-10 text-center space-y-4 max-w-xl mx-auto">
            <LotusMark className="w-10 h-7 mx-auto" />
            <h2 className="text-[20px] font-semibold text-[#292020]">Your Shopping Cart is Empty</h2>
            <p className="text-[13px] text-[#6B535A]">
              Explore authentic Banarasi, Kanchipuram, Paithani, and Chanderi drapes handcrafted for your wardrobe.
            </p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
              Explore Sarees
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7">
            {/* Left: Cart Items */}
            <div className="lg:col-span-8 space-y-4">
              {lastRemoved && (
                <div className="rounded-[10px] bg-[#292020] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="truncate">Removed <strong>{lastRemoved.name}</strong></span>
                  <button
                    type="button"
                    onClick={() => void handleUndoRemove()}
                    className="inline-flex items-center gap-1 font-semibold text-[#F6E1B7] hover:underline shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Undo
                  </button>
                </div>
              )}

              {/* Dynamic Free shipping bar */}
              <FreeShippingProgress cart={cart} />

              {/* Active Items */}
              <div className="rounded-xl bg-white border border-[#EAE0D8] p-3.5 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE6DF]">
                  <h2 className="text-[16px] sm:text-[18px] font-semibold text-[#292020]">
                    Selected Sarees ({cart.itemCount})
                  </h2>
                  {cart.items.length > 0 && (
                    <button
                      type="button"
                      onClick={clearCart}
                      className="text-xs font-semibold text-[#B3263A] hover:underline"
                    >
                      Clear Bag
                    </button>
                  )}
                </div>

                {cart.items.length === 0 ? (
                  <p className="text-sm text-[#6B535A] py-4">No active items in bag. Move a saved saree below to checkout.</p>
                ) : (
                  <div className="divide-y divide-[#F2E9E3]">
                    {cart.items.map((item) => (
                      <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-row gap-3 sm:gap-4">
                        <Link
                          to={`/product/${item.slug}`}
                          className="w-20 h-25 sm:w-24 sm:h-30 rounded-[8px] overflow-hidden border border-[#EAE0D8] shrink-0 bg-[#F7F1EB]"
                        >
                          <img
                            src={item.primaryImage || ''}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                        </Link>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/product/${item.slug}`}
                                className="text-[13.5px] sm:text-[15px] font-medium text-[#292020] hover:text-[#800E30] line-clamp-2 leading-snug"
                              >
                                {item.name}
                              </Link>
                              <div className="text-[11.5px] text-[#6B535A] truncate mt-0.5">
                                {item.fabricType}{item.color ? ` • ${item.color}` : ''}
                              </div>
                              {item.variantLabel && (
                                <div className="text-[11.5px] text-[#800E30] font-medium truncate">
                                  {item.variantLabel}
                                </div>
                              )}
                              <div className={`text-[11px] font-medium mt-0.5 ${
                                item.stockQuantity <= 0
                                  ? 'text-[#B3263A]'
                                  : item.stockQuantity <= 3
                                  ? 'text-[#B8561A]'
                                  : 'text-[#1F6E3D]'
                              }`}>
                                {item.stockQuantity <= 0
                                  ? 'Out of stock'
                                  : item.stockQuantity <= 3
                                  ? `Only ${item.stockQuantity} left`
                                  : 'In Stock'}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-bold text-[15px] sm:text-[16px] text-[#800E30] tabular-nums">
                                {formatINR(item.lineTotal)}
                              </div>
                              {item.regularPrice > item.unitPrice && (
                                <div className="text-[11px] text-[#8C777C] line-through tabular-nums">
                                  {formatINR(item.regularPrice * item.quantity)}
                                </div>
                              )}
                              <div className="text-[11px] text-[#8C6D75] tabular-nums">
                                {formatINR(item.unitPrice)} each
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white h-9">
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(item.id, item.quantity - 1)}
                                className="w-9 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7]"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-2.5 text-xs font-semibold tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                disabled={item.quantity >= item.stockQuantity}
                                onClick={() => updateCartItemQty(item.id, item.quantity + 1)}
                                className="w-9 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
                              <button
                                type="button"
                                onClick={() => void handleMoveToWishlist(item)}
                                className="inline-flex items-center gap-1 text-[#5B4048] hover:text-[#800E30] font-medium"
                              >
                                <Heart className="w-3.5 h-3.5" /> Wishlist
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSaveForLater(item.id, true)}
                                className="inline-flex items-center gap-1 text-[#5B4048] hover:text-[#800E30] font-medium"
                              >
                                <Bookmark className="w-3.5 h-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveWithUndo(item)}
                                className="inline-flex items-center gap-1 text-[#B3263A] hover:underline font-medium"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Gift Note */}
              <div className="rounded-xl bg-white border border-[#EAE0D8] p-3.5 sm:p-5 space-y-2.5">
                <div className="text-[14px] font-semibold text-[#292020] inline-flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#800E30]" /> Complimentary Gift Note
                </div>
                <div className="flex gap-2">
                  <input
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value)}
                    placeholder="Add a personal greeting printed on Keerthana Collections stationery..."
                    className="flex-1 h-10 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await saveGiftNote(giftNote);
                      showToast('Gift note saved to your bag.', 'success');
                    }}
                    className="aarini-btn-outline h-10 px-4 text-xs font-semibold shrink-0"
                  >
                    Save
                  </button>
                </div>
              </div>

              {/* Saved For Later */}
              {cart.savedItems.length > 0 && (
                <div className="rounded-xl bg-white border border-[#EAE0D8] p-3.5 sm:p-5 space-y-3">
                  <h3 className="text-[15px] font-semibold text-[#292020]">
                    Saved for Later ({cart.savedItems.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cart.savedItems.map((item) => (
                      <div key={item.id} className="rounded-xl border border-[#EFE6DF] p-3 flex gap-3">
                        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0">
                          <SareeImage src={item.primaryImage} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13.5px] font-semibold text-[#292020] truncate">{item.name}</div>
                          <div className="text-xs font-bold text-[#800E30] tabular-nums">
                            {formatINR(item.unitPrice)}
                          </div>
                          <div className="flex gap-3 mt-1.5 text-[11.5px]">
                            <button
                              type="button"
                              onClick={() => toggleSaveForLater(item.id, false)}
                              className="text-[#800E30] font-semibold hover:underline"
                            >
                              Move to Bag
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCartItem(item.id)}
                              className="text-[#B3263A] hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Order Summary */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-xl bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-4 sticky top-24">
                <h2 className="text-[18px] font-semibold text-[#292020]">Order Summary</h2>

                {/* Coupon */}
                <form onSubmit={handleCoupon} className="space-y-2">
                  <label className="text-xs font-semibold text-[#5B4048] inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#D4A353]" /> Festive Coupon Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter promo code (e.g. WELCOME500)"
                      className="aarini-input py-2 text-xs uppercase"
                    />
                    <button type="submit" className="aarini-btn-soft px-4 py-2 text-xs font-semibold">
                      Apply
                    </button>
                  </div>
                  {couponFeedback && (
                    <p className={`text-xs font-medium ${couponFeedback.ok ? 'text-[#1F6E3D]' : 'text-[#B3263A]'}`}>
                      {couponFeedback.message}
                    </p>
                  )}
                </form>

                <div className="space-y-2.5 text-sm border-t border-[#EFE6DF] pt-4">
                  <div className="flex justify-between text-[#5B4048]">
                    <span>Subtotal</span>
                    <span className="font-semibold tabular-nums">{formatINR(cart.subtotal)}</span>
                  </div>
                  {cart.discountAmount > 0 && (
                    <div className="flex justify-between text-[#1F6E3D]">
                      <span>Coupon Discount ({cart.couponCode})</span>
                      <span className="font-semibold tabular-nums">– {formatINR(cart.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5B4048]">
                    <span>Standard Shipping</span>
                    <span className="font-semibold tabular-nums">
                      {cart.shippingFee === 0 ? 'FREE' : formatINR(cart.shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-[#8C6D75]">
                    <span>Included GST (5%)</span>
                    <span className="tabular-nums">{formatINR(cart.taxAmount)}</span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-[#EFE6DF] text-base font-bold text-[#7A0E2E]">
                    <span>Total Payable</span>
                    <span className="tabular-nums">{formatINR(cart.totalAmount)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cart.items.length === 0}
                  onClick={proceedToCheckout}
                  className="w-full aarini-btn-primary py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {user ? 'Proceed to Checkout' : 'Sign In to Checkout'} <ArrowRight className="w-4 h-4" />
                </button>
                <Link
                  to="/sarees"
                  className="w-full aarini-btn-outline py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-3.5 h-3.5" /> Continue Shopping
                </Link>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Sticky Mobile Proceed to Checkout Bar above bottom nav */}
      {cart && cart.items.length > 0 && (
        <div
          className="lg:hidden fixed inset-x-0 z-35 bg-white/98 backdrop-blur-md border-t border-[#EBD9CF] px-3 py-2 flex items-center justify-between gap-3 shadow-[0_-4px_14px_rgba(85,35,25,0.08)] no-print"
          style={{ bottom: 'calc(58px + env(safe-area-inset-bottom))' }}
        >
          <div>
            <div className="text-[11px] text-[#75645E]">Total Payable</div>
            <div className="text-[16px] font-bold text-[#800E30] tabular-nums">
              {formatINR(cart.totalAmount)}
            </div>
          </div>
          <button
            type="button"
            onClick={proceedToCheckout}
            className="aarini-btn-primary h-10 px-5 text-[14px] font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>{user ? 'Proceed to Checkout' : 'Sign In to Buy'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </StoreLayout>
  );
};
