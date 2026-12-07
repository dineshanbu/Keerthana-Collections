import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Briefcase,
  Check,
  Edit2,
  Home,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import type { Address } from '../../types';
import {
  INDIAN_STATES_AND_UTS,
  getIndianStateFromPincode,
  normalizeIndianState,
} from '../../utils/address';

type AddressType = 'Home' | 'Work' | 'Other';

interface FormValues {
  addressType: AddressType;
  customLabel: string;
  fullName: string;
  phone: string;
  pincode: string;
  addressLine1: string;
  addressLine2: string;
  landmark: string;
  city: string;
  state: string;
  isDefault: boolean;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

const EMPTY_FORM: FormValues = {
  addressType: 'Home',
  customLabel: '',
  fullName: '',
  phone: '',
  pincode: '',
  addressLine1: '',
  addressLine2: '',
  landmark: '',
  city: '',
  state: '',
  isDefault: false,
};

function resolveAddressType(label?: string | null): { addressType: AddressType; customLabel: string } {
  const clean = String(label || 'Home').trim();
  const lower = clean.toLowerCase();
  if (lower === 'home') return { addressType: 'Home', customLabel: '' };
  if (lower === 'work' || lower === 'office') return { addressType: 'Work', customLabel: '' };
  return { addressType: 'Other', customLabel: clean === 'Other' ? '' : clean };
}

function getAddressIcon(label?: string | null) {
  const lower = String(label || 'Home').trim().toLowerCase();
  if (lower === 'home') return <Home className="w-4 h-4" strokeWidth={1.9} />;
  if (lower === 'work' || lower === 'office') return <Briefcase className="w-4 h-4" strokeWidth={1.9} />;
  return <MapPin className="w-4 h-4" strokeWidth={1.9} />;
}

export function AddressBook({ onCountChange }: { onCountChange?: (n: number) => void }) {
  const { showToast, setMobileSheetOpen } = useApp();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormValues>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/auth/addresses');
      const list = (data?.addresses || []) as Address[];
      setAddresses(list);
      onCountChange?.(list.length);
    } catch {
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const anyOverlayOpen = sheetOpen || Boolean(deleteTarget);
    setMobileSheetOpen(anyOverlayOpen);
    document.body.style.overflow = anyOverlayOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [sheetOpen, deleteTarget, setMobileSheetOpen]);

