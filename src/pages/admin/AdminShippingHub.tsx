import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { api, formatINR } from '../../services/api';

interface ShippingSettingsState {
  freeShippingEnabled: boolean;
  freeShippingThreshold: number;
  standardShippingCharge: number;
  expressShippingCharge: number;
  sameDayShippingCharge: number;
  currency: string;
  estimatedDeliveryText: string;
  applyThresholdAfterDiscount: boolean;
  returnsEnabled: boolean;
  returnPeriodDays: number;
  returnPolicySummary: string;
}

interface DeliveryZoneRow {
  id: number;
  name: string;
  statesOrPrefixes: string;
  chargeOverride: number | null;
  freeShippingAvailable: boolean;
  estimatedDays: string;
  isActive: boolean;
}

interface AdminShippingHubProps {
  mode: 'shipping' | 'return_policy';
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onChanged?: () => void;
}

export const AdminShippingHub: React.FC<AdminShippingHubProps> = ({ mode, showToast, onChanged }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<ShippingSettingsState>({
    freeShippingEnabled: true,
    freeShippingThreshold: 2500,
    standardShippingCharge: 149,
    expressShippingCharge: 199,
    sameDayShippingCharge: 299,
    currency: 'INR',
    estimatedDeliveryText: '4–6 Business Days across India',
    applyThresholdAfterDiscount: true,
    returnsEnabled: true,
    returnPeriodDays: 7,
    returnPolicySummary: '7-day easy returns & exchanges on unworn sarees with original silk mark tags.',
  });
  const [zones, setZones] = useState<DeliveryZoneRow[]>([]);

  // New zone form
  const [zoneName, setZoneName] = useState('');
  const [zonePins, setZonePins] = useState('');
  const [zoneCharge, setZoneCharge] = useState('');
  const [zoneDays, setZoneDays] = useState('3–5 business days');
  const [zoneFreeAvail, setZoneFreeAvail] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/shipping/settings');
      if (data?.success && data.settings) {
        setSettings({
          freeShippingEnabled: Boolean(data.settings.freeShippingEnabled),
          freeShippingThreshold: Number(data.settings.freeShippingThreshold ?? 2500),
          standardShippingCharge: Number(data.settings.standardShippingCharge ?? 149),
          expressShippingCharge: Number(data.settings.expressShippingCharge ?? 199),
          sameDayShippingCharge: Number(data.settings.sameDayShippingCharge ?? 299),
          currency: data.settings.currency || 'INR',
          estimatedDeliveryText: data.settings.estimatedDeliveryText || '',
          applyThresholdAfterDiscount: Boolean(data.settings.applyThresholdAfterDiscount),
          returnsEnabled: Boolean(data.settings.returnsEnabled),
          returnPeriodDays: Number(data.settings.returnPeriodDays ?? 7),
          returnPolicySummary: data.settings.returnPolicySummary || '',
        });
        setZones(data.zones || []);
      }
    } catch {
      showToast('Unable to load shipping & return configuration.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/admin/shipping/settings', settings);
      if (data?.success) {
        showToast(data.message || 'Settings saved successfully.', 'success');
        await loadData();
        onChanged?.();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim() || !zonePins.trim()) return;
    try {
      await api.post('/admin/shipping/zones', {
        name: zoneName.trim(),
        statesOrPrefixes: zonePins.trim(),
        chargeOverride: zoneCharge === '' ? null : Number(zoneCharge),
        estimatedDays: zoneDays.trim() || '4–6 business days',
        freeShippingAvailable: zoneFreeAvail,
        isActive: true,
      });
      setZoneName('');
      setZonePins('');
      setZoneCharge('');
      await loadData();
      showToast('Delivery zone added.', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not add delivery zone.', 'error');
    }
  };

  const handleToggleZone = async (z: DeliveryZoneRow) => {
    try {
      await api.put(`/admin/shipping/zones/${z.id}`, { isActive: !z.isActive });
      await loadData();
    } catch {
      showToast('Unable to toggle delivery zone.', 'error');
    }
  };

  const handleDeleteZone = async (id: number) => {
    try {
      await api.delete(`/admin/shipping/zones/${id}`);
      await loadData();
      showToast('Delivery zone removed.', 'success');
    } catch {
      showToast('Unable to remove delivery zone.', 'error');
    }
  };

  if (mode === 'return_policy') {
    return (
      <div className="space-y-6 max-w-3xl">
        <form onSubmit={handleSaveSettings} className="aarini-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-[#EFE6DF] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-[#D4A353]" /> Return & Exchange Policy Settings
              </h2>
              <p className="text-xs text-[#6B535A] mt-0.5">
                Controls storefront badges, the Announcement Bar{' '}
                <code className="bg-[#FDF4EF] px-1 rounded">{'{{return_days}}'}</code> token, and strict backend return window enforcement.
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-[#D4A353] shrink-0" />
          </div>

          <label className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-[#7A0E2E]">Enable Customer Returns & Exchanges</div>
              <div className="text-xs text-[#6B535A]">
                When disabled, return requests are blocked on the API and return claims auto-hide from announcements.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.returnsEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, returnsEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#7A0E2E]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5B4048] mb-1">
                Return Eligibility Window (Days)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={settings.returnPeriodDays}
                onChange={(e) => setSettings((s) => ({ ...s, returnPeriodDays: Number(e.target.value || 0) }))}
                className="aarini-input text-sm"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[7, 10, 14, 30].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, returnPeriodDays: days }))}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      settings.returnPeriodDays === days
                        ? 'bg-[#7A0E2E] text-white border-[#7A0E2E]'
                        : 'bg-white text-[#5B4048] border-[#E5D4C8]'
                    }`}
                  >
                    {days} Days
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFDFB] border border-[#EFE6DF] p-3.5 text-xs text-[#5B4048] space-y-1">
              <div className="font-semibold text-[#7A0E2E]">Active Policy Preview</div>
              <p>
                {settings.returnsEnabled
                  ? `Customers can request returns/exchanges within ${settings.returnPeriodDays} days of delivery/order.`
                  : 'Returns & exchanges are currently closed.'}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5B4048] mb-1">Return Policy Summary</label>
            <textarea
              rows={3}
              value={settings.returnPolicySummary}
              onChange={(e) => setSettings((s) => ({ ...s, returnPolicySummary: e.target.value }))}
              className="aarini-input text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving || loading}
            className="aarini-btn-primary px-6 py-2.5 text-xs font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Return Policy'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSaveSettings} className="lg:col-span-6 aarini-card p-5 space-y-4">
          <div className="border-b border-[#EFE6DF] pb-3">
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#D4A353]" /> Shipping & Free Delivery Rules
            </h2>
            <p className="text-xs text-[#6B535A] mt-0.5">
              Authoritative server-side pricing for Cart, Mini-Cart progress bar, Checkout, Orders, and Invoices.
            </p>
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] cursor-pointer">
            <div>
              <div className="text-xs font-bold text-[#7A0E2E]">Enable Free Shipping Threshold</div>
              <div className="text-[11px] text-[#6B535A]">
                Grant ₹0 Standard Delivery automatically at or above threshold.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.freeShippingEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, freeShippingEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#7A0E2E]"
            />
          </label>

          {!settings.freeShippingEnabled && Number(settings.standardShippingCharge) === 0 && (
            <div className="rounded-xl bg-[#FEF4E6] border border-[#F5D6AA] p-3 text-xs text-[#8C4A00] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Free Shipping is disabled and Standard Shipping Charge is ₹0, so all orders will still compute ₹0 shipping. Set a Standard Shipping Charge (e.g. ₹149) below.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">
                Free Shipping Threshold (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                disabled={!settings.freeShippingEnabled}
                value={settings.freeShippingThreshold}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, freeShippingThreshold: Number(e.target.value || 0) }))
                }
                className="aarini-input text-xs disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">
                Standard Shipping Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={settings.standardShippingCharge}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, standardShippingCharge: Number(e.target.value || 0) }))
                }
                className="aarini-input text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">
                Express Courier Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={settings.expressShippingCharge}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, expressShippingCharge: Number(e.target.value || 0) }))
                }
                className="aarini-input text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#5B4048] mb-1">
                Same-Day / Priority Charge (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={settings.sameDayShippingCharge}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, sameDayShippingCharge: Number(e.target.value || 0) }))
                }
                className="aarini-input text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5B4048] mb-1">
              Estimated Standard Delivery Window
            </label>
            <input
              value={settings.estimatedDeliveryText}
              onChange={(e) => setSettings((s) => ({ ...s, estimatedDeliveryText: e.target.value }))}
              placeholder="e.g. 4–6 Business Days across India"
              className="aarini-input text-xs"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#3B232A] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.applyThresholdAfterDiscount}
              onChange={(e) => setSettings((s) => ({ ...s, applyThresholdAfterDiscount: e.target.checked }))}
              className="accent-[#7A0E2E]"
            />
            <span>Evaluate free shipping threshold on net subtotal after coupon discount</span>
          </label>

          <div className="rounded-xl bg-[#FFFBF6] border border-[#EFE6DF] p-3 text-[11px] text-[#5B4048]">
            <strong className="text-[#7A0E2E]">Rule Summary:</strong>{' '}
            {settings.freeShippingEnabled
              ? `Orders >= ${formatINR(settings.freeShippingThreshold)} receive FREE Standard Shipping; orders below are charged ${formatINR(settings.standardShippingCharge)}.`
              : `Free shipping is off. Standard shipping is flat ${formatINR(settings.standardShippingCharge)}.`}
          </div>

          <button
            type="submit"
            disabled={saving || loading}
            className="w-full aarini-btn-primary py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save Shipping Configuration'}
          </button>
        </form>

        {/* Right: Delivery Zones */}
        <div className="lg:col-span-6 space-y-5">
          <form onSubmit={handleAddZone} className="aarini-card p-5 space-y-3">
            <h3 className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#D4A353]" /> Regional Delivery Zones (Optional Overrides)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Zone Name *</label>
                <input
                  required
                  placeholder="e.g. Karnataka Metro, North East"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  className="aarini-input text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">States or Pincode Prefixes *</label>
                <input
                  required
                  placeholder="e.g. 560, Karnataka, KL"
                  value={zonePins}
                  onChange={(e) => setZonePins(e.target.value)}
                  className="aarini-input text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Flat Charge Override (₹, optional)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="Leave blank for global rate"
                  value={zoneCharge}
                  onChange={(e) => setZoneCharge(e.target.value)}
                  className="aarini-input text-xs"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Estimated Delivery</label>
                <input
                  value={zoneDays}
                  onChange={(e) => setZoneDays(e.target.value)}
                  className="aarini-input text-xs"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#3B232A] cursor-pointer">
              <input
                type="checkbox"
                checked={zoneFreeAvail}
                onChange={(e) => setZoneFreeAvail(e.target.checked)}
                className="accent-[#7A0E2E]"
              />
              <span>Allow free shipping eligibility in this zone</span>
            </label>
            <button type="submit" className="aarini-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Delivery Zone
            </button>
          </form>

          <div className="aarini-card p-5 space-y-2.5">
            <h3 className="font-serif text-base font-semibold text-[#7A0E2E]">Active Delivery Zones ({zones.length})</h3>
            {zones.length === 0 ? (
              <p className="text-xs text-[#6B535A]">Pan-India global shipping rules apply to all states and pincodes.</p>
            ) : (
              zones.map((z) => (
                <div key={z.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#7A0E2E]">{z.name}</div>
                    <div className="text-[11px] text-[#6B535A]">
                      Match: {z.statesOrPrefixes} •{' '}
                      {z.chargeOverride !== null ? `Override ${formatINR(z.chargeOverride)}` : 'Global Rate'} •{' '}
                      {z.estimatedDays}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleZone(z)}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        z.isActive ? 'bg-[#DDF1E2] text-[#1F6E3D]' : 'bg-[#F3ECE8] text-[#8C6D75]'
                      }`}
                    >
                      {z.isActive ? 'Active' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteZone(z.id)}
                      className="aarini-btn-outline p-1.5 text-[#B3263A]"
                      aria-label="Delete delivery zone"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
