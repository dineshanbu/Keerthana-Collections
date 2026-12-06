import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CreditCard,
  History,
  IndianRupee,
  Lock,
  Settings,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { api, formatINR } from '../../services/api';
import { useApp } from '../../context/AppContext';

type PaymentTab = 'dashboard' | 'transactions' | 'methods' | 'razorpay' | 'settings';

export const AdminPaymentHub: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState<PaymentTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingRazorpay, setTestingRazorpay] = useState(false);

  const [overview, setOverview] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [txFilter, setTxFilter] = useState('all');
  const [txSearch, setTxSearch] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);

  const [rzpForm, setRzpForm] = useState({
    enabled: false,
    mode: 'test',
    keyId: '',
    linkedAccountId: '',
    merchantId: '',
    routeTransferPercent: '',
    keySecret: '',
    clearKeySecret: false,
    webhookSecret: '',
    clearWebhookSecret: false,
    currency: 'INR',
    captureMethod: 'automatic',
    webhookEnabled: false,
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/payments/overview');
      if (data?.success) {
        setOverview(data);
        const r = data.razorpay || {};
        setRzpForm({
          enabled: Boolean(r.adminToggleSaved),
          mode: r.mode || 'test',
          keyId: r.keyId || '',
          linkedAccountId: r.linkedAccountId || '',
          merchantId: r.merchantId || '',
          routeTransferPercent: String(r.routeTransferPercent || ''),
          keySecret: '',
          clearKeySecret: false,
          webhookSecret: '',
          clearWebhookSecret: false,
          currency: r.currency || 'INR',
          captureMethod: r.captureMethod || 'automatic',
          webhookEnabled: Boolean(r.webhookEnabled),
        });
      }
    } catch {
      showToast('Unable to load Payment Management data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadTransactions = useCallback(
    async (page = 1) => {
      try {
        const { data } = await api.get('/admin/payments/transactions', {
          params: { filter: txFilter, search: txSearch || undefined, page, limit: 15 },
        });
        if (data?.success) {
          setTransactions(data.transactions || []);
          setTxPage(data.pagination?.page || 1);
          setTxTotalPages(data.pagination?.totalPages || 1);
        }
      } catch {
        // ignore
      }
    },
    [txFilter, txSearch]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 'transactions') void loadTransactions(1);
  }, [tab, loadTransactions]);

  const handleSaveRazorpay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.put('/admin/payments/razorpay', {
        enabled: rzpForm.enabled,
        mode: rzpForm.mode,
        keyId: rzpForm.keyId,
        linkedAccountId: rzpForm.linkedAccountId,
        merchantId: rzpForm.merchantId,
        routeTransferPercent: rzpForm.routeTransferPercent,
        keySecret: rzpForm.keySecret || undefined,
        clearKeySecret: rzpForm.clearKeySecret,
        webhookSecret: rzpForm.webhookSecret || undefined,
        clearWebhookSecret: rzpForm.clearWebhookSecret,
        currency: rzpForm.currency,
        captureMethod: rzpForm.captureMethod,
        webhookEnabled: rzpForm.webhookEnabled,
      });
      if (data?.success) {
        showToast(data.message || 'Razorpay settings saved.', 'success');
        await loadOverview();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save Razorpay settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestRazorpay = async () => {
    if (testingRazorpay) return;
    setTestingRazorpay(true);
    try {
      const { data } = await api.post('/admin/payments/razorpay/test');
      showToast(data?.message || 'Razorpay credentials authenticated.', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Razorpay credential check failed.', 'error');
    } finally {
      setTestingRazorpay(false);
    }
  };

  const tabs: { key: PaymentTab; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Payment Dashboard', icon: <Activity className="w-3.5 h-3.5" /> },
    { key: 'transactions', label: 'Payment Transactions', icon: <History className="w-3.5 h-3.5" /> },
    { key: 'methods', label: 'Payment Methods', icon: <Wallet className="w-3.5 h-3.5" /> },
    { key: 'razorpay', label: 'Razorpay Configuration', icon: <CreditCard className="w-3.5 h-3.5" /> },
    { key: 'settings', label: 'Payment Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const stats = overview?.stats || {};
  const rzp = overview?.razorpay || {};

  return (
    <div className="space-y-5">
      <div className="aarini-card p-4 bg-[#FFFDFB] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#800E30]">Payment Management &amp; Razorpay Config</h2>
            <p className="text-xs text-[#6B535A]">
              Monitor payments, enable Razorpay checkout and manage your linked Route account.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#FFF5E8] border border-[#E6C79C] text-[11px] font-semibold text-[#8A5A17]">
            {rzp.integrationStatus || 'Not Configured'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                tab === t.key
                  ? 'bg-[#800E30] text-white'
                  : 'bg-[#FFFBF6] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 aarini-card aarini-skeleton" />
      ) : (
        <>
          {tab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { label: 'COD Orders', value: stats.codOrdersCount || 0 },
                  { label: 'COD Collected', value: formatINR(stats.codCollectedAmount || 0) },
                  { label: 'COD Pending', value: formatINR(stats.codPendingAmount || 0) },
                  { label: 'Online Captured (Razorpay)', value: `${stats.onlineCapturedCount || 0}` },
                ].map((k) => (
                  <div key={k.label} className="aarini-card p-4 bg-[#FFFDFB]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#75645E]">{k.label}</div>
                    <div className="font-serif text-2xl font-bold text-[#800E30] mt-1 tabular-nums">{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#E5C79C] bg-[#FFF8EC] p-4 flex items-start gap-3 text-xs text-[#6B4A18]">
                <ShieldAlert className="w-5 h-5 shrink-0 text-[#B68030] mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-[#800E30]">Customer Checkout Status: {rzp.checkoutStatus || 'Cash on Delivery Active'}</div>
                  <p>
                    {rzp.enabled
                      ? `Razorpay checkout is enabled in ${rzp.mode === 'live' ? 'live' : 'test'} mode. Payment signatures are verified on the server.`
                      : 'Save the Razorpay Key ID and Key Secret, then enable checkout to accept online payments.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'transactions' && (
            <div className="aarini-card p-5 space-y-4 bg-[#FFFDFB] text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-bold text-[#800E30]">Order &amp; Payment Ledger</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search order # or customer..."
                    className="aarini-input w-48 py-1.5 text-xs"
                  />
                  <select
                    value={txFilter}
                    onChange={(e) => setTxFilter(e.target.value)}
                    className="aarini-input w-36 py-1.5 text-xs"
                  >
                    <option value="all">All Methods</option>
                    <option value="cod_pending">COD Pending</option>
                    <option value="cod_collected">COD Collected</option>
                    <option value="online">Online Gateway Only</option>
                  </select>
                </div>
              </div>

              {transactions.length === 0 ? (
                <div className="py-10 text-center text-[#6B535A]">
                  {txFilter === 'online'
                    ? 'No online gateway transactions recorded yet. Online checkout stays disabled until Razorpay integration is completed.'
                    : 'No matching order payment records found.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-[#EFE6DF] text-left text-[#75645E]">
                        <th className="py-2 pr-3">Order #</th>
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 pr-3">Method</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2 pr-3">Payment Status</th>
                        <th className="py-2">Order Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((t) => (
                        <tr key={t.id} className="border-b border-[#F7EFE9]">
                          <td className="py-2.5 pr-3 font-semibold text-[#800E30]">#{t.orderNumber}</td>
                          <td className="py-2.5 pr-3">
                            <div>{t.customerName}</div>
                            <div className="text-[11px] text-[#75645E]">{t.customerEmail}</div>
                          </td>
                          <td className="py-2.5 pr-3">{t.paymentMethod}</td>
                          <td className="py-2.5 pr-3 font-bold tabular-nums">{formatINR(t.amount)}</td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded-full bg-[#FAEEE7] text-[#800E30] text-[10.5px] font-semibold">
                              {t.paymentStatus}
                            </span>
                          </td>
                          <td className="py-2.5">{t.orderStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {txTotalPages > 1 && (
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={txPage <= 1}
                    onClick={() => void loadTransactions(txPage - 1)}
                    className="px-3 py-1 rounded border bg-white disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <span>Page {txPage} / {txTotalPages}</span>
                  <button
                    type="button"
                    disabled={txPage >= txTotalPages}
                    onClick={() => void loadTransactions(txPage + 1)}
                    className="px-3 py-1 rounded border bg-white disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'methods' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="aarini-card p-5 space-y-2 bg-[#FFFDFB]">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#800E30]">Cash on Delivery (COD)</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5E8] text-[#8A5A17] font-bold">Disabled for new orders</span>
                </div>
                <p className="text-[#4B3138] leading-relaxed">
                  Cash-on-delivery orders are blocked at checkout. Older COD transactions remain visible for reconciliation.
                </p>
              </div>
              <div className="aarini-card p-5 space-y-2 bg-[#FFFBF6]">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#800E30]">Razorpay (UPI / Cards / Netbanking)</h3>
                  <span className={`px-2.5 py-0.5 rounded-full font-bold ${rzp.enabled ? 'bg-[#EEF9F1] text-[#1F6E3D]' : 'bg-[#FFF5E8] text-[#8A5A17]'}`}>{rzp.enabled ? 'Active on Checkout' : 'Setup Required'}</span>
                </div>
                <p className="text-[#4B3138] leading-relaxed">
                  Checkout opens Razorpay’s hosted payment window. UPI options depend on the payment methods enabled for this account.
                </p>
              </div>
            </div>
          )}

          {(tab === 'razorpay' || tab === 'settings') && (
            <form onSubmit={handleSaveRazorpay} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
              <div className="lg:col-span-7 aarini-card p-5 space-y-4 bg-[#FFFDFB]">
                <div className="p-3.5 rounded-xl bg-[#FCF7F2] border border-[#E5D1BA] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[#800E30]">Enable Razorpay checkout</div>
                    <div className="text-[11px] text-[#6B535A]">
                      Checkout turns on after a Key ID and Key Secret are saved.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={rzpForm.enabled}
                    onChange={(e) => setRzpForm({ ...rzpForm, enabled: e.target.checked })}
                    className="w-4 h-4 accent-[#800E30]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Environment Mode</label>
                    <select
                      value={rzpForm.mode}
                      onChange={(e) => setRzpForm({ ...rzpForm, mode: e.target.value })}
                      className="aarini-input text-xs"
                    >
                      <option value="test">Test / Sandbox Mode (rzp_test_)</option>
                      <option value="live">Live Mode (rzp_live_)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Currency &amp; Capture</label>
                    <div className="flex gap-2">
                      <select
                        value={rzpForm.currency}
                        onChange={(e) => setRzpForm({ ...rzpForm, currency: e.target.value })}
                        className="aarini-input text-xs"
                      >
                        <option value="INR">INR (₹)</option>
                      </select>
                      <select
                        value={rzpForm.captureMethod}
                        onChange={(e) => setRzpForm({ ...rzpForm, captureMethod: e.target.value })}
                        className="aarini-input text-xs"
                      >
                        <option value="automatic">Auto Capture</option>
                        <option value="manual">Manual Capture</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Razorpay Key ID</label>
                  <input
                    value={rzpForm.keyId}
                    onChange={(e) => setRzpForm({ ...rzpForm, keyId: e.target.value })}
                    placeholder="rzp_test_xxxxxxxxxxxxxx"
                    className="aarini-input text-xs font-mono"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Razorpay Merchant ID</label>
                    <input
                      value={rzpForm.merchantId}
                      onChange={(e) => setRzpForm({ ...rzpForm, merchantId: e.target.value })}
                      placeholder="Merchant ID"
                      className="aarini-input text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Razorpay Route Linked Account ID</label>
                    <input
                      value={rzpForm.linkedAccountId}
                      onChange={(e) => setRzpForm({ ...rzpForm, linkedAccountId: e.target.value })}
                      placeholder="acc_…"
                      className="aarini-input text-xs font-mono"
                    />
                  </div>
                </div>

                <p className="text-[10px] text-[#75645E]">Merchant ID is reference information. Route transfers use the linked account ID and account share percentage, if enabled.</p>

                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Route account share (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.01"
                    value={rzpForm.routeTransferPercent}
                    onChange={(e) => setRzpForm({ ...rzpForm, routeTransferPercent: e.target.value })}
                    placeholder="Leave blank to disable split payouts"
                    className="aarini-input text-xs"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-[#5B4048]">Razorpay Key Secret (AES-256 Encrypted)</label>
                    {rzp.hasKeySecret && <span className="text-[#1F6E3D] font-semibold">Saved {rzp.keySecretMasked}</span>}
                  </div>
                  <input
                    type="password"
                    value={rzpForm.keySecret}
                    onChange={(e) => setRzpForm({ ...rzpForm, keySecret: e.target.value, clearKeySecret: false })}
                    placeholder={rzp.hasKeySecret ? 'Leave blank to keep stored secret' : 'Enter Razorpay Key Secret'}
                    className="aarini-input text-xs font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-[#5B4048]">Webhook Secret</label>
                    {rzp.hasWebhookSecret && (
                      <span className="text-[#1F6E3D] font-semibold">Saved {rzp.webhookSecretMasked}</span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={rzpForm.webhookSecret}
                    onChange={(e) => setRzpForm({ ...rzpForm, webhookSecret: e.target.value, clearWebhookSecret: false })}
                    placeholder={rzp.hasWebhookSecret ? 'Leave blank to keep stored webhook secret' : 'Enter Webhook Secret'}
                    className="aarini-input text-xs font-mono"
                  />
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-[#3B232A]">
                  <input
                    type="checkbox"
                    checked={rzpForm.webhookEnabled}
                    onChange={(e) => setRzpForm({ ...rzpForm, webhookEnabled: e.target.checked })}
                    className="accent-[#800E30]"
                  />
                  <span>Enable webhook signature configuration readiness</span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={saving || testingRazorpay}
                    className="aarini-btn-primary px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : 'Save Razorpay Configuration'}
                  </button>
                  <button
                    type="button"
                    disabled={!rzp.hasKeySecret || saving || testingRazorpay}
                    onClick={() => void handleTestRazorpay()}
                    className="aarini-btn-soft px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {testingRazorpay ? 'Checking…' : 'Test Saved Credentials'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 aarini-card p-5 space-y-3 bg-[#FFFBF6]">
                <h3 className="font-serif text-base font-bold text-[#800E30] flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[#D4A15A]" /> Security Guarantees
                </h3>
                <ul className="space-y-2 text-[#4B3138] leading-relaxed list-disc pl-4">
                  <li>Razorpay Key Secret and Webhook Secret are encrypted at rest and never exposed in any customer API or storefront bundle.</li>
                  <li>Online checkout uses the Razorpay hosted payment window. UPI apps such as Google Pay and PhonePe appear only when enabled for this Razorpay account.</li>
                  <li>Route transfers use the configured account share percentage. Leave it blank to collect all funds in the merchant account.</li>
                  <li>Webhook URL: <code>{window.location.origin}/api/v1/payments/webhook</code></li>
                </ul>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
};
