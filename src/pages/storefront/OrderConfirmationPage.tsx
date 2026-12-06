import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Package,
  Printer,
  Search,
  ShoppingBag,
  Truck,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { api, formatINR } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { playCelebrationChime } from '../../utils/sound';
import type { OrderRecord } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import {
  AariniLogo,
  LotusMark,
  OrderStatusBadge,
  PageBanner,
  SAREE_ASSETS,
  SareeImage,
} from '../../components/common/BrandElements';

const TRACK_STAGES = [
  { key: 'Confirmed', label: 'Order Confirmed' },
  { key: 'Processing', label: 'Artisan QC' },
  { key: 'Packed', label: 'Packed in Muslin' },
  { key: 'Shipped', label: 'In Transit' },
  { key: 'Delivered', label: 'Delivered' },
];

function getStageIndex(status: string): number {
  const s = status.toLowerCase();
  if (s.includes('delivered')) return 4;
  if (s.includes('out for') || s.includes('shipped')) return 3;
  if (s.includes('packed')) return 2;
  if (s.includes('processing')) return 1;
  if (s.includes('confirmed') || s.includes('placed')) return 0;
  return 0;
}

export const OrderConfirmationPage: React.FC = () => {
  const { orderNumber } = useParams();
  const { settings, soundMuted, toggleSoundMuted } = useApp();
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  useEffect(() => {
    if (!orderNumber) return;
    let active = true;
    setLoading(true);
    api
      .get(`/orders/${orderNumber}`)
      .then(({ data }) => {
        if (active && data?.success) {
          setOrder(data.order);
          if (data.order?.orderStatus !== 'Pending Payment') {
            playCelebrationChime(soundMuted);
          }
        }
      })
      .catch(() => {
        if (active) setOrder(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderNumber]);

  if (loading) {
    return (
      <StoreLayout>
        <div className="max-w-4xl mx-auto px-4 py-14 space-y-4">
          <div className="h-32 rounded-2xl aarini-skeleton" />
          <div className="h-64 rounded-2xl aarini-skeleton" />
        </div>
      </StoreLayout>
    );
  }

  if (!order) {
    return (
      <StoreLayout>
        <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
          <LotusMark className="w-10 h-7 mx-auto" />
          <h1 className="font-serif text-3xl font-semibold text-[#7A0E2E]">Order Not Found</h1>
          <p className="text-sm text-[#6B535A]">
            We could not locate order #{orderNumber}. Please verify your order ID.
          </p>
          <Link to="/track-order" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
            Try Another Order ID
          </Link>
        </div>
      </StoreLayout>
    );
  }

  const stageIdx = getStageIndex(order.orderStatus);
  const addr = order.shippingAddressJson || {};

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow="THANK YOU FOR SHOPPING WITH AARINI"
        title={`Order #${order.orderNumber}`}
        subtitle={`Placed on ${new Date(order.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })} • Estimated Delivery: ${order.estimatedDelivery || '4–6 Business Days'}`}
        imageUrl={SAREE_ASSETS.banarasiMaroon}
      />

      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Confirmation Hero Banner matching Reference Image 9 */}
        <div className="aarini-card p-6 sm:p-8 bg-gradient-to-r from-[#FFFDFB] via-[#FFF9F6] to-[#F8E7E3]/70 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-full bg-[#DDF1E2] text-[#1F6E3D] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">
                  {order.orderStatus === 'Pending Payment'
                    ? 'Awaiting Payment Verification'
                    : 'Your Saree Order is Confirmed!'}
                </h2>
                <OrderStatusBadge status={order.orderStatus} />
              </div>
              <p className="text-xs sm:text-sm text-[#5B4048] mt-1">
                We have recorded your order for <strong>{order.customerName}</strong>. Tracking updates
                will appear below as your handwoven saree moves from our Bengaluru studio to your doorstep.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={toggleSoundMuted}
              className="aarini-btn-outline p-2.5 text-xs"
              title={soundMuted ? 'Unmute chime' : 'Mute chime'}
            >
              {soundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="aarini-btn-primary px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> GST Invoice
            </button>
            <Link to="/sarees" className="aarini-btn-outline px-4 py-2.5 text-xs font-semibold">
              Continue Shopping
            </Link>
          </div>
        </div>

        {/* Live Tracking Progress Stepper */}
        <div className="aarini-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#D4A353]" /> Live Shipment Tracking
            </h3>
            {order.shipment?.trackingNumber && (
              <span className="text-xs text-[#5B4048] bg-[#FDF4EF] border border-[#EEDAD0] px-3 py-1 rounded-full">
                AWB: <strong className="text-[#7A0E2E]">{order.shipment.trackingNumber}</strong>
              </span>
            )}
          </div>

          <div className="grid grid-cols-5 gap-2 relative pt-2">
            {TRACK_STAGES.map((st, idx) => {
              const reached = idx <= stageIdx;
              return (
                <div key={st.key} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 ${
                      reached
                        ? 'bg-[#7A0E2E] text-white border-[#7A0E2E]'
                        : 'bg-white text-[#9A857C] border-[#DFD2CA]'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <span
                    className={`text-[11px] font-semibold leading-tight ${
                      reached ? 'text-[#7A0E2E]' : 'text-[#8C6D75]'
                    }`}
                  >
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Package Location Banner */}
          <div className="rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-7">
              <div className="font-serif text-lg font-semibold text-[#7A0E2E]">
                {stageIdx >= 4
                  ? 'Your saree has been delivered!'
                  : stageIdx >= 3
                  ? 'Your order is on the way!'
                  : 'Your saree is being prepared with care'}
              </div>
              <p className="text-xs text-[#5B4048] mt-1">
                Delivering to: {addr.fullName || order.customerName}, {addr.addressLine1}, {addr.city},{' '}
                {addr.state} – {addr.pincode}
              </p>
            </div>
            <div className="sm:col-span-5 sm:border-l border-[#E6CFC3] sm:pl-4 text-xs">
              <div className="font-semibold text-[#7A0E2E] inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> Current Location
              </div>
              <div className="font-semibold text-[#2D181E] mt-0.5">
                {order.shipment?.currentLocation || 'Bengaluru Warehouse, Karnataka'}
              </div>
              <div className="text-[11px] text-[#6B535A]">
                Carrier: {order.shipment?.carrier || 'Keerthana Express Logistics'}
              </div>
            </div>
          </div>

          {/* Tracking Log Table */}
          <div className="overflow-x-auto rounded-xl border border-[#EFE6DF]">
            <table className="w-full text-xs">
              <thead className="bg-[#FDF4EF] text-[#5B4048]">
                <tr className="text-left">
                  <th className="py-2.5 px-3">Date & Time</th>
                  <th className="py-2.5 px-3">Status & Update</th>
                  <th className="py-2.5 px-3">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5ECE7]">
                {(order.history || []).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[#5B4048] tabular-nums">
                      {new Date(h.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3">
                      <strong className="text-[#7A0E2E]">{h.status}</strong> — {h.note}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-[#6B535A]">
                      {h.location || 'Bengaluru, KA'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Items & Payment Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 aarini-card p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#D4A353]" /> Ordered Sarees ({order.items?.length || 0})
            </h3>
            <div className="divide-y divide-[#F2E9E3]">
              {(order.items || []).map((it) => (
                <div key={it.id} className="py-3 first:pt-0 last:pb-0 flex gap-3.5 items-center">
                  <div className="w-18 h-16 rounded-lg overflow-hidden border border-[#E9E1DB] shrink-0">
                    <SareeImage src={it.imageSnapshot} alt={it.productNameSnapshot} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-serif text-sm font-semibold text-[#2D181E] truncate">
                      {it.productNameSnapshot}
                    </div>
                    <div className="text-[11px] text-[#6B535A]">
                      SKU {it.skuSnapshot} • {it.fabricSnapshot} • Qty {it.quantity}
                    </div>
                  </div>
                  <div className="font-bold text-sm text-[#7A0E2E] tabular-nums">
                    {formatINR(it.lineTotal)}
                  </div>
                </div>
              ))}
            </div>
            {order.giftNote && (
              <div className="rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-3 text-xs text-[#5B4048]">
                <strong className="text-[#7A0E2E]">Gift Note:</strong> {order.giftNote}
              </div>
            )}
            {order.documentUrl && (
              <div className="rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-3 text-xs text-[#5B4048] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#7A0E2E]" />
                  Tailoring Attachment: <strong>{order.documentName || 'Measurement Sheet'}</strong>
                </span>
                <a
                  href={order.documentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#7A0E2E] font-semibold hover:underline"
                >
                  View File
                </a>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 aarini-card p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <Package className="w-5 h-5 text-[#D4A353]" /> Payment & Totals
            </h3>
            <div className="space-y-2 text-xs text-[#5B4048]">
              <div className="flex justify-between">
                <span>Payment Method</span>
                <strong className="text-[#2D181E]">{order.paymentMethod}</strong>
              </div>
              <div className="flex justify-between">
                <span>Payment Status</span>
                <strong className="text-[#7A0E2E]">{order.paymentStatus}</strong>
              </div>
              <div className="flex justify-between">
                <span>Delivery Speed</span>
                <strong className="text-[#2D181E]">{order.deliveryMethod}</strong>
              </div>
              <div className="border-t border-[#EFE6DF] pt-2.5 flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(order.subtotal)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-[#1F6E3D]">
                  <span>Discount {order.couponCode ? `(${order.couponCode})` : ''}</span>
                  <span className="tabular-nums">– {formatINR(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="tabular-nums">
                  {order.shippingFee === 0 ? 'FREE' : formatINR(order.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between text-[#8C6D75]">
                <span>Included GST (5%)</span>
                <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
              </div>
              <div className="border-t border-[#EFE6DF] pt-3 flex justify-between text-base font-bold text-[#7A0E2E]">
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Printable GST Tax Invoice Modal */}
      {showInvoiceModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setShowInvoiceModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto text-xs text-[#2D181E]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E9E1DB] pb-4">
              <div>
                <AariniLogo compact />
                <div className="text-[11px] text-[#6B535A] mt-2">{settings.contactAddress}</div>
                <div className="text-[11px] text-[#6B535A]">
                  GSTIN: <strong>{order.invoice?.gstin || settings.gstin}</strong>
                </div>
              </div>
              <div className="text-right">
                <div className="font-serif text-lg font-semibold text-[#7A0E2E]">TAX INVOICE</div>
                <div>Invoice #: {order.invoice?.invoiceNumber || `INV-${order.orderNumber}`}</div>
                <div>Order #: {order.orderNumber}</div>
                <div>Date: {new Date(order.createdAt).toLocaleDateString('en-IN')}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="font-bold text-[#7A0E2E] mb-1">Billed & Shipped To:</div>
                <div className="font-semibold">{addr.fullName || order.customerName}</div>
                <div>{addr.addressLine1}</div>
                <div>
                  {addr.city}, {addr.state} – {addr.pincode}
                </div>
                <div>Phone: {addr.phone || order.guestPhone}</div>
              </div>
              <div className="text-right">
                <div className="font-bold text-[#7A0E2E] mb-1">Payment Summary:</div>
                <div>{order.paymentMethod}</div>
                <div>Status: {order.paymentStatus}</div>
              </div>
            </div>

            <table className="w-full border-collapse border border-[#E9E1DB]">
              <thead className="bg-[#FDF4EF]">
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
                      {it.productNameSnapshot} ({it.skuSnapshot})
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

            <div className="flex justify-end">
              <div className="w-64 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span className="tabular-nums">{formatINR(order.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Discount:</span>
                  <span className="tabular-nums">– {formatINR(order.discountAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Included GST (5%):</span>
                  <span className="tabular-nums">{formatINR(order.taxAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping:</span>
                  <span className="tabular-nums">{order.shippingFee === 0 ? 'FREE' : formatINR(order.shippingFee)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#E9E1DB] font-bold text-sm text-[#7A0E2E]">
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
  const [notFound, setNotFound] = useState(false);
  const navigate = useNavigate();

  return (
    <StoreLayout>
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <LotusMark className="w-10 h-7 mx-auto" />
        <h1 className="font-serif text-3xl font-semibold text-[#7A0E2E]">Track Your Order</h1>
        <p className="text-sm text-[#6B535A]">
          Enter your Keerthana Collections Order ID (for example, AS123456) to inspect live shipment status.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setNotFound(false);
            const cleaned = input.replace(/^#/, '').trim();
            if (!cleaned) return;
            try {
              const { data } = await api.get(`/orders/${cleaned}`);
              if (data?.success) {
                navigate(`/order-confirmed/${cleaned}`);
              }
            } catch {
              setNotFound(true);
            }
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C6D75] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              required
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Enter Order ID (e.g. AS782946)"
              className="aarini-input pl-10"
            />
          </div>
          <button type="submit" className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold">
            Track
          </button>
        </form>
        {notFound && (
          <p className="text-xs text-[#B3263A] font-medium">
            No order found with that ID. Please double-check your confirmation message.
          </p>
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
    <StoreLayout>
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-full bg-[#FFE4E4] text-[#B3263A] flex items-center justify-center">
          <XCircle className="w-9 h-9" />
        </div>
        <h1 className="font-serif text-3xl font-semibold text-[#7A0E2E]">Payment Unsuccessful</h1>
        <p className="text-sm text-[#5B4048]">{reason}</p>
        {orderNumber && (
          <p className="text-xs text-[#6B535A]">
            Reference Order #{orderNumber} remains unpaid and has not been confirmed.
          </p>
        )}
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link to="/checkout" className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold">
            Retry Payment
          </Link>
          <Link to="/cart" className="aarini-btn-outline px-6 py-2.5 text-sm font-semibold">
            Review Cart
          </Link>
        </div>
      </div>
    </StoreLayout>
  );
};
