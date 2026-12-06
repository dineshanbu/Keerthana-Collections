import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCheck,
  Copy,
  CreditCard,
  Database,
  Download,
  Edit3,
  FileText,
  FolderTree,
  HelpCircle,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Title,
  Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import { AdminNotificationHub } from './AdminNotificationHub';
import { AdminEmailHub } from './AdminEmailHub';
import { AdminAuthSettingsView } from './AdminAuthSettingsView';
import { AdminPaymentHub } from './AdminPaymentHub';
import { AdminAnnouncementHub } from './AdminAnnouncementHub';
import { AdminShippingHub } from './AdminShippingHub';
import { CatalogManagerPage } from './catalog/CatalogManagerPage';
import { CatalogAttributesPage } from './catalog/CatalogAttributesPage';
import { CatalogProductsPage } from './catalog/CatalogProductsPage';
import { AdminInventoryHub } from './AdminInventoryHub';
import { AdminAnalyticsHub } from './AdminAnalyticsHub';
import {
  AariniLogo,
  CornerLotusArt,
  LotusMark,
  OrderStatusBadge,
  SAREE_ASSETS,
  SareeImage,
} from '../../components/common/BrandElements';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

type AdminSection =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'analytics'
  | 'categories'
  | 'attributes'
  | 'orders'
  | 'carts'
  | 'customers'
  | 'addresses'
  | 'messages'
  | 'coupons'
  | 'notifications'
  | 'email'
  | 'announcements'
  | 'banners'
  | 'returns'
  | 'reviews'
  | 'shipping'
  | 'return_policy'
  | 'payments'
  | 'auth_settings'
  | 'settings';

const ORDER_STATUSES = [
  'Pending Payment',
  'Order Placed',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Return Approved',
  'Returned',
  'Refund Initiated',
  'Refunded',
];

const ASSET_PRESETS = [
  { label: 'Banarasi Maroon Silk', url: SAREE_ASSETS.banarasiMaroon },
  { label: 'Kanchipuram Temple Zari', url: SAREE_ASSETS.kanchipuramZari },
  { label: 'Yeola Paithani Peacock', url: SAREE_ASSETS.paithaniPeacock },
  { label: 'Chanderi Blush Floral', url: SAREE_ASSETS.chanderiBlush },
  { label: 'Bhagalpuri Tussar Gold', url: SAREE_ASSETS.tussarGold },
  { label: 'Bridal Editorial Drape', url: SAREE_ASSETS.heroBridal },
];

const PRODUCT_FORM_STEPS = [
  'Basic Information & Category',
  'Product Attributes',
  'Pricing & Stock',
  'Images & Publish',
];

