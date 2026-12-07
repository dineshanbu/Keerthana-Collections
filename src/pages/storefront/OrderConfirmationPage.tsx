import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  HelpCircle,
  Lock,
  MapPin,
  Package,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { api, formatINR } from '../../services/api';
import { useApp } from '../../context/AppContext';
import type { OrderHistoryEvent, OrderRecord } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { AariniLogo, LotusMark, OrderStatusBadge } from '../../components/common/BrandElements';
import { maskPhoneNumber, normalizeIndianState } from '../../utils/address';

const TIMELINE_STAGES = [
  {
    key: 'confirmed',
    label: 'Order Confirmed',
    description: 'Order received and confirmed by Keerthana Collections.',
    matchers: ['confirmed', 'placed', 'paid'],
    icon: CheckCircle2,
  },
  {
    key: 'qc',
    label: 'Quality Check',
    description: 'Handloom inspection of zari, weave & finishing.',
    matchers: ['processing', 'quality'],
    icon: ShieldCheck,
  },
  {
    key: 'packed',
    label: 'Packed & Ready',
    description: 'Neatly folded in breathable muslin wrap for safe transit.',
    matchers: ['packed'],
    icon: Package,
  },
  {
    key: 'shipped',
    label: 'Shipped',
    description: 'Handed over to our insured courier partner.',
    matchers: ['shipped', 'partially shipped'],
    icon: Truck,
  },
  {
    key: 'out_for_delivery',
    label: 'Out for Delivery',
    description: 'Courier is on the way to your delivery address.',
    matchers: ['out for delivery'],
    icon: Truck,
  },
  {
    key: 'delivered',
    label: 'Delivered',
    description: 'Delivered to your doorstep.',
    matchers: ['delivered'],
    icon: CheckCircle2,
  },
] as const;

function resolveTimelineStageIndex(status: string): number {
  const s = status.toLowerCase();
  if (s.includes('delivered')) return 5;
  if (s.includes('out for')) return 4;
  if (s.includes('shipped')) return 3;
  if (s.includes('packed')) return 2;
  if (s.includes('processing') || s.includes('quality')) return 1;
  if (s.includes('confirmed') || s.includes('placed')) return 0;
  return -1;
}

function findStageHistoryEvent(
  history: OrderHistoryEvent[],
  matchers: readonly string[]
): OrderHistoryEvent | undefined {
  return [...history]
    .reverse()
    .find((h) => matchers.some((m) => h.status.toLowerCase().includes(m)));
}

