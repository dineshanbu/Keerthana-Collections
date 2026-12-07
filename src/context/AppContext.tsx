import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider, isFirebaseConfigured } from '../lib/firebase';
import { api, getMemoryAccessToken, setMemoryAccessToken } from '../services/api';
import { TRANSLATIONS, type AppLanguage } from '../i18n/translations';
import type {
  AppNotification,
  Banner,
  CartSummary,
  Category,
  NotificationPopupCampaign,
  PaymentConfig,
  Product,
  SiteSettings,
  Testimonial,
  User,
} from '../types';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  durationMs: number;
  createdAt: number;
}

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  cart: CartSummary | null;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  wishlistIds: Set<number>;
  settings: SiteSettings;
  paymentConfig: PaymentConfig;
  banners: Banner[];
  categories: Category[];
  testimonials: Testimonial[];
  notifications: AppNotification[];
  unreadNotificationCount: number;
  activePopup: NotificationPopupCampaign | null;
  refreshNotifications: (category?: string) => Promise<void>;
  markNotificationRead: (id: number) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  dismissNotification: (id: number) => Promise<void>;
  refreshPopup: () => Promise<void>;
  dismissPopup: (campaignId: number, dontShowAgain?: boolean) => Promise<void>;
  soundMuted: boolean;
  toggleSoundMuted: () => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: (typeof TRANSLATIONS)['en'] | (typeof TRANSLATIONS)['ta'];
  mobileSheetOpen: boolean;
  setMobileSheetOpen: (open: boolean) => void;
  toasts: ToastItem[];
  showToast: (
    message: string,
    type?: ToastType,
    title?: string,
    options?: { actionLabel?: string; actionUrl?: string; durationMs?: number }
  ) => void;
  dismissToast: (id: string) => void;
  setSession: (token: string, user: User) => void;
  loginWithGoogle: () => Promise<User>;
  loginWithGoogleCredential: (credential: string) => Promise<User>;
  loginWithGoogleCode: (code: string, redirectUri: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshCart: (deliveryMethod?: string) => Promise<void>;
  refreshWishlist: () => Promise<void>;
  addToCart: (productId: number, quantity?: number, variantLabel?: string, openDrawer?: boolean) => Promise<boolean>;
  addingToCartIds: number[];
  variantSheetProduct: Product | null;
  openVariantSheet: (product: Product) => void;
  closeVariantSheet: () => void;
  recentlyViewedIds: number[];
  recordRecentlyViewed: (productId: number) => void;
  updateCartItemQty: (itemId: number, quantity: number) => Promise<void>;
  updateCartItemVariant: (itemId: number, variantLabel: string) => Promise<boolean>;
  removeCartItem: (itemId: number) => Promise<void>;
  toggleSaveForLater: (itemId: number, saved: boolean) => Promise<boolean>;
  updatingCartItemIds: number[];
  clearCart: () => Promise<void>;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  saveGiftNote: (note: string) => Promise<boolean>;
  toggleWishlist: (productId: number) => Promise<void>;
  refreshStorefront: () => Promise<void>;
}