  const openAddForm = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 });
    setFieldErrors({});
    setFormError('');
    setSheetOpen(true);
  };

  const openEditForm = (addr: Address) => {
    const resolved = resolveAddressType(addr.label);
    setEditingId(addr.id);
    setForm({
      addressType: resolved.addressType,
      customLabel: resolved.customLabel,
      fullName: addr.fullName || '',
      phone: addr.phone || '',
      pincode: addr.pincode || '',
      addressLine1: addr.addressLine1 || '',
      addressLine2: addr.addressLine2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      isDefault: Boolean(addr.isDefault),
    });
    setFieldErrors({});
    setFormError('');
    setSheetOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setSheetOpen(false);
    setEditingId(null);
    setFieldErrors({});
    setFormError('');
  };

  const updateField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
    if (formError) setFormError('');
  };

  const validateForm = (): boolean => {
    const nextErrors: FieldErrors = {};
    if (form.addressType === 'Other' && form.customLabel.trim().length > 40) {
      nextErrors.customLabel = 'Keep label under 40 characters.';
    }
    if (form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter recipient full name.';
    }
    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      nextErrors.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      nextErrors.pincode = 'Enter a valid 6-digit PIN code.';
    }
    if (!form.addressLine1.trim()) {
      nextErrors.addressLine1 = 'Enter house, flat, or building details.';
    }
    if (!form.city.trim()) {
      nextErrors.city = 'Enter city name.';
    }
    if (!form.state.trim()) {
      nextErrors.state = 'Enter state name.';
    }
    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!validateForm()) return;

    const resolvedLabel =
      form.addressType === 'Other'
        ? form.customLabel.trim() || 'Other'
        : form.addressType;

    const payload = {
      label: resolvedLabel,
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      pincode: form.pincode.trim(),
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim() || undefined,
      landmark: form.landmark.trim() || undefined,
      city: form.city.trim(),
      state: normalizeIndianState(form.state, form.pincode),
      country: 'India',
      isDefault: form.isDefault,
    };

    setSaving(true);
    setFormError('');
    try {
      if (editingId !== null) {
        await api.put(`/auth/addresses/${editingId}`, payload);
        showToast('Delivery address updated.', 'success');
      } else {
        await api.post('/auth/addresses', payload);
        showToast('Delivery address saved.', 'success');
      }
      setSheetOpen(false);
      setEditingId(null);
      await load();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || 'Unable to save address. Please check your details.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deletingId !== null) return;
    const targetId = deleteTarget.id;
    setDeletingId(targetId);
    try {
      await api.delete(`/auth/addresses/${targetId}`);
      showToast('Address removed.', 'info');
      setDeleteTarget(null);
      await load();
    } catch {
      showToast('Unable to remove address.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const setDefault = async (id: number) => {
    try {
      await api.patch(`/auth/addresses/${id}/default`);
      showToast('Default delivery address updated.', 'success');
      await load();
    } catch {
      showToast('Unable to update default address.', 'error');
    }
  };

  const inputBaseClass =
    'mt-1.5 w-full h-12 sm:h-11 px-3.5 rounded-[11px] bg-white border border-[#DEC9C3] text-[16px] sm:text-sm text-[#2D181E] placeholder:text-[#9A858B] focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/15 transition-colors';

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE3DB]">
        <div className="flex items-center gap-2.5">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#800E30]">
            My Addresses
          </h2>
          <span
            data-address-count={addresses.length}
            className="inline-flex items-center justify-center min-w-[26px] h-6 px-2 rounded-full bg-[#FAEEE7] border border-[#E5C9BE] text-xs font-bold text-[#800E30] tabular-nums"
          >
            {addresses.length}
          </span>
        </div>

        {addresses.length > 0 && (
          <button
            type="button"
            data-add-address-btn="true"
            onClick={openAddForm}
            className="h-10 px-4 rounded-[11px] bg-[#800E30] hover:bg-[#660925] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Address</span>
          </button>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="h-36 rounded-[15px] aarini-skeleton" />
          <div className="h-36 rounded-[15px] aarini-skeleton hidden md:block" />
        </div>
      ) : addresses.length === 0 ? (
        <div
          data-address-empty-state="true"
          className="rounded-[16px] bg-white border border-[#E5D1BA] shadow-[0_5px_18px_rgba(90,45,25,0.07)] px-5 py-7 sm:p-8 text-center space-y-3.5"
        >
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FAEEE7] border border-[#EBD2C7] text-[#800E30] flex items-center justify-center">
            <MapPin className="w-6 h-6" strokeWidth={1.9} />
          </div>
          <div className="space-y-1">
            <h3 className="font-serif text-lg sm:text-xl font-bold text-[#2D181E]">
              No saved addresses yet
            </h3>
            <p className="text-[13px] text-[#6B535A] max-w-xs mx-auto leading-relaxed">
              Add your home or gifting address for faster saree delivery at checkout.
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              data-add-address-btn="true"
              onClick={openAddForm}
              className="w-full sm:w-auto sm:min-w-[220px] h-11 px-5 rounded-[12px] bg-[#800E30] hover:bg-[#660925] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Address</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {addresses.map((a) => (
            <article
              key={a.id}
              data-address-card="true"
              className="rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_4px_14px_rgba(90,45,25,0.06)] p-4 sm:p-5 flex flex-col justify-between gap-3.5"
            >
              <div className="space-y-2">
                {/* Card Top Badges */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAEEE7] border border-[#EBD2C7] text-xs font-semibold text-[#800E30]">
                    {getAddressIcon(a.label)}
                    <span>{a.label || 'Home'}</span>
                  </span>

                  {a.isDefault && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#800E30] text-white text-[11px] font-semibold">
                      <Check className="w-3 h-3" strokeWidth={2.5} />
                      <span>Default Address</span>
                    </span>
                  )}
                </div>

                {/* Recipient & Address */}
                <div className="space-y-1 pt-0.5">
                  <div className="font-semibold text-[15px] text-[#2D181E] leading-snug">
                    {a.fullName}
                  </div>
                  <p className="text-[13px] text-[#5B4048] leading-relaxed">
                    {a.addressLine1}
                    {a.addressLine2 ? `, ${a.addressLine2}` : ''}
                    {a.landmark ? `, Near ${a.landmark}` : ''}
                    <br />
                    {a.city}, {a.state} – <span className="font-semibold text-[#3B232A]">{a.pincode}</span>
                  </p>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B3138] pt-0.5 tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-[#800E30]" />
                    <span>{a.phone}</span>
                  </div>
                </div>
              </div>

              {/* Card Actions */}
              <div className="pt-3 border-t border-[#EFE3DB] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-edit-address-btn={a.id}
                  onClick={() => openEditForm(a)}
                  className="px-3 py-1.5 rounded-[10px] border border-[#DEC9C3] bg-white hover:bg-[#FAEEE7] text-[#800E30] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {!a.isDefault && (
                  <button
                    type="button"
                    data-default-address-btn={a.id}
                    onClick={() => void setDefault(a.id)}
                    className="px-3 py-1.5 rounded-[10px] border border-[#E5D1BA] bg-[#FAEEE7]/75 hover:bg-[#FAEEE7] text-[#800E30] text-xs font-semibold transition-colors"
                  >
                    Set as Default
                  </button>
                )}

                <button
                  type="button"
                  data-delete-address-btn={a.id}
                  onClick={() => setDeleteTarget(a)}
                  className="ml-auto px-3 py-1.5 rounded-[10px] border border-[#F0D4D6] bg-white hover:bg-[#FFE9EA] text-[#B3263A] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Address Bottom Sheet / Modal */}
      <AnimatePresence>
        {sheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId !== null ? 'Edit delivery address' : 'Add new delivery address'}
            data-address-form-sheet="true"
            className="fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center sm:p-4"
          >
            <motion.button
              type="button"
              aria-label="Close address form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={closeForm}
              className="absolute inset-0 bg-[#2B151B]/50 backdrop-blur-[3px]"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-full sm:max-w-xl bg-[#FCF7F2] rounded-t-[24px] sm:rounded-[20px] border-t sm:border border-[#E5D1BA] shadow-[0_-12px_36px_rgba(65,20,28,0.24)] sm:shadow-2xl max-h-[92dvh] sm:max-h-[88vh] flex flex-col overflow-hidden"
            >
              {/* Drag indicator mobile */}
              <div className="sm:hidden w-10 h-1 rounded-full bg-[#D8BFA9] mx-auto mt-2.5 mb-0.5 shrink-0" />

              {/* Sheet Header */}
              <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#EFE3DB] bg-[#FFFBF6] shrink-0">
                <div>
                  <h3 className="font-serif text-lg sm:text-xl font-bold text-[#800E30]">
                    {editingId !== null ? 'Edit Delivery Address' : 'Add New Address'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-[#75645E]">
                    Enter complete recipient and delivery details below
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close form"
                  className="w-9 h-9 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center hover:bg-[#F3DED3] shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Scrollable Form */}
              <form id="address-sheet-form" onSubmit={handleSave} noValidate className="flex flex-col min-h-0 flex-1">
                <div className="overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
                  {/* Address Type Selector */}
                  <div>
                    <span className="block text-xs font-semibold text-[#5B4048] mb-2">
                      Address Type
                    </span>
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          { type: 'Home', icon: <Home className="w-4 h-4" /> },
                          { type: 'Work', icon: <Briefcase className="w-4 h-4" /> },
                          { type: 'Other', icon: <MapPin className="w-4 h-4" /> },
                        ] as { type: AddressType; icon: React.ReactNode }[]
                      ).map((opt) => {
                        const selected = form.addressType === opt.type;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            data-address-type-option={opt.type}
                            onClick={() => updateField('addressType', opt.type)}
                            className={`h-11 rounded-[11px] border text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all ${
                              selected
                                ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30] font-semibold ring-1 ring-[#800E30]/25'
                                : 'bg-white border-[#E5D1BA] text-[#4B3138] hover:border-[#C9A8AE]'
                            }`}
                          >
                            {opt.icon}
                            <span>{opt.type}</span>
                          </button>
                        );
                      })}
                    </div>

                    {form.addressType === 'Other' && (
                      <div className="mt-2.5">
                        <label className="block text-xs font-semibold text-[#5B4048]">
                          Custom Address Label
                          <input
                            type="text"
                            name="customLabel"
                            value={form.customLabel}
                            onChange={(e) => updateField('customLabel', e.target.value)}
                            placeholder="e.g. Parents' Home, Boutique Studio"
                            className={inputBaseClass}
                          />
                        </label>
                        {fieldErrors.customLabel && (
                          <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.customLabel}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Recipient Full Name */}
                  <div>
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      Recipient Full Name *
                      <input
                        type="text"
                        name="fullName"
                        autoComplete="name"
                        value={form.fullName}
                        onChange={(e) => updateField('fullName', e.target.value)}
                        placeholder="e.g. Meenakshi Sundaram"
                        className={inputBaseClass}
                      />
                    </label>
                    {fieldErrors.fullName && (
                      <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.fullName}</p>
                    )}
                  </div>

                  {/* Mobile Number & PIN Code */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Mobile Number *
                        <input
                          type="tel"
                          inputMode="tel"
                          name="phone"
                          autoComplete="tel"
                          value={form.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          placeholder="+91 98765 43210"
                          className={inputBaseClass}
                        />
                      </label>
                      {fieldErrors.phone && (
                        <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.phone}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        PIN Code *
                        <input
                          type="text"
                          inputMode="numeric"
                          name="pincode"
                          maxLength={6}
                          autoComplete="postal-code"
                          value={form.pincode}
                          onChange={(e) => {
                            const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
                            updateField('pincode', pin);
                            if (pin.length === 6) {
                              const suggestedState = getIndianStateFromPincode(pin);
                              if (suggestedState) {
                                setForm((prev) => ({
                                  ...prev,
                                  state:
                                    !prev.state.trim() ||
                                    normalizeIndianState(prev.state, pin) !== prev.state.trim()
                                      ? suggestedState
                                      : prev.state,
                                }));
                              }
                            }
                          }}
                          placeholder="6-digit PIN code"
                          className={inputBaseClass}
                        />
                      </label>
                      {fieldErrors.pincode && (
                        <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.pincode}</p>
                      )}
                    </div>
                  </div>

                  {/* House / Flat / Building */}
                  <div>
                    <label className="block text-xs font-semibold text-[#5B4048]">
                      House / Flat / Building *
                      <input
                        type="text"
                        name="addressLine1"
                        autoComplete="address-line1"
                        value={form.addressLine1}
                        onChange={(e) => updateField('addressLine1', e.target.value)}
                        placeholder="Flat No, House Name, Floor, Building"
                        className={inputBaseClass}
                      />
                    </label>
                    {fieldErrors.addressLine1 && (
                      <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.addressLine1}</p>
                    )}
                  </div>

                  {/* Street / Area / Landmark */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Street / Area
                        <input
                          type="text"
                          name="addressLine2"
                          autoComplete="address-line2"
                          value={form.addressLine2}
                          onChange={(e) => updateField('addressLine2', e.target.value)}
                          placeholder="Street, Colony or Locality"
                          className={inputBaseClass}
                        />
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Landmark (Optional)
                        <input
                          type="text"
                          name="landmark"
                          value={form.landmark}
                          onChange={(e) => updateField('landmark', e.target.value)}
                          placeholder="Near Temple, Park, etc."
                          className={inputBaseClass}
                        />
                      </label>
                    </div>
                  </div>

                  {/* City & State (2-Column Row) */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        City *
                        <input
                          type="text"
                          name="city"
                          autoComplete="address-level2"
                          value={form.city}
                          onChange={(e) => updateField('city', e.target.value)}
                          placeholder="Chennai"
                          className={inputBaseClass}
                        />
                      </label>
                      {fieldErrors.city && (
                        <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.city}</p>
                      )}
                    </div>

                    <div>
                      <input type="hidden" name="country" autoComplete="country-name" value="India" />
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        State *
                        <select
                          name="state"
                          autoComplete="off"
                          value={normalizeIndianState(form.state, form.pincode)}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={inputBaseClass}
                        >
                          <option value="">Select State / UT</option>
                          {INDIAN_STATES_AND_UTS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </label>
                      {fieldErrors.state && (
                        <p className="mt-1 text-xs font-medium text-[#B3263A]">{fieldErrors.state}</p>
                      )}
                    </div>
                  </div>

                  {/* Set as Default Delivery Address */}
                  <label className="flex items-center gap-3 rounded-[12px] bg-[#FAEEE7]/65 border border-[#EBD9CF] px-3.5 py-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.isDefault}
                      onChange={(e) => updateField('isDefault', e.target.checked)}
                      className="w-4.5 h-4.5 accent-[#800E30] rounded shrink-0"
                    />
                    <span className="text-[13px] font-medium text-[#3B232A]">
                      Set as Default Delivery Address
                    </span>
                  </label>

                  {formError && (
                    <div
                      role="alert"
                      className="rounded-[11px] bg-[#FFE4E4] border border-[#F4BCBC] px-3.5 py-2.5 text-xs font-semibold text-[#9E1C2D]"
                    >
                      {formError}
                    </div>
                  )}
                </div>

                {/* Sticky Sheet Actions */}
                <div className="px-4 sm:px-6 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom))] sm:pb-4 bg-[#FFFBF6] border-t border-[#EFE3DB] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeForm}
                    className="w-full sm:w-auto sm:min-w-[110px] h-11 px-4 rounded-[12px] border border-[#DEC9C3] bg-white hover:bg-[#FAEEE7] text-[#4B3138] text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    data-save-address-btn="true"
                    className="w-full sm:w-auto sm:min-w-[165px] h-11 px-5 rounded-[12px] bg-[#800E30] hover:bg-[#660925] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {saving
                        ? 'Saving…'
                        : editingId !== null
                        ? 'Update Address'
                        : 'Save Address'}
                    </span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Dialog */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm delete address"
            data-delete-address-dialog="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.button
              type="button"
              aria-label="Cancel address removal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => (deletingId === null ? setDeleteTarget(null) : undefined)}
              className="absolute inset-0 bg-[#2B151B]/50 backdrop-blur-[3px]"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              className="relative w-full max-w-sm rounded-[18px] bg-[#FCF7F2] border border-[#E5D1BA] shadow-2xl p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <h3 className="font-serif text-lg font-bold text-[#800E30]">
                  Remove Saved Address?
                </h3>
                <p className="text-[13px] text-[#5B4048] leading-relaxed">
                  Are you sure you want to delete{' '}
                  <strong className="text-[#2D181E]">{deleteTarget.label || 'this'}</strong> address
                  for <strong className="text-[#2D181E]">{deleteTarget.fullName}</strong>?
                </p>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  disabled={deletingId !== null}
                  onClick={() => setDeleteTarget(null)}
                  className="w-full sm:w-auto h-10 px-4 rounded-[11px] border border-[#DEC9C3] bg-white hover:bg-[#FAEEE7] text-xs font-semibold text-[#4B3138]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingId !== null}
                  data-confirm-delete-btn="true"
                  onClick={() => void confirmDelete()}
                  className="w-full sm:w-auto h-10 px-4 rounded-[11px] bg-[#B3263A] hover:bg-[#8E1B2B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  {deletingId !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{deletingId !== null ? 'Removing…' : 'Delete Address'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
