import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Gift,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, SAREE_ASSETS, SareeImage } from '../../components/common/BrandElements';
import { FreeShippingProgress } from '../../components/common/FreeShippingProgress';

export const CartPage: React.FC = () => {
  const {
    cart,
    updateCartItemQty,
    removeCartItem,
    toggleSaveForLater,
    clearCart,
    applyCoupon,
    saveGiftNote,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState(cart?.couponCode || '');
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [giftNote, setGiftNote] = useState(cart?.giftNote || '');

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await applyCoupon(couponInput.trim());
    setCouponFeedback(res);
    showToast(res.message, res.ok ? 'success' : 'error');
  };

  const subtotal = cart?.subtotal || 0;
  const threshold = cart?.freeShippingThreshold || 2500;
  const remaining = Math.max(0, threshold - subtotal);
  const progress = Math.min(100, Math.round((subtotal / threshold) * 100));

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow="YOUR SAREE BAG"
        title="Shopping Cart"
        subtitle="Review your handwoven selections before insured checkout"
        imageUrl={SAREE_ASSETS.tussarGold}
      />

      <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-8">
        {!cart || (cart.items.length === 0 && cart.savedItems.length === 0) ? (
          <div className="aarini-card p-12 text-center space-y-4 max-w-xl mx-auto">
            <LotusMark className="w-10 h-7 mx-auto" />
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Your Saree Bag is Empty</h2>
            <p className="text-sm text-[#6B535A]">
              Explore authentic Banarasi, Kanchipuram, Paithani, and Chanderi drapes handcrafted for your wardrobe.
            </p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
              Explore Sarees
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
            {/* Left: Cart Items */}
            <div className="lg:col-span-8 space-y-5">
              {/* Dynamic Free shipping bar */}
              <FreeShippingProgress cart={cart} />

              {/* Active Items */}
              <div className="aarini-card p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#EFE6DF]">
                  <h2 className="font-serif text-xl font-semibold text-[#7A0E2E]">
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
                      <div key={item.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row gap-4">
                        <Link
                          to={`/product/${item.slug}`}
                          className="w-full sm:w-28 aspect-[4/3] rounded-xl overflow-hidden border border-[#E9E1DB] shrink-0"
                        >
                          <SareeImage src={item.primaryImage} alt={item.name} />
                        </Link>
                        <div className="flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                to={`/product/${item.slug}`}
                                className="font-serif text-lg font-semibold text-[#2D181E] hover:text-[#7A0E2E]"
                              >
                                {item.name}
                              </Link>
                              <div className="text-xs text-[#6B535A]">
                                {item.fabricType} • {item.color} • SKU {item.sku}
                              </div>
                              {item.variantLabel && (
                                <div className="text-[11px] text-[#8C6D75] mt-0.5">{item.variantLabel}</div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-base text-[#7A0E2E] tabular-nums">
                                {formatINR(item.lineTotal)}
                              </div>
                              <div className="text-[11px] text-[#8C6D75] tabular-nums">
                                {formatINR(item.unitPrice)} each
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                            <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white">
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(item.id, item.quantity - 1)}
                                className="px-2.5 py-1.5 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 text-xs font-semibold tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(item.id, item.quantity + 1)}
                                className="px-2.5 py-1.5 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-4 text-xs">
                              <button
                                type="button"
                                onClick={() => toggleSaveForLater(item.id, true)}
                                className="inline-flex items-center gap-1 text-[#5B4048] hover:text-[#7A0E2E] font-medium"
                              >
                                <Bookmark className="w-3.5 h-3.5" /> Save for Later
                              </button>
                              <button
                                type="button"
                                onClick={() => removeCartItem(item.id)}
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
              <div className="aarini-card p-5 space-y-2.5">
                <div className="font-serif text-base font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#D4A353]" /> Complimentary Keepsake Gift Note
                </div>
                <div className="flex gap-2">
                  <input
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value)}
                    placeholder="Add a personal greeting printed on gold-foiled Keerthana Collections stationery..."
                    className="aarini-input text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await saveGiftNote(giftNote);
                      showToast('Gift note saved to your bag.', 'success');
                    }}
                    className="aarini-btn-outline px-4 py-2 text-xs font-semibold shrink-0"
                  >
                    Save Note
                  </button>
                </div>
              </div>

              {/* Saved For Later */}
              {cart.savedItems.length > 0 && (
                <div className="aarini-card p-5 space-y-3">
                  <h3 className="font-serif text-lg font-semibold text-[#7A0E2E]">
                    Saved for Later ({cart.savedItems.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cart.savedItems.map((item) => (
                      <div key={item.id} className="rounded-xl border border-[#EFE6DF] p-3 flex gap-3">
                        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0">
                          <SareeImage src={item.primaryImage} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-serif text-sm font-semibold truncate">{item.name}</div>
                          <div className="text-xs font-bold text-[#7A0E2E] tabular-nums">
                            {formatINR(item.unitPrice)}
                          </div>
                          <div className="flex gap-3 mt-1.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => toggleSaveForLater(item.id, false)}
                              className="text-[#7A0E2E] font-semibold hover:underline"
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
              <div className="aarini-card p-6 space-y-4 sticky top-24">
                <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Order Summary</h2>

                {/* Coupon */}
                <form onSubmit={handleCoupon} className="space-y-2">
                  <label className="text-xs font-semibold text-[#5B4048] inline-flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-[#D4A353]" /> Festive Coupon Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Try AARINI10 or WELCOME500"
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
                  onClick={() => navigate('/checkout')}
                  className="w-full aarini-btn-primary py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  Proceed to Checkout <ArrowRight className="w-4 h-4" />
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
    </StoreLayout>
  );
};