const DEFAULT_SETTINGS: SiteSettings = {
  brandName: 'Keerthana Collections',
  tagline: 'Timeless Drapes for the Modern Woman',
  heroSubtitle: 'Elegant Sarees for Every Occasion',
  storyTitle: 'The Keerthana Collections Story',
  storyBody:
    'Keerthana Collections brings together the richness of Indian textiles, timeless craftsmanship, and contemporary style. We curate elegant, high-quality sarees that celebrate tradition, womanhood, and every special moment in your life.',
  storyImageUrl: '/src/assets/images/saree_banarasi_maroon_1796243106560.jpg',
  contactPhone: '+91 98765 43210',
  whatsappNumber: '',
  whatsappEnabled: true,
  contactEmail: 'care@keerthanacollections.com',
  contactAddress: 'A-102, Lotus Enclave, Bannerghatta Road, Bengaluru, Karnataka – 560076',
  supportHours: 'Mon – Sat, 10:00 AM – 7:00 PM (IST)',
  freeShippingThreshold: 2500,
  standardShippingFee: 149,
  expressShippingFee: 99,
  sameDayShippingFee: 199,
  gstin: '29AAACA1234B1Z5',
  socialInstagram: 'https://instagram.com/keerthanacollections',
  socialFacebook: 'https://facebook.com/keerthanacollections',
  socialYoutube: 'https://youtube.com/@keerthanacollections',
  socialPinterest: 'https://pinterest.com/keerthanacollections',
  promoTitle: 'Festive Season Special',
  promoSubtitle: 'Up to 30% Off on Select Handwoven Silks',
  promoCode: 'KEERTHANA10',
  promoCtaLabel: 'Shop Festive Sarees',
  promoCtaLink: '/sarees?occasion=Festive',
  promoImageUrl: '/src/assets/images/festive_stacked_silks.jpg',
  announcementEnabled: true,
  announcementText:
    'Free Shipping on Orders Above ₹2,500  |  Easy Returns Within 7 Days  |  100% Authentic & Handpicked Sarees',
  newsletterTitle: 'Join the Keerthana Loom Circle',
  newsletterSubtitle:
    'Receive private invitations to new arrivals, festive offers, and handloom care previews.',
  newArrivalsBannerTitle: 'New Arrivals',
  newArrivalsBannerSubtitle:
    'Fresh handloom designs, timeless silk weaves, and everyday elegance straight from master looms.',
  brandBenefits: [
    { title: 'Handpicked Collections', desc: 'Curated directly with care for graceful drapes' },
    { title: 'Premium Quality', desc: 'Finely inspected silk & cotton weaves' },
    { title: 'Traditional Craftsmanship', desc: 'Celebrating regional handloom weaving traditions' },
    { title: 'Dedicated Customer Care', desc: 'Attentive styling, packaging & delivery support' },
  ],
  aboutHeroEyebrow: 'THE KEERTHANA HERITAGE',
  aboutHeroTitle: 'About Keerthana Collections',
  aboutHeroSubtitle:
    'Celebrating the timeless beauty of Indian weaves with elegance, thoughtful curation, and enduring grace.',
  aboutHeroImageUrl: '/src/assets/images/saree_chanderi_blush_1796243184738.jpg',
  aboutStoryLabel: 'OUR BRAND STORY',
  aboutMissionTitle: 'Our Mission',
  aboutMissionBody:
    'To bring thoughtfully curated, authentic Indian sarees to modern wardrobes while honoring the weavers, artistry, and cultural nuances behind every handpicked drape.',
  aboutVisionTitle: 'Our Vision',
  aboutVisionBody:
    'To be a trusted destination where traditional textiles meet contemporary refinement — creating heirloom pieces designed to be cherished across occasions and generations.',
  aboutCraftEyebrow: 'HERITAGE WEAVES & ARTISTRY',
  aboutCraftTitle: 'Traditional Weaves and Craftsmanship',
  aboutCraftBody:
    'From richly brocaded Banarasi silk and temple-bordered Kanchipuram drapes to airy Chanderi, Paithani, and luminous Tussar weaves, each saree is chosen for balanced drape, fine zari detailing, and tactile comfort.',
  aboutCraftImageUrl: '/src/assets/images/saree_kanchipuram_zari_1796243182832.jpg',
  aboutPromiseTitle: 'Our Promise',
  aboutPromiseBody:
    'Every order is carefully quality-checked, folded with care, and dispatched with clear communication from boutique desk to doorstep.',
  aboutCtaTitle: 'Explore Our Handpicked Saree Collections',
  aboutCtaSubtitle:
    'Discover festive silks, wedding heirlooms, and graceful everyday weaves curated for your special moments.',
  aboutCtaPrimaryLabel: 'Explore Collections',
  aboutCtaPrimaryLink: '/sarees',
  aboutCtaSecondaryLabel: 'Contact Us',
  aboutCtaSecondaryLink: '/contact-us',
  aboutShowMissionVision: true,
  aboutShowBenefits: true,
  aboutShowCraft: true,
  aboutShowPromise: true,
  googleClientId: '',
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessTokenState, setAccessTokenState] = useState<string | null>(() => getMemoryAccessToken());
  const [authReady, setAuthReady] = useState(false);
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<Set<number>>(new Set());
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>({
    codEnabled: false,
    onlinePaymentEnabled: false,
    gatewayName: null,
  });
  const [banners, setBanners] = useState<Banner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [activePopup, setActivePopup] = useState<NotificationPopupCampaign | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [addingToCartIds, setAddingToCartIds] = useState<number[]>([]);
  const addingCartLockRef = useRef<Set<number>>(new Set());
  const [updatingCartItemIds, setUpdatingCartItemIds] = useState<number[]>([]);
  const updatingCartLockRef = useRef<Set<number>>(new Set());
  const [variantSheetProduct, setVariantSheetProduct] = useState<Product | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<number[]>(() => {
    try {
      const raw = window.localStorage.getItem('keerthana_recently_viewed');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((n) => Number.isFinite(Number(n))).map(Number).slice(0, 10) : [];
    } catch {
      return [];
    }
  });
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    try {
      const saved = window.localStorage.getItem('kc_language');
      return saved === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });
  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('kc_language', lang);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const lastToastKeyRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = 'success',
      title?: string,
      options?: { actionLabel?: string; actionUrl?: string; durationMs?: number }
    ) => {
      const dedupKey = `${type}|${title || ''}|${message}`;
      const now = Date.now();
      if (lastToastKeyRef.current.key === dedupKey && now - lastToastKeyRef.current.ts < 1800) {
        return;
      }
      lastToastKeyRef.current = { key: dedupKey, ts: now };

      const defaultTitles: Record<ToastType, string> = {
        success: 'Success',
        error: 'Action Needed',
        warning: 'Attention',
        info: 'Notice',
      };
      const durationMs =
        options?.durationMs !== undefined ? options.durationMs : type === 'error' ? 0 : type === 'warning' ? 5000 : 4500;
      const id = `${now}_${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => [
        ...prev.slice(-2),
        {
          id,
          type,
          title: title || defaultTitles[type],
          message,
          actionLabel: options?.actionLabel,
          actionUrl: options?.actionUrl,
          durationMs,
          createdAt: now,
        },
      ]);

      if (durationMs > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
      }
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const { data } = await api.get('/content/storefront');
      if (data?.success) {
        const merged = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
        setSettings(merged);
        if (typeof document !== 'undefined' && merged.brandName) {
          document.title = `${merged.brandName} — ${merged.tagline || 'Timeless Drapes for the Modern Woman'}`;
        }
        if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
        setBanners(data.banners || []);
        setCategories(data.categories || []);
        setTestimonials(data.testimonials || []);
      }
    } catch {
      // keep defaults
    }
  }, []);

  const refreshNotifications = useCallback(async (category = 'all') => {
    if (!getMemoryAccessToken()) {
      setNotifications([]);
      setUnreadNotificationCount(0);
      return;
    }
    try {
      const { data } = await api.get('/notifications', { params: { category, limit: 25 } });
      if (data?.success) {
        setNotifications(data.notifications || []);
        setUnreadNotificationCount(Number(data.unreadCount || 0));
      }
    } catch {
      // keep existing
    }
  }, []);

  const refreshPopup = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/popups');
      if (data?.success) {
        setActivePopup(data.popup || null);
      }
    } catch {
      // ignore
    }
  }, []);

  const markNotificationRead = useCallback(async (id: number) => {
    try {
      const { data } = await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      if (typeof data?.unreadCount === 'number') setUnreadNotificationCount(data.unreadCount);
      else setUnreadNotificationCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await api.post('/notifications/mark-read');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotificationCount(0);
    } catch {
      // ignore
    }
  }, []);

  const dismissNotification = useCallback(async (id: number) => {
    try {
      const { data } = await api.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (typeof data?.unreadCount === 'number') setUnreadNotificationCount(data.unreadCount);
    } catch {
      // ignore
    }
  }, []);

  const dismissPopup = useCallback(async (campaignId: number, dontShowAgain = false) => {
    setActivePopup(null);
    try {
      await api.post(`/notifications/popups/${campaignId}/dismiss`, { dontShowAgain });
    } catch {
      // ignore
    }
  }, []);

  const refreshCart = useCallback(async (deliveryMethod = 'Standard Delivery') => {
    try {
      const { data } = await api.get('/cart', { params: { deliveryMethod } });
      if (data?.success) setCart(data.cart);
    } catch {
      // ignore transient error
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    try {
      const { data } = await api.get('/wishlist');
      if (data?.success && Array.isArray(data.items)) {
        setWishlistIds(new Set(data.items.map((i: any) => i.productId)));
      }
    } catch {
      setWishlistIds(new Set());
    }
  }, []);

  const setSession = useCallback(
    (token: string, nextUser: User) => {
      setMemoryAccessToken(token);
      setAccessTokenState(token);
      setUser(nextUser);
      refreshCart();
      refreshWishlist();
      refreshNotifications();
      refreshPopup();
    },
    [refreshCart, refreshWishlist, refreshNotifications, refreshPopup]
  );

  const refreshProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      if (data?.success && data.user) setUser(data.user);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.post('/auth/refresh');
        if (active && data?.success && data.accessToken && data.user) {
          setMemoryAccessToken(data.accessToken);
          setAccessTokenState(data.accessToken);
          setUser(data.user);
        }
      } catch {
        // Guest session
      } finally {
        if (active) {
          setAuthReady(true);
          refreshCart();
          refreshWishlist();
          refreshStorefront();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshCart, refreshWishlist, refreshStorefront]);

  useEffect(() => {
    if (authReady) {
      refreshWishlist();
      refreshPopup();
    }
  }, [authReady, user?.id, refreshWishlist, refreshPopup]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const isPreview =
      new URLSearchParams(window.location.search).get('previewDraft') === '1' ||
      window.name === 'aarini_preview_frame';
    if (!isPreview) return;
    const ch = new BroadcastChannel('aarini_catalog_preview');
    ch.onmessage = () => {
      void refreshStorefront();
    };
    return () => ch.close();
  }, [refreshStorefront]);

  // Real-Time Socket.IO Connection + Auto-Reconnect Sync
  useEffect(() => {
    const token = accessTokenState || getMemoryAccessToken();
    if (!authReady || !user || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setNotifications([]);
      setUnreadNotificationCount(0);
      return;
    }

    refreshNotifications();

    const sock = io({
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1500,
    });
    socketRef.current = sock;

    let refreshAttempted = false;
    sock.on('connect', () => {
      refreshAttempted = false;
      refreshNotifications();
      refreshPopup();
    });

    sock.on('connect_error', async () => {
      if (refreshAttempted) return;
      refreshAttempted = true;
      try {
        const { data } = await api.post('/auth/refresh');
        if (data?.success && data.accessToken) {
          setMemoryAccessToken(data.accessToken);
          setAccessTokenState(data.accessToken);
        }
      } catch {
        // fallback poll handles disconnection gracefully
      }
    });

    sock.on('notification:new', (payload: { notification?: AppNotification; unreadCount?: number }) => {
      if (payload?.notification) {
        const incoming = payload.notification;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === incoming.id)) return prev;
          return [incoming, ...prev].slice(0, 40);
        });
        showToast(
          incoming.message,
          incoming.priority === 'high' || incoming.priority === 'urgent' ? 'warning' : 'info',
          incoming.title,
          {
            actionLabel: incoming.ctaLabel || 'View',
            actionUrl: incoming.destinationUrl || '/account/notifications',
            durationMs: 6500,
          }
        );
      }
      if (typeof payload?.unreadCount === 'number') {
        setUnreadNotificationCount(payload.unreadCount);
      } else {
        setUnreadNotificationCount((c) => c + 1);
      }
    });

    sock.on('notification:read', (payload: { id?: number; unreadCount?: number }) => {
      if (payload?.id) {
        setNotifications((prev) => prev.map((n) => (n.id === payload.id ? { ...n, isRead: true } : n)));
      }
      if (typeof payload?.unreadCount === 'number') {
        setUnreadNotificationCount(payload.unreadCount);
      }
    });

    sock.on('notification:all-read', () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotificationCount(0);
    });

    sock.on('notification:dismissed', (payload: { id?: number; unreadCount?: number }) => {
      if (payload?.id) {
        setNotifications((prev) => prev.filter((n) => n.id !== payload.id));
      }
      if (typeof payload?.unreadCount === 'number') {
        setUnreadNotificationCount(payload.unreadCount);
      }
    });

    sock.on('notification:popup', (payload: { campaign?: NotificationPopupCampaign }) => {
      if (payload?.campaign) {
        setActivePopup(payload.campaign);
      }
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
        refreshPopup();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    const fallbackPoll = window.setInterval(() => {
      if (!sock.connected) {
        refreshNotifications();
      }
    }, 15000);

    return () => {
      window.clearInterval(fallbackPoll);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      sock.disconnect();
      if (socketRef.current === sock) socketRef.current = null;
    };
  }, [authReady, user?.id, accessTokenState, refreshNotifications, refreshPopup, showToast]);

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase Google Sign-In is not configured.');
    }
    const result = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await result.user.getIdToken();
    const { data } = await api.post('/auth/google', { idToken, provider: 'firebase' });
    if (!data?.success) throw new Error(data?.error || 'Google sign-in failed');
    setSession(data.accessToken, data.user);
    showToast(`Welcome back, ${data.user.fullName}!`, 'success');
    return data.user;
  }, [setSession, showToast]);

  const loginWithGoogleCredential = useCallback(
    async (credential: string): Promise<User> => {
      const { data } = await api.post('/auth/google', { credential, provider: 'gis' });
      if (!data?.success) throw new Error(data?.error || 'Google sign-in failed');
      setSession(data.accessToken, data.user);
      showToast(`Welcome back, ${data.user.fullName}!`, 'success');
      return data.user;
    },
    [setSession, showToast]
  );

  const loginWithGoogleCode = useCallback(
    async (code: string, redirectUri: string): Promise<User> => {
      const { data } = await api.post('/auth/google/code', { code, redirectUri });
      if (!data?.success) throw new Error(data?.error || 'Google sign-in failed');
      setSession(data.accessToken, data.user);
      showToast(`Welcome, ${data.user.fullName}!`, 'success');
      return data.user;
    },
    [setSession, showToast]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
      if (auth) await signOut(auth).catch(() => {});
    } catch {
      // ignore
    }
    setMemoryAccessToken(null);
    setAccessTokenState(null);
    setUser(null);
    setNotifications([]);
    setUnreadNotificationCount(0);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    refreshCart();
    refreshWishlist();
    showToast('Signed out safely.', 'info');
  }, [refreshCart, refreshWishlist, showToast]);

  const recordRecentlyViewed = useCallback((productId: number) => {
    if (!Number.isFinite(productId) || productId <= 0) return;
    setRecentlyViewedIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 10);
      try {
        window.localStorage.setItem('keerthana_recently_viewed', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const addToCart = useCallback(
    async (productId: number, quantity = 1, variantLabel?: string, openDrawer = true) => {
      if (addingCartLockRef.current.has(productId)) {
        return false;
      }
      addingCartLockRef.current.add(productId);
      setAddingToCartIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
      try {
        const { data } = await api.post('/cart/items', { productId, quantity, variantLabel });
        if (data?.success) {
          setCart(data.cart);
          showToast('Product added to your cart', 'success', 'Added to Cart', {
            actionLabel: 'View Cart',
            actionUrl: '/cart',
            durationMs: 3200,
          });
          if (openDrawer) setCartDrawerOpen(true);
          return true;
        }
        return false;
      } catch (err: any) {
        showToast(err?.response?.data?.error || 'Could not add item to cart.', 'error');
        return false;
      } finally {
        addingCartLockRef.current.delete(productId);
        setAddingToCartIds((prev) => prev.filter((id) => id !== productId));
      }
    },
    [showToast]
  );

  const updateCartItemQty = useCallback(
    async (itemId: number, quantity: number) => {
      if (updatingCartLockRef.current.has(itemId)) return;
      updatingCartLockRef.current.add(itemId);
      setUpdatingCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
      try {
        const { data } = await api.patch(`/cart/items/${itemId}`, { quantity });
        if (data?.success) {
          setCart(data.cart);
          if (data.notice) showToast(data.notice, 'warning');
        }
      } catch (err: any) {
        showToast(err?.response?.data?.error || 'Could not update quantity.', 'error');
      } finally {
        updatingCartLockRef.current.delete(itemId);
        setUpdatingCartItemIds((prev) => prev.filter((id) => id !== itemId));
      }
    },
    [showToast]
  );

  const updateCartItemVariant = useCallback(
    async (itemId: number, variantLabel: string) => {
      if (updatingCartLockRef.current.has(itemId)) return false;
      updatingCartLockRef.current.add(itemId);
      setUpdatingCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
      try {
        const { data } = await api.patch(`/cart/items/${itemId}`, { variantLabel });
        if (data?.success) {
          setCart(data.cart);
          showToast('Saree finishing option updated', 'success');
          return true;
        }
        return false;
      } catch (err: any) {
        showToast(err?.response?.data?.error || 'Could not update option.', 'error');
        return false;
      } finally {
        updatingCartLockRef.current.delete(itemId);
        setUpdatingCartItemIds((prev) => prev.filter((id) => id !== itemId));
      }
    },
    [showToast]
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      if (updatingCartLockRef.current.has(itemId)) return;
      updatingCartLockRef.current.add(itemId);
      setUpdatingCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
      try {
        const { data } = await api.delete(`/cart/items/${itemId}`);
        if (data?.success) {
          setCart(data.cart);
          showToast('Item removed from cart', 'info');
        }
      } catch {
        showToast('Failed to remove item', 'error');
      } finally {
        updatingCartLockRef.current.delete(itemId);
        setUpdatingCartItemIds((prev) => prev.filter((id) => id !== itemId));
      }
    },
    [showToast]
  );

  const toggleSaveForLater = useCallback(
    async (itemId: number, saved: boolean) => {
      if (updatingCartLockRef.current.has(itemId)) return false;
      updatingCartLockRef.current.add(itemId);
      setUpdatingCartItemIds((prev) => (prev.includes(itemId) ? prev : [...prev, itemId]));
      try {
        const { data } = await api.patch(`/cart/items/${itemId}`, { savedForLater: saved });
        if (data?.success) {
          setCart(data.cart);
          showToast(
            data.notice || (saved ? 'Saved for later' : 'Moved back to cart'),
            data.notice ? 'warning' : 'info'
          );
          return true;
        }
        return false;
      } catch (err: any) {
        showToast(err?.response?.data?.error || 'Could not update item', 'error');
        return false;
      } finally {
        updatingCartLockRef.current.delete(itemId);
        setUpdatingCartItemIds((prev) => prev.filter((id) => id !== itemId));
      }
    },
    [showToast]
  );

  const clearCart = useCallback(async () => {
    try {
      const { data } = await api.delete('/cart/clear');
      if (data?.success) {
        setCart(data.cart);
        showToast('Shopping cart cleared', 'info');
      }
    } catch {
      showToast('Failed to clear cart', 'error');
    }
  }, [showToast]);

  const applyCoupon = useCallback(async (code: string) => {
    try {
      const { data } = await api.post('/cart/coupon', { code });
      if (data?.success) {
        setCart(data.cart);
        return { ok: true, message: data.message || 'Coupon applied!' };
      }
      return { ok: false, message: data?.error || 'Invalid coupon' };
    } catch (err: any) {
      return { ok: false, message: err?.response?.data?.error || 'Invalid coupon code' };
    }
  }, []);

  const saveGiftNote = useCallback(async (giftNote: string) => {
    try {
      const { data } = await api.patch('/cart/gift-note', { giftNote });
      if (data?.success) {
        setCart(data.cart);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const toggleWishlist = useCallback(
    async (productId: number) => {
      try {
        const { data } = await api.post('/wishlist/toggle', { productId });
        if (data?.success) {
          setWishlistIds((prev) => {
            const next = new Set(prev);
            if (data.wishlisted) next.add(productId);
            else next.delete(productId);
            return next;
          });
          showToast(data.wishlisted ? 'Saved to your wishlist' : 'Removed from wishlist', 'info');
        }
      } catch {
        showToast('Unable to update wishlist', 'error');
      }
    },
    [showToast]
  );

  const isAdmin = Boolean(user && ['admin', 'super_admin', 'manager'].includes(user.role));

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        cart,
        cartDrawerOpen,
        setCartDrawerOpen,
        wishlistIds,
        settings,
        paymentConfig,
        banners,
        categories,
        testimonials,
        notifications,
        unreadNotificationCount,
        activePopup,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        dismissNotification,
        refreshPopup,
        dismissPopup,
        soundMuted,
        toggleSoundMuted: () => setSoundMuted((m) => !m),
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        mobileSheetOpen,
        setMobileSheetOpen,
        toasts,
        showToast,
        dismissToast,
        setSession,
        loginWithGoogle,
        loginWithGoogleCredential,
        loginWithGoogleCode,
        logout,
        refreshProfile,
        refreshCart,
        refreshWishlist,
        addToCart,
        addingToCartIds,
        variantSheetProduct,
        openVariantSheet: (p: Product) => setVariantSheetProduct(p),
        closeVariantSheet: () => setVariantSheetProduct(null),
        recentlyViewedIds,
        recordRecentlyViewed,
        updateCartItemQty,
        updateCartItemVariant,
        removeCartItem,
        toggleSaveForLater,
        updatingCartItemIds,
        clearCart,
        applyCoupon,
        saveGiftNote,
        toggleWishlist,
        refreshStorefront,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
