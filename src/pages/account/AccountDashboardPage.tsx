import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Bell,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Edit3,
  Headphones,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import {
  CornerLotusArt,
  LotusMark,
  OrderStatusBadge,
  PageBanner,
  SAREE_ASSETS,
  SareeImage,
} from '../../components/common/BrandElements';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../../lib/firebase';
import { requestGoogleProfileAccessToken } from '../../lib/googleProfileSync';
import type { Address, OrderDetail } from '../../types';
import { AddressBook } from './AddressBook';
import { CustomerNotificationsView } from './CustomerNotificationsView';

type AccountSection =
  | 'dashboard'
  | 'profile'
  | 'orders'
  | 'addresses'
  | 'notifications'
  | 'reviews'
  | 'returns'
  | 'support';

function getInitials(name: string): string {
  const parts = String(name || 'A').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function AccountDashboardPage({ initialSection = 'dashboard' }: { initialSection?: string }) {
  const section = (initialSection || 'dashboard') as AccountSection;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryOrderRef = searchParams.get('order') || '';
  const queryTopicRef = searchParams.get('topic') || '';
  const {
    user,
    authReady,
    wishlistIds,
    settings,
    logout,
    refreshProfile,
    addToCart,
    showToast,
    setMobileSheetOpen,
  } = useApp();

  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [accountNavOpen, setAccountNavOpen] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'all' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned'>('all');
  const [ordersVisibleCount, setOrdersVisibleCount] = useState(6);
  const [buyingAgainOrderId, setBuyingAgainOrderId] = useState<number | null>(null);
  const [prefs, setPrefs] = useState({
    orderUpdates: true,
    newCollections: true,
    exclusiveOffers: true,
    wishlistAlerts: true,
    newsletters: false,
    announcementPopups: true,
    accountSecurityAlerts: true,
    preferredChannel: 'Email & SMS',
  });
  const [loading, setLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [googleProfileSyncing, setGoogleProfileSyncing] = useState(false);
  const [message, setMessage] = useState('');

  // Return request form state
  const [retOrderNumber, setRetOrderNumber] = useState('');
  const [retType, setRetType] = useState<'Return' | 'Exchange'>('Return');
  const [retReason, setRetReason] = useState('');
  const [retDetails, setRetDetails] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => setAvatarFailed(false), [user?.avatarUrl]);

  const loadDashboardOverview = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [ordRes, addrRes] = await Promise.all([
        api.get('/orders'),
        api.get('/auth/addresses'),
      ]);
      setOrders(ordRes.data?.orders || []);
      setAddresses(addrRes.data?.addresses || []);
    } catch {
      // keep empty arrays
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadSectionData = useCallback(async () => {
    if (!user) return;
    setMessage('');
    if (section === 'dashboard') {
      await loadDashboardOverview();
      return;
    }
    if (section === 'addresses') return;
    if (section === 'profile') {
      try {
        const { data } = await api.get('/auth/me');
        if (data?.preferences) setPrefs(data.preferences);
      } catch {
        // ignore
      }
      return;
    }
    setLoading(true);
    try {
      const endpoint = section === 'reviews' ? '/auth/reviews' : `/${section}`;
      const { data } = await api.get(endpoint);
      if (section === 'orders') {
        const list = data.orders || [];
        setOrders(list);
        setRows(list);
      } else {
        setRows(data[section] || data.tickets || []);
      }
      if (section === 'returns') {
        const ordRes = await api.get('/orders');
        const ords: OrderDetail[] = ordRes.data?.orders || [];
        setOrders(ords);
        if (queryOrderRef && ords.some((o) => o.orderNumber === queryOrderRef)) {
          setRetOrderNumber(queryOrderRef);
        } else if (ords[0] && !retOrderNumber) {
          setRetOrderNumber(ords[0].orderNumber);
        }
      }
    } catch (err: any) {
      setMessage(err.response?.data?.error || 'Unable to load your account data.');
    } finally {
      setLoading(false);
    }
  }, [user, section, loadDashboardOverview, retOrderNumber]);

  useEffect(() => {
    void loadSectionData();
  }, [loadSectionData]);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/auth/avatar', formData);
      if (data?.success) {
        await refreshProfile();
        showToast('Profile photo updated!', 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not upload profile photo.', 'error');
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const syncGoogleProfile = async () => {
    if (googleProfileSyncing) return;
    setGoogleProfileSyncing(true);
    try {
      let accessToken = '';
      if (isFirebaseConfigured && auth?.currentUser) {
        const provider = new GoogleAuthProvider();
        provider.addScope('https://www.googleapis.com/auth/user.phonenumbers.read');
        provider.addScope('https://www.googleapis.com/auth/user.birthday.read');
        provider.addScope('https://www.googleapis.com/auth/user.gender.read');
        const result = await reauthenticateWithPopup(auth.currentUser, provider);
        accessToken = GoogleAuthProvider.credentialFromResult(result)?.accessToken || '';
      } else {
        const { data: config } = await api.get('/auth/google-config');
        if (!config?.googleClientId) throw new Error('Google OAuth Client ID is not configured for profile import.');
        accessToken = await requestGoogleProfileAccessToken(config.googleClientId);
      }
      if (!accessToken) throw new Error('Google did not provide permission to read profile details.');
      const { data } = await api.post('/auth/google-profile-sync', { accessToken });
      if (!data?.success) throw new Error(data?.error || 'Unable to import Google profile details.');
      await refreshProfile();
      const imported = data.imported || {};
      const fields = [imported.phone, imported.dateOfBirth, imported.gender, imported.avatarUrl].filter(Boolean).length;
      showToast(
        fields ? 'Available Google profile details imported.' : 'Google did not share these details. You can enter them below.',
        fields ? 'success' : 'info'
      );
    } catch (err: any) {
      showToast(err?.response?.data?.error || err?.message || 'Could not import Google profile details.', 'error');
    } finally {
      setGoogleProfileSyncing(false);
    }
  };

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProfile(true);
    setMessage('');
    try {
      await api.put('/auth/profile', Object.fromEntries(new FormData(event.currentTarget)));
      await api.put('/auth/preferences', prefs);
      await refreshProfile();
      showToast('Profile & preferences saved!', 'success');
      setMessage('Profile & notification preferences updated.');
    } catch (err: any) {
      setMessage(err.response?.data?.error || 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitReturnRequest(event: React.FormEvent) {
    event.preventDefault();
    if (!retOrderNumber || !retReason.trim()) return;
    setSubmittingReturn(true);
    try {
      await api.post('/returns', {
        orderNumber: retOrderNumber,
        requestType: retType,
        reason: retReason.trim(),
        details: retDetails.trim(),
      });
      setRetReason('');
      setRetDetails('');
      showToast(`${retType} request submitted!`, 'success');
      await loadSectionData();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to submit request.', 'error');
    } finally {
      setSubmittingReturn(false);
    }
  }

  const sidebarItems: {
    key: string;
    label: string;
    to: string;
    icon: React.ReactNode;
    activeKey?: string;
  }[] = [
    { key: 'dashboard', label: 'Dashboard', to: '/account', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'profile', label: 'Profile', to: '/account/profile', icon: <UserIcon className="w-4 h-4" /> },
    { key: 'orders', label: 'My Orders', to: '/account/orders', icon: <Package className="w-4 h-4" /> },
    { key: 'wishlist', label: 'Wishlist', to: '/wishlist', icon: <Heart className="w-4 h-4" /> },
    { key: 'addresses', label: 'Addresses', to: '/account/addresses', icon: <MapPin className="w-4 h-4" /> },
    { key: 'notifications', label: 'Notifications', to: '/account/notifications', icon: <Bell className="w-4 h-4" /> },
    { key: 'reviews', label: 'Reviews', to: '/account/reviews', icon: <Star className="w-4 h-4" /> },
    { key: 'returns', label: 'Returns & Refunds', to: '/account/returns', icon: <RotateCcw className="w-4 h-4" /> },
    { key: 'track', label: 'Track Order', to: '/track-order', icon: <Truck className="w-4 h-4" /> },
    { key: 'support', label: 'Customer Support', to: '/account/support', icon: <Headphones className="w-4 h-4" /> },
  ];

  const sectionMeta: Record<AccountSection, { title: string; subtitle: string }> = {
    dashboard: { title: 'My Account', subtitle: 'Manage your orders, wishlist, delivery addresses & rewards' },
    profile: { title: 'My Profile', subtitle: 'Update your personal details & communication preferences' },
    orders: { title: 'My Orders', subtitle: 'Review past purchases, invoices & shipment updates' },
    addresses: { title: 'Saved Addresses', subtitle: 'Manage your home, work, and gifting delivery addresses' },
    notifications: { title: 'Notifications', subtitle: 'Order alerts, dispatch updates & boutique announcements' },
    reviews: { title: 'My Reviews', subtitle: 'Track moderation status of your saree reviews' },
    returns: { title: 'Returns & Refunds', subtitle: 'Initiate a 7-day return or exchange and track status' },
    support: { title: 'Customer Support', subtitle: 'View your concierge inquiries & responses' },
  };

  const firstName = user?.fullName?.split(' ')[0] || 'Guest';
  const activeNavItem = sidebarItems.find((item) => item.key === section) || sidebarItems[0];

  useEffect(() => {
    setAccountNavOpen(false);
  }, [section]);

  useEffect(() => {
    setMobileSheetOpen(accountNavOpen);
    if (accountNavOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [accountNavOpen, setMobileSheetOpen]);

  const isNotificationsSubpage = section === 'notifications';

  return (
    <StoreLayout fullFooter>
      <div className="hidden lg:block">
        <PageBanner
          title={sectionMeta[section]?.title || 'My Account'}
          subtitle={sectionMeta[section]?.subtitle}
          imageUrl={SAREE_ASSETS.banarasiMaroon}
          align="left"
          compactMobile
          breadcrumb={[
            { label: 'Home', to: '/' },
            { label: 'My Account', to: section !== 'dashboard' ? '/account' : undefined },
            ...(section !== 'dashboard' ? [{ label: sectionMeta[section]?.title || section }] : []),
          ]}
        />
      </div>

      {!isNotificationsSubpage && (
        <div className="lg:hidden px-3.5 pt-3 pb-2 bg-[#FCF7F2] border-b border-[#EFE3DB]">
          <h1 className="text-[20px] font-semibold text-[#292020]">
            {sectionMeta[section]?.title || 'My Account'}
          </h1>
          <p className="text-[12px] text-[#75645E] truncate">
            {sectionMeta[section]?.subtitle}
          </p>
        </div>
      )}

      <div className={`max-w-[1320px] mx-auto px-3.5 sm:px-6 ${isNotificationsSubpage ? 'pt-3 pb-24 lg:py-8' : 'pt-4 pb-24 lg:py-8'}`}>
        {!authReady ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-3 h-96 aarini-card aarini-skeleton" />
            <div className="lg:col-span-9 space-y-4">
              <div className="h-36 aarini-card aarini-skeleton" />
              <div className="h-64 aarini-card aarini-skeleton" />
            </div>
          </div>
        ) : !user ? (
          <div className="aarini-card p-10 text-center space-y-4 max-w-lg mx-auto">
            <LotusMark className="w-9 h-6 mx-auto" />
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Sign In to Access Your Account</h2>
            <p className="text-sm text-[#6B535A]">
              View your orders, manage saved delivery addresses, track shipments, and access your rewards.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/login?redirect=/account" className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold">
                Sign In
              </Link>
              <Link to="/register" className="aarini-btn-outline px-6 py-2.5 text-sm font-semibold">
                Create Account
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
            {/* Left Vertical Sidebar (mobile nav card unmounted on notifications subpage for dedicated compact header) */}
            <aside className={isNotificationsSubpage ? 'hidden lg:block lg:col-span-3' : 'lg:col-span-3'}>
              {/* Mobile Compact Account Navigation Dropdown Card */}
              {!isNotificationsSubpage && (
              <div className="lg:hidden">
                <button
                  type="button"
                  data-account-nav-trigger="true"
                  aria-haspopup="dialog"
                  aria-expanded={accountNavOpen}
                  onClick={() => setAccountNavOpen(true)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_4px_14px_rgba(90,45,25,0.06)] active:scale-[0.99] transition-all text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#FAEEE7] border border-[#EBD2C7] text-[#800E30] flex items-center justify-center shrink-0">
                      {activeNavItem.icon}
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#75645E]">
                        My Account
                      </span>
                      <span className="block font-serif text-[17px] font-bold text-[#800E30] leading-snug truncate">
                        {activeNavItem.label}
                      </span>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center shrink-0">
                    <ChevronDown className="w-4 h-4" />
                  </span>
                </button>
              </div>
              )}

              {/* Desktop Sidebar Card */}
              <div className="hidden lg:block aarini-card p-3 space-y-1 sticky top-24">
                {sidebarItems.map((item) => {
                  const active = item.key === section;
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#7A0E2E] text-white font-semibold shadow-sm'
                          : 'text-[#3B232A] hover:bg-[#F8E7E3] hover:text-[#7A0E2E]'
                      }`}
                    >
                      <span className={active ? 'text-[#F6E1B7]' : 'text-[#7A0E2E]'}>{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  );
                })}

                <div className="pt-2 mt-2 border-t border-[#EFE6DF]">
                  <button
                    type="button"
                    onClick={() => void logout().then(() => navigate('/'))}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#B3263A] hover:bg-[#FFE4E4]/65 transition-colors text-left"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            </aside>

            {/* Right Main Panel */}
            <div className="lg:col-span-9 space-y-6">
              {/* ===== DASHBOARD OVERVIEW ===== */}
              {section === 'dashboard' && (
                <>
                  {/* Profile Summary Card */}
                  <div className="aarini-card p-4 sm:p-6 relative overflow-hidden bg-[#FFFDFB]">
                    <div className="absolute -right-6 -bottom-6 opacity-20 pointer-events-none">
                      <CornerLotusArt className="w-36 h-36" color="#D4A353" />
                    </div>
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
                      <div className="flex items-center gap-3.5 sm:gap-4">
                        <div className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0">
                          {user.avatarUrl && !avatarFailed ? (
                            <img
                              src={user.avatarUrl}
                              alt={user.fullName}
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarFailed(true)}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-[#D4A353]/60 shadow-sm"
                            />
                          ) : (
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-[#7A0E2E] to-[#56071E] text-[#F6E1B7] font-serif text-xl sm:text-2xl font-bold flex items-center justify-center border-2 border-[#D4A353]/60 shadow-sm">
                              {getInitials(user.fullName)}
                            </div>
                          )}
                          <input
                            ref={avatarInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={handleAvatarUpload}
                          />
                          <button
                            type="button"
                            disabled={uploadingAvatar}
                            onClick={() => avatarInputRef.current?.click()}
                            title="Upload profile photo"
                            className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white border border-[#DFD2CA] text-[#7A0E2E] hover:bg-[#F8E7E3] flex items-center justify-center shadow-sm"
                          >
                            <Camera className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1">
                          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#7A0E2E]">
                            Hello, {firstName}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#5B4048]">{user.email}</p>
                          {user.phone && (
                            <p className="text-xs text-[#6B535A]">{user.phone}</p>
                          )}
                          {(user.dateOfBirth || user.gender) && (
                            <p className="text-xs text-[#6B535A]">
                              {[user.dateOfBirth ? new Date(`${user.dateOfBirth}T00:00:00`).toLocaleDateString() : '', user.gender || '']
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F6E1B7]/80 text-[#7A5413] border border-[#E7CB91]">
                              <Award className="w-3.5 h-3.5" /> {user.loyaltyTier} Member
                            </span>
                            <span className="text-xs text-[#6B535A] font-medium">
                              | {user.rewardPoints ?? 0} Reward Points
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <Link
                          to="/account/profile"
                          className="aarini-btn-outline inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* 4 Compact Stat Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                    {[
                      {
                        label: 'Total Orders',
                        value: orders.length,
                        to: '/account/orders',
                        icon: <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-[#7A0E2E]" />,
                      },
                      {
                        label: 'Items in Wishlist',
                        value: wishlistIds.size,
                        to: '/wishlist',
                        icon: <Heart className="w-4 h-4 sm:w-5 sm:h-5 text-[#7A0E2E]" />,
                      },
                      {
                        label: 'Saved Addresses',
                        value: addresses.length,
                        to: '/account/addresses',
                        icon: <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-[#7A0E2E]" />,
                      },
                      {
                        label: 'Reward Points',
                        value: user.rewardPoints ?? 0,
                        to: '/account/profile',
                        icon: <Award className="w-4 h-4 sm:w-5 sm:h-5 text-[#7A0E2E]" />,
                      },
                    ].map((stat) => (
                      <Link
                        key={stat.label}
                        to={stat.to}
                        className="aarini-card p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 hover:border-[#7A0E2E]/40 hover:shadow-md transition-all"
                      >
                        <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-[#F8E7E3] border border-[#ECCDC6] flex items-center justify-center shrink-0">
                          {stat.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="font-serif text-xl sm:text-2xl font-bold text-[#7A0E2E] tabular-nums leading-none">
                            {stat.value}
                          </div>
                          <div className="text-[11px] sm:text-xs text-[#5B4048] mt-1 leading-tight line-clamp-2 sm:truncate">{stat.label}</div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  {/* Recent Orders + Rewards Card */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                    {/* Recent Orders */}
                    <div className="xl:col-span-8 aarini-card p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFE6DF]">
                        <h3 className="font-serif text-xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
                          <Package className="w-5 h-5 text-[#D4A353]" /> Recent Orders
                        </h3>
                        <Link
                          to="/account/orders"
                          className="text-xs font-semibold text-[#7A0E2E] hover:underline inline-flex items-center gap-1"
                        >
                          View All Orders <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      {loading ? (
                        <div className="space-y-3">
                          <div className="h-20 rounded-xl aarini-skeleton" />
                          <div className="h-20 rounded-xl aarini-skeleton" />
                        </div>
                      ) : orders.length === 0 ? (
                        <div className="py-8 text-center space-y-3">
                          <LotusMark className="w-8 h-5 mx-auto" />
                          <p className="text-sm font-medium text-[#5B4048]">You haven’t placed any orders yet.</p>
                          <Link to="/sarees" className="aarini-btn-primary inline-flex px-5 py-2 text-xs font-semibold">
                            Explore Handwoven Sarees
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {orders.slice(0, 3).map((ord) => {
                            const thumb = ord.items?.[0]?.imageSnapshot;
                            const isInTransit = ['Shipped', 'Out for Delivery', 'Packed', 'Processing', 'Confirmed'].includes(
                              ord.orderStatus
                            );
                            return (
                              <div
                                key={ord.id}
                                className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E9E1DB] bg-[#F6ECE7] shrink-0">
                                    <SareeImage src={thumb} alt={ord.orderNumber} />
                                  </div>
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="font-serif text-base font-semibold text-[#2D181E]">
                                      Order #{ord.orderNumber}
                                    </div>
                                    <div className="text-xs text-[#6B535A]">
                                      Placed on{' '}
                                      {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                        day: '2-digit',
                                        month: 'short',
                                        year: 'numeric',
                                      })}
                                    </div>
                                    <div className="text-xs font-semibold text-[#7A0E2E] tabular-nums">
                                      {ord.itemCount || ord.items?.length || 1} Item
                                      {(ord.itemCount || ord.items?.length || 1) === 1 ? '' : 's'} •{' '}
                                      {formatINR(ord.totalAmount)}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                                  <div className="text-right">
                                    <OrderStatusBadge status={ord.orderStatus} />
                                    {ord.estimatedDelivery && (
                                      <div className="text-[11px] text-[#8C6D75] mt-1">
                                        {ord.orderStatus === 'Delivered'
                                          ? 'Delivered'
                                          : `Expected by ${ord.estimatedDelivery}`}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Link
                                      to={`/orders/${ord.orderNumber}`}
                                      className="aarini-btn-outline px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                                    >
                                      {isInTransit ? (
                                        <>
                                          <Truck className="w-3.5 h-3.5" /> Track Order
                                        </>
                                      ) : (
                                        'View Details'
                                      )}
                                    </Link>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Rewards / Promotional Card */}
                    <div className="xl:col-span-4 rounded-2xl overflow-hidden bg-gradient-to-br from-[#7A0E2E] via-[#650D25] to-[#4A0619] text-white border border-[#8E1E3F] shadow-md relative flex flex-col justify-between p-6 min-h-[240px]">
                      <div className="hidden sm:block absolute right-0 bottom-0 top-0 w-[44%] pointer-events-none opacity-85">
                        <img
                          src={SAREE_ASSETS.banarasiMaroon}
                          alt="Handwoven silk drapes"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#650D25] via-[#650D25]/60 to-transparent" />
                      </div>
                      <div className="relative z-10 space-y-2.5 max-w-[230px]">
                        <LotusMark className="w-8 h-5" color="#F6E1B7" />
                        <h3 className="font-serif text-xl font-semibold text-white leading-snug">
                          {settings.brandName} Rewards
                        </h3>
                        <p className="text-xs text-[#F8E7E3]/90 leading-relaxed">
                          You are a <strong className="text-[#F6E1B7]">{user.loyaltyTier}</strong> member with{' '}
                          <strong className="text-[#F6E1B7]">{user.rewardPoints ?? 0} points</strong>.
                          {settings.promoCode
                            ? ` Enjoy festive savings with code ${settings.promoCode}.`
                            : ' Shop more to unlock exclusive weaver previews.'}
                        </p>
                      </div>
                      <div className="relative z-10 pt-4">
                        <Link
                          to="/sarees"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F6E1B7] text-[#650D25] text-xs font-semibold hover:bg-[#edd29b] transition-colors"
                        >
                          Explore Benefits <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ===== PROFILE & PREFERENCES SUBPAGE ===== */}
              {section === 'profile' && (
                <div className="aarini-card p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EFE6DF]">
                    <div className="flex items-center gap-4">
                      {user.avatarUrl && !avatarFailed ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.fullName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="w-16 h-16 rounded-full object-cover border-2 border-[#D4A353]/60"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-[#7A0E2E] text-[#F6E1B7] font-serif text-xl font-bold flex items-center justify-center">
                          {getInitials(user.fullName)}
                        </div>
                      )}
                      <div>
                        <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">{user.fullName}</h2>
                        <p className="text-xs text-[#6B535A]">
                          {user.loyaltyTier} Member • {user.rewardPoints ?? 0} Reward Points
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={googleProfileSyncing}
                        onClick={() => void syncGoogleProfile()}
                        className="aarini-btn-outline px-4 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        {googleProfileSyncing ? 'Getting Google permission…' : 'Import from Google'}
                      </button>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleAvatarUpload}
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        className="aarini-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {uploadingAvatar ? 'Uploading…' : 'Change Profile Photo'}
                      </button>
                    </div>
                  </div>

                  <form
                    key={`${user.id}-${user.phone || ''}-${user.dateOfBirth || ''}-${user.gender || ''}-${user.avatarUrl || ''}`}
                    onSubmit={saveProfile}
                    className="space-y-5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Full name
                        <input className="aarini-input mt-1 text-xs" name="fullName" required defaultValue={user.fullName || ''} />
                      </label>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Mobile number
                        <input className="aarini-input mt-1 text-xs" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone || ''} placeholder="Enter your mobile number" />
                      </label>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Date of birth
                        <input className="aarini-input mt-1 text-xs" name="dateOfBirth" type="date" defaultValue={user.dateOfBirth || ''} />
                      </label>
                      <label className="block text-xs font-semibold text-[#5B4048]">
                        Gender
                        <select className="aarini-input mt-1 text-xs" name="gender" defaultValue={user.gender || ''}>
                          <option value="">Select (optional)</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Other">Other</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </label>
                    </div>
                    <p className="-mt-3 text-[11px] text-[#8C6D75]">Use “Import from Google” to ask Google for your phone, date of birth, gender and profile photo. Google only returns details it has and you approve. You can also enter or update these fields here.</p>

                    <div className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-4 space-y-3">
                      <div>
                        <h3 className="font-serif text-base font-semibold text-[#7A0E2E]">Communication & Notification Preferences</h3>
                        <p className="text-[11px] text-[#6B535A] mt-0.5">
                          Control promotional emails & alerts. Transactional order and account security notices remain active for protection.
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#3B232A]">
                        {[
                          ['orderUpdates', 'Order & shipment updates (essential)'],
                          ['newCollections', 'New arrivals & collection announcements'],
                          ['exclusiveOffers', 'Festive offers & member rewards'],
                          ['newsletters', 'Promotional email newsletters & seasonal edits'],
                          ['wishlistAlerts', 'Wishlist restock & availability alerts'],
                          ['announcementPopups', 'Show curated announcement popups'],
                          ['accountSecurityAlerts', 'Profile & account security alerts'],
                        ].map(([k, label]) => (
                          <label key={k} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(prefs[k as keyof typeof prefs])}
                              onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.checked }))}
                              className="accent-[#7A0E2E]"
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {message && (
                      <p role="status" className="text-xs font-medium text-[#1F6E3D] bg-[#DDF1E2] px-3.5 py-2 rounded-lg">
                        {message}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="aarini-btn-primary px-6 py-2.5 text-xs font-semibold"
                    >
                      {savingProfile ? 'Saving…' : 'Save Profile & Preferences'}
                    </button>
                  </form>
                </div>
              )}

              {/* ===== MY ORDERS SUBPAGE ===== */}
              {section === 'orders' && (() => {
                const filteredOrders = orders.filter((ord) => {
                  const s = ord.orderStatus.toLowerCase();
                  if (orderFilter === 'all') return true;
                  if (orderFilter === 'processing') return s.includes('confirm') || s.includes('placed') || s.includes('process') || s.includes('pack') || s.includes('pending');
                  if (orderFilter === 'shipped') return s.includes('ship') || s.includes('out for');
                  if (orderFilter === 'delivered') return s.includes('deliver') && !s.includes('out for');
                  if (orderFilter === 'cancelled') return s.includes('cancel') || s.includes('fail');
                  if (orderFilter === 'returned') return s.includes('return') || s.includes('refund') || ord.refundStatus.toLowerCase() !== 'none';
                  return true;
                });
                const visibleOrders = filteredOrders.slice(0, ordersVisibleCount);

                const handleBuyAgain = async (ord: OrderDetail) => {
                  if (!ord.items?.length || buyingAgainOrderId !== null) return;
                  setBuyingAgainOrderId(ord.id);
                  try {
                    let addedCount = 0;
                    for (const it of ord.items) {
                      if (!it.productId) continue;
                      const ok = await addToCart(it.productId, it.quantity, it.variantSnapshot || undefined, false);
                      if (ok) addedCount += 1;
                    }
                    if (addedCount > 0) {
                      navigate('/cart');
                    }
                  } finally {
                    setBuyingAgainOrderId(null);
                  }
                };

                return (
                  <div className="rounded-xl bg-white border border-[#EAE0D8] p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFE6DF]">
                      <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#292020]">
                        Order History ({filteredOrders.length})
                      </h2>
                      <Link to="/track-order" className="text-xs font-semibold text-[#800E30] hover:underline">
                        Track by Order ID →
                      </Link>
                    </div>

                    {/* Status Filter Chips */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {(
                        [
                          { key: 'all', label: 'All Orders' },
                          { key: 'processing', label: 'Processing' },
                          { key: 'shipped', label: 'Shipped' },
                          { key: 'delivered', label: 'Delivered' },
                          { key: 'cancelled', label: 'Cancelled' },
                          { key: 'returned', label: 'Returned' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            setOrderFilter(tab.key);
                            setOrdersVisibleCount(6);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                            orderFilter === tab.key
                              ? 'bg-[#800E30] text-white'
                              : 'bg-[#FCF7F2] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {loading ? (
                      <div className="space-y-3">
                        <div className="h-24 rounded-xl aarini-skeleton" />
                        <div className="h-24 rounded-xl aarini-skeleton" />
                      </div>
                    ) : filteredOrders.length === 0 ? (
                      <div className="py-10 text-center space-y-3">
                        <Package className="w-8 h-8 text-[#C9A8AE] mx-auto" />
                        <p className="text-sm text-[#5B4048]">
                          {orders.length === 0 ? 'No orders placed yet.' : 'No orders match this status filter.'}
                        </p>
                        {orders.length === 0 && (
                          <Link to="/sarees" className="aarini-btn-primary inline-flex px-5 py-2 text-xs font-semibold">
                            Browse Sarees
                          </Link>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        {visibleOrders.map((ord) => {
                          const s = ord.orderStatus.toLowerCase();
                          const isDelivered = s.includes('deliver') && !s.includes('out for');
                          const isCancelled = s.includes('cancel') || s.includes('fail');
                          const canCancel = !isDelivered && !isCancelled && !s.includes('shipped') && !s.includes('return');
                          const totalQty = (ord.items || []).reduce((acc, i) => acc + Number(i.quantity || 0), 0);

                          return (
                            <div key={ord.id} className="rounded-xl border border-[#EAE0D8] bg-[#FFFDFB] p-3.5 sm:p-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <div>
                                  <Link
                                    to={`/order-confirmed/${ord.orderNumber}`}
                                    className="text-[15px] font-semibold text-[#800E30] hover:underline"
                                  >
                                    Order #{ord.orderNumber}
                                  </Link>
                                  <div className="text-[12px] text-[#6B535A]">
                                    {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}{' '}
                                    • {totalQty} {totalQty === 1 ? 'item' : 'items'} • {ord.paymentStatus}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2.5">
                                  <span className="font-bold text-[15px] text-[#292020] tabular-nums">
                                    {formatINR(ord.totalAmount)}
                                  </span>
                                  <OrderStatusBadge status={ord.orderStatus} />
                                </div>
                              </div>

                              {ord.items && ord.items.length > 0 && (
                                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#F5ECE7]">
                                  {ord.items.map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex items-center gap-2.5 bg-[#FCF7F2] rounded-lg p-2 pr-3 border border-[#EFE3DC]"
                                    >
                                      <div className="w-11 h-14 rounded bg-[#F7F1EB] overflow-hidden shrink-0">
                                        {item.imageSnapshot && (
                                          <img
                                            src={item.imageSnapshot}
                                            alt={item.productNameSnapshot}
                                            className="w-full h-full object-contain"
                                          />
                                        )}
                                      </div>
                                      <div className="text-xs min-w-0">
                                        <div className="font-semibold text-[#292020] line-clamp-1">
                                          {item.productNameSnapshot}
                                        </div>
                                        <div className="text-[11px] text-[#6B535A]">
                                          Qty {item.quantity} • {formatINR(item.lineTotal)}
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F5ECE7] text-xs">
                                <span className="text-[#6B535A]">
                                  {ord.estimatedDelivery && !isCancelled ? `Est. Delivery: ${ord.estimatedDelivery}` : ''}
                                </span>
                                <div className="flex flex-wrap gap-2">
                                  <Link
                                    to={`/order-confirmed/${ord.orderNumber}`}
                                    className="aarini-btn-outline px-3 py-1.5 text-xs font-semibold"
                                  >
                                    {isDelivered || isCancelled ? 'View Details & Invoice' : 'Track Order'}
                                  </Link>
                                  {ord.items?.some((i) => i.productId) && (
                                    <button
                                      type="button"
                                      disabled={buyingAgainOrderId === ord.id}
                                      onClick={() => void handleBuyAgain(ord)}
                                      className="px-3 py-1.5 rounded-lg border border-[#DEC9C3] bg-white hover:bg-[#FCF7F2] text-xs font-semibold text-[#292020] disabled:opacity-50"
                                    >
                                      {buyingAgainOrderId === ord.id ? 'Adding...' : 'Buy Again'}
                                    </button>
                                  )}
                                  {isDelivered && (
                                    <Link
                                      to={`/account/returns?order=${encodeURIComponent(ord.orderNumber)}`}
                                      className="px-3 py-1.5 rounded-lg border border-[#E5D1BA] text-xs font-semibold text-[#800E30] hover:bg-[#FAEEE7]"
                                    >
                                      Return / Exchange
                                    </Link>
                                  )}
                                  {canCancel && (
                                    <Link
                                      to={`/account/support?order=${encodeURIComponent(ord.orderNumber)}&topic=cancel`}
                                      className="px-3 py-1.5 rounded-lg border border-[#F0C8C8] text-xs font-semibold text-[#B3263A] hover:bg-[#FFF2F2]"
                                    >
                                      Cancel
                                    </Link>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {filteredOrders.length > visibleOrders.length && (
                          <div className="pt-2 text-center">
                            <button
                              type="button"
                              onClick={() => setOrdersVisibleCount((c) => c + 6)}
                              className="h-10 px-5 rounded-lg border border-[#800E30] text-[#800E30] text-xs font-semibold hover:bg-[#FAEEE7]"
                            >
                              Load More Orders ({filteredOrders.length - visibleOrders.length} remaining)
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ===== ADDRESSES SUBPAGE ===== */}
              {section === 'addresses' && (
                <div className="lg:aarini-card lg:p-6">
                  <AddressBook onCountChange={() => {}} />
                </div>
              )}

              {/* ===== NOTIFICATIONS SUBPAGE ===== */}
              {section === 'notifications' && <CustomerNotificationsView />}

              {/* ===== REVIEWS SUBPAGE ===== */}
              {section === 'reviews' && (
                <div className="aarini-card p-6 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E] pb-3 border-b border-[#EFE6DF]">
                    My Saree Reviews
                  </h2>
                  {loading ? (
                    <div className="h-32 rounded-xl aarini-skeleton" />
                  ) : rows.length === 0 ? (
                    <div className="py-8 text-center space-y-2">
                      <Star className="w-7 h-7 text-[#D4A353] mx-auto" />
                      <p className="text-sm text-[#6B535A]">You haven’t reviewed any sarees yet.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {rows.map((r) => (
                        <div key={r.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Link to={`/product/${r.slug}`} className="font-serif text-base font-semibold text-[#7A0E2E] hover:underline">
                              {r.productName}
                            </Link>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                r.moderationStatus === 'approved'
                                  ? 'bg-[#DDF1E2] text-[#1F6E3D]'
                                  : r.moderationStatus === 'rejected'
                                  ? 'bg-[#FFE4E4] text-[#B3263A]'
                                  : 'bg-[#F6E1B7] text-[#7A5413]'
                              }`}
                            >
                              {r.moderationStatus === 'approved'
                                ? 'Approved — Visible'
                                : r.moderationStatus === 'rejected'
                                ? 'Not Approved'
                                : 'Pending Approval'}
                            </span>
                          </div>
                          <div className="text-[#B68030] font-semibold">{r.rating} / 5 ★</div>
                          <p className="text-[#4B3138]">{r.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ===== RETURNS & REFUNDS SUBPAGE ===== */}
              {section === 'returns' && (
                <div className="space-y-5">
                  <div className="aarini-card p-6 space-y-4">
                    <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Request Return or Exchange</h2>
                    {orders.length === 0 ? (
                      <p className="text-xs text-[#6B535A]">Place an order first to request a return or exchange.</p>
                    ) : (
                      <form onSubmit={submitReturnRequest} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                        <label className="block font-semibold text-[#5B4048]">
                          Select Order
                          <select
                            value={retOrderNumber}
                            onChange={(e) => setRetOrderNumber(e.target.value)}
                            className="aarini-input mt-1 text-xs"
                          >
                            {orders.map((o) => (
                              <option key={o.id} value={o.orderNumber}>
                                #{o.orderNumber} — {formatINR(o.totalAmount)} ({o.orderStatus})
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block font-semibold text-[#5B4048]">
                          Request Type
                          <select
                            value={retType}
                            onChange={(e) => setRetType(e.target.value as 'Return' | 'Exchange')}
                            className="aarini-input mt-1 text-xs"
                          >
                            <option value="Return">Return & Refund</option>
                            <option value="Exchange">Exchange</option>
                          </select>
                        </label>
                        <label className="sm:col-span-2 block font-semibold text-[#5B4048]">
                          Reason
                          <input
                            required
                            value={retReason}
                            onChange={(e) => setRetReason(e.target.value)}
                            placeholder="e.g. Color mismatch / sizing preference"
                            className="aarini-input mt-1 text-xs"
                          />
                        </label>
                        <label className="sm:col-span-2 block font-semibold text-[#5B4048]">
                          Additional Notes (Optional)
                          <textarea
                            rows={2}
                            value={retDetails}
                            onChange={(e) => setRetDetails(e.target.value)}
                            className="aarini-input mt-1 text-xs"
                          />
                        </label>
                        <div className="sm:col-span-2">
                          <button type="submit" disabled={submittingReturn} className="aarini-btn-primary px-5 py-2 font-semibold">
                            {submittingReturn ? 'Submitting…' : 'Submit Request'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  <div className="aarini-card p-6 space-y-3">
                    <h3 className="font-serif text-xl font-semibold text-[#7A0E2E]">My Return Requests</h3>
                    {rows.length === 0 ? (
                      <p className="text-xs text-[#6B535A]">No return requests submitted yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {rows.map((r) => (
                          <div key={r.id} className="rounded-xl border border-[#EFE6DF] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <strong className="text-[#7A0E2E]">Order #{r.orderNumber}</strong> • {r.requestType}
                              <div className="text-[#5B4048] mt-0.5">{r.reason}</div>
                            </div>
                            <OrderStatusBadge status={r.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ===== SUPPORT SUBPAGE ===== */}
              {section === 'support' && (
                <div className="rounded-xl bg-white border border-[#EAE0D8] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFE6DF]">
                    <h2 className="text-[18px] font-semibold text-[#292020]">Customer Support Tickets</h2>
                    <Link
                      to={
                        queryOrderRef
                          ? `/contact-us?order=${encodeURIComponent(queryOrderRef)}${queryTopicRef ? `&topic=${encodeURIComponent(queryTopicRef)}` : ''}`
                          : '/contact-us'
                      }
                      className="aarini-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Headphones className="w-3.5 h-3.5" /> New Support Inquiry
                    </Link>
                  </div>
                  {loading ? (
                    <div className="h-32 rounded-xl aarini-skeleton" />
                  ) : rows.length === 0 ? (
                    <p className="text-sm text-[#6B535A] py-6 text-center">No support inquiries yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {rows.map((t) => (
                        <div key={t.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="font-serif text-base text-[#7A0E2E]">{t.subject}</strong>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F8E7E3] text-[#7A0E2E] font-semibold">
                              {t.status}
                            </span>
                          </div>
                          <p className="text-[#4B3138]">{t.message}</p>
                          {t.adminReply && (
                            <div className="rounded-lg bg-[#DDF1E2]/70 p-2.5 text-[#1F6E3D]">
                              <strong>Boutique Reply:</strong> {t.adminReply}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Account Navigation Bottom Sheet */}
      <AnimatePresence>
        {accountNavOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Account navigation menu"
            data-account-nav-sheet="true"
            className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
          >
            <motion.button
              type="button"
              aria-label="Close account navigation menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setAccountNavOpen(false)}
              className="absolute inset-0 bg-[#2B151B]/45 backdrop-blur-[3px]"
            />

            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative bg-[#FCF7F2] rounded-t-[24px] border-t border-[#E5D1BA] shadow-[0_-10px_36px_rgba(70,25,30,0.22)] max-h-[82vh] flex flex-col overflow-hidden"
            >
              <div className="w-10 h-1 rounded-full bg-[#D8BFA9] mx-auto mt-2.5 mb-1 shrink-0" />
              <div className="flex items-center justify-between px-5 py-3 border-b border-[#EFE3DB]">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#800E30]">My Account</h2>
                  <p className="text-[11px] text-[#75645E]">Select a section to view</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAccountNavOpen(false)}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center hover:bg-[#F3DED3]"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              <nav
                aria-label="Mobile account sections"
                className="overflow-y-auto px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-1.5"
              >
                {sidebarItems.map((item) => {
                  const active = item.key === section;
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      onClick={() => setAccountNavOpen(false)}
                      className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-[13px] border text-sm transition-colors ${
                        active
                          ? 'bg-[#FAEEE7] border-[#D9B7AA] text-[#800E30] font-semibold shadow-xs'
                          : 'bg-white/85 border-[#EFE3DB] text-[#3B232A] hover:bg-[#FAEEE7]/55'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-white text-[#800E30] shadow-2xs' : 'bg-[#FAF3EE] text-[#7A0E2E]'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {active ? (
                        <span className="text-[10.5px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-white text-[#800E30] border border-[#E5C9BE] shrink-0">
                          Active
                        </span>
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#B59A93] shrink-0" />
                      )}
                    </Link>
                  );
                })}

                <div className="pt-2.5 mt-2 border-t border-[#EFE3DB]">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountNavOpen(false);
                      void logout().then(() => navigate('/'));
                    }}
                    className="w-full flex items-center gap-3 px-3.5 py-3 rounded-[13px] border border-[#F3D7D9] bg-[#FFF8F8] text-sm font-semibold text-[#B3263A] hover:bg-[#FFE9EA] transition-colors text-left"
                  >
                    <span className="w-8 h-8 rounded-lg bg-white text-[#B3263A] flex items-center justify-center shrink-0">
                      <LogOut className="w-4 h-4" />
                    </span>
                    <span>Log Out</span>
                  </button>
                </div>
              </nav>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </StoreLayout>
  );
}