export const OrderConfirmationPage: React.FC = () => {
  const { orderNumber } = useParams();
  const { user, settings } = useApp();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState<'none' | 'login' | 'guest_verify'>('none');
  const [verifyContact, setVerifyContact] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  const fetchOrder = useCallback(
    async (verifyValue?: string) => {
      if (!orderNumber) return;
      setLoading(true);
      setVerifyError('');
      try {
        const qs = verifyValue ? `?verify=${encodeURIComponent(verifyValue)}` : '';
        const { data } = await api.get(`/orders/${orderNumber}${qs}`);
        if (data?.success && data.order) {
          if (data.orderAccessToken) {
            try {
              window.sessionStorage.setItem(
                `keerthana_order_access_${data.order.orderNumber}`,
                data.orderAccessToken
              );
            } catch {}
          }
          setOrder(data.order);
          setAuthRequired('none');
        }
      } catch (err: any) {
        const resData = err?.response?.data;
        if (resData?.requiresAuth) {
          setAuthRequired('login');
        } else if (resData?.requiresGuestVerify) {
          setAuthRequired('guest_verify');
          if (verifyValue) {
            setVerifyError('Email or phone number did not match this order.');
          }
        } else {
          setOrder(null);
        }
      } finally {
        setLoading(false);
      }
    },
    [orderNumber]
  );

  useEffect(() => {
    void fetchOrder();
    window.scrollTo(0, 0);
  }, [fetchOrder, user?.id]);

  if (loading) {
    return (
      <StoreLayout fullFooter hideMobileSearch>
        <div className="max-w-[1120px] mx-auto px-3 sm:px-6 py-6 space-y-4">
          <div className="h-28 rounded-xl aarini-skeleton" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-72 rounded-xl aarini-skeleton" />
            <div className="lg:col-span-5 h-72 rounded-xl aarini-skeleton" />
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (authRequired === 'login') {
    return (
      <StoreLayout fullFooter hideMobileSearch>
        <div className="max-w-md mx-auto px-4 py-14 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FAEEE7] text-[#800E30] mx-auto flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-[20px] font-semibold text-[#292020]">Sign In to View Order</h1>
          <p className="text-[13px] text-[#6B535A]">
            Order #{orderNumber} belongs to a customer account. Please sign in to view tracking and invoice details.
          </p>
          <Link
            to={`/login?redirect=${encodeURIComponent(`/order-confirmed/${orderNumber}`)}`}
            className="aarini-btn-primary inline-flex h-11 px-6 items-center justify-center text-[14px] font-semibold rounded-[10px]"
          >
            Sign In to Continue
          </Link>
        </div>
      </StoreLayout>
    );
  }

  if (authRequired === 'guest_verify') {
    return (
      <StoreLayout fullFooter hideMobileSearch>
        <div className="max-w-md mx-auto px-4 py-14 space-y-4">
          <div className="rounded-xl bg-white border border-[#E5D1BA] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center shrink-0">
                <Lock className="w-4.5 h-4.5" />
              </div>
              <div>
                <h1 className="text-[18px] font-semibold text-[#292020]">Verify Order Access</h1>
                <p className="text-[12px] text-[#6B535A]">Order #{orderNumber}</p>
              </div>
            </div>
            <p className="text-[13px] text-[#5B4048]">
              Enter the email address or 10-digit mobile number used at checkout to view your order details.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!verifyContact.trim()) return;
                void fetchOrder(verifyContact.trim());
              }}
              className="space-y-3"
            >
              <input
                type="text"
                value={verifyContact}
                onChange={(e) => setVerifyContact(e.target.value)}
                placeholder="Checkout email or mobile number"
                className="w-full h-11 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[14px]"
              />
              {verifyError && <p className="text-[12px] font-medium text-[#B3263A]">{verifyError}</p>}
              <button
                type="submit"
                className="w-full h-11 rounded-[10px] bg-[#800E30] text-white text-[14px] font-semibold"
              >
                View Order Details
              </button>
            </form>
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (!order) {
    return (
      <StoreLayout fullFooter hideMobileSearch>
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <LotusMark className="w-10 h-7 mx-auto" />
          <h1 className="text-[20px] font-semibold text-[#292020]">Order Not Found</h1>
          <p className="text-[13px] text-[#6B535A]">
            We could not locate order #{orderNumber}. Please verify your order ID.
          </p>
          <Link
            to="/track-order"
            className="aarini-btn-primary inline-flex h-11 px-6 items-center justify-center text-[14px] font-semibold rounded-[10px]"
          >
            Track Another Order
          </Link>
        </div>
      </StoreLayout>
    );
  }

  const statusLower = order.orderStatus.toLowerCase();
  const paymentLower = order.paymentStatus.toLowerCase();
  const isCancelled = statusLower.includes('cancel');
  const isFailed = paymentLower.includes('fail') || statusLower.includes('fail');
  const isReturnedOrRefunded =
    statusLower.includes('return') ||
    statusLower.includes('refund') ||
    order.refundStatus.toLowerCase() !== 'none';
  const isPendingPayment = statusLower === 'pending payment';
  const isPartiallyShipped = statusLower.includes('partially shipped');
  const isPaidOrder =
    paymentLower === 'paid' ||
    (order.paymentMethod === 'Cash on Delivery (COD)' && !isCancelled && !isFailed);

  const stageIdx = resolveTimelineStageIndex(order.orderStatus);
  const history = order.history || [];
  const addr = order.shippingAddressJson || {};
  const displayState = normalizeIndianState(addr.state, addr.pincode);
  const displayCountry = addr.country || 'India';
  const contactPhone = maskPhoneNumber(addr.phone || order.guestPhone);

  const distinctProductsCount = (order.items || []).length;
  const totalQuantityCount = (order.items || []).reduce((acc, it) => acc + Number(it.quantity || 0), 0);

  const amountPaid = paymentLower === 'paid' ? Number(order.totalAmount) : 0;

  let headerTitle = 'Order Confirmed';
  let headerSubtitle = `Thank you for shopping with Keerthana Collections. Your order #${order.orderNumber} is confirmed.`;
  let statusTone: 'green' | 'amber' | 'red' = 'green';

  if (isFailed) {
    headerTitle = 'Payment Unsuccessful';
    headerSubtitle = `Payment for order #${order.orderNumber} was not completed.`;
    statusTone = 'red';
  } else if (isCancelled) {
    headerTitle = 'Order Cancelled';
    headerSubtitle = `Order #${order.orderNumber} has been cancelled.`;
    statusTone = 'red';
  } else if (isReturnedOrRefunded) {
    headerTitle = statusLower.includes('refund') ? 'Order Refunded' : 'Return / Refund Update';
    headerSubtitle = `Order #${order.orderNumber} status: ${order.orderStatus}.`;
    statusTone = 'amber';
  } else if (isPendingPayment) {
    headerTitle = 'Awaiting Payment Verification';
    headerSubtitle = `Order #${order.orderNumber} is awaiting online payment verification before preparation begins.`;
    statusTone = 'amber';
  } else if (statusLower.includes('delivered')) {
    headerTitle = 'Order Delivered';
    headerSubtitle = `Thank you for shopping with Keerthana Collections. Your order #${order.orderNumber} has been delivered.`;
  }

  const placedDateText = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const hasTracking = Boolean(order.shipment && order.shipment.trackingNumber);
  const latestUpdate = history.length > 0 ? history[history.length - 1] : null;
  const canCancel = !isCancelled && !isFailed && !isReturnedOrRefunded && !statusLower.includes('shipped') && !statusLower.includes('delivered');

  return (
    <StoreLayout fullFooter hideMobileSearch>
      <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pt-3.5 pb-8 lg:py-8">
        {/* Clean Compact Order Status Header Card */}
        <section className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 mb-4 lg:mb-6">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                statusTone === 'green'
                  ? 'bg-[#DDF1E2] text-[#1F6E3D]'
                  : statusTone === 'red'
                  ? 'bg-[#FFE4E4] text-[#B3263A]'
                  : 'bg-[#FAF0D7] text-[#8A5A14]'
              }`}
            >
              {statusTone === 'green' ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : statusTone === 'red' ? (
                <XCircle className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="font-sans text-[20px] sm:text-[22px] font-semibold text-[#292020] leading-tight">
                  {headerTitle}
                </h1>
                <OrderStatusBadge status={order.orderStatus} />
              </div>
              <p className="text-[13px] text-[#5B4048] mt-1 leading-snug">{headerSubtitle}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#75645E]">
                <span>
                  Order <strong className="text-[#292020]">#{order.orderNumber}</strong>
                </span>
                <span>Placed on {placedDateText}</span>
                {order.estimatedDelivery && !isCancelled && !isFailed && !isPendingPayment && (
                  <span>
                    Est. delivery: <strong className="text-[#292020]">{order.estimatedDelivery}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Desktop 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          {/* LEFT: Vertical Shipment Tracking + Delivery Address */}
          <div className="lg:col-span-7 space-y-4">
            {/* Professional Vertical Shipment Tracking Timeline */}
            <section
              id="shipment-tracking"
              className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F2EAE3]">
                <h2 className="font-sans text-[16px] sm:text-[18px] font-semibold text-[#292020] inline-flex items-center gap-2">
                  <Truck className="w-4.5 h-4.5 text-[#800E30]" />
                  <span>Shipment Tracking</span>
                </h2>
                {isPartiallyShipped && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF0D7] text-[#8A5A14] text-[11px] font-semibold">
                    Partially Shipped
                  </span>
                )}
              </div>

              {/* Actual Courier / AWB Summary (only when dispatched/available) OR preparation message */}
              {hasTracking ? (
                <div className="rounded-[10px] bg-[#FCF7F2] border border-[#EAE0D8] p-3 text-[12.5px] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#5B4048]">
                      Courier: <strong className="text-[#292020]">{order.shipment!.carrier}</strong>
                    </span>
                    <span className="text-[#5B4048]">
                      AWB: <strong className="text-[#800E30] tabular-nums">{order.shipment!.trackingNumber}</strong>
                    </span>
                  </div>
                  {order.estimatedDelivery && (
                    <div className="text-[#5B4048]">
                      Estimated Delivery: <strong className="text-[#292020]">{order.estimatedDelivery}</strong>
                    </div>
                  )}
                  {latestUpdate && (
                    <div className="text-[#5B4048]">
                      Latest Update: <strong className="text-[#292020]">{latestUpdate.status}</strong>
                      {latestUpdate.note ? ` — ${latestUpdate.note}` : ''}
                      {latestUpdate.location ? ` (${latestUpdate.location})` : ''}
                    </div>
                  )}
                </div>
              ) : !isCancelled && !isFailed && !isPendingPayment ? (
                <div className="rounded-[10px] bg-[#FCF7F2] border border-[#EAE0D8] px-3 py-2.5 text-[12.5px] text-[#5B4048]">
                  Your order is being prepared. Tracking information will be available after dispatch.
                </div>
              ) : null}

              {/* Vertical Timeline Steps */}
              {isCancelled || isFailed || isReturnedOrRefunded || isPendingPayment ? (
                <ol className="space-y-3 pl-1">
                  {(history.length > 0
                    ? history
                    : [
                        {
                          id: 0,
                          status: order.orderStatus,
                          note: headerSubtitle,
                          location: null,
                          createdAt: order.createdAt,
                        },
                      ]
                  ).map((evt, idx) => (
                    <li key={evt.id || idx} className="relative flex gap-3">
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            isCancelled || isFailed
                              ? 'bg-[#FFE4E4] text-[#B3263A]'
                              : 'bg-[#FAF0D7] text-[#8A5A14]'
                          }`}
                        >
                          {isCancelled || isFailed ? (
                            <XCircle className="w-3.5 h-3.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                        </div>
                        {idx < history.length - 1 && (
                          <div className="w-0.5 flex-1 bg-[#EAE0D8] my-1" />
                        )}
                      </div>
                      <div className="pb-2 min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#292020]">{evt.status}</div>
                        {evt.note && (
                          <p className="text-[12px] text-[#5B4048] mt-0.5">{evt.note}</p>
                        )}
                        <div className="text-[11px] text-[#8C777C] mt-0.5 flex flex-wrap gap-x-2">
                          <span>{new Date(evt.createdAt).toLocaleString('en-IN')}</span>
                          {evt.location && <span>• {evt.location}</span>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <ol className="space-y-0">
                  {TIMELINE_STAGES.map((stage, idx) => {
                    const isCompleted = stageIdx > idx || (stageIdx === 5 && idx === 5);
                    const isCurrent = stageIdx === idx && stageIdx < 5;
                    const event =
                      idx <= stageIdx ? findStageHistoryEvent(history, stage.matchers) : undefined;
                    const StageIcon = stage.icon;

                    return (
                      <li key={stage.key} className="relative flex gap-3 pb-4 last:pb-0">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                              isCompleted
                                ? 'bg-[#1F6E3D] border-[#1F6E3D] text-white'
                                : isCurrent
                                ? 'bg-[#800E30] border-[#800E30] text-white ring-4 ring-[#800E30]/12'
                                : 'bg-white border-[#DED2CA] text-[#A29297]'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                            ) : (
                              <StageIcon className="w-3.5 h-3.5" />
                            )}
                          </div>
                          {idx < TIMELINE_STAGES.length - 1 && (
                            <div
                              className={`w-0.5 flex-1 my-1 ${
                                idx < stageIdx ? 'bg-[#1F6E3D]' : 'bg-[#EAE0D8]'
                              }`}
                            />
                          )}
                        </div>
                        <div className="pt-0.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span
                              className={`text-[13.5px] font-semibold ${
                                isCurrent
                                  ? 'text-[#800E30]'
                                  : isCompleted
                                  ? 'text-[#292020]'
                                  : 'text-[#8C777C]'
                              }`}
                            >
                              {stage.label}
                            </span>
                            {event && (
                              <span className="text-[11px] text-[#75645E] tabular-nums">
                                {new Date(event.createdAt).toLocaleString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                          {(event?.note || isCurrent || isCompleted) && (
                            <p className="text-[12px] text-[#5B4048] mt-0.5 leading-snug">
                              {event?.note || stage.description}
                            </p>
                          )}
                          {event?.location && (
                            <p className="text-[11px] text-[#75645E] mt-0.5 inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              <span>{event.location}</span>
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Compact Delivery Address Section */}
            <section className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-2">
              <h2 className="font-sans text-[16px] font-semibold text-[#292020] inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#800E30]" />
                <span>Delivery Address</span>
              </h2>
              <div className="text-[13px] text-[#4B3138] leading-relaxed space-y-0.5 pt-1 border-t border-[#F2EAE3]">
                <div className="font-semibold text-[#292020]">
                  {addr.fullName || order.customerName}
                </div>
                <div>
                  {addr.addressLine1}
                  {addr.addressLine2 ? `, ${addr.addressLine2}` : ''}
                </div>
                {addr.landmark && <div className="text-[12px] text-[#6B535A]">Landmark: {addr.landmark}</div>}
                <div>
                  {addr.city}
                  {displayState ? `, ${displayState}` : ''} – {addr.pincode}
                </div>
                <div>{displayCountry}</div>
                {contactPhone && (
                  <div className="text-[12px] text-[#6B535A] pt-0.5">Contact: {contactPhone}</div>
                )}
              </div>
            </section>
          </div>

          {/* RIGHT: Ordered Products, Payment Summary & Action Buttons */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
            {/* Ordered Products */}
            <section className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#F2EAE3]">
                <h2 className="font-sans text-[16px] font-semibold text-[#292020] inline-flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#800E30]" />
                  <span>Ordered Items</span>
                </h2>
                <span className="text-[12px] text-[#75645E]">
                  {totalQuantityCount} {totalQuantityCount === 1 ? 'item' : 'items'} ({distinctProductsCount}{' '}
                  {distinctProductsCount === 1 ? 'product' : 'products'})
                </span>
              </div>

              <div className="divide-y divide-[#F2EAE3]">
                {(order.items || []).map((it) => {
                  const prodHref = it.productId ? `/product/${it.productId}` : null;
                  return (
                    <div key={it.id} className="py-3 first:pt-1 last:pb-1 flex gap-3 items-start">
                      <div className="w-16 h-20 rounded-[8px] overflow-hidden border border-[#EAE0D8] bg-[#F7F1EB] shrink-0">
                        {it.imageSnapshot ? (
                          <img
                            src={it.imageSnapshot}
                            alt={it.productNameSnapshot}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[#8C777C]">
                            Saree
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        {prodHref ? (
                          <Link
                            to={prodHref}
                            className="text-[13.5px] font-semibold text-[#292020] hover:text-[#800E30] line-clamp-2 leading-snug block"
                          >
                            {it.productNameSnapshot}
                          </Link>
                        ) : (
                          <div className="text-[13.5px] font-semibold text-[#292020] line-clamp-2 leading-snug">
                            {it.productNameSnapshot}
                          </div>
                        )}
                        {it.variantSnapshot && (
                          <div className="text-[12px] text-[#6B535A] truncate">{it.variantSnapshot}</div>
                        )}
                        <div className="text-[12px] text-[#75645E] flex flex-wrap gap-x-2 pt-0.5 tabular-nums">
                          <span>Qty: {it.quantity}</span>
                          <span>• {formatINR(it.unitPriceSnapshot)} each</span>
                        </div>
                      </div>
                      <div className="text-[14px] font-bold text-[#800E30] tabular-nums shrink-0">
                        {formatINR(it.lineTotal)}
                      </div>
                    </div>
                  );
                })}
              </div>

              {order.giftNote && (
                <div className="rounded-[8px] bg-[#FCF7F2] border border-[#EAE0D8] px-3 py-2 text-[12px] text-[#5B4048]">
                  <strong className="text-[#800E30]">Gift Note:</strong> {order.giftNote}
                </div>
              )}

              {order.documentUrl && (
                <div className="rounded-[8px] bg-[#FCF7F2] border border-[#EAE0D8] px-3 py-2 text-[12px] text-[#5B4048] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <FileText className="w-4 h-4 text-[#800E30] shrink-0" />
                    <span className="truncate">{order.documentName || 'Measurement Sheet'}</span>
                  </span>
                  <a
                    href={order.documentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#800E30] font-semibold hover:underline shrink-0"
                  >
                    View
                  </a>
                </div>
              )}
            </section>

            {/* Payment Summary (Clean & GST-Inclusive without exposing raw Razorpay IDs) */}
            <section className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-3">
              <h2 className="font-sans text-[16px] font-semibold text-[#292020] pb-2.5 border-b border-[#F2EAE3]">
                Payment Summary
              </h2>

              <div className="space-y-2 text-[13px] text-[#4B3138]">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B535A]">Payment Method</span>
                  <span className="font-medium text-[#292020] text-right">{order.paymentMethod}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B535A]">Payment Status</span>
                  <span
                    className={`font-semibold ${
                      isPaidOrder
                        ? 'text-[#1F6E3D]'
                        : isFailed || isCancelled
                        ? 'text-[#B3263A]'
                        : 'text-[#8A5A14]'
                    }`}
                  >
                    {order.paymentStatus}
                  </span>
                </div>

                <div className="border-t border-[#F2EAE3] pt-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#6B535A]">Subtotal (GST inclusive)</span>
                    <span className="tabular-nums">{formatINR(order.subtotal)}</span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between text-[#1F6E3D]">
                      <span>Discount {order.couponCode ? `(${order.couponCode})` : ''}</span>
                      <span className="tabular-nums">−{formatINR(order.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#6B535A]">Shipping ({order.deliveryMethod})</span>
                    <span className="tabular-nums font-medium">
                      {order.shippingFee === 0 ? (
                        <span className="text-[#1F6E3D]">FREE</span>
                      ) : (
                        formatINR(order.shippingFee)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-[12px] text-[#75645E]">
                    <span>Included GST</span>
                    <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
                  </div>
                </div>

                <div className="border-t border-[#EAE0D8] pt-2.5 space-y-1">
                  <div className="flex justify-between text-[15px] font-bold text-[#292020]">
                    <span>Grand Total</span>
                    <span className="text-[#800E30] tabular-nums">{formatINR(order.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[12px] text-[#6B535A]">
                    <span>Amount Paid</span>
                    <span className="font-semibold tabular-nums">{formatINR(amountPaid)}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Customer Action Buttons */}
            <section className="rounded-[12px] bg-white border border-[#EAE0D8] p-4 sm:p-5 space-y-2.5 no-print">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {order.invoice && (
                  <button
                    type="button"
                    onClick={() => setShowInvoiceModal(true)}
                    className="h-11 px-4 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Invoice</span>
                  </button>
                )}

                {hasTracking && (
                  order.shipment?.trackingUrl ? (
                    <a
                      href={order.shipment.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-11 px-4 rounded-[10px] border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>Track Shipment</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <a
                      href="#shipment-tracking"
                      className="h-11 px-4 rounded-[10px] border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Truck className="w-4 h-4" />
                      <span>Track Shipment</span>
                    </a>
                  )
                )}

                <Link
                  to="/sarees"
                  className="h-11 px-4 rounded-[10px] border border-[#DEC9C3] bg-white hover:bg-[#FCF7F2] text-[#292020] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ShoppingBag className="w-4 h-4 text-[#800E30]" />
                  <span>Continue Shopping</span>
                </Link>

                <Link
                  to={
                    user
                      ? `/account/support?order=${encodeURIComponent(order.orderNumber)}`
                      : `/contact-us?order=${encodeURIComponent(order.orderNumber)}`
                  }
                  className="h-11 px-4 rounded-[10px] border border-[#DEC9C3] bg-white hover:bg-[#FCF7F2] text-[#292020] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <HelpCircle className="w-4 h-4 text-[#800E30]" />
                  <span>Need Help?</span>
                </Link>
              </div>

              {(order.returnsEligible || (canCancel && user)) && (
                <div className="pt-2 border-t border-[#F2EAE3] flex flex-wrap gap-2">
                  {order.returnsEligible && (
                    <Link
                      to={`/account/returns?order=${encodeURIComponent(order.orderNumber)}`}
                      className="flex-1 h-10 px-3 rounded-[8px] border border-[#E5D1BA] text-[12.5px] font-semibold text-[#800E30] hover:bg-[#FAEEE7] inline-flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Request Return / Exchange</span>
                    </Link>
                  )}
                  {canCancel && user && (
                    <Link
                      to={`/account/support?order=${encodeURIComponent(order.orderNumber)}&topic=cancel`}
                      className="flex-1 h-10 px-3 rounded-[8px] border border-[#F0C8C8] text-[12.5px] font-semibold text-[#B3263A] hover:bg-[#FFF2F2] inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Request Cancellation</span>
                    </Link>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Printable GST Tax Invoice Modal (only when valid invoice exists) */}
      {showInvoiceModal && order.invoice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowInvoiceModal(false)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-5 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto text-xs text-[#292020]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E9E1DB] pb-4 gap-3">
              <div>
                <AariniLogo compact />
                <div className="text-[11px] text-[#6B535A] mt-2">{settings.contactAddress}</div>
                <div className="text-[11px] text-[#6B535A]">
                  GSTIN: <strong>{order.invoice.gstin || settings.gstin}</strong>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-base font-bold text-[#800E30]">TAX INVOICE</div>
                <div>Invoice #: {order.invoice.invoiceNumber}</div>
                <div>Order #: {order.orderNumber}</div>
                <div>Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="font-bold text-[#800E30] mb-1">Billed &amp; Shipped To:</div>
                <div className="font-semibold">{addr.fullName || order.customerName}</div>
                <div>{addr.addressLine1}</div>
                <div>
                  {addr.city}
                  {displayState ? `, ${displayState}` : ''} – {addr.pincode}
                </div>
                <div>{displayCountry}</div>
                {contactPhone && <div>Phone: {contactPhone}</div>}
              </div>
              <div className="sm:text-right">
                <div className="font-bold text-[#800E30] mb-1">Payment Summary:</div>
                <div>{order.paymentMethod}</div>
                <div>Status: {order.paymentStatus}</div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-[#E9E1DB]">
                <thead className="bg-[#FCF7F2]">
                  <tr className="text-left">
                    <th className="p-2 border border-[#E9E1DB]">Item Description</th>
                    <th className="p-2 border border-[#E9E1DB] text-right">Qty</th>
                    <th className="p-2 border border-[#E9E1DB] text-right">Unit Price</th>
                    <th className="p-2 border border-[#E9E1DB] text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).map((it) => (
                    <tr key={it.id}>
                      <td className="p-2 border border-[#E9E1DB]">
                        {it.productNameSnapshot}
                        {it.variantSnapshot ? ` — ${it.variantSnapshot}` : ''}
                      </td>
                      <td className="p-2 border border-[#E9E1DB] text-right tabular-nums">{it.quantity}</td>
                      <td className="p-2 border border-[#E9E1DB] text-right tabular-nums">
                        {formatINR(it.unitPriceSnapshot)}
                      </td>
                      <td className="p-2 border border-[#E9E1DB] text-right tabular-nums">
                        {formatINR(it.lineTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-64 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal (GST inclusive):</span>
                  <span className="tabular-nums">{formatINR(order.subtotal)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-[#1F6E3D]">
                    <span>Discount:</span>
                    <span className="tabular-nums">−{formatINR(order.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Included GST (5%):</span>
                  <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping:</span>
                  <span className="tabular-nums">
                    {order.shippingFee === 0 ? 'FREE' : formatINR(order.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E9E1DB] font-bold text-sm text-[#800E30]">
                  <span>Grand Total:</span>
                  <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EFE6DF] no-print">
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="aarini-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="aarini-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </StoreLayout>
  );
};

export const OrderLookupPage: React.FC = () => {
  const [input, setInput] = useState('');
  const [contact, setContact] = useState('');
  const [needsVerify, setNeedsVerify] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleaned = input.replace(/^#/, '').trim();
    if (!cleaned) return;
    try {
      const qs = contact.trim() ? `?verify=${encodeURIComponent(contact.trim())}` : '';
      const { data } = await api.get(`/orders/${cleaned}${qs}`);
      if (data?.success) {
        if (data.orderAccessToken) {
          try {
            window.sessionStorage.setItem(`keerthana_order_access_${cleaned}`, data.orderAccessToken);
          } catch {}
        }
        navigate(`/order-confirmed/${cleaned}`);
      }
    } catch (err: any) {
      const resData = err?.response?.data;
      if (resData?.requiresGuestVerify) {
        setNeedsVerify(true);
        setErrorMsg('Please enter the checkout email or phone number to verify this order.');
      } else if (resData?.requiresAuth) {
        navigate(`/order-confirmed/${cleaned}`);
      } else {
        setErrorMsg('No order found with that ID. Please double-check your order number.');
      }
    }
  };

  return (
    <StoreLayout fullFooter hideMobileSearch>
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16 space-y-4">
        <div className="text-center space-y-2">
          <LotusMark className="w-9 h-6 mx-auto" />
          <h1 className="font-sans text-[22px] font-semibold text-[#292020]">Track Your Order</h1>
          <p className="text-[13px] text-[#6B535A]">
            Enter your Keerthana Collections Order ID to view live shipment updates.
          </p>
        </div>

        <form onSubmit={handleTrack} className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#8C6D75] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              required
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Order ID (e.g. AS782946)"
              className="w-full h-11 pl-10 pr-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[14px]"
            />
          </div>
          {needsVerify && (
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Email or mobile number used at checkout"
              className="w-full h-11 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[14px]"
            />
          )}
          <button
            type="submit"
            className="w-full h-11 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold"
          >
            Track Order
          </button>
        </form>

        {errorMsg && (
          <p className="text-[12.5px] text-[#B3263A] font-medium text-center">{errorMsg}</p>
        )}
      </div>
    </StoreLayout>
  );
};

export const PaymentFailurePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const orderNumber = searchParams.get('order');
  const reason = searchParams.get('reason') || 'The payment could not be verified.';

  return (
    <StoreLayout fullFooter hideMobileSearch>
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#FFE4E4] text-[#B3263A] flex items-center justify-center">
          <XCircle className="w-8 h-8" />
        </div>
        <h1 className="font-sans text-[22px] font-semibold text-[#292020]">Payment Unsuccessful</h1>
        <p className="text-[13.5px] text-[#5B4048]">{reason}</p>
        {orderNumber && (
          <p className="text-[12.5px] text-[#6B535A]">
            Reference Order #{orderNumber} remains unpaid and has not been confirmed.
          </p>
        )}
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/checkout"
            className="h-11 px-6 rounded-[10px] bg-[#800E30] text-white text-[14px] font-semibold inline-flex items-center"
          >
            Retry Payment
          </Link>
          <Link
            to="/cart"
            className="h-11 px-6 rounded-[10px] border border-[#800E30] text-[#800E30] text-[14px] font-semibold inline-flex items-center"
          >
            Review Cart
          </Link>
        </div>
      </div>
    </StoreLayout>
  );
};