function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AdminPanelPage: React.FC = () => {
  const {
    user,
    authReady,
    isAdmin,
    setSession,
    logout,
    refreshStorefront,
    showToast,
  } = useApp();

  // Admin Gate / First-run Bootstrap state
  const [bootstrapChecked, setBootstrapChecked] = useState(false);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [authTab, setAuthTab] = useState<'claim' | 'login'>('login');
  const [gateName, setGateName] = useState('');
  const [gateEmail, setGateEmail] = useState('');
  const [gatePassword, setGatePassword] = useState('');
  const [gatePasscode, setGatePasscode] = useState('');
  const [gateBusy, setGateBusy] = useState(false);
  const [gateError, setGateError] = useState('');

  // Admin workspace state
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chartTab, setChartTab] = useState<'sales' | 'orders'>('sales');
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Data slices
  const [dashboard, setDashboard] = useState<any>(null);
  const [ordersList, setOrdersList] = useState<any[]>([]);
  const [cartsList, setCartsList] = useState<any[]>([]);
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [addressesData, setAddressesData] = useState<{ savedAddresses: any[]; orderAddresses: any[] }>({
    savedAddresses: [],
    orderAddresses: [],
  });
  const [messagesList, setMessagesList] = useState<any[]>([]);
  const [couponsList, setCouponsList] = useState<any[]>([]);
  const [bannersList, setBannersList] = useState<any[]>([]);
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [reviewsList, setReviewsList] = useState<any[]>([]);
  const [exceededReviewsReport, setExceededReviewsReport] = useState<any[]>([]);
  const [notifData, setNotifData] = useState<{ notifications: any[]; templates: any[] }>({
    notifications: [],
    templates: [],
  });
  const [cmsData, setCmsData] = useState<{ settings: any; pages: any[] }>({ settings: null, pages: [] });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Filters & Quick Actions
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [cartSearch, setCartSearch] = useState('');
  const [cartTypeFilter, setCartTypeFilter] = useState<'all' | 'user' | 'guest'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [addressTab, setAddressTab] = useState<'orders' | 'saved'>('orders');
  const [addressSearch, setAddressSearch] = useState('');
  const [createProdTrigger, setCreateProdTrigger] = useState<{ nonce: number; categoryId?: number } | undefined>(undefined);

  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percentage' | 'fixed'>('percentage');
  const [couponValue, setCouponValue] = useState('10');
  const [couponMin, setCouponMin] = useState('3000');

  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSub, setBannerSub] = useState('');
  const [bannerEyebrow, setBannerEyebrow] = useState('HANDWOVEN HERITAGE');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('Explore Sarees');
  const [bannerCtaLink, setBannerCtaLink] = useState('/sarees');
  const [bannerPlacement, setBannerPlacement] = useState('hero');
  const [bannerImg, setBannerImg] = useState(SAREE_ASSETS.heroBridal);
  const [bannerStatus, setBannerStatus] = useState('Live');

  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, { location: string; trackingNumber: string }>>({});
  const [selectedCmsSlug, setSelectedCmsSlug] = useState('');
  const [cmsTitle, setCmsTitle] = useState('');
  const [cmsContent, setCmsContent] = useState('');

  useEffect(() => {
    api
      .get('/auth/admin-bootstrap-status')
      .then(({ data }) => {
        if (data?.success) {
          setHasAdmin(Boolean(data.hasAdmin));
          setRequiresPasscode(Boolean(data.requiresPasscode));
          setAuthTab(data.hasAdmin ? 'login' : 'claim');
        }
      })
      .catch(() => {})
      .finally(() => setBootstrapChecked(true));
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/dashboard');
      if (data?.success) setDashboard(data);
    } catch {
      // handled
    } finally {
      setLoading(false);
    }
  };

  const loadSectionData = async (sec: AdminSection) => {
    try {
      if (sec === 'dashboard') await loadDashboard();
      else if (sec === 'orders') {
        const { data } = await api.get('/admin/orders');
        if (data?.success) setOrdersList(data.orders || []);
      } else if (sec === 'carts') {
        const { data } = await api.get('/admin/carts');
        if (data?.success) setCartsList(data.carts || []);
      } else if (sec === 'customers') {
        const { data } = await api.get('/admin/customers');
        if (data?.success) setCustomersList(data.customers || []);
      } else if (sec === 'addresses') {
        const { data } = await api.get('/admin/addresses');
        if (data?.success) {
          setAddressesData({
            savedAddresses: data.savedAddresses || [],
            orderAddresses: data.orderAddresses || [],
          });
        }
      } else if (sec === 'messages') {
        const { data } = await api.get('/admin/messages');
        if (data?.success) setMessagesList(data.messages || []);
      } else if (sec === 'coupons') {
        const { data } = await api.get('/admin/coupons');
        if (data?.success) setCouponsList(data.coupons || []);
      } else if (sec === 'banners') {
        const [bRes, cRes] = await Promise.all([api.get('/admin/banners'), api.get('/admin/cms')]);
        if (bRes.data?.success) setBannersList(bRes.data.banners || []);
        if (cRes.data?.success) {
          setCmsData({ settings: cRes.data.settings, pages: cRes.data.pages || [] });
          if (cRes.data.pages?.[0] && !selectedCmsSlug) {
            setSelectedCmsSlug(cRes.data.pages[0].slug);
            setCmsTitle(cRes.data.pages[0].title);
            setCmsContent(cRes.data.pages[0].content);
          }
        }
      } else if (sec === 'returns') {
        const { data } = await api.get('/admin/returns');
        if (data?.success) setReturnsList(data.returns || []);
      } else if (sec === 'reviews') {
        const { data } = await api.get('/admin/reviews');
        if (data?.success) {
          setReviewsList(data.reviews || []);
          setExceededReviewsReport(data.exceededReport || []);
        }
      } else if (sec === 'notifications') {
        const { data } = await api.get('/admin/notifications');
        if (data?.success) setNotifData({ notifications: data.notifications || [], templates: data.templates || [] });
      } else if (sec === 'settings') {
        const [cRes, aRes] = await Promise.all([api.get('/admin/cms'), api.get('/admin/audit-logs')]);
        if (cRes.data?.success) setCmsData({ settings: cRes.data.settings, pages: cRes.data.pages || [] });
        if (aRes.data?.success) setAuditLogs(aRes.data.logs || []);
      }
    } catch {
      showToast('Failed to load admin module.', 'error');
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadSectionData(section);
    }
  }, [isAdmin, section]);

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateBusy(true);
    setGateError('');
    try {
      const { data } = await api.post('/auth/admin-bootstrap', {
        fullName: gateName,
        email: gateEmail,
        password: gatePassword,
        passcode: gatePasscode || undefined,
      });
      if (data?.success) {
        setSession(data.accessToken, data.user);
        setHasAdmin(true);
        showToast('Super Admin account created and claimed!', 'success');
      }
    } catch (err: any) {
      setGateError(err?.response?.data?.error || 'Admin setup failed.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateBusy(true);
    setGateError('');
    try {
      const { data } = await api.post('/auth/login', { email: gateEmail, password: gatePassword });
      if (data?.success) {
        if (!['admin', 'super_admin', 'manager'].includes(data.user.role)) {
          setGateError('This account does not have administrator privileges.');
        } else {
          setSession(data.accessToken, data.user);
          showToast(`Welcome back, ${data.user.fullName}`, 'success');
        }
      }
    } catch (err: any) {
      setGateError(err?.response?.data?.error || 'Invalid credentials.');
    } finally {
      setGateBusy(false);
    }
  };

  const handleSeedDevCatalog = async () => {
    setSeeding(true);
    try {
      const { data } = await api.post('/admin/seed-dev');
      if (data?.success) {
        showToast(
          `Seeded ${data.productsAdded} new sarees, ${data.categoriesCount} categories & ${data.couponsCount} coupons!`,
          'success'
        );
        await Promise.all([refreshStorefront(), loadSectionData(section)]);
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Seeding failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const openCreateSaree = (categoryId?: unknown) => {
    const presetCategoryId = typeof categoryId === 'number' ? categoryId : undefined;
    setCreateProdTrigger({ nonce: Date.now(), categoryId: presetCategoryId });
    setSection('products');
  };

  // --- ADMIN AUTH GATE ---
  if (!authReady || !bootstrapChecked) {
    return (
      <div className="min-h-screen bg-[#FFF9F6] flex items-center justify-center">
        <LotusMark className="w-12 h-9 animate-pulse" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#FFF9F6] flex flex-col">
        <header className="bg-white border-b border-[#E9E1DB] px-6 h-16 flex items-center justify-between">
          <Link to="/">
            <AariniLogo size="sm" />
          </Link>
          <Link to="/" className="text-xs font-semibold text-[#7A0E2E] hover:underline inline-flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Storefront
          </Link>
        </header>

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="aarini-card max-w-md w-full p-7 sm:p-8 space-y-5 relative overflow-hidden">
            <div className="absolute -right-8 -top-8 opacity-20">
              <CornerLotusArt className="w-32 h-32" />
            </div>
            <div className="text-center space-y-1.5 relative">
              <div className="w-12 h-12 rounded-xl bg-[#7A0E2E] text-[#F6E1B7] mx-auto flex items-center justify-center shadow-sm">
                <Shield className="w-6 h-6" />
              </div>
              <h1 className="font-serif text-2xl font-semibold text-[#7A0E2E]">Keerthana Collections Admin Studio</h1>
              <p className="text-xs text-[#6B535A]">
                {hasAdmin
                  ? 'Sign in with your administrator credentials to manage inventory, orders & CMS.'
                  : 'First-run setup: Claim the Super Admin account for this Keerthana Collections store.'}
              </p>
            </div>

            {!hasAdmin && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAuthTab('claim')}
                  className={`py-2 rounded-lg ${authTab === 'claim' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
                >
                  First-Run Setup
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab('login')}
                  className={`py-2 rounded-lg ${authTab === 'login' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
                >
                  Admin Sign In
                </button>
              </div>
            )}

            {gateError && (
              <div className="rounded-lg bg-[#FFE4E4] border border-[#F2B8B8] px-3.5 py-2.5 text-xs text-[#9E1C2D] font-medium">
                {gateError}
              </div>
            )}

            {authTab === 'claim' && !hasAdmin ? (
              <form onSubmit={handleAdminBootstrap} className="space-y-3.5">
                <div className="rounded-lg bg-[#F6E1B7]/45 border border-[#E7CB91] px-3 py-2 text-[11px] text-[#7A5413]">
                  One-time owner setup: Once claimed, this setup form locks permanently.
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Owner Full Name</label>
                  <input
                    required
                    value={gateName}
                    onChange={(e) => setGateName(e.target.value)}
                    placeholder="e.g. Meera Krishnan"
                    className="aarini-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={gateEmail}
                    onChange={(e) => setGateEmail(e.target.value)}
                    placeholder="admin@keerthanacollections.com"
                    className="aarini-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Password (min 8 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={gatePassword}
                    onChange={(e) => setGatePassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="aarini-input"
                  />
                </div>
                {requiresPasscode && (
                  <div>
                    <label className="block text-xs font-semibold text-[#5B4048] mb-1">Setup Passcode</label>
                    <input
                      type="password"
                      required
                      value={gatePasscode}
                      onChange={(e) => setGatePasscode(e.target.value)}
                      placeholder="ADMIN_BOOTSTRAP_PASSCODE"
                      className="aarini-input"
                    />
                  </div>
                )}
                <button type="submit" disabled={gateBusy} className="w-full aarini-btn-primary py-2.5 text-sm font-semibold">
                  {gateBusy ? 'Setting Up...' : 'Claim Super Admin Access'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Admin Email</label>
                  <input
                    type="email"
                    required
                    value={gateEmail}
                    onChange={(e) => setGateEmail(e.target.value)}
                    placeholder="admin@keerthanacollections.com"
                    className="aarini-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B4048] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={gatePassword}
                    onChange={(e) => setGatePassword(e.target.value)}
                    placeholder="••••••••"
                    className="aarini-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={gateBusy}
                  className="w-full aarini-btn-primary py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" /> {gateBusy ? 'Signing In...' : 'Sign In to Admin Panel'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN DASHBOARD (Organized Sidebar Groups) ---
  const navGroups: {
    groupLabel: string;
    items: { key: AdminSection; label: string; icon: React.ReactNode }[];
  }[] = [
    {
      groupLabel: 'Overview',
      items: [{ key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> }],
    },
    {
      groupLabel: 'Catalog Management',
      items: [
        { key: 'categories', label: 'Categories & Subcategories', icon: <FolderTree className="w-4 h-4" /> },
        { key: 'attributes', label: 'Attributes & Filters', icon: <Sparkles className="w-4 h-4" /> },
        { key: 'products', label: 'Products', icon: <ShoppingBag className="w-4 h-4" /> },
        { key: 'inventory', label: 'Inventory & Stock', icon: <Package className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: 'Orders & Customers',
      items: [
        { key: 'orders', label: 'Orders Management', icon: <Package className="w-4 h-4" /> },
        { key: 'carts', label: 'Cart List', icon: <ShoppingCart className="w-4 h-4" /> },
        { key: 'customers', label: 'User Management', icon: <Users className="w-4 h-4" /> },
        { key: 'addresses', label: 'Address Management', icon: <MapPin className="w-4 h-4" /> },
        { key: 'returns', label: 'Return Requests', icon: <RotateCcw className="w-4 h-4" /> },
        { key: 'reviews', label: 'Customer Reviews', icon: <Star className="w-4 h-4" /> },
        { key: 'messages', label: 'Customer Messages', icon: <MessageSquare className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: 'Insights',
      items: [{ key: 'analytics', label: 'Storefront Analytics', icon: <BarChart3 className="w-4 h-4" /> }],
    },
    {
      groupLabel: 'Website Management',
      items: [
        { key: 'announcements', label: 'Announcement Bar', icon: <Megaphone className="w-4 h-4" /> },
        { key: 'banners', label: 'Banners & Website Content', icon: <ImageIcon className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: 'Marketing & Communications',
      items: [
        { key: 'coupons', label: 'Coupons & Discounts', icon: <Tag className="w-4 h-4" /> },
        { key: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
        { key: 'email', label: 'Email Management', icon: <Mail className="w-4 h-4" /> },
      ],
    },
    {
      groupLabel: 'Settings',
      items: [
        { key: 'shipping', label: 'Shipping & Delivery', icon: <Truck className="w-4 h-4" /> },
        { key: 'return_policy', label: 'Return Policy', icon: <Shield className="w-4 h-4" /> },
        { key: 'payments', label: 'Payment Management', icon: <CreditCard className="w-4 h-4" /> },
        { key: 'auth_settings', label: 'Authentication Settings', icon: <KeyRound className="w-4 h-4" /> },
        { key: 'settings', label: 'Contact & General Settings', icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];
  const navItems = navGroups.flatMap((g) => g.items);

  const kpis = dashboard?.kpis || {
    totalSales: 0,
    onlineSales: 0,
    codSales: 0,
    avgOrderValue: 0,
    totalOrders: 0,
    totalCustomers: 0,
    totalProducts: 0,
    lowStockCount: 0,
  };

  const chartData = {
    labels: dashboard?.chart?.labels || [],
    datasets: [
      {
        label: chartTab === 'sales' ? 'Sales (₹)' : 'Orders',
        data: chartTab === 'sales' ? dashboard?.chart?.salesSeries || [] : dashboard?.chart?.orderSeries || [],
        borderColor: '#7A0E2E',
        backgroundColor: 'rgba(122, 14, 46, 0.14)',
        pointBackgroundColor: '#D4A353',
        pointBorderColor: '#7A0E2E',
        tension: 0.35,
        fill: true,
      },
    ],
  };

  const SidebarContent = (
    <div className="h-full flex flex-col bg-gradient-to-b from-[#6F0D2A] via-[#650D25] to-[#4E071B] text-[#F8E7E3] relative overflow-hidden">
      <div className="px-4 py-5 border-b border-white/10">
        <AariniLogo variant="dark" size="sm" subtitle="Admin Studio" />
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {navGroups.map((group) => (
          <div key={group.groupLabel} className="space-y-1">
            <div className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F6E1B7]/75">
              {group.groupLabel}
            </div>
            {group.items.map((item) => {
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSection(item.key);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-medium transition-colors text-left ${
                    active
                      ? 'bg-[#F8E7E3] text-[#7A0E2E] font-semibold shadow-sm'
                      : 'text-[#F8E7E3]/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Need Help card matching Reference Image 10 bottom-left */}
      <div className="p-4">
        <div className="rounded-xl bg-white/10 border border-[#F6E1B7]/25 p-3.5 space-y-2 relative overflow-hidden">
          <div className="absolute -right-4 -bottom-4 opacity-25">
            <CornerLotusArt className="w-20 h-20" color="#F6E1B7" />
          </div>
          <div className="text-xs font-semibold text-[#F6E1B7] inline-flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5" /> Need Help?
          </div>
          <p className="text-[11px] text-[#F8E7E3]/85 leading-relaxed">
            REST API docs available at <code className="text-[#F6E1B7]">/api/v1/docs</code>.
          </p>
          <div className="flex gap-2 pt-1">
            <Link
              to="/"
              className="flex-1 text-center py-1.5 rounded-lg bg-[#F6E1B7] text-[#650D25] text-[11px] font-semibold"
            >
              Storefront
            </Link>
            <button
              type="button"
              onClick={logout}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F8E7E3] text-[11px]"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FFF9F6] text-[#2D181E]">
      {/* Desktop Deep Maroon Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{SidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64 h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar matching Reference Image 10 */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E9E1DB] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#7A0E2E] hover:bg-[#F8E7E3]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-serif text-xl sm:text-2xl font-semibold text-[#7A0E2E] capitalize">
                {section === 'dashboard' ? 'Admin Dashboard' : navItems.find((n) => n.key === section)?.label}
              </h1>
              <p className="text-[11px] text-[#7A6168] hidden sm:block">
                Signed in as {user?.fullName} ({user?.role}) • Live Cloud SQL PostgreSQL
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSeedDevCatalog}
              disabled={seeding}
              className="aarini-btn-soft px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              title="Optional development seed with 12 generated saree products"
            >
              <Database className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{seeding ? 'Seeding...' : 'Load Dev Saree Seed (12)'}</span>
            </button>
            <button
              type="button"
              onClick={() => loadSectionData(section)}
              className="aarini-btn-outline p-2 text-xs"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => openCreateSaree()}
              className="aarini-btn-primary px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Saree
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {/* ===== DASHBOARD VIEW (Ref Image 10) ===== */}
          {section === 'dashboard' && (
            <>
              {/* 5 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  {
                    label: 'Total Sales',
                    value: formatINR(kpis.totalSales),
                    sub: `Avg Order: ${formatINR(kpis.avgOrderValue)}`,
                    icon: <TrendingUp className="w-5 h-5 text-[#7A0E2E]" />,
                    bg: 'bg-[#F8E7E3]',
                  },
                  {
                    label: 'Total Orders',
                    value: kpis.totalOrders,
                    sub: `${kpis.pendingOrders || 0} awaiting fulfillment`,
                    icon: <Package className="w-5 h-5 text-[#7A0E2E]" />,
                    bg: 'bg-[#FDEFE8]',
                  },
                  {
                    label: 'Total Customers',
                    value: kpis.totalCustomers,
                    sub: 'Registered shoppers',
                    icon: <Users className="w-5 h-5 text-[#7A0E2E]" />,
                    bg: 'bg-[#F6E1B7]/60',
                  },
                  {
                    label: 'Catalog Sarees',
                    value: kpis.totalProducts,
                    sub: 'Active SKU listings',
                    icon: <ShoppingBag className="w-5 h-5 text-[#7A0E2E]" />,
                    bg: 'bg-[#E9DEF8]/70',
                  },
                  {
                    label: 'Low Stock Items',
                    value: kpis.lowStockCount,
                    sub: 'At or below threshold',
                    icon: <AlertTriangle className="w-5 h-5 text-[#B3263A]" />,
                    bg: 'bg-[#FFE4E4]',
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="aarini-card p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#6B535A]">{kpi.label}</span>
                      <div className={`w-9 h-9 rounded-lg ${kpi.bg} flex items-center justify-center`}>
                        {kpi.icon}
                      </div>
                    </div>
                    <div className="font-serif text-2xl font-bold text-[#7A0E2E] tabular-nums">{kpi.value}</div>
                    <div className="text-[11px] text-[#8C6D75]">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {/* Sales Summary Chart + Quick Actions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 aarini-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-serif text-xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-[#D4A353]" /> Sales Summary (Last 14 Days)
                      </h2>
                      <p className="text-[11px] text-[#7A6168]">
                        Computed live from Cloud SQL orders — zero fabricated numbers
                      </p>
                    </div>
                    <div className="inline-flex rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-0.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setChartTab('sales')}
                        className={`px-3 py-1 rounded-md ${chartTab === 'sales' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
                      >
                        Sales (₹)
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartTab('orders')}
                        className={`px-3 py-1 rounded-md ${chartTab === 'orders' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'}`}
                      >
                        Orders
                      </button>
                    </div>
                  </div>

                  <div className="h-60">
                    <Line
                      data={chartData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                          y: { beginAtZero: true, grid: { color: '#F3EAE5' } },
                          x: { grid: { display: false } },
                        },
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#EFE6DF] text-xs">
                    <div className="rounded-lg bg-[#FDF4EF] p-3">
                      <div className="text-[#8C6D75]">Online Prepaid</div>
                      <div className="font-bold text-[#7A0E2E] text-sm tabular-nums mt-0.5">
                        {formatINR(kpis.onlineSales)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#FDF4EF] p-3">
                      <div className="text-[#8C6D75]">Cash on Delivery</div>
                      <div className="font-bold text-[#7A0E2E] text-sm tabular-nums mt-0.5">
                        {formatINR(kpis.codSales)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#FDF4EF] p-3">
                      <div className="text-[#8C6D75]">Average Order</div>
                      <div className="font-bold text-[#7A0E2E] text-sm tabular-nums mt-0.5">
                        {formatINR(kpis.avgOrderValue)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 6-Tile Quick Actions + Order Status Summary */}
                <div className="lg:col-span-4 space-y-5">
                  <div className="aarini-card p-5 space-y-3">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Quick Actions</h2>
                    <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => openCreateSaree()}
                        className="p-3 rounded-xl bg-[#F8E7E3] text-[#7A0E2E] hover:bg-[#F2D7D0] text-left flex items-center gap-2"
                      >
                        <Plus className="w-4 h-4 shrink-0" /> Add Saree
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('orders')}
                        className="p-3 rounded-xl bg-[#FDF4EF] text-[#5B4048] hover:bg-[#F8E7E3] text-left flex items-center gap-2"
                      >
                        <Package className="w-4 h-4 shrink-0 text-[#D4A353]" /> View Orders
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('coupons')}
                        className="p-3 rounded-xl bg-[#FDF4EF] text-[#5B4048] hover:bg-[#F8E7E3] text-left flex items-center gap-2"
                      >
                        <Tag className="w-4 h-4 shrink-0 text-[#D4A353]" /> Coupons
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('banners')}
                        className="p-3 rounded-xl bg-[#FDF4EF] text-[#5B4048] hover:bg-[#F8E7E3] text-left flex items-center gap-2"
                      >
                        <ImageIcon className="w-4 h-4 shrink-0 text-[#D4A353]" /> Banners
                      </button>
                      <button
                        type="button"
                        onClick={() => setSection('messages')}
                        className="p-3 rounded-xl bg-[#FDF4EF] text-[#5B4048] hover:bg-[#F8E7E3] text-left flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4 shrink-0 text-[#D4A353]" /> Messages
                      </button>
                      <button
                        type="button"
                        onClick={handleSeedDevCatalog}
                        disabled={seeding}
                        className="p-3 rounded-xl bg-[#F6E1B7]/60 text-[#7A5413] hover:bg-[#F6E1B7] text-left flex items-center gap-2"
                      >
                        <Sparkles className="w-4 h-4 shrink-0" /> {seeding ? 'Seeding' : 'Seed 12 Sarees'}
                      </button>
                    </div>
                  </div>

                  {/* Order Status Updates */}
                  <div className="aarini-card p-5 space-y-3">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Order Status Pipeline</h2>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {Object.entries(dashboard?.statusCounts || {}).map(([st, cnt]) => (
                        <div
                          key={st}
                          className="rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] px-3 py-2 flex items-center justify-between"
                        >
                          <span className="text-[#5B4048] truncate">{st}</span>
                          <strong className="text-[#7A0E2E] tabular-nums">{String(cnt)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Orders + Low Stock */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 aarini-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setSection('orders')}
                      className="text-xs font-semibold text-[#7A0E2E] hover:underline"
                    >
                      Manage All →
                    </button>
                  </div>
                  {!dashboard?.recentOrders?.length ? (
                    <p className="text-xs text-[#6B535A] py-6 text-center">
                      No orders placed yet. Complete a storefront checkout to see live orders appear here.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-[#FDF4EF] text-[#5B4048]">
                          <tr className="text-left">
                            <th className="py-2 px-3">Order #</th>
                            <th className="py-2 px-3">Customer</th>
                            <th className="py-2 px-3">Amount</th>
                            <th className="py-2 px-3">Payment</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F5ECE7]">
                          {dashboard.recentOrders.map((o: any) => (
                            <tr key={o.id}>
                              <td className="py-2.5 px-3 font-semibold text-[#7A0E2E]">#{o.orderNumber}</td>
                              <td className="py-2.5 px-3">{o.customerName}</td>
                              <td className="py-2.5 px-3 font-semibold tabular-nums">{formatINR(o.totalAmount)}</td>
                              <td className="py-2.5 px-3 text-[#6B535A]">{o.paymentStatus}</td>
                              <td className="py-2.5 px-3">
                                <OrderStatusBadge status={o.orderStatus} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Low Stock Products */}
                <div className="lg:col-span-4 aarini-card p-5 space-y-3">
                  <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Low Stock Products</h2>
                  {!dashboard?.lowStockProducts?.length ? (
                    <p className="text-xs text-[#6B535A] py-6 text-center">All inventory levels are healthy.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {dashboard.lowStockProducts.map((p: any) => (
                        <div
                          key={p.id}
                          className="flex items-center gap-3 p-2.5 rounded-xl bg-[#FFF9F6] border border-[#EFE3DC]"
                        >
                          <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-[#E9E1DB]">
                            <SareeImage src={p.primaryImage} alt={p.name} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-[#2D181E] truncate">{p.name}</div>
                            <div className="text-[11px] text-[#8C6D75]">{p.sku}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FFE4E4] text-[#B3263A] tabular-nums">
                            {p.stockQuantity} left
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Messages + Notification Center + Banner Preview */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="aarini-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Customer Messages</h2>
                    <button
                      type="button"
                      onClick={() => setSection('messages')}
                      className="text-xs text-[#7A0E2E] font-semibold hover:underline"
                    >
                      Open Inbox
                    </button>
                  </div>
                  {!dashboard?.recentMessages?.length ? (
                    <p className="text-xs text-[#6B535A] py-4">No support inquiries yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {dashboard.recentMessages.slice(0, 4).map((m: any) => (
                        <div key={m.id} className="rounded-lg bg-[#FDF4EF] p-3 text-xs space-y-0.5">
                          <div className="flex items-center justify-between">
                            <strong className="text-[#7A0E2E]">{m.customerName}</strong>
                            <span className="text-[10px] font-semibold text-[#8C6D75]">{m.status}</span>
                          </div>
                          <div className="font-medium text-[#2D181E] truncate">{m.subject}</div>
                          <p className="text-[11px] text-[#6B535A] line-clamp-1">{m.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="aarini-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Notification Center</h2>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.post('/admin/notifications/mark-read');
                        loadDashboard();
                      }}
                      className="text-[11px] font-semibold text-[#7A0E2E] inline-flex items-center gap-1 hover:underline"
                    >
                      <CheckCheck className="w-3.5 h-3.5" /> Mark Read
                    </button>
                  </div>
                  {!dashboard?.notifications?.length ? (
                    <p className="text-xs text-[#6B535A] py-4">No admin alerts yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {dashboard.notifications.slice(0, 5).map((n: any) => (
                        <div
                          key={n.id}
                          className={`rounded-lg p-2.5 text-xs border ${
                            n.isRead ? 'bg-white border-[#EFE6DF]' : 'bg-[#FDF4EF] border-[#E6C7BF]'
                          }`}
                        >
                          <div className="font-semibold text-[#7A0E2E]">{n.title}</div>
                          <p className="text-[11px] text-[#5B4048]">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="aarini-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Banner Management</h2>
                    <button
                      type="button"
                      onClick={() => setSection('banners')}
                      className="text-xs text-[#7A0E2E] font-semibold hover:underline"
                    >
                      Edit All
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {(dashboard?.banners || []).slice(0, 3).map((b: any) => (
                      <div key={b.id} className="rounded-xl border border-[#EFE6DF] p-2.5 flex items-center gap-3">
                        <div className="w-16 h-11 rounded-lg overflow-hidden shrink-0">
                          <SareeImage src={b.imageUrl} alt={b.title} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-[#2D181E] truncate">{b.title}</div>
                          <div className="text-[10px] text-[#8C6D75]">{b.dimensionsLabel}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            b.status === 'Live'
                              ? 'bg-[#DDF1E2] text-[#1F6E3D]'
                              : 'bg-[#F6E1B7] text-[#7A5413]'
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ===== PRODUCTS MODULE ===== */}
          {section === 'products' && (
            <CatalogProductsPage
              initialCreateTrigger={createProdTrigger}
              onClearInitialCreate={() => setCreateProdTrigger(undefined)}
              showToast={showToast}
              onRefreshStorefront={async () => {
                await Promise.all([loadDashboard(), refreshStorefront()]);
              }}
            />
          )}

          {section === 'inventory' && (
            <AdminInventoryHub showToast={showToast} onUpdated={refreshStorefront} />
          )}

          {section === 'analytics' && <AdminAnalyticsHub showToast={showToast} />}

          {/* ===== ATTRIBUTES & FILTERS ===== */}
          {section === 'attributes' && (
            <CatalogAttributesPage
              showToast={showToast}
              onUpdated={refreshStorefront}
            />
          )}

          {/* ===== ORDERS MODULE ===== */}
          {section === 'orders' && (
            <div className="aarini-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order #, customer, phone, city, pincode..."
                    className="aarini-input w-64 text-xs py-2"
                  />
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="aarini-input w-auto text-xs py-2"
                  >
                    <option value="">All Statuses</option>
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'aarini-orders.csv',
                      ['Order #', 'Customer', 'Phone', 'Email', 'Delivery Address', 'City', 'State', 'Pincode', 'Total', 'Payment', 'Status', 'Created'],
                      ordersList.map((o) => {
                        const a = o.shippingAddressJson || {};
                        return [
                          o.orderNumber,
                          o.customerName,
                          a.phone || o.guestPhone || '',
                          o.guestEmail || '',
                          [a.addressLine1, a.addressLine2, a.landmark].filter(Boolean).join(', '),
                          a.city || '',
                          a.state || '',
                          a.pincode || '',
                          o.totalAmount,
                          o.paymentMethod,
                          o.orderStatus,
                          o.createdAt,
                        ];
                      })
                    )
                  }
                  className="aarini-btn-outline px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>

              <div className="space-y-3">
                {ordersList
                  .filter((o) => !orderStatusFilter || o.orderStatus === orderStatusFilter)
                  .filter((o) => {
                    const q = orderSearch.trim().toLowerCase();
                    if (!q) return true;
                    const a = o.shippingAddressJson || {};
                    const hay = `${o.orderNumber} ${o.customerName} ${o.guestEmail || ''} ${o.guestPhone || ''} ${a.phone || ''} ${a.city || ''} ${a.state || ''} ${a.pincode || ''} ${a.addressLine1 || ''}`.toLowerCase();
                    return hay.includes(q);
                  })
                  .map((o) => {
                    const draft = trackingDrafts[o.id] || {
                      location: o.shipment?.currentLocation || 'Bengaluru Hub, KA',
                      trackingNumber: o.shipment?.trackingNumber || '',
                    };
                    const ship = o.shippingAddressJson || {};
                    return (
                      <div key={o.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <Link
                              to={`/order-confirmed/${o.orderNumber}`}
                              className="font-serif text-base font-semibold text-[#7A0E2E] hover:underline"
                            >
                              Order #{o.orderNumber}
                            </Link>
                            <div className="text-xs text-[#6B535A]">
                              {o.customerName} • {o.itemCount} item(s) • {o.paymentMethod} ({o.paymentStatus}) •{' '}
                              {new Date(o.createdAt).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-sm text-[#7A0E2E] tabular-nums">
                              {formatINR(o.totalAmount)}
                            </span>
                            <OrderStatusBadge status={o.orderStatus} />
                          </div>
                        </div>

                        {/* Ordered Items & Delivery Address Details */}
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs bg-[#FDF4EF]/65 rounded-xl p-3 border border-[#F3E7E0]">
                          <div className="md:col-span-6 space-y-1.5">
                            <div className="font-semibold text-[#7A0E2E]">Ordered Sarees</div>
                            {Array.isArray(o.items) && o.items.length > 0 ? (
                              <div className="space-y-1">
                                {o.items.map((it: any) => (
                                  <div key={it.id} className="flex items-center justify-between gap-2 text-[11px] text-[#3B232A]">
                                    <span className="truncate">
                                      <strong>{it.quantity}×</strong> {it.productNameSnapshot} <span className="text-[#8C6D75]">({it.skuSnapshot})</span>
                                    </span>
                                    <span className="font-semibold tabular-nums shrink-0">{formatINR(it.lineTotal)}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#8C6D75]">{o.itemCount} item(s)</div>
                            )}
                            {o.giftNote && (
                              <div className="text-[11px] text-[#7A5413] bg-[#F6E1B7]/40 px-2 py-1 rounded">
                                Gift Note: {o.giftNote}
                              </div>
                            )}
                            {o.orderNote && (
                              <div className="text-[11px] text-[#5B4048]">Order Note: {o.orderNote}</div>
                            )}
                          </div>
                          <div className="md:col-span-6 space-y-1 md:border-l border-[#E9DCD4] md:pl-3">
                            <div className="font-semibold text-[#7A0E2E] inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" /> Delivery Address
                            </div>
                            <div className="text-[11px] text-[#2D181E] font-medium">
                              {ship.fullName || o.customerName} • {ship.phone || o.guestPhone || '—'}
                              {o.guestEmail ? ` • ${o.guestEmail}` : ''}
                            </div>
                            <div className="text-[11px] text-[#5B4048]">
                              {[ship.addressLine1, ship.addressLine2, ship.landmark].filter(Boolean).join(', ')}
                            </div>
                            <div className="text-[11px] text-[#5B4048]">
                              {ship.city}{ship.state ? `, ${ship.state}` : ''} – {ship.pincode} ({ship.country || 'India'})
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-[#F5ECE7]">
                          <select
                            value={o.orderStatus}
                            onChange={async (e) => {
                              const status = e.target.value;
                              try {
                              await api.patch(`/admin/orders/${o.id}/status`, {
                                status,
                                location: draft.location,
                                trackingNumber: draft.trackingNumber,
                              });
                              showToast(`Order #${o.orderNumber} updated to ${status}`, 'success');
                              loadSectionData('orders');
                              } catch (err: any) { showToast(err.response?.data?.error || 'Unable to update order.', 'error'); }
                            }}
                            className="sm:col-span-4 aarini-input py-1.5 text-xs"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <input
                            value={draft.location}
                            onChange={(e) =>
                              setTrackingDrafts((d) => ({ ...d, [o.id]: { ...draft, location: e.target.value } }))
                            }
                            placeholder="Hub Location"
                            className="sm:col-span-4 aarini-input py-1.5 text-xs"
                          />
                          <input
                            value={draft.trackingNumber}
                            onChange={(e) =>
                              setTrackingDrafts((d) => ({ ...d, [o.id]: { ...draft, trackingNumber: e.target.value } }))
                            }
                            placeholder="AWB Tracking #"
                            className="sm:col-span-4 aarini-input py-1.5 text-xs"
                          />
                          <button type="button" className="sm:col-span-12 aarini-btn-outline py-2 text-xs" onClick={async () => {
                            try { await api.patch(`/admin/orders/${o.id}/status`, { status: o.orderStatus, ...draft }); await loadSectionData('orders'); showToast('Tracking details saved.', 'success'); }
                            catch (err: any) { showToast(err.response?.data?.error || 'Unable to save tracking.', 'error'); }
                          }}>Save tracking details</button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ===== CART LIST MODULE ===== */}
          {section === 'carts' && (
            <div className="aarini-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={cartSearch}
                    onChange={(e) => setCartSearch(e.target.value)}
                    placeholder="Search customer, email, saree, SKU..."
                    className="aarini-input w-64 text-xs py-2"
                  />
                  <select
                    value={cartTypeFilter}
                    onChange={(e) => setCartTypeFilter(e.target.value as any)}
                    className="aarini-input w-auto text-xs py-2"
                  >
                    <option value="all">All Carts</option>
                    <option value="user">Registered Users</option>
                    <option value="guest">Guest Sessions</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'aarini-carts.csv',
                      ['Cart ID', 'Type', 'Customer', 'Email', 'Phone', 'Active Items', 'Saved Items', 'Subtotal', 'Coupon', 'Updated'],
                      cartsList.map((c) => [
                        c.id,
                        c.isGuest ? 'Guest' : 'Registered',
                        c.customerName,
                        c.customerEmail || '',
                        c.customerPhone || '',
                        c.itemCount,
                        c.savedCount,
                        c.subtotal,
                        c.couponCode || '',
                        c.updatedAt,
                      ])
                    )
                  }
                  className="aarini-btn-outline px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>

              {cartsList.length === 0 ? (
                <p className="text-xs text-[#6B535A] py-8 text-center">No active shopping carts found in the database.</p>
              ) : (
                <div className="space-y-3">
                  {cartsList
                    .filter((c) => (cartTypeFilter === 'all' ? true : cartTypeFilter === 'guest' ? c.isGuest : !c.isGuest))
                    .filter((c) => {
                      const q = cartSearch.trim().toLowerCase();
                      if (!q) return true;
                      const itemNames = (c.items || []).map((i: any) => `${i.name} ${i.sku}`).join(' ');
                      return `${c.customerName} ${c.customerEmail || ''} ${c.customerPhone || ''} ${c.sessionToken || ''} ${itemNames}`
                        .toLowerCase()
                        .includes(q);
                    })
                    .map((c) => (
                      <div key={c.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-serif text-base font-semibold text-[#7A0E2E]">{c.customerName}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  c.isGuest ? 'bg-[#F6E1B7] text-[#7A5413]' : 'bg-[#DDF1E2] text-[#1F6E3D]'
                                }`}
                              >
                                {c.isGuest ? 'Guest Cart' : 'Registered User'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#6B535A]">
                              {c.customerEmail || c.sessionToken || `Cart #${c.id}`}
                              {c.customerPhone ? ` • ${c.customerPhone}` : ''} • Updated{' '}
                              {new Date(c.updatedAt).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <div className="font-bold text-sm text-[#7A0E2E] tabular-nums">{formatINR(c.subtotal)}</div>
                              <div className="text-[11px] text-[#8C6D75]">
                                {c.itemCount} in bag{c.savedCount > 0 ? ` • ${c.savedCount} saved` : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.delete(`/admin/carts/${c.id}`);
                                showToast('Cart cleared.', 'info');
                                loadSectionData('carts');
                              }}
                              className="p-2 rounded-lg border border-[#E9D5D8] text-[#B3263A] hover:bg-[#FFE4E4]"
                              title="Delete Cart"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-[#F3E7E0] rounded-lg border border-[#F3E7E0] bg-white">
                          {(c.items || []).map((item: any) => (
                            <div key={item.id} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-10 h-10 rounded overflow-hidden border border-[#E9E1DB] shrink-0">
                                  <SareeImage src={item.primaryImage} alt={item.name} />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#2D181E] truncate">
                                    {item.name}{' '}
                                    {item.savedForLater && (
                                      <span className="ml-1 px-1.5 py-0.5 rounded bg-[#F8E7E3] text-[#7A0E2E] text-[10px]">
                                        Saved for later
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#8C6D75]">
                                    SKU {item.sku} • {item.fabricType} • Qty {item.quantity}
                                  </div>
                                </div>
                              </div>
                              <div className="font-semibold text-[#7A0E2E] tabular-nums shrink-0">
                                {formatINR(item.lineTotal)}
                              </div>
                            </div>
                          ))}
                        </div>

                        {(c.couponCode || c.giftNote) && (
                          <div className="flex flex-wrap gap-3 text-[11px] text-[#5B4048]">
                            {c.couponCode && (
                              <span className="px-2 py-0.5 rounded bg-[#FDF4EF] border border-[#EEDAD0]">
                                Coupon: <strong>{c.couponCode}</strong>
                              </span>
                            )}
                            {c.giftNote && <span>Gift Note: {c.giftNote}</span>}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* ===== CATEGORIES & SUBCATEGORIES CATALOG MANAGER ===== */}
          {section === 'categories' && (
            <CatalogManagerPage
              showToast={showToast}
              onRefreshStorefront={async () => {
                await Promise.all([loadDashboard(), refreshStorefront()]);
              }}
              onOpenAddProductForCategory={(cid) => openCreateSaree(cid)}
            />
          )}

          {/* ===== COUPONS ===== */}
          {section === 'coupons' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.post('/admin/coupons', {
                    code: couponCode,
                    discountType: couponType,
                    discountValue: Number(couponValue),
                    minOrderAmount: Number(couponMin),
                  });
                  setCouponCode('');
                  showToast('Coupon created!', 'success');
                  loadSectionData('coupons');
                }}
                className="lg:col-span-4 aarini-card p-5 space-y-3 h-fit"
              >
                <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Create Coupon</h2>
                <input
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. DIWALI15)"
                  className="aarini-input text-xs uppercase"
                />
                <select
                  value={couponType}
                  onChange={(e) => setCouponType(e.target.value as any)}
                  className="aarini-input text-xs"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Flat Discount (₹)</option>
                </select>
                <input
                  type="number"
                  required
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  placeholder="Discount Value"
                  className="aarini-input text-xs"
                />
                <input
                  type="number"
                  value={couponMin}
                  onChange={(e) => setCouponMin(e.target.value)}
                  placeholder="Minimum Order ₹"
                  className="aarini-input text-xs"
                />
                <button type="submit" className="w-full aarini-btn-primary py-2 text-xs font-semibold">
                  Save Coupon
                </button>
              </form>

              <div className="lg:col-span-8 aarini-card p-5 space-y-3">
                <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Active Promo Codes</h2>
                <div className="space-y-2">
                  {couponsList.map((cp) => (
                    <div key={cp.id} className="flex items-center justify-between p-3 rounded-xl bg-[#FDF4EF] text-xs">
                      <div>
                        <strong className="text-[#7A0E2E] tracking-wider">{cp.code}</strong>
                        <span className="ml-2 text-[#5B4048]">
                          {cp.discountType === 'fixed' ? formatINR(cp.discountValue) : `${cp.discountValue}%`} off • Min{' '}
                          {formatINR(cp.minOrderAmount)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/admin/coupons/${cp.id}`);
                          loadSectionData('coupons');
                        }}
                        className="text-[#B3263A] font-semibold hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== CUSTOMERS (USER MANAGEMENT) ===== */}
          {section === 'customers' && (
            <div className="aarini-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name, email, phone..."
                    className="aarini-input w-64 text-xs py-2"
                  />
                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                    className="aarini-input w-auto text-xs py-2"
                  >
                    <option value="">All Roles</option>
                    <option value="customer">Customer</option>
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'aarini-users.csv',
                      ['ID', 'Name', 'Email', 'Phone', 'Auth Provider', 'Role', 'Tier', 'Points', 'Orders', 'Spent', 'Addresses', 'Status', 'Joined'],
                      customersList.map((c) => [
                        c.id,
                        c.fullName,
                        c.email,
                        c.phone || '',
                        c.authProvider || 'Email',
                        c.role,
                        c.loyaltyTier,
                        c.rewardPoints || 0,
                        c.orderCount || 0,
                        c.totalSpent || 0,
                        c.addressCount || 0,
                        c.isActive ? 'Active' : 'Disabled',
                        c.createdAt,
                      ])
                    )
                  }
                  className="aarini-btn-outline px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#FDF4EF] text-[#5B4048]">
                    <tr className="text-left">
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Contact</th>
                      <th className="py-2.5 px-3">Sign-In</th>
                      <th className="py-2.5 px-3">Role</th>
                      <th className="py-2.5 px-3">Orders / Spent</th>
                      <th className="py-2.5 px-3">Addresses</th>
                      <th className="py-2.5 px-3">Account Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F5ECE7]">
                    {customersList
                      .filter((c) => !userRoleFilter || c.role === userRoleFilter)
                      .filter((c) => {
                        const q = userSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${c.fullName} ${c.email} ${c.phone || ''} ${c.role}`.toLowerCase().includes(q);
                      })
                      .map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#2D181E]">{c.fullName}</div>
                            <div className="text-[11px] text-[#8C6D75]">
                              {c.loyaltyTier} • {c.rewardPoints || 0} pts
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div>{c.email}</div>
                            <div className="text-[11px] text-[#8C6D75]">{c.phone || 'No phone'}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F8E7E3] text-[#7A0E2E]">
                              {c.authProvider || 'Email'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 capitalize">
                            {user?.role === 'super_admin' && c.role !== 'super_admin' && c.id !== user?.id ? (
                              <select
                                value={c.role}
                                onChange={async (e) => {
                                  try {
                                    await api.patch(`/admin/customers/${c.id}`, { role: e.target.value });
                                    await loadSectionData('customers');
                                    showToast('User role updated.', 'success');
                                  } catch (err: any) {
                                    showToast(err.response?.data?.error || 'Unable to update role.', 'error');
                                  }
                                }}
                                className="aarini-input py-1 px-2 text-xs w-auto"
                              >
                                <option value="customer">Customer</option>
                                <option value="manager">Manager</option>
                                <option value="admin">Admin</option>
                              </select>
                            ) : (
                              c.role
                            )}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">
                            <div>{c.orderCount || 0} orders</div>
                            <div className="text-[11px] text-[#7A0E2E] font-semibold">{formatINR(c.totalSpent || 0)}</div>
                          </td>
                          <td className="py-2.5 px-3 tabular-nums">
                            {c.addressCount || 0} saved
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                c.isActive ? 'bg-[#DDF1E2] text-[#1F6E3D]' : 'bg-[#FFE4E4] text-[#B3263A]'
                              }`}
                            >
                              {c.isActive ? 'Active' : 'Disabled'}
                            </span>
                            {c.role !== 'super_admin' && c.id !== user?.id && (c.role === 'customer' || user?.role === 'super_admin') && (
                              <button
                                type="button"
                                className="ml-3 underline text-[#7A0E2E]"
                                onClick={async () => {
                                  try {
                                    await api.patch(`/admin/customers/${c.id}`, { isActive: !c.isActive });
                                    await loadSectionData('customers');
                                    showToast('User status saved.', 'success');
                                  } catch (err: any) {
                                    showToast(err.response?.data?.error || 'Unable to update user.', 'error');
                                  }
                                }}
                              >
                                {c.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ===== ADDRESS MANAGEMENT ===== */}
          {section === 'addresses' && (
            <div className="aarini-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setAddressTab('orders')}
                      className={`px-3 py-1.5 rounded-md ${
                        addressTab === 'orders' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'
                      }`}
                    >
                      Delivery Addresses Entered ({addressesData.orderAddresses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddressTab('saved')}
                      className={`px-3 py-1.5 rounded-md ${
                        addressTab === 'saved' ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048]'
                      }`}
                    >
                      Saved Address Book ({addressesData.savedAddresses.length})
                    </button>
                  </div>
                  <input
                    value={addressSearch}
                    onChange={(e) => setAddressSearch(e.target.value)}
                    placeholder="Search name, phone, street, city, state, pincode..."
                    className="aarini-input w-72 text-xs py-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (addressTab === 'orders') {
                      downloadCsv(
                        'aarini-order-delivery-addresses.csv',
                        ['Order #', 'Customer', 'Recipient', 'Phone', 'Email', 'Address Line 1', 'Address Line 2', 'Landmark', 'City', 'State', 'PIN Code', 'Country', 'Order Status', 'Date'],
                        addressesData.orderAddresses.map((a) => {
                          const s = a.shippingAddress || {};
                          return [
                            a.orderNumber,
                            a.customerName,
                            s.fullName || a.customerName,
                            s.phone || a.phone || '',
                            a.email || '',
                            s.addressLine1 || '',
                            s.addressLine2 || '',
                            s.landmark || '',
                            s.city || '',
                            s.state || '',
                            s.pincode || '',
                            s.country || 'India',
                            a.orderStatus,
                            a.createdAt,
                          ];
                        })
                      );
                    } else {
                      downloadCsv(
                        'aarini-saved-addresses.csv',
                        ['ID', 'User', 'User Email', 'Label', 'Recipient', 'Phone', 'Address Line 1', 'Address Line 2', 'Landmark', 'City', 'State', 'PIN Code', 'Country', 'Default'],
                        addressesData.savedAddresses.map((a) => [
                          a.id,
                          a.userName,
                          a.userEmail || '',
                          a.label,
                          a.fullName,
                          a.phone,
                          a.addressLine1,
                          a.addressLine2 || '',
                          a.landmark || '',
                          a.city,
                          a.state,
                          a.pincode,
                          a.country,
                          a.isDefault ? 'Yes' : 'No',
                        ])
                      );
                    }
                  }}
                  className="aarini-btn-outline px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>

              {addressTab === 'orders' ? (
                addressesData.orderAddresses.length === 0 ? (
                  <p className="text-xs text-[#6B535A] py-8 text-center">No checkout delivery addresses recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#FDF4EF] text-[#5B4048]">
                        <tr className="text-left">
                          <th className="py-2.5 px-3">Order #</th>
                          <th className="py-2.5 px-3">Recipient & Contact</th>
                          <th className="py-2.5 px-3">Delivery Address Entered</th>
                          <th className="py-2.5 px-3">City / State / PIN</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F5ECE7]">
                        {addressesData.orderAddresses
                          .filter((a) => {
                            const q = addressSearch.trim().toLowerCase();
                            if (!q) return true;
                            const s = a.shippingAddress || {};
                            return `${a.orderNumber} ${a.customerName} ${a.email || ''} ${a.phone || ''} ${s.fullName || ''} ${s.phone || ''} ${s.addressLine1 || ''} ${s.addressLine2 || ''} ${s.city || ''} ${s.state || ''} ${s.pincode || ''}`
                              .toLowerCase()
                              .includes(q);
                          })
                          .map((a) => {
                            const s = a.shippingAddress || {};
                            return (
                              <tr key={a.orderId}>
                                <td className="py-2.5 px-3 font-semibold text-[#7A0E2E]">
                                  <Link to={`/order-confirmed/${a.orderNumber}`} className="hover:underline">
                                    #{a.orderNumber}
                                  </Link>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold text-[#2D181E]">{s.fullName || a.customerName}</div>
                                  <div className="text-[11px] text-[#6B535A]">{s.phone || a.phone || '—'}</div>
                                  {a.email && <div className="text-[11px] text-[#8C6D75]">{a.email}</div>}
                                </td>
                                <td className="py-2.5 px-3 text-[#3B232A] max-w-xs">
                                  <div>{s.addressLine1}</div>
                                  {s.addressLine2 && <div className="text-[11px] text-[#6B535A]">{s.addressLine2}</div>}
                                  {s.landmark && <div className="text-[11px] text-[#8C6D75]">Landmark: {s.landmark}</div>}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div>{s.city}, {s.state}</div>
                                  <div className="font-mono text-[11px] text-[#7A0E2E] font-semibold">
                                    {s.pincode} • {s.country || 'India'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <OrderStatusBadge status={a.orderStatus} />
                                </td>
                                <td className="py-2.5 px-3 text-[11px] text-[#8C6D75] whitespace-nowrap">
                                  {new Date(a.createdAt).toLocaleDateString('en-IN')}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : addressesData.savedAddresses.length === 0 ? (
                <p className="text-xs text-[#6B535A] py-8 text-center">No saved customer addresses yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {addressesData.savedAddresses
                    .filter((a) => {
                      const q = addressSearch.trim().toLowerCase();
                      if (!q) return true;
                      return `${a.userName} ${a.userEmail || ''} ${a.label} ${a.fullName} ${a.phone} ${a.addressLine1} ${a.city} ${a.state} ${a.pincode}`
                        .toLowerCase()
                        .includes(q);
                    })
                    .map((a) => (
                      <div key={a.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-[#F8E7E3] text-[#7A0E2E] font-semibold text-[10px]">
                              {a.label}
                            </span>
                            {a.isDefault && (
                              <span className="px-2 py-0.5 rounded-full bg-[#DDF1E2] text-[#1F6E3D] font-semibold text-[10px]">
                                Default
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.delete(`/admin/addresses/${a.id}`);
                              showToast('Saved address removed.', 'info');
                              loadSectionData('addresses');
                            }}
                            className="text-[#B3263A] hover:underline inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                        <div className="font-semibold text-[#2D181E]">{a.fullName} • {a.phone}</div>
                        <div className="text-[#5B4048]">
                          {a.addressLine1}
                          {a.addressLine2 ? `, ${a.addressLine2}` : ''}
                          {a.landmark ? ` (${a.landmark})` : ''}
                        </div>
                        <div className="text-[#5B4048]">
                          {a.city}, {a.state} – <strong className="text-[#7A0E2E]">{a.pincode}</strong> ({a.country})
                        </div>
                        <div className="pt-1.5 border-t border-[#F5ECE7] text-[11px] text-[#8C6D75]">
                          Account: <strong>{a.userName}</strong> {a.userEmail ? `(${a.userEmail})` : ''}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* ===== MESSAGES ===== */}
          {section === 'messages' && (
            <div className="aarini-card p-5 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-[#7A0E2E]">Customer Support Desk</h2>
              {messagesList.length === 0 ? (
                <p className="text-xs text-[#6B535A]">No inquiries received yet.</p>
              ) : (
                messagesList.map((m) => (
                  <div key={m.id} className="rounded-xl border border-[#EFE6DF] p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <strong className="text-[#7A0E2E]">{m.customerName}</strong> ({m.customerEmail}) —{' '}
                        <span className="font-semibold">{m.subject}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#F8E7E3] text-[#7A0E2E] font-semibold">
                        {m.status}
                      </span>
                    </div>
                    <p className="text-[#4B3138]">{m.message}</p>
                    {m.adminReply && (
                      <div className="rounded-lg bg-[#DDF1E2]/70 p-2.5 text-[#1F6E3D]">
                        <strong>Replied:</strong> {m.adminReply}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      <input
                        value={replyDrafts[m.id] ?? m.adminReply ?? ''}
                        onChange={(e) => setReplyDrafts((r) => ({ ...r, [m.id]: e.target.value }))}
                        placeholder="Write boutique reply..."
                        className="aarini-input py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await api.patch(`/admin/messages/${m.id}`, {
                            adminReply: replyDrafts[m.id] || 'Thank you for reaching out to Keerthana Collections Care!',
                            status: 'Resolved',
                          });
                          showToast('Reply sent and ticket resolved.', 'success');
                          loadSectionData('messages');
                        }}
                        className="aarini-btn-primary px-4 py-1.5 text-xs font-semibold shrink-0"
                      >
                        Reply
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ===== RETURNS ===== */}
          {section === 'returns' && (
            <div className="aarini-card p-5 space-y-3">
              <h2 className="font-serif text-xl font-semibold text-[#7A0E2E]">Return & Exchange Requests</h2>
              {returnsList.length === 0 ? (
                <p className="text-xs text-[#6B535A]">No return requests submitted yet.</p>
              ) : (
                returnsList.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#EFE6DF] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <strong className="text-[#7A0E2E]">#{r.orderNumber}</strong> • {r.customerName} ({r.requestType})
                      <div className="text-[#5B4048] mt-0.5">Reason: {r.reason}</div>
                    </div>
                    <select
                      value={r.status}
                      onChange={async (e) => {
                        await api.patch(`/admin/returns/${r.id}`, { status: e.target.value });
                        showToast('Return status updated.', 'success');
                        loadSectionData('returns');
                      }}
                      className="aarini-input w-auto py-1.5 text-xs"
                    >
                      {['Return Requested', 'Return Approved', 'Returned', 'Refund Initiated', 'Refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ===== NOTIFICATIONS HUB ===== */}
          {section === 'notifications' && <AdminNotificationHub />}

          {/* ===== EMAIL MANAGEMENT HUB ===== */}
          {section === 'email' && <AdminEmailHub />}

          {/* ===== ANNOUNCEMENT BAR MANAGEMENT ===== */}
          {section === 'announcements' && (
            <AdminAnnouncementHub showToast={showToast} onChanged={() => void refreshStorefront()} />
          )}

          {/* ===== SHIPPING & DELIVERY MANAGEMENT ===== */}
          {section === 'shipping' && (
            <AdminShippingHub mode="shipping" showToast={showToast} onChanged={() => void refreshStorefront()} />
          )}

          {/* ===== RETURN POLICY MANAGEMENT ===== */}
          {section === 'return_policy' && (
            <AdminShippingHub mode="return_policy" showToast={showToast} onChanged={() => void refreshStorefront()} />
          )}

          {/* ===== PAYMENT MANAGEMENT & RAZORPAY CONFIG ===== */}
          {section === 'payments' && <AdminPaymentHub />}

          {/* ===== AUTHENTICATION SETTINGS (GOOGLE OAUTH) ===== */}
          {section === 'auth_settings' && <AdminAuthSettingsView />}

          {/* ===== BANNERS & CMS ===== */}
          {section === 'banners' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.post('/admin/banners', {
                      title: bannerTitle,
                      subtitle: bannerSub,
                      eyebrow: bannerEyebrow,
                      ctaLabel: bannerCtaLabel,
                      ctaLink: bannerCtaLink,
                      placement: bannerPlacement,
                      imageUrl: bannerImg,
                      status: bannerStatus,
                    });
                    setBannerTitle('');
                    setBannerSub('');
                    showToast('Banner published!', 'success');
                    refreshStorefront();
                    loadSectionData('banners');
                  }}
                  className="lg:col-span-4 aarini-card p-5 space-y-3 h-fit"
                >
                  <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Add Storefront Banner</h2>
                  <select value={bannerPlacement} onChange={(e) => setBannerPlacement(e.target.value)} className="aarini-input text-xs">
                    <option value="hero">Hero Carousel Banner</option>
                    <option value="promo">Festive Promo Banner</option>
                    <option value="featured">Featured Banner</option>
                  </select>
                  <input
                    value={bannerEyebrow}
                    onChange={(e) => setBannerEyebrow(e.target.value)}
                    placeholder="Eyebrow (e.g. HANDWOVEN HERITAGE)"
                    className="aarini-input text-xs"
                  />
                  <input
                    required
                    value={bannerTitle}
                    onChange={(e) => setBannerTitle(e.target.value)}
                    placeholder="Banner Headline"
                    className="aarini-input text-xs"
                  />
                  <input
                    value={bannerSub}
                    onChange={(e) => setBannerSub(e.target.value)}
                    placeholder="Subtitle"
                    className="aarini-input text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={bannerCtaLabel}
                      onChange={(e) => setBannerCtaLabel(e.target.value)}
                      placeholder="Button Text"
                      className="aarini-input text-xs"
                    />
                    <input
                      value={bannerCtaLink}
                      onChange={(e) => setBannerCtaLink(e.target.value)}
                      placeholder="Button Link (/sarees)"
                      className="aarini-input text-xs"
                    />
                  </div>
                  <select value={bannerImg} onChange={(e) => setBannerImg(e.target.value)} className="aarini-input text-xs">
                    {ASSET_PRESETS.map((a) => (
                      <option key={a.url} value={a.url}>{a.label}</option>
                    ))}
                  </select>
                  <select value={bannerStatus} onChange={(e) => setBannerStatus(e.target.value)} className="aarini-input text-xs">
                    <option value="Live">Live</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Draft">Draft</option>
                  </select>
                  <button type="submit" className="w-full aarini-btn-primary py-2 text-xs font-semibold">
                    Create Banner
                  </button>
                </form>

                <div className="lg:col-span-8 aarini-card p-5 space-y-3">
                  <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Storefront Banners</h2>
                  {bannersList.map((b) => (
                    <div key={b.id} className="rounded-xl border border-[#EFE6DF] p-3 flex items-center gap-3 text-xs">
                      <div className="w-20 h-14 rounded-lg overflow-hidden shrink-0">
                        <SareeImage src={b.imageUrl} alt={b.title} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-[#2D181E] truncate">{b.title}</div>
                        <div className="text-[11px] text-[#8C6D75]">{b.placement} • {b.dimensionsLabel}</div>
                      </div>
                      <select
                        value={b.status}
                        onChange={async (e) => {
                          await api.patch(`/admin/banners/${b.id}`, { status: e.target.value });
                          refreshStorefront();
                          loadSectionData('banners');
                        }}
                        className="aarini-input w-auto py-1 text-xs"
                      >
                        <option value="Live">Live</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Draft">Draft</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/admin/banners/${b.id}`);
                          refreshStorefront();
                          loadSectionData('banners');
                        }}
                        className="text-[#B3263A]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* CMS Content Pages Editor */}
              {cmsData.pages.length > 0 && (
                <div className="aarini-card p-5 space-y-3">
                  <h2 className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#D4A353]" /> Policy & About Pages Editor
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {cmsData.pages.map((p) => (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => {
                          setSelectedCmsSlug(p.slug);
                          setCmsTitle(p.title);
                          setCmsContent(p.content);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          selectedCmsSlug === p.slug ? 'bg-[#7A0E2E] text-white' : 'bg-[#FDF4EF] text-[#5B4048]'
                        }`}
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                  <input value={cmsTitle} onChange={(e) => setCmsTitle(e.target.value)} className="aarini-input text-xs" />
                  <textarea rows={5} value={cmsContent} onChange={(e) => setCmsContent(e.target.value)} className="aarini-input text-xs" />
                  <button
                    type="button"
                    onClick={async () => {
                      await api.put(`/admin/cms/pages/${selectedCmsSlug}`, { title: cmsTitle, content: cmsContent });
                      showToast('CMS page saved!', 'success');
                      loadSectionData('banners');
                    }}
                    className="aarini-btn-primary px-5 py-2 text-xs font-semibold"
                  >
                    Save Page Changes
                  </button>
                </div>
              )}

              {/* About Us Storytelling & Section Manager */}
              {cmsData.settings && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.put('/admin/cms/settings', cmsData.settings);
                    showToast('About Us storytelling sections updated!', 'success');
                    refreshStorefront();
                  }}
                  className="aarini-card p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFE6DF]">
                    <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">
                      About Us Storytelling & Sections
                    </h2>
                    <Link to="/about-us" className="text-xs font-semibold text-[#800E30] hover:underline">
                      Preview About Us →
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {[
                      ['aboutShowMissionVision', 'Mission & Vision'],
                      ['aboutShowBenefits', 'Why Choose Us'],
                      ['aboutShowCraft', 'Weaves & Craft'],
                      ['aboutShowPromise', 'Brand Promise'],
                    ].map(([k, label]) => (
                      <label
                        key={k}
                        className="flex items-center gap-2 bg-[#FDF4EF] px-3 py-2 rounded-lg border border-[#EFE3DC] font-semibold text-[#5B4048]"
                      >
                        <input
                          type="checkbox"
                          checked={cmsData.settings[k] !== false}
                          onChange={(e) =>
                            setCmsData((d) => ({
                              ...d,
                              settings: { ...d.settings, [k]: e.target.checked },
                            }))
                          }
                          className="accent-[#7A0E2E]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {[
                      ['aboutHeroEyebrow', 'Hero Eyebrow'],
                      ['aboutHeroTitle', 'Hero Headline'],
                      ['aboutHeroSubtitle', 'Hero Description'],
                      ['storyTitle', 'Brand Story Heading'],
                      ['aboutMissionTitle', 'Mission Title'],
                      ['aboutVisionTitle', 'Vision Title'],
                      ['aboutCraftTitle', 'Craftsmanship Title'],
                      ['aboutPromiseTitle', 'Our Promise Title'],
                      ['aboutCtaTitle', 'CTA Banner Headline'],
                      ['aboutCtaSubtitle', 'CTA Banner Description'],
                      ['aboutCtaPrimaryLabel', 'Primary CTA Label'],
                      ['aboutCtaPrimaryLink', 'Primary CTA Link'],
                      ['aboutCtaSecondaryLabel', 'Secondary CTA Label'],
                      ['aboutCtaSecondaryLink', 'Secondary CTA Link'],
                    ].map(([k, label]) => (
                      <div key={k}>
                        <label className="block font-semibold text-[#5B4048] mb-1">{label}</label>
                        <input
                          value={cmsData.settings[k] ?? ''}
                          onChange={(e) =>
                            setCmsData((d) => ({
                              ...d,
                              settings: { ...d.settings, [k]: e.target.value },
                            }))
                          }
                          className="aarini-input text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    {[
                      ['aboutHeroImageUrl', 'Hero Banner Image'],
                      ['storyImageUrl', 'Brand Story Image'],
                      ['aboutCraftImageUrl', 'Craftsmanship Image'],
                    ].map(([k, label]) => (
                      <div key={k}>
                        <label className="block font-semibold text-[#5B4048] mb-1">{label}</label>
                        <select
                          value={cmsData.settings[k] || ASSET_PRESETS[0].url}
                          onChange={(e) =>
                            setCmsData((d) => ({
                              ...d,
                              settings: { ...d.settings, [k]: e.target.value },
                            }))
                          }
                          className="aarini-input text-xs"
                        >
                          {ASSET_PRESETS.map((a) => (
                            <option key={a.url} value={a.url}>{a.label}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {[
                      ['storyBody', 'Brand Story Content'],
                      ['aboutMissionBody', 'Mission Statement'],
                      ['aboutVisionBody', 'Vision Statement'],
                      ['aboutCraftBody', 'Craftsmanship Narrative'],
                      ['aboutPromiseBody', 'Our Promise Text'],
                    ].map(([k, label]) => (
                      <div key={k}>
                        <label className="block font-semibold text-[#5B4048] mb-1">{label}</label>
                        <textarea
                          rows={2}
                          value={cmsData.settings[k] ?? ''}
                          onChange={(e) =>
                            setCmsData((d) => ({
                              ...d,
                              settings: { ...d.settings, [k]: e.target.value },
                            }))
                          }
                          className="aarini-input text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#5B4048]">Why Choose Keerthana Collections (4 Benefits)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(cmsData.settings.brandBenefits || []).slice(0, 4).map((b: any, idx: number) => (
                        <div key={idx} className="rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-2.5 space-y-1.5 text-xs">
                          <input
                            value={b.title || ''}
                            onChange={(e) =>
                              setCmsData((d) => {
                                const next = [...(d.settings.brandBenefits || [])];
                                next[idx] = { ...next[idx], title: e.target.value };
                                return { ...d, settings: { ...d.settings, brandBenefits: next } };
                              })
                            }
                            placeholder="Benefit Title"
                            className="aarini-input text-xs py-1.5"
                          />
                          <input
                            value={b.desc || ''}
                            onChange={(e) =>
                              setCmsData((d) => {
                                const next = [...(d.settings.brandBenefits || [])];
                                next[idx] = { ...next[idx], desc: e.target.value };
                                return { ...d, settings: { ...d.settings, brandBenefits: next } };
                              })
                            }
                            placeholder="Short description"
                            className="aarini-input text-xs py-1.5"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <button type="submit" className="aarini-btn-primary px-5 py-2 text-xs font-semibold">
                    Save About Us Content
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ===== REVIEWS ===== */}
          {section === 'reviews' && (
            <div className="space-y-5">
              {exceededReviewsReport.length > 0 && (
                <div className="aarini-card p-4 bg-[#FEF4E6] border-[#F5D6AA] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#8C4A00]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Historical Review Limit Audit ({exceededReviewsReport.length} combinations over 3 reviews)</span>
                  </div>
                  <p className="text-[11px] text-[#7A5413]">
                    Legacy reviews above 3 per customer/product are preserved safely; new submissions are blocked above 3.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {exceededReviewsReport.map((item, idx) => (
                      <div key={idx} className="rounded-lg bg-white/90 px-3 py-2 border border-[#F5D6AA] flex justify-between">
                        <span>
                          <strong>{item.customerName}</strong> — {item.productName}
                        </span>
                        <span className="font-bold text-[#8C4A00]">{item.count} reviews</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="aarini-card p-5 space-y-3">
                <h2 className="font-serif text-xl font-semibold text-[#7A0E2E]">Customer Product Reviews</h2>
                {reviewsList.length === 0 ? (
                  <p className="text-xs text-[#6B535A]">No product reviews submitted yet.</p>
                ) : (
                  reviewsList.map((r) => (
                    <div key={r.id} className="rounded-xl bg-[#FDF4EF] p-3.5 text-xs space-y-1">
                      <div className="flex justify-between">
                        <strong className="text-[#7A0E2E]">{r.productName}</strong>
                        <span className="text-[#B68030] font-bold">{r.rating} / 5 ★</span>
                      </div>
                      <p className="text-[#4B3138]">{r.comment}</p>
                      <div className="text-[11px] text-[#8C6D75]">
                        By {r.authorName} {r.isEdited ? '• Edited' : ''}
                      </div>
                      <div className="flex gap-3 items-center pt-2">
                        <strong className="capitalize">{r.moderationStatus}</strong>
                        {['approved', 'rejected', 'pending']
                          .filter((status) => status !== r.moderationStatus)
                          .map((status) => (
                            <button
                              key={status}
                              type="button"
                              className="aarini-btn-outline px-3 py-1"
                              onClick={async () => {
                                try {
                                  await api.patch(`/admin/reviews/${r.id}`, { status });
                                  await loadSectionData('reviews');
                                  showToast(`Review ${status}.`, 'success');
                                } catch {
                                  showToast('Unable to update review.', 'error');
                                }
                              }}
                            >
                              {status === 'approved' ? 'Approve' : status === 'rejected' ? 'Reject' : 'Return to pending'}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ===== SETTINGS & AUDIT LOGS ===== */}
          {section === 'settings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {cmsData.settings && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.put('/admin/cms/settings', cmsData.settings);
                    showToast('Store settings saved!', 'success');
                    refreshStorefront();
                  }}
                  className="lg:col-span-6 aarini-card p-5 space-y-3"
                >
                  <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Storefront Configuration</h2>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#5B4048] bg-[#FDF4EF] px-3 py-2 rounded-lg border border-[#EFE3DC]">
                    <input
                      type="checkbox"
                      checked={cmsData.settings.announcementEnabled !== false}
                      onChange={(e) =>
                        setCmsData((d) => ({
                          ...d,
                          settings: { ...d.settings, announcementEnabled: e.target.checked },
                        }))
                      }
                      className="accent-[#7A0E2E]"
                    />
                    <span>Show Top Announcement Bar</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#5B4048] bg-[#FDF4EF] px-3 py-2 rounded-lg border border-[#EFE3DC]">
                    <input
                      type="checkbox"
                      checked={cmsData.settings.whatsappEnabled !== false}
                      onChange={(e) =>
                        setCmsData((d) => ({
                          ...d,
                          settings: { ...d.settings, whatsappEnabled: e.target.checked },
                        }))
                      }
                      className="accent-[#7A0E2E]"
                    />
                    <span>Show Floating WhatsApp Assistance Button</span>
                  </label>
                  {[
                    ['announcementText', 'Announcement Bar Text'],
                    ['brandName', 'Brand Name'],
                    ['tagline', 'Hero Headline'],
                    ['heroSubtitle', 'Hero Subtitle'],
                    ['freeShippingThreshold', 'Free Shipping Threshold (₹)'],
                    ['contactEmail', 'Support Email'],
                    ['contactPhone', 'Support Phone'],
                    ['whatsappNumber', 'Business WhatsApp Number (e.g. 91XXXXXXXXXX)'],
                    ['contactAddress', 'Contact / Studio Address'],
                    ['supportHours', 'Support Hours'],
                    ['socialInstagram', 'Instagram Profile URL'],
                    ['socialFacebook', 'Facebook Profile URL'],
                    ['socialYoutube', 'YouTube Channel URL'],
                    ['storyTitle', 'About Us — Homepage Story Title'],
                    ['storyBody', 'About Us — Homepage Story'],
                    ['promoTitle', 'Promo Banner Title'],
                    ['promoSubtitle', 'Promo Banner Subtitle'],
                    ['promoCode', 'Promo Code'],
                    ['promoCtaLabel', 'Promo Button Label'],
                    ['promoCtaLink', 'Promo Button Link'],
                    ['newArrivalsBannerTitle', 'New Arrivals Banner Title'],
                    ['newArrivalsBannerSubtitle', 'New Arrivals Banner Subtitle'],
                    ['googleClientId', 'Google Sign-In OAuth Client ID'],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <label className="block text-xs font-semibold text-[#5B4048] mb-1">{label}</label>
                      <input
                        value={cmsData.settings[k] ?? ''}
                        onChange={(e) =>
                          setCmsData((d) => ({
                            ...d,
                            settings: {
                              ...d.settings,
                              [k]: k === 'freeShippingThreshold' ? Number(e.target.value || 0) : e.target.value,
                            },
                          }))
                        }
                        className="aarini-input text-xs"
                      />
                    </div>
                  ))}
                  <button type="submit" className="aarini-btn-primary px-5 py-2 text-xs font-semibold">
                    Save Store Settings
                  </button>
                </form>
              )}

              <div className="lg:col-span-6 aarini-card p-5 space-y-3">
                <h2 className="font-serif text-lg font-semibold text-[#7A0E2E]">Admin Audit Log</h2>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="rounded-lg bg-[#FDF4EF] p-2.5 text-xs flex justify-between gap-2">
                      <div>
                        <strong className="text-[#7A0E2E]">{log.action}</strong> ({log.entityType})
                        <div className="text-[11px] text-[#8C6D75]">{log.adminEmail}</div>
                      </div>
                      <span className="text-[10px] text-[#8C6D75] whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
