import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Banknote,
  Briefcase,
  Check,
  ChevronDown,
  CreditCard,
  Edit2,
  Home,
  Loader2,
  Lock,
  MapPin,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, SAREE_ASSETS, SareeImage } from '../../components/common/BrandElements';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Address, CartSummary } from '../../types';
import {
  INDIAN_STATES_AND_UTS,
  getIndianStateFromPincode,
  normalizeIndianState,
} from '../../utils/address';

interface AddressFields {
  label: 'Home' | 'Work' | 'Other';
  fullName: string;
  phone: string;
  email: string;
  pincode: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
}

type FieldErrors = Partial<Record<keyof AddressFields, string>>;

type RazorpayCheckoutResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color: string };
  config?: { display?: { preferences?: { show_default_blocks?: boolean } } };
  handler: (response: RazorpayCheckoutResponse) => void;
  modal?: { ondismiss?: () => void };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
      on: (event: string, callback: (response: any) => void) => void;
    };
  }
}

async function loadRazorpayCheckout() {
  if (window.Razorpay) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load the Razorpay checkout window.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the Razorpay checkout window.'));
    document.body.appendChild(script);
  });
  if (!window.Razorpay) throw new Error('Razorpay checkout did not initialize.');
}

function getAddressIcon(label?: string | null) {
  const lower = String(label || 'Home').toLowerCase();
  if (lower === 'home') return <Home className="w-3.5 h-3.5" />;
  if (lower === 'work' || lower === 'office') return <Briefcase className="w-3.5 h-3.5" />;
  return <MapPin className="w-3.5 h-3.5" />;
}

export function CheckoutPage() {
  const {
    cart,
    user,
    authReady,
    settings,
    paymentConfig,
    refreshCart,
    applyCoupon,
    showToast,
    setMobileSheetOpen,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const buyNowFlag = searchParams.get('buyNow') === '1';
  const buyNowProductId = Number(searchParams.get('productId') || 0);
  const buyNowQty = Math.max(1, Math.min(10, Number(searchParams.get('qty') || 1)));
  const buyNowVariant = searchParams.get('variant') || null;
  const isBuyNowMode = Boolean(buyNowFlag && buyNowProductId > 0);
  const [buyNowCart, setBuyNowCart] = useState<CartSummary | null>(null);
  const [buyNowCoupon, setBuyNowCoupon] = useState<string | null>(null);
  const [buyNowLoading, setBuyNowLoading] = useState(isBuyNowMode);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showInlineForm, setShowInlineForm] = useState<boolean>(true);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [editingModalId, setEditingModalId] = useState<number | null>(null);

  const [fields, setFields] = useState<AddressFields>({
    label: 'Home',
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    email: user?.email || '',
    pincode: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    state: '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saveAddress, setSaveAddress] = useState(true);
  const [savingAddrModal, setSavingAddrModal] = useState(false);

  const [pincodeInfo, setPincodeInfo] = useState<{
    checkedPin: string;
    standardDays?: string;
    expressDays?: string;
    error?: string;
  } | null>(null);

  const [deliveryMethod, setDeliveryMethod] = useState<'Standard Delivery' | 'Express Delivery'>('Standard Delivery');
  const [paymentMethod, setPaymentMethod] = useState<'Razorpay (UPI / Card / Netbanking)'>('Razorpay (UPI / Card / Netbanking)');
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAddresses = useCallback(
    async (selectId?: number) => {
      if (!user) {
        setAddresses([]);
        setSelectedAddressId('');
        setShowInlineForm(true);
        return;
      }
      setLoadingAddresses(true);
      try {
        const { data } = await api.get('/auth/addresses');
        const list = (data?.addresses || []) as Address[];
        setAddresses(list);
        if (list.length > 0) {
          const target =
            (selectId ? list.find((a) => a.id === selectId) : null) ||
            list.find((a) => a.isDefault) ||
            list[0];
          if (target) {
            setSelectedAddressId(String(target.id));
            setShowInlineForm(false);
          }
        } else {
          setSelectedAddressId('');
          setShowInlineForm(true);
        }
      } catch {
        setShowInlineForm(true);
      } finally {
        setLoadingAddresses(false);
      }
    },
    [user]
  );

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    if (user) {
      setFields((prev) => ({
        ...prev,
        fullName: prev.fullName || user.fullName || '',
        phone: prev.phone || user.phone || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  useEffect(() => {
    setMobileSheetOpen(addressModalOpen);
    document.body.style.overflow = addressModalOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [addressModalOpen, setMobileSheetOpen]);

  const loadBuyNowSummary = useCallback(
    async (method: string, couponOverride?: string | null) => {
      if (!isBuyNowMode) return;
      setBuyNowLoading(true);
      try {
        const { data } = await api.post('/checkout/calculate', {
          deliveryMethod: method,
          buyNowItem: {
            productId: buyNowProductId,
            quantity: buyNowQty,
            variantLabel: buyNowVariant,
          },
          ...(couponOverride !== undefined ? { couponCode: couponOverride } : {}),
        });
        if (data?.success && data.cart) {
          setBuyNowCart(data.cart);
          setBuyNowCoupon(data.cart.couponCode || null);
        }
      } catch {
        setBuyNowCart(null);
      } finally {
        setBuyNowLoading(false);
      }
    },
    [isBuyNowMode, buyNowProductId, buyNowQty, buyNowVariant]
  );

  useEffect(() => {
    if (authReady && !user) {
      const target = `${location.pathname}${location.search}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`, { replace: true });
    }
  }, [authReady, user, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (authReady && !user) return;
    if (isBuyNowMode) {
      void loadBuyNowSummary(deliveryMethod, buyNowCoupon ?? undefined);
    } else {
      void refreshCart(deliveryMethod);
    }
  }, [authReady, user, deliveryMethod, isBuyNowMode, loadBuyNowSummary, refreshCart]);

  const activeCart = isBuyNowMode ? buyNowCart : cart;

  // Autofill City & State + lookup delivery serviceability when 6-digit PIN entered
  const lookupPincode = useCallback(async (pin: string) => {
    const clean = pin.trim();
    if (!/^\d{6}$/.test(clean)) {
      setPincodeInfo(null);
      return;
    }
    try {
      const { data } = await api.get(`/shipping/pincode/${clean}`);
      if (data?.success) {
        setPincodeInfo({
          checkedPin: clean,
          standardDays: data.standardDays,
          expressDays: data.expressDays,
        });
        const pinState = data.suggestedState || getIndianStateFromPincode(clean);
        setFields((prev) => ({
          ...prev,
          city: prev.city.trim() ? prev.city : data.suggestedCity || prev.city,
          state:
            !prev.state.trim() || normalizeIndianState(prev.state, clean) !== prev.state.trim()
              ? pinState || prev.state
              : prev.state,
        }));
      }
    } catch (err: any) {
      setPincodeInfo({
        checkedPin: clean,
        error: err?.response?.data?.error || 'Could not verify PIN code serviceability.',
      });
    }
  }, []);

  const selectedAddress = addresses.find((a) => String(a.id) === selectedAddressId) || null;
  const usingSavedCard = Boolean(user && !showInlineForm && selectedAddress);

  const deliveryReady = Boolean(
    usingSavedCard ||
      (fields.fullName.trim().length >= 2 &&
        fields.phone.replace(/\D/g, '').length >= 10 &&
        /^\d{6}$/.test(fields.pincode.trim()) &&
        fields.addressLine1.trim() &&
        fields.city.trim() &&
        fields.state.trim())
  );

  const activeStep: 'delivery' | 'payment' = deliveryReady ? 'payment' : 'delivery';

  const updateField = <K extends keyof AddressFields>(key: K, val: AddressFields[K]) => {
    setFields((prev) => ({ ...prev, [key]: val }));
    if (fieldErrors[key]) setFieldErrors((e) => ({ ...e, [key]: undefined }));
    if (error) setError('');
  };

  const validateAddressFields = (target: AddressFields, requireEmail: boolean): boolean => {
    const next: FieldErrors = {};
    if (target.fullName.trim().length < 2) next.fullName = 'Please enter recipient full name.';
    const digits = target.phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 13) next.phone = 'Enter a valid 10-digit mobile number.';
    if (requireEmail && (!target.email.trim() || !target.email.includes('@'))) {
      next.email = 'Enter a valid email address for order updates.';
    }
    if (!/^\d{6}$/.test(target.pincode.trim())) next.pincode = 'Enter a valid 6-digit PIN code.';
    if (!target.addressLine1.trim()) next.addressLine1 = 'Enter house, flat, or building details.';
    if (!target.city.trim()) next.city = 'Enter city.';
    if (!target.state.trim()) next.state = 'Enter state.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const openModalForAddress = (addr?: Address) => {
    if (addr) {
      const lower = String(addr.label || 'Home').toLowerCase();
      setEditingModalId(addr.id);
      setFields({
        label: lower === 'work' ? 'Work' : lower === 'home' ? 'Home' : 'Other',
        fullName: addr.fullName || '',
        phone: addr.phone || '',
        email: user?.email || fields.email || '',
        pincode: addr.pincode || '',
        addressLine1: addr.addressLine1 || '',
        addressLine2: addr.addressLine2 || '',
        landmark: addr.landmark || '',
        city: addr.city || '',
        state: addr.state || '',
      });
    } else {
      setEditingModalId(null);
      setFields({
        label: 'Home',
        fullName: user?.fullName || '',
        phone: user?.phone || '',
        email: user?.email || '',
        pincode: '',
        addressLine1: '',
        addressLine2: '',
        landmark: '',
        city: '',
        state: '',
      });
    }
    setFieldErrors({});
    setAddressModalOpen(true);
  };

  const handleSaveAddressModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAddrModal) return;
    if (!validateAddressFields(fields, false)) return;
    setSavingAddrModal(true);
    try {
      const payload = {
        label: fields.label,
        fullName: fields.fullName.trim(),
        phone: fields.phone.trim(),
        pincode: fields.pincode.trim(),
        addressLine1: fields.addressLine1.trim(),
        addressLine2: fields.addressLine2.trim() || undefined,
        landmark: fields.landmark.trim() || undefined,
        city: fields.city.trim(),
        state: normalizeIndianState(fields.state, fields.pincode),
        isDefault: addresses.length === 0,
      };
      let savedId: number | undefined;
      if (editingModalId) {
        const res = await api.put(`/auth/addresses/${editingModalId}`, payload);
        savedId = res.data?.address?.id || editingModalId;
        showToast('Delivery address updated.', 'success');
      } else {
        const res = await api.post('/auth/addresses', payload);
        savedId = res.data?.address?.id;
        showToast('New delivery address added.', 'success');
      }
      setAddressModalOpen(false);
      await loadAddresses(savedId);
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save address.', 'error');
    } finally {
      setSavingAddrModal(false);
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (isBuyNowMode) {
      setCouponBusy(true);
      await loadBuyNowSummary(deliveryMethod, code || null);
      setCouponBusy(false);
      setCouponInput('');
      return;
    }
    if (!code) return;
    setCouponBusy(true);
    const result = await applyCoupon(code);
    setCouponBusy(false);
    if (result.ok) {
      setCouponInput('');
      showToast(result.message, 'success', 'Coupon Applied');
    } else {
      showToast(result.message, 'error', 'Coupon Issue');
    }
  };

  const handlePlaceOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (busy || !activeCart?.items.length) return;

    let shippingPayload: Record<string, string>;
    let customerEmail = user?.email || fields.email.trim();

    if (usingSavedCard && selectedAddress) {
      shippingPayload = {
        label: selectedAddress.label || 'Home',
        fullName: selectedAddress.fullName,
        phone: selectedAddress.phone,
        addressLine1: selectedAddress.addressLine1,
        addressLine2: selectedAddress.addressLine2 || '',
        landmark: selectedAddress.landmark || '',
        city: selectedAddress.city,
        state: normalizeIndianState(selectedAddress.state, selectedAddress.pincode),
        pincode: selectedAddress.pincode,
        country: 'India',
      };
    } else {
      if (!validateAddressFields(fields, true)) {
        setError('Please review the highlighted delivery fields above.');
        return;
      }
      customerEmail = fields.email.trim();
      shippingPayload = {
        label: fields.label,
        fullName: fields.fullName.trim(),
        phone: fields.phone.trim(),
        addressLine1: fields.addressLine1.trim(),
        addressLine2: fields.addressLine2.trim(),
        landmark: fields.landmark.trim(),
        city: fields.city.trim(),
        state: normalizeIndianState(fields.state, fields.pincode),
        pincode: fields.pincode.trim(),
        country: 'India',
      };
    }

    if (!paymentConfig.onlinePaymentEnabled) {
      setError('Online payment is not enabled yet. Please contact the store administrator.');
      return;
    }
    const effectivePaymentMethod = paymentMethod;

    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/checkout/place-order', {
        shippingAddress: shippingPayload,
        email: customerEmail,
        sameBillingAsShipping: true,
        deliveryMethod,
        paymentMethod: effectivePaymentMethod,
        expectedTotal: activeCart.totalAmount,
        saveAddress: Boolean(user && !usingSavedCard && saveAddress),
        ...(isBuyNowMode
          ? {
              buyNowItem: {
                productId: buyNowProductId,
                quantity: buyNowQty,
                variantLabel: buyNowVariant,
              },
              couponCode: activeCart.couponCode,
            }
          : {}),
      });

      const orderNumber = data?.order?.orderNumber;
      if (data?.orderAccessToken && orderNumber) {
        try {
          window.sessionStorage.setItem(`keerthana_order_access_${orderNumber}`, data.orderAccessToken);
        } catch {}
      }
      const payment = data?.payment;
      if (!payment?.gatewayOrderId || !payment?.keyId) {
        throw new Error('Razorpay did not return a valid checkout order.');
      }
      await loadRazorpayCheckout();
      const checkoutResponse = await new Promise<RazorpayCheckoutResponse>((resolve, reject) => {
        const cancelOrder = (message: string) => {
          void api.post('/payments/cancel', { orderNumber, gatewayOrderId: payment.gatewayOrderId }).catch(() => undefined);
          reject(new Error(message));
        };
        const checkout = new window.Razorpay!({
            key: payment.keyId,
            amount: payment.amountPaise,
            currency: payment.currency,
            name: 'Keerthana Collections',
            description: `Order ${orderNumber}`,
            order_id: payment.gatewayOrderId,
            prefill: {
              name: shippingPayload.fullName,
              email: customerEmail,
              contact: shippingPayload.phone,
            },
            theme: { color: '#800E30' },
            config: { display: { preferences: { show_default_blocks: true } } },
            handler: resolve,
            modal: { ondismiss: () => cancelOrder('Payment window closed. Your order was cancelled and stock released.') },
        });
        checkout.on('payment.failed', (event) => {
          cancelOrder(event?.error?.description || 'Razorpay payment failed. Your order was cancelled and stock released.');
        });
        checkout.open();
      });
      const verifyRes = await api.post('/payments/verify', {
        orderNumber,
        gatewayOrderId: checkoutResponse.razorpay_order_id,
        gatewayPaymentId: checkoutResponse.razorpay_payment_id,
        gatewaySignature: checkoutResponse.razorpay_signature,
      });
      if (verifyRes.data?.orderAccessToken && orderNumber) {
        try {
          window.sessionStorage.setItem(`keerthana_order_access_${orderNumber}`, verifyRes.data.orderAccessToken);
        } catch {}
      }

      if (!isBuyNowMode) {
        await refreshCart();
      }
      showToast(`Order #${orderNumber} confirmed!`, 'success', 'Order Placed');
      navigate(`/order-confirmed/${orderNumber}`);
    } catch (err: any) {
      if (err?.response?.status === 409) {
        if (isBuyNowMode) await loadBuyNowSummary(deliveryMethod, buyNowCoupon ?? undefined);
        else await refreshCart(deliveryMethod);
      }
      const msg = err?.response?.data?.error || err?.message || 'Unable to place your order. Please verify stock and try again.';
      setError(msg);
      showToast(msg, 'error', 'Checkout Error');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'mt-1.5 w-full h-12 sm:h-11 px-3.5 rounded-[11px] bg-white border border-[#DEC9C3] text-[16px] sm:text-sm text-[#2D181E] placeholder:text-[#9A858B] focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/15 transition-colors';

  const summaryBreakdown = activeCart ? (
    <div className="space-y-4">
      <div className="max-h-60 overflow-y-auto pr-1 space-y-3">
        {activeCart.items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 text-xs">
            <div className="w-14 h-16 rounded-xl overflow-hidden border border-[#E5D1BA] bg-[#FAF3EE] shrink-0 relative">
              <SareeImage src={item.primaryImage} alt={item.name} />
              <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#800E30] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {item.quantity}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-serif font-semibold text-sm text-[#2D181E] line-clamp-1">{item.name}</div>
              <div className="text-[11px] text-[#75645E] truncate">{item.variantLabel || item.fabricType} • Qty {item.quantity}</div>
            </div>
            <div className="font-semibold text-[#800E30] tabular-nums shrink-0">{formatINR(item.lineTotal)}</div>
          </div>
        ))}
      </div>

      {/* Coupon Bar */}
      <div className="pt-3 border-t border-[#EFE3DB] space-y-2">
        {activeCart.couponCode ? (
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#DDF1E2]/70 border border-[#BEE3C8] text-xs text-[#1F6E3D]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Tag className="w-3.5 h-3.5" /> Coupon {activeCart.couponCode} applied (-{formatINR(activeCart.discountAmount)})
            </span>
            <button
              type="button"
              onClick={() => (isBuyNowMode ? void loadBuyNowSummary(deliveryMethod, null) : void applyCoupon(''))}
              className="font-semibold underline text-[#1F6E3D] hover:opacity-80"
            >
              Remove
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Have a promo code? (e.g. WELCOME500)"
              className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#DEC9C3] text-[16px] sm:text-xs text-[#2D181E] uppercase focus:outline-none focus:border-[#800E30]"
            />
            <button
              type="button"
              disabled={couponBusy || !couponInput.trim()}
              onClick={handleApplyCoupon}
              className="h-10 px-4 rounded-xl border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              {couponBusy ? 'Applying…' : 'Apply'}
            </button>
          </div>
        )}
      </div>

      {/* Totals */}
      <div className="pt-3 border-t border-[#EFE3DB] space-y-2 text-xs sm:text-sm text-[#4B3138]">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="font-medium tabular-nums">{formatINR(activeCart.subtotal)}</span>
        </div>
        {activeCart.discountAmount > 0 && (
          <div className="flex justify-between text-[#1F6E3D]">
            <span>Discount ({activeCart.couponCode})</span>
            <span className="font-semibold tabular-nums">-{formatINR(activeCart.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Delivery ({deliveryMethod})</span>
          <span className="font-medium tabular-nums">
            {activeCart.shippingFee === 0 ? (
              <span className="text-[#1F6E3D] font-semibold">FREE</span>
            ) : (
              formatINR(activeCart.shippingFee)
            )}
          </span>
        </div>
        <div className="flex justify-between text-xs text-[#75645E]">
          <span>Estimated GST (included)</span>
          <span className="tabular-nums">{formatINR(activeCart.taxAmount)}</span>
        </div>
        <div className="flex justify-between items-baseline pt-3 border-t border-[#EFE3DB] text-base sm:text-lg font-bold text-[#800E30]">
          <span>Total Payable</span>
          <span className="tabular-nums">{formatINR(activeCart.totalAmount)}</span>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <StoreLayout fullFooter hideMobileBottomNav hideMobileSearch>
      <div className="hidden md:block">
        <PageBanner
          eyebrow={isBuyNowMode ? 'EXPRESS BUY NOW CHECKOUT' : 'SECURE BOUTIQUE CHECKOUT'}
          title="Checkout"
          subtitle="Complete your saree delivery details and payment method"
          imageUrl={SAREE_ASSETS.banarasiMaroon}
          align="left"
          compactMobile
          breadcrumb={[
            { label: 'Home', to: '/' },
            ...(isBuyNowMode ? [] : [{ label: 'Bag', to: '/cart' }]),
            { label: 'Checkout' },
          ]}
        />
      </div>

      <div className="md:hidden px-3 pt-2.5 pb-2.5 bg-white border-b border-[#EFE3DB] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/cart'))}
            aria-label="Go back"
            className="w-9 h-9 -ml-1 rounded-lg text-[#292020] hover:bg-[#FAEEE7] inline-flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[19px] font-semibold text-[#292020] truncate">
            {isBuyNowMode ? 'Express Checkout' : 'Secure Checkout'}
          </h1>
        </div>
        <span className="text-[12px] font-medium text-[#75645E] shrink-0">
          {activeCart?.itemCount || 0} item{activeCart?.itemCount === 1 ? '' : 's'}
        </span>
      </div>

      <main className="max-w-[1320px] mx-auto px-3 sm:px-6 pt-3 pb-28 lg:py-8">
        {!authReady || !user ? (
          <div className="aarini-card p-10 text-center space-y-3 max-w-lg mx-auto bg-[#FFFBF6]">
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#800E30]" />
            <p className="text-sm text-[#6B535A]">Redirecting to sign in to complete your purchase...</p>
          </div>
        ) : isBuyNowMode && buyNowLoading ? (
          <div className="aarini-card p-10 text-center space-y-3 max-w-lg mx-auto bg-[#FFFBF6]">
            <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#800E30]" />
            <p className="text-sm text-[#6B535A]">Preparing your express checkout...</p>
          </div>
        ) : !activeCart?.items.length ? (
          <div className="aarini-card p-10 text-center space-y-4 max-w-lg mx-auto bg-[#FFFBF6]">
            <LotusMark className="w-10 h-6 mx-auto" />
            <h2 className="font-serif text-2xl font-bold text-[#800E30]">Your Saree Bag is Empty</h2>
            <p className="text-sm text-[#6B535A]">Explore our handwoven collections to begin your order.</p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-3 text-sm font-semibold">
              Explore Collections
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Compact Checkout Progress Stepper */}
            <nav
              aria-label="Checkout progress"
              data-checkout-progress="true"
              className="rounded-xl bg-white border border-[#EAE0D8] px-3.5 py-2.5 flex items-center justify-center sm:justify-start gap-2 sm:gap-5 text-xs font-semibold overflow-x-auto"
            >
              {!isBuyNowMode && (
                <>
                  <Link to="/cart" className="inline-flex items-center gap-1.5 text-[#1F6E3D] shrink-0">
                    <span className="w-5 h-5 rounded-full bg-[#DDF1E2] text-[#1F6E3D] flex items-center justify-center">
                      <Check className="w-3 h-3" strokeWidth={2.6} />
                    </span>
                    <span>Cart</span>
                  </Link>
                  <span className="h-px w-6 sm:w-10 bg-[#D4A15A]/60 shrink-0" />
                </>
              )}
              <span
                className={`inline-flex items-center gap-1.5 shrink-0 ${
                  activeStep === 'delivery' ? 'text-[#800E30]' : 'text-[#1F6E3D]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    activeStep === 'delivery'
                      ? 'bg-[#800E30] text-white'
                      : 'bg-[#DDF1E2] text-[#1F6E3D]'
                  }`}
                >
                  {activeStep === 'payment' ? <Check className="w-3 h-3" strokeWidth={2.6} /> : isBuyNowMode ? '1' : '2'}
                </span>
                <span>Delivery</span>
              </span>
              <span className="h-px w-6 sm:w-10 bg-[#D4A15A]/60 shrink-0" />
              <span
                className={`inline-flex items-center gap-1.5 shrink-0 ${
                  activeStep === 'payment' ? 'text-[#800E30]' : 'text-[#8C6D75]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
                    activeStep === 'payment'
                      ? 'bg-[#800E30] text-white ring-2 ring-[#D4A15A]/45'
                      : 'bg-[#F3EAE4] text-[#75645E]'
                  }`}
                >
                  {isBuyNowMode ? '2' : '3'}
                </span>
                <span>Payment</span>
              </span>
            </nav>

            {/* Mobile Collapsible Order Summary */}
            <div className="lg:hidden rounded-xl bg-white border border-[#EAE0D8] overflow-hidden">
              <button
                type="button"
                aria-expanded={mobileSummaryOpen}
                onClick={() => setMobileSummaryOpen((o) => !o)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-[#292020]">
                  <ShoppingBag className="w-4 h-4 text-[#800E30]" />
                  <span>{mobileSummaryOpen ? 'Hide' : 'Show'} Order Summary ({activeCart.itemCount} item{activeCart.itemCount === 1 ? '' : 's'})</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${mobileSummaryOpen ? 'rotate-180' : ''}`} />
                </div>
                <span className="text-[15px] font-bold text-[#800E30] tabular-nums">
                  {formatINR(activeCart.totalAmount)}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {mobileSummaryOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden px-4 pb-4 pt-1 border-t border-[#EFE3DB]"
                  >
                    {summaryBreakdown}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              {/* LEFT COLUMN (~60%): Address, Delivery & Payment */}
              <form id="checkout-main-form" onSubmit={handlePlaceOrder} noValidate className="lg:col-span-7 space-y-5">
                {/* 1. Saved Delivery Addresses Cards OR Address Form */}
                <section className="rounded-xl bg-white border border-[#EAE0D8] p-3.5 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EFE3DB]">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4.5 h-4.5 text-[#800E30]" />
                      <h2 className="text-[16px] sm:text-[18px] font-semibold text-[#292020]">Delivery Address</h2>
                    </div>
                    {user && (
                      <button
                        type="button"
                        data-checkout-add-addr="true"
                        onClick={() => openModalForAddress()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DEC9C3] bg-white hover:bg-[#FAEEE7] text-xs font-semibold text-[#800E30] transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add New Address</span>
                      </button>
                    )}
                  </div>

                  {user && loadingAddresses ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="h-32 rounded-xl aarini-skeleton" />
                      <div className="h-32 rounded-xl aarini-skeleton" />
                    </div>
                  ) : user && addresses.length > 0 ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {addresses.map((addr) => {
                          const selected = !showInlineForm && String(addr.id) === selectedAddressId;
                          return (
                            <div
                              key={addr.id}
                              data-checkout-address-card={addr.id}
                              onClick={() => {
                                setSelectedAddressId(String(addr.id));
                                setShowInlineForm(false);
                                setError('');
                              }}
                              className={`rounded-xl border p-3.5 cursor-pointer transition-all flex flex-col justify-between gap-2.5 ${
                                selected
                                  ? 'bg-[#FAEEE7]/80 border-[#800E30] ring-1 ring-[#800E30]/30 shadow-xs'
                                  : 'bg-white border-[#E5D1BA] hover:border-[#C9A8AE]'
                              }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#800E30]">
                                    <input
                                      type="radio"
                                      name="savedAddressSelection"
                                      checked={selected}
                                      onChange={() => {
                                        setSelectedAddressId(String(addr.id));
                                        setShowInlineForm(false);
                                      }}
                                      className="accent-[#800E30]"
                                    />
                                    {getAddressIcon(addr.label)}
                                    <span>{addr.label || 'Home'}</span>
                                  </span>
                                  {addr.isDefault && (
                                    <span className="px-2 py-0.5 rounded-full bg-[#800E30] text-white text-[10px] font-semibold">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <div className="font-semibold text-sm text-[#2D181E]">{addr.fullName}</div>
                                <p className="text-xs text-[#5B4048] leading-relaxed">
                                  {addr.addressLine1}
                                  {addr.addressLine2 ? `, ${addr.addressLine2}` : ''}
                                  <br />
                                  {addr.city}, {addr.state} – {addr.pincode}
                                </p>
                                <div className="inline-flex items-center gap-1 text-[11px] text-[#4B3138] tabular-nums">
                                  <Phone className="w-3 h-3 text-[#800E30]" />
                                  <span>{addr.phone}</span>
                                </div>
                              </div>
                              <div className="pt-2 border-t border-[#EFE3DB] flex justify-end">
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    openModalForAddress(addr);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#800E30] hover:underline"
                                >
                                  <Edit2 className="w-3 h-3" /> Edit
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowInlineForm((v) => !v)}
                        className="text-xs font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1"
                      >
                        {showInlineForm ? '← Use a saved address above' : '+ Or enter a different delivery address below'}
                      </button>
                    </div>
                  ) : null}

                  {/* Structured Address Form (guests OR new address mode) */}
                  {(!user || addresses.length === 0 || showInlineForm) && (
                    <div className="space-y-3.5 pt-2">
                      <div>
                        <span className="block text-xs font-semibold text-[#5B4048] mb-2">Address Type</span>
                        <div className="grid grid-cols-3 gap-2.5 max-w-md">
                          {(['Home', 'Work', 'Other'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => updateField('label', t)}
                              className={`h-10 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                fields.label === t
                                  ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30]'
                                  : 'bg-white border-[#E5D1BA] text-[#4B3138]'
                              }`}
                            >
                              {getAddressIcon(t)}
                              <span>{t}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            Full Name *
                            <input
                              name="fullName"
                              autoComplete="name"
                              value={fields.fullName}
                              onChange={(e) => updateField('fullName', e.target.value)}
                              placeholder="Recipient full name"
                              className={inputCls}
                            />
                          </label>
                          {fieldErrors.fullName && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.fullName}</p>}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            Mobile Number *
                            <input
                              type="tel"
                              inputMode="tel"
                              name="phone"
                              autoComplete="tel"
                              value={fields.phone}
                              onChange={(e) => updateField('phone', e.target.value)}
                              placeholder="+91 98765 43210"
                              className={inputCls}
                            />
                          </label>
                          {fieldErrors.phone && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.phone}</p>}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            Email Address *
                            <input
                              type="email"
                              inputMode="email"
                              name="email"
                              autoComplete="email"
                              value={fields.email}
                              onChange={(e) => updateField('email', e.target.value)}
                              placeholder="you@example.com"
                              className={inputCls}
                            />
                          </label>
                          {fieldErrors.email && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.email}</p>}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            PIN Code *
                            <input
                              type="text"
                              inputMode="numeric"
                              name="pincode"
                              autoComplete="postal-code"
                              maxLength={6}
                              value={fields.pincode}
                              onChange={(e) => {
                                const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                                updateField('pincode', v);
                                if (v.length === 6) void lookupPincode(v);
                              }}
                              placeholder="6-digit PIN code"
                              className={inputCls}
                            />
                          </label>
                          {fieldErrors.pincode && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.pincode}</p>}
                          {pincodeInfo && !pincodeInfo.error && (
                            <p className="mt-1 text-[11px] font-medium text-[#1F6E3D]">
                              ✓ Serviceable • Est. Standard Delivery {pincodeInfo.standardDays}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#5B4048]">
                          House / Flat / Building *
                          <input
                            name="addressLine1"
                            autoComplete="address-line1"
                            value={fields.addressLine1}
                            onChange={(e) => updateField('addressLine1', e.target.value)}
                            placeholder="Flat No, House Name, Apartment"
                            className={inputCls}
                          />
                        </label>
                        {fieldErrors.addressLine1 && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.addressLine1}</p>}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            Street / Area
                            <input
                              name="addressLine2"
                              autoComplete="address-line2"
                              value={fields.addressLine2}
                              onChange={(e) => updateField('addressLine2', e.target.value)}
                              placeholder="Street, Colony or Locality"
                              className={inputCls}
                            />
                          </label>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            Landmark (Optional)
                            <input
                              name="landmark"
                              value={fields.landmark}
                              onChange={(e) => updateField('landmark', e.target.value)}
                              placeholder="Near Temple, Park, etc."
                              className={inputCls}
                            />
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            City *
                            <input
                              name="city"
                              autoComplete="address-level2"
                              value={fields.city}
                              onChange={(e) => updateField('city', e.target.value)}
                              placeholder="Bengaluru"
                              className={inputCls}
                            />
                          </label>
                          {fieldErrors.city && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.city}</p>}
                        </div>
                        <div>
                          <input type="hidden" name="country" autoComplete="country-name" value="India" />
                          <label className="block text-xs font-semibold text-[#5B4048]">
                            State *
                            <select
                              name="state"
                              autoComplete="off"
                              value={normalizeIndianState(fields.state, fields.pincode)}
                              onChange={(e) => updateField('state', e.target.value)}
                              className={inputCls}
                            >
                              <option value="">Select State / UT</option>
                              {INDIAN_STATES_AND_UTS.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </label>
                          {fieldErrors.state && <p className="mt-1 text-xs text-[#B3263A]">{fieldErrors.state}</p>}
                        </div>
                      </div>

                      {user && (
                        <label className="flex items-center gap-2.5 rounded-xl bg-[#FAEEE7]/65 border border-[#EBD9CF] px-3.5 py-2.5 text-xs font-medium text-[#3B232A] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={saveAddress}
                            onChange={(e) => setSaveAddress(e.target.checked)}
                            className="w-4 h-4 accent-[#800E30]"
                          />
                          <span>Save this delivery address to my Address Book</span>
                        </label>
                      )}
                    </div>
                  )}
                </section>

                {/* 2. Delivery Method Selection Cards */}
                <section className="rounded-[16px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_5px_18px_rgba(90,45,25,0.06)] p-4 sm:p-6 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-[#EFE3DB]">
                    <Truck className="w-5 h-5 text-[#800E30]" />
                    <h2 className="font-serif text-xl font-bold text-[#800E30]">Delivery Method</h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all flex items-start gap-3 ${
                        deliveryMethod === 'Standard Delivery'
                          ? 'bg-[#FAEEE7]/80 border-[#800E30] ring-1 ring-[#800E30]/30'
                          : 'bg-white border-[#E5D1BA] hover:border-[#C9A8AE]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="deliveryMethod"
                        checked={deliveryMethod === 'Standard Delivery'}
                        onChange={() => setDeliveryMethod('Standard Delivery')}
                        className="mt-1 accent-[#800E30]"
                      />
                      <div className="flex-1 min-w-0 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2 font-semibold text-sm text-[#2D181E]">
                          <span>Standard Delivery</span>
                          <span className="text-[#800E30] tabular-nums">
                            {activeCart.subtotal - activeCart.discountAmount >= activeCart.freeShippingThreshold
                              ? 'FREE'
                              : formatINR(settings.standardShippingFee)}
                          </span>
                        </div>
                        <p className="text-[#6B535A]">
                          {pincodeInfo?.standardDays || '4–6 business days'} • Insured muslin keepsake box
                        </p>
                      </div>
                    </label>

                    {settings.expressShippingFee > 0 && (
                      <label
                        className={`rounded-xl border p-3.5 cursor-pointer transition-all flex items-start gap-3 ${
                          deliveryMethod === 'Express Delivery'
                            ? 'bg-[#FAEEE7]/80 border-[#800E30] ring-1 ring-[#800E30]/30'
                            : 'bg-white border-[#E5D1BA] hover:border-[#C9A8AE]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="deliveryMethod"
                          checked={deliveryMethod === 'Express Delivery'}
                          onChange={() => setDeliveryMethod('Express Delivery')}
                          className="mt-1 accent-[#800E30]"
                        />
                        <div className="flex-1 min-w-0 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2 font-semibold text-sm text-[#2D181E]">
                            <span>Express Delivery</span>
                            <span className="text-[#800E30] tabular-nums">{formatINR(settings.expressShippingFee)}</span>
                          </div>
                          <p className="text-[#6B535A]">{pincodeInfo?.expressDays || '2–3 business days'} priority air courier</p>
                        </div>
                      </label>
                    )}
                  </div>
                </section>

                {/* 3. Payment Method Selection Cards (clean customer-facing UI) */}
                <section className="rounded-xl bg-white border border-[#EAE0D8] p-3.5 sm:p-5 space-y-3">
                  <div className="flex items-center gap-2 pb-2 border-b border-[#EFE3DB]">
                    <Banknote className="w-4.5 h-4.5 text-[#800E30]" />
                    <h2 className="text-[16px] sm:text-[18px] font-semibold text-[#292020]">Payment Method</h2>
                  </div>

                  <div className="space-y-2.5">
                    {paymentConfig.onlinePaymentEnabled ? (
                      <label className="rounded-xl border p-3.5 bg-[#FCF7F2] border-[#800E30] ring-1 ring-[#800E30]/20 flex items-start gap-3">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'Razorpay (UPI / Card / Netbanking)'}
                          onChange={() => setPaymentMethod('Razorpay (UPI / Card / Netbanking)')}
                          className="mt-1 accent-[#800E30]"
                        />
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 font-semibold text-sm text-[#292020]">
                            <CreditCard className="w-4 h-4 text-[#800E30]" />
                            <span>Online Payment</span>
                            {paymentConfig.isTestMode && (
                              <span className="px-2 py-0.5 rounded bg-[#FAF0D7] text-[#8A5A14] text-[10px] font-semibold">
                                Test Payment
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5B4048]">
                            Pay securely using available UPI, credit/debit card, netbanking or wallet options.
                          </p>
                        </div>
                      </label>
                    ) : (
                      <div className="rounded-xl border border-[#E5C79C] bg-[#FFF8EC] p-4 text-sm text-[#6B4A18]">
                        Online payment is currently unavailable. Please contact store support for assistance.
                      </div>
                    )}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-[#FFE4E4] border border-[#F4BCBC] px-4 py-3 text-xs font-semibold text-[#9E1C2D]"
                    >
                      {error}
                    </div>
                  )}
                </section>
              </form>

              {/* RIGHT COLUMN (~40%): Sticky Desktop Order Summary */}
              <aside className="hidden lg:block lg:col-span-5 sticky top-24">
                <div className="rounded-xl bg-white border border-[#EAE0D8] p-5 space-y-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE3DB]">
                    <h2 className="text-[17px] font-semibold text-[#292020] inline-flex items-center gap-2">
                      <Package className="w-4.5 h-4.5 text-[#800E30]" />
                      <span>Order Summary</span>
                    </h2>
                    <span className="text-xs font-semibold text-[#75645E]">
                      {activeCart.itemCount} item{activeCart.itemCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  {summaryBreakdown}

                  <button
                    type="button"
                    disabled={busy || !paymentConfig.onlinePaymentEnabled || !deliveryReady}
                    onClick={() => void handlePlaceOrder()}
                    data-checkout-place-order="true"
                    className="w-full h-12 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>
                      {busy
                        ? 'Processing Payment…'
                        : paymentConfig.onlinePaymentEnabled
                        ? `Pay ${formatINR(activeCart.totalAmount)}`
                        : 'Online payment unavailable'}
                    </span>
                  </button>

                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#75645E]">
                    <Lock className="w-3.5 h-3.5 text-[#800E30]" />
                    <span>100% secure encrypted checkout</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Checkout Action Bar */}
      {Boolean(activeCart?.items.length) && !addressModalOpen && (
        <div
          data-mobile-checkout-bar="true"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#EBD9CF] bg-white shadow-[0_-4px_16px_rgba(41,32,32,0.08)] px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] no-print"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[11px] font-medium text-[#75645E]">Total Payable</span>
              <span className="block text-[17px] font-bold text-[#800E30] tabular-nums leading-tight">
                {formatINR(activeCart!.totalAmount)}
              </span>
            </div>
            <button
              type="button"
              disabled={busy || !paymentConfig.onlinePaymentEnabled || !deliveryReady}
              onClick={() => void handlePlaceOrder()}
              className="flex-1 max-w-[220px] h-11 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-55"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>
                {busy
                  ? 'Processing…'
                  : paymentConfig.onlinePaymentEnabled
                  ? `Pay ${formatINR(activeCart!.totalAmount)}`
                  : 'Payment unavailable'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Inline Add / Edit Address Modal (without leaving Checkout) */}
      <AnimatePresence>
        {addressModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingModalId ? 'Edit address' : 'Add delivery address'}
            className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          >
            <motion.button
              type="button"
              aria-label="Close address dialog"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAddressModalOpen(false)}
              className="absolute inset-0 bg-[#2B151B]/50 backdrop-blur-[3px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-full sm:max-w-lg bg-[#FCF7F2] rounded-t-[24px] sm:rounded-[20px] border border-[#E5D1BA] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EFE3DB] bg-[#FFFBF6]">
                <h3 className="font-serif text-lg font-bold text-[#800E30]">
                  {editingModalId ? 'Edit Delivery Address' : 'Add New Delivery Address'}
                </h3>
                <button
                  type="button"
                  onClick={() => setAddressModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveAddressModal} noValidate className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {(['Home', 'Work', 'Other'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updateField('label', t)}
                      className={`h-10 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                        fields.label === t
                          ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30]'
                          : 'bg-white border-[#E5D1BA] text-[#4B3138]'
                      }`}
                    >
                      {getAddressIcon(t)}
                      <span>{t}</span>
                    </button>
                  ))}
                </div>
                <input
                  value={fields.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Recipient Full Name *"
                  className={inputCls}
                />
                {fieldErrors.fullName && <p className="text-xs text-[#B3263A]">{fieldErrors.fullName}</p>}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={fields.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="Mobile Number *"
                      className={inputCls}
                    />
                    {fieldErrors.phone && <p className="text-xs text-[#B3263A]">{fieldErrors.phone}</p>}
                  </div>
                  <div>
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      value={fields.pincode}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                        updateField('pincode', v);
                        if (v.length === 6) void lookupPincode(v);
                      }}
                      placeholder="PIN Code *"
                      className={inputCls}
                    />
                    {fieldErrors.pincode && <p className="text-xs text-[#B3263A]">{fieldErrors.pincode}</p>}
                  </div>
                </div>
                <input
                  value={fields.addressLine1}
                  onChange={(e) => updateField('addressLine1', e.target.value)}
                  placeholder="House / Flat / Building *"
                  className={inputCls}
                />
                {fieldErrors.addressLine1 && <p className="text-xs text-[#B3263A]">{fieldErrors.addressLine1}</p>}
                <input
                  value={fields.addressLine2}
                  onChange={(e) => updateField('addressLine2', e.target.value)}
                  placeholder="Street / Area (Optional)"
                  className={inputCls}
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      value={fields.city}
                      onChange={(e) => updateField('city', e.target.value)}
                      placeholder="City *"
                      className={inputCls}
                    />
                    {fieldErrors.city && <p className="text-xs text-[#B3263A]">{fieldErrors.city}</p>}
                  </div>
                  <div>
                    <select
                      name="state"
                      autoComplete="off"
                      value={normalizeIndianState(fields.state, fields.pincode)}
                      onChange={(e) => updateField('state', e.target.value)}
                      className={inputCls}
                    >
                      <option value="">State / UT *</option>
                      {INDIAN_STATES_AND_UTS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.state && <p className="text-xs text-[#B3263A]">{fieldErrors.state}</p>}
                  </div>
                </div>
                <div className="pt-2 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setAddressModalOpen(false)}
                    className="flex-1 h-11 rounded-xl border border-[#DEC9C3] bg-white text-xs font-semibold text-[#4B3138]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingAddrModal}
                    className="flex-1 h-11 rounded-xl bg-[#800E30] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {savingAddrModal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save Address</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </StoreLayout>
  );
}
