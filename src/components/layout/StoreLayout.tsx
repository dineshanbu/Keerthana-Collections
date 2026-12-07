import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Facebook,
  Heart,
  Instagram,
  Home,
  LayoutGrid,
  LogOut,
  Mail,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  User as UserIcon,
  X,
  Youtube,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import {
  AariniLogo,
  CornerLotusArt,
  LotusMark,
  PaymentMethodLogos,
  SareeImage,
  WhatsAppIcon,
  getInstagramHref,
  getWhatsAppHref,
} from '../common/BrandElements';
import {
  AnnouncementPopupModal,
  GlassToastStack,
  NotificationBellControl,
} from '../common/NotificationComponents';
import { FreeShippingProgress } from '../common/FreeShippingProgress';
import { SearchBar } from '../common/SearchBar';
import { VariantSelectSheet } from '../products/VariantSelectSheet';

const DesktopCategoriesDropdown: React.FC<{
  categories: { id: number; name: string; slug: string }[];
  isActive: boolean;
}> = ({ categories, isActive }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const hoverOpenedAtRef = useRef(0);
  const location = useLocation();

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    setOpen(false);
    clearCloseTimer();
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => () => clearCloseTimer(), []);

  return (
    <div
      ref={containerRef}
      className="relative"
      data-categories-dropdown="true"
      onMouseEnter={() => {
        clearCloseTimer();
        if (!open) hoverOpenedAtRef.current = Date.now();
        setOpen(true);
      }}
      onMouseLeave={() => {
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => setOpen(false), 150);
      }}
    >
      <button
        type="button"
        data-categories-trigger="true"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          clearCloseTimer();
          if (!open) {
            setOpen(true);
          } else if (Date.now() - hoverOpenedAtRef.current > 280) {
            setOpen(false);
          }
        }}
        className={`inline-flex items-center gap-1 py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isActive
            ? 'border-[#800E30] text-[#800E30] font-semibold'
            : 'border-transparent hover:text-[#800E30]'
        }`}
      >
        <span>Categories</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.8}
        />
      </button>
      {open && (
        <div role="menu" data-categories-menu="true" className="absolute left-0 top-full pt-1.5 w-60 z-50">
          <div className="aarini-card p-2 shadow-xl bg-[#FFFDFB]/98 backdrop-blur-md">
            <Link
              to="/sarees"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 text-sm rounded-lg hover:bg-[#FAEEE7] text-[#800E30] font-semibold"
            >
              All Sarees
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block px-3 py-2 text-sm rounded-lg hover:bg-[#FAEEE7] text-[#292020]"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const AccountProfileDropdown: React.FC = () => {
  const { user, logout } = useApp();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) {
    return (
      <Link
        to="/login"
        aria-label="Sign In"
        className="inline-flex items-center justify-center gap-2 w-10 h-10 sm:w-auto sm:h-auto sm:px-4 sm:py-2 rounded-lg lg:border lg:border-[#DEC9C3] lg:bg-white/90 text-[15px] font-semibold text-[#3B232A] lg:text-[#800E30] hover:bg-[#FAEEE7] lg:hover:border-[#800E30] transition-colors whitespace-nowrap shrink-0 lg:shadow-2xs"
      >
        <UserIcon className="w-[21px] h-[21px] lg:w-5 lg:h-5" strokeWidth={1.85} />
        <span className="hidden lg:inline">Sign In</span>
      </Link>
    );
  }

  const isAdmin = ['admin', 'super_admin', 'manager'].includes(user.role);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-profile-menu-trigger="true"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center justify-center gap-2 w-10 h-10 lg:w-auto lg:h-auto lg:px-3.5 lg:py-2 rounded-lg lg:border text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 lg:shadow-2xs cursor-pointer ${
          open
            ? 'bg-[#FAEEE7] text-[#800E30] lg:border-[#800E30]'
            : 'text-[#3B232A] lg:text-[#800E30] lg:border-[#DEC9C3] lg:bg-white/95 hover:bg-[#FAEEE7] lg:hover:border-[#800E30]'
        }`}
      >
        <UserIcon className="w-[21px] h-[21px] lg:w-[19px] lg:h-[19px]" strokeWidth={1.9} />
        <span className="hidden lg:inline max-w-[110px] truncate">{user.fullName.split(' ')[0]}</span>
        <ChevronDown
          className={`hidden lg:inline w-4 h-4 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          strokeWidth={2}
        />
      </button>

      {open && (
        <div
          role="menu"
          data-profile-menu="true"
          className="absolute right-0 top-full mt-2 w-60 rounded-xl bg-white border border-[#DEC9C3] shadow-[0_14px_34px_rgba(41,32,32,0.16)] py-1.5 z-[80] font-sans text-[#292020]"
        >
          <div className="px-3.5 py-2.5 border-b border-[#EFE3DB] bg-[#FCF7F2]/60">
            <div className="text-[13px] font-semibold text-[#292020] truncate">{user.fullName}</div>
            <div className="text-[11px] text-[#75645E] truncate">{user.email}</div>
          </div>

          <div className="py-1">
            <Link
              to="/account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-medium hover:bg-[#FAEEE7] hover:text-[#800E30] transition-colors"
            >
              <UserIcon className="w-4 h-4 text-[#800E30] shrink-0" />
              <span>My Account</span>
            </Link>
            <Link
              to="/account/orders"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-medium hover:bg-[#FAEEE7] hover:text-[#800E30] transition-colors"
            >
              <Package className="w-4 h-4 text-[#800E30] shrink-0" />
              <span>My Orders</span>
            </Link>
            <Link
              to="/wishlist"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-medium hover:bg-[#FAEEE7] hover:text-[#800E30] transition-colors"
            >
              <Heart className="w-4 h-4 text-[#800E30] shrink-0" />
              <span>Wishlist</span>
            </Link>
            <Link
              to="/account/addresses"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-medium hover:bg-[#FAEEE7] hover:text-[#800E30] transition-colors"
            >
              <MapPin className="w-4 h-4 text-[#800E30] shrink-0" />
              <span>Saved Addresses</span>
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-[13.5px] font-semibold text-[#800E30] hover:bg-[#FAEEE7] transition-colors"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin Panel</span>
              </Link>
            )}
          </div>

          <div className="border-t border-[#EFE3DB] mt-0.5 pt-1.5 px-1.5">
            <button
              type="button"
              role="menuitem"
              data-profile-logout-btn="true"
              onClick={async () => {
                setOpen(false);
                await logout();
                navigate('/');
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] font-semibold text-[#B3263A] bg-[#FFF7F7] hover:bg-[#FFE9EB] transition-colors text-left cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const StoreLayout: React.FC<{
  children: React.ReactNode;
  fullFooter?: boolean;
  compactFooter?: boolean;
  cartMinimalFooter?: boolean;
  hideMobileSearch?: boolean;
  hideMobileBottomNav?: boolean;
  headerVariant?: 'default' | 'product';
}> = ({ children, fullFooter = false, compactFooter = false, cartMinimalFooter = false, hideMobileSearch, hideMobileBottomNav, headerVariant = 'default' }) => {
  const {
    user,
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    wishlistIds,
    settings,
    categories,
    updateCartItemQty,
    removeCartItem,
    mobileSheetOpen,
    toasts,
    dismissToast,
    language,
    setLanguage,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pdpSearchOpen, setPdpSearchOpen] = useState(false);
  const [openFooterAcc, setOpenFooterAcc] = useState<Record<string, boolean>>({});
  const [pastHero, setPastHero] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const syncScrollState = () => {
      const heroEl = document.getElementById('aarini-hero-banner');
      if (heroEl) {
        const rect = heroEl.getBoundingClientRect();
        setPastHero(rect.bottom <= 0);
      } else {
        setPastHero(window.scrollY > 150);
      }
      setShowBackToTop(window.scrollY > 360);
    };

    syncScrollState();
    const heroEl = document.getElementById('aarini-hero-banner');
    let observer: IntersectionObserver | null = null;
    if (heroEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            setPastHero(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
          }
        },
        { threshold: 0 }
      );
      observer.observe(heroEl);
    }

    window.addEventListener('scroll', syncScrollState, { passive: true });
    window.addEventListener('resize', syncScrollState, { passive: true });
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', syncScrollState);
      window.removeEventListener('resize', syncScrollState);
    };
  }, [location.pathname]);

  const itemCount = cart?.itemCount || 0;
  const instagramHref = getInstagramHref(settings.socialInstagram);
  const hasInstagram = Boolean(instagramHref);
  const rawWhatsappHref = getWhatsAppHref(settings.whatsappNumber, settings.contactPhone);
  const whatsappHref = settings.whatsappEnabled !== false ? rawWhatsappHref : null;
  const hasFacebook = /^https:\/\/(www\.)?facebook\.com\//i.test(settings.socialFacebook || '');
  const hasYoutube = /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(settings.socialYoutube || '');

  const currentSearchParams = new URLSearchParams(location.search);
  const isNewArrivalsActive =
    location.pathname === '/new-arrivals' ||
    (location.pathname === '/sarees' && currentSearchParams.get('newArrival') === 'true');
  const isCategoriesActive =
    location.pathname.startsWith('/category') ||
    (location.pathname.startsWith('/sarees') && !isNewArrivalsActive);
  const navCategories = categories.filter((c) => c.showInNavigation !== false);
  const annCfg = settings.announcementConfig;
  const annMessages = (settings.announcementMessages || []).filter((m) => Boolean(m.message?.trim()));
  const annCombinedText =
    annMessages.length > 0
      ? annMessages.map((m) => m.message).join('  |  ')
      : String(settings.announcementText || '').trim();
  const showAnnouncement =
    (annCfg ? annCfg.enabled : settings.announcementEnabled !== false) && Boolean(annCombinedText);
  const marqueeDurationSec = Math.max(10, Math.min(80, Number(annCfg?.scrollSpeed || 28)));
  const marqueeDir = annCfg?.direction === 'right' ? 'reverse' : 'normal';

  const isPdpHeader = headerVariant === 'product';
  const showMobileSearch =
    isPdpHeader
      ? pdpSearchOpen
      : hideMobileSearch !== undefined
      ? !hideMobileSearch
      : !['/checkout', '/login', '/register', '/otp-login', '/forgot-password', '/reset-password', '/cart'].includes(
          location.pathname
        ) && !location.pathname.startsWith('/order-confirmed/');

  const shouldHideMobileBottomNav =
    Boolean(hideMobileBottomNav) ||
    location.pathname === '/checkout' ||
    location.pathname.startsWith('/product/') ||
    mobileSheetOpen ||
    mobileMenuOpen ||
    cartDrawerOpen;

  const renderHeaderContent = (isGlass = false) => (
    <div
      className={`max-w-[1440px] mx-auto px-2.5 sm:px-8 ${
        isGlass ? 'h-[56px] sm:h-[74px] sm:px-6' : 'h-[56px] sm:h-[84px]'
      } flex items-center justify-between gap-2 sm:gap-6`}
    >
      <div className="flex items-center gap-1.5 shrink-0 min-w-0">
        {isPdpHeader && (
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/sarees'))}
            aria-label="Go back"
            className="lg:hidden w-10 h-10 -ml-1 rounded-lg text-[#292020] hover:bg-[#FAEEE7] inline-flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <Link to="/" className="shrink-0 lg:hidden">
          <AariniLogo size="sm" />
        </Link>
        <Link to="/" className="shrink-0 hidden lg:inline-flex">
          <AariniLogo size={isGlass ? 'lg' : 'xl'} />
        </Link>
      </div>

      <nav className="hidden lg:flex items-center gap-7 xl:gap-9 text-[16px] xl:text-[16.5px] font-medium text-[#292020] pl-4">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `inline-flex items-center gap-1.5 py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isActive
                ? 'border-[#800E30] text-[#800E30] font-semibold'
                : 'border-transparent hover:text-[#800E30]'
            }`
          }
        >
          <Home className="w-4 h-4" strokeWidth={1.8} />
          <span>Home</span>
        </NavLink>

        <DesktopCategoriesDropdown categories={navCategories} isActive={isCategoriesActive} />

        <Link
          to="/new-arrivals"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            isNewArrivalsActive
              ? 'border-[#800E30] text-[#800E30] font-semibold'
              : 'border-transparent hover:text-[#800E30]'
          }`}
        >
          New Arrivals
        </Link>
        <NavLink
          to="/about-us"
          className={({ isActive }) =>
            `py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isActive ? 'border-[#800E30] text-[#800E30] font-semibold' : 'border-transparent hover:text-[#800E30]'
            }`
          }
        >
          About Us
        </NavLink>
        <NavLink
          to="/contact-us"
          className={({ isActive }) =>
            `py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isActive ? 'border-[#800E30] text-[#800E30] font-semibold' : 'border-transparent hover:text-[#800E30]'
            }`
          }
        >
          Contact
        </NavLink>
      </nav>

      {/* Right Utility Actions */}
      <div className="flex items-center gap-0.5 sm:gap-3.5 shrink-0">
        {isPdpHeader && (
          <button
            type="button"
            onClick={() => setPdpSearchOpen((prev) => !prev)}
            aria-label="Toggle product search"
            className={`lg:hidden w-10 h-10 rounded-lg inline-flex items-center justify-center transition-colors ${
              pdpSearchOpen ? 'bg-[#FAEEE7] text-[#800E30]' : 'text-[#3B232A] hover:bg-[#FAEEE7]'
            }`}
          >
            {pdpSearchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" strokeWidth={1.85} />}
          </button>
        )}
        <NotificationBellControl mode="desktop" />
        {!isPdpHeader && <NotificationBellControl mode="mobile" />}

        <div
          role="group"
          aria-label="Language"
          className="hidden lg:inline-flex items-center rounded-lg border border-[#DEC9C3] bg-white/90 p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            data-lang-switch="en"
            onClick={() => setLanguage('en')}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
              language === 'en' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:text-[#800E30]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            data-lang-switch="ta"
            onClick={() => setLanguage('ta')}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
              language === 'ta' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:text-[#800E30]'
            }`}
          >
            தமிழ்
          </button>
        </div>

        <Link
          to="/wishlist"
          className="hidden lg:inline-flex relative p-2 rounded-lg text-[#3B232A] hover:text-[#800E30] hover:bg-[#FAEEE7]/80 transition-colors"
          aria-label="Wishlist"
        >
          <Heart className="w-[24px] h-[24px]" strokeWidth={1.85} />
          {wishlistIds.size > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#C94461] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums shadow-xs">
              {wishlistIds.size}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={() => setCartDrawerOpen(true)}
          className="inline-flex relative w-10 h-10 lg:w-auto lg:h-auto lg:p-2 items-center justify-center rounded-lg text-[#3B232A] hover:text-[#800E30] hover:bg-[#FAEEE7]/80 transition-colors"
          aria-label="Shopping cart"
        >
          <ShoppingCart className="w-[21px] h-[21px] lg:w-[24px] lg:h-[24px]" strokeWidth={1.85} />
          {itemCount > 0 && (
            <span className="absolute top-0.5 right-0.5 lg:-top-0.5 lg:-right-0.5 min-w-[17px] h-[17px] lg:min-w-[20px] lg:h-[20px] px-1 rounded-full bg-[#800E30] text-white text-[10px] lg:text-[10.5px] font-bold flex items-center justify-center tabular-nums shadow-xs">
              {itemCount}
            </span>
          )}
        </button>

        <AccountProfileDropdown />
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex flex-col bg-[#FFF9F6] text-[#2D181E] overflow-x-clip"
      style={
        {
          '--mobile-announcement-offset': '56px',
        } as React.CSSProperties
      }
    >
      {/* Desktop Dynamic Announcement Bar */}
      {showAnnouncement && (
        <div className="hidden lg:block bg-[#650B26] text-[#F8E7E3] text-[13.5px] border-b border-[#800E30]/40 no-print">
          <div className="max-w-[1440px] mx-auto px-8 py-2.5 flex items-center justify-between gap-4">
            {annCfg?.desktopMode === 'ticker' ? (
              <div className="flex-1 overflow-hidden">
                <div
                  className="aarini-marquee-track font-medium tracking-wide"
                  style={{
                    animationDuration: `${marqueeDurationSec}s`,
                    animationDirection: marqueeDir,
                  }}
                >
                  <span className="inline-flex items-center gap-6 whitespace-nowrap px-6 shrink-0">
                    {annMessages.length > 0
                      ? annMessages.map((m) =>
                          m.linkUrl ? (
                            <Link key={m.id} to={m.linkUrl} className="hover:text-[#F6E1B7] transition-colors">
                              {m.message}
                            </Link>
                          ) : (
                            <span key={m.id}>{m.message}</span>
                          )
                        )
                      : annCombinedText}
                  </span>
                  <span aria-hidden="true" className="aarini-marquee-duplicate inline-flex items-center gap-6 whitespace-nowrap px-6 shrink-0">
                    {annCombinedText}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4 flex-1 overflow-hidden font-medium tracking-wide">
                {annMessages.length > 0 ? (
                  annMessages.map((m, idx) => (
                    <React.Fragment key={m.id}>
                      {idx > 0 && <span className="text-[#F6E1B7]/45 select-none">|</span>}
                      {m.linkUrl ? (
                        <Link to={m.linkUrl} className="truncate hover:text-[#F6E1B7] transition-colors">
                          {m.message}
                        </Link>
                      ) : (
                        <span className="truncate">{m.message}</span>
                      )}
                    </React.Fragment>
                  ))
                ) : (
                  <p className="truncate text-left flex-1">{annCombinedText}</p>
                )}
              </div>
            )}
            {annCfg?.showSocialIcons !== false && (
              <div className="flex items-center gap-4 shrink-0 text-[#F6E1B7]">
                {hasInstagram && (
                  <a href={instagramHref!} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="hover:text-white transition-colors">
                    <Instagram className="w-[19px] h-[19px]" />
                  </a>
                )}
                {hasYoutube && (
                  <a href={settings.socialYoutube} target="_blank" rel="noopener noreferrer" aria-label="YouTube" className="hover:text-white transition-colors">
                    <Youtube className="w-[19px] h-[19px]" />
                  </a>
                )}
                {hasFacebook && (
                  <a href={settings.socialFacebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="hover:text-white transition-colors">
                    <Facebook className="w-[19px] h-[19px]" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Compact Announcement Bar */}
      {showAnnouncement && (
        <div
          data-mobile-announcement="true"
          className="lg:hidden bg-[#650B26] text-[#F8E7E3] border-b border-[#800E30]/50 no-print"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          <div className="h-[28px] w-full flex items-center overflow-hidden">
            {annCfg?.mobileMode === 'static' ? (
              <div className="w-full px-3 text-[11px] font-medium truncate text-center">
                {annCombinedText}
              </div>
            ) : (
              <div
                className="aarini-marquee-track text-[11.5px] font-medium tracking-wide"
                style={{
                  animationDuration: `${marqueeDurationSec}s`,
                  animationDirection: marqueeDir,
                }}
              >
                <span className="inline-flex items-center whitespace-nowrap px-5 shrink-0">
                  {annCombinedText}
                </span>
                <span
                  aria-hidden="true"
                  className="aarini-marquee-duplicate inline-flex items-center whitespace-nowrap px-5 shrink-0"
                >
                  {annCombinedText}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sticky Compact Mobile Header + Desktop Static Top Header */}
      <header className="sticky top-0 lg:relative z-[45] bg-[#FFFDFB]/98 backdrop-blur-md border-b border-[#EBD9CF] no-print">
        {renderHeaderContent(false)}
      </header>

      {/* Mobile Full-Width Search Bar immediately below header */}
      {showMobileSearch && (
        <div className="lg:hidden bg-[#FCF7F2] border-b border-[#EFE3DB] px-3 py-2 no-print relative z-35">
          <SearchBar />
        </div>
      )}

      {/* Scroll-Activated Luxury Glassmorphism Sticky Navbar (after hero banner) */}
      <AnimatePresence>
        {pastHero && (
          <motion.header
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -18, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            data-sticky-glass="true"
            className="hidden lg:block fixed top-3 inset-x-6 lg:inset-x-8 z-[45] max-w-[1440px] mx-auto rounded-2xl border border-[#E6CFC2]/75 shadow-[0_12px_34px_rgba(85,30,22,0.13)] no-print"
            style={{
              background:
                'linear-gradient(105deg, rgba(255,252,248,0.84) 0%, rgba(252,244,235,0.80) 52%, rgba(250,238,231,0.85) 100%)',
              backdropFilter: 'blur(18px) saturate(160%)',
              WebkitBackdropFilter: 'blur(18px) saturate(160%)',
            }}
          >
            {renderHeaderContent(true)}
          </motion.header>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Compact High-Contrast Footer */}
      <footer
        data-compact-footer={compactFooter ? 'true' : undefined}
        className={`bg-gradient-to-b from-[#6F0D2A] to-[#4A0619] text-[#F8E7E3] relative overflow-hidden no-print ${
          compactFooter ? 'mt-2 sm:mt-8' : 'mt-4 sm:mt-8'
        }`}
      >
        <div className="hidden lg:block absolute right-0 bottom-0 opacity-18 pointer-events-none">
          <CornerLotusArt className="w-56 h-56" color="#F6E1B7" />
        </div>
        <div className="hidden lg:block absolute -left-10 top-4 opacity-12 pointer-events-none">
          <CornerLotusArt className="w-40 h-40" color="#F6E1B7" />
        </div>

        <div
          className={`max-w-[1440px] mx-auto px-3.5 sm:px-8 ${
            compactFooter || cartMinimalFooter ? 'pt-3.5 sm:pt-8' : 'pt-5 sm:pt-9'
          } lg:pb-5 relative ${
            shouldHideMobileBottomNav
              ? 'pb-[calc(5.8rem+env(safe-area-inset-bottom))]'
              : 'pb-[calc(4.6rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {fullFooter && (
            <>
              {/* Desktop Multi-Column Footer (preserved) */}
              <div className="hidden lg:grid lg:grid-cols-12 gap-6 pb-5 border-b border-white/15 items-start">
                <div className="lg:col-span-3 space-y-2.5">
                  <AariniLogo variant="dark" size="lg" subtitle={settings.tagline} />
                  <p className="text-[13.5px] text-[#F8E7E3]/90 leading-snug max-w-sm line-clamp-3">
                    {settings.storyBody}
                  </p>
                  <div className="flex items-center gap-2.5 pt-1">
                    {hasInstagram && (
                      <a
                        href={instagramHref!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Instagram"
                        className="w-9.5 h-9.5 rounded-full bg-white/12 hover:bg-[#F6E1B7] border border-white/25 text-[#F6E1B7] hover:text-[#650B26] flex items-center justify-center hover:-translate-y-0.5 transition-all"
                      >
                        <Instagram className="w-4.5 h-4.5" />
                      </a>
                    )}
                    {hasFacebook && (
                      <a
                        href={settings.socialFacebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook"
                        className="w-9.5 h-9.5 rounded-full bg-white/12 hover:bg-[#F6E1B7] border border-white/25 text-[#F6E1B7] hover:text-[#650B26] flex items-center justify-center hover:-translate-y-0.5 transition-all"
                      >
                        <Facebook className="w-4.5 h-4.5" />
                      </a>
                    )}
                    {hasYoutube && (
                      <a
                        href={settings.socialYoutube}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="YouTube"
                        className="w-9.5 h-9.5 rounded-full bg-white/12 hover:bg-[#F6E1B7] border border-white/25 text-[#F6E1B7] hover:text-[#650B26] flex items-center justify-center hover:-translate-y-0.5 transition-all"
                      >
                        <Youtube className="w-4.5 h-4.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-2 lg:border-l lg:border-white/14 lg:pl-6">
                  <h3 className="font-serif text-[16px] sm:text-[17px] font-bold text-[#F6E1B7] mb-2.5 tracking-tight">
                    Shop
                  </h3>
                  <ul className="space-y-1.5 text-[13.5px] sm:text-[14px] text-[#F8E7E3]/92 leading-snug">
                    <li><Link to="/sarees" className="hover:text-[#F6E1B7] transition-colors">All Sarees</Link></li>
                    <li><Link to="/new-arrivals" className="hover:text-[#F6E1B7] transition-colors">New Arrivals</Link></li>
                    <li><Link to="/sarees?bestseller=true" className="hover:text-[#F6E1B7] transition-colors">Bestsellers</Link></li>
                    {categories.slice(0, 3).map((cat) => (
                      <li key={cat.id}>
                        <Link to={`/category/${cat.slug}`} className="hover:text-[#F6E1B7] transition-colors">
                          {cat.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-2 lg:border-l lg:border-white/14 lg:pl-6">
                  <h3 className="font-serif text-[16px] sm:text-[17px] font-bold text-[#F6E1B7] mb-2.5 tracking-tight">
                    Customer Care
                  </h3>
                  <ul className="space-y-1.5 text-[13.5px] sm:text-[14px] text-[#F8E7E3]/92 leading-snug">
                    <li><Link to="/account" className="hover:text-[#F6E1B7] transition-colors">My Account</Link></li>
                    <li><Link to="/account/orders" className="hover:text-[#F6E1B7] transition-colors">Orders</Link></li>
                    <li><Link to="/wishlist" className="hover:text-[#F6E1B7] transition-colors">Wishlist</Link></li>
                    <li><Link to="/return-refund-policy" className="hover:text-[#F6E1B7] transition-colors">Returns & Refunds</Link></li>
                    <li><Link to="/shipping-policy" className="hover:text-[#F6E1B7] transition-colors">Shipping Policy</Link></li>
                    <li><Link to="/faqs" className="hover:text-[#F6E1B7] transition-colors">FAQs</Link></li>
                  </ul>
                </div>

                <div className="lg:col-span-2 lg:border-l lg:border-white/14 lg:pl-6">
                  <h3 className="font-serif text-[16px] sm:text-[17px] font-bold text-[#F6E1B7] mb-2.5 tracking-tight">
                    About
                  </h3>
                  <ul className="space-y-1.5 text-[13.5px] sm:text-[14px] text-[#F8E7E3]/92 leading-snug">
                    <li><Link to="/about-us" className="hover:text-[#F6E1B7] transition-colors">Our Story</Link></li>
                    <li><Link to="/contact-us" className="hover:text-[#F6E1B7] transition-colors">Contact Us</Link></li>
                    <li><Link to="/track-order" className="hover:text-[#F6E1B7] transition-colors">Track Order</Link></li>
                    <li><Link to="/privacy-policy" className="hover:text-[#F6E1B7] transition-colors">Privacy Policy</Link></li>
                    <li><Link to="/terms-and-conditions" className="hover:text-[#F6E1B7] transition-colors">Terms & Conditions</Link></li>
                  </ul>
                </div>

                <div className="lg:col-span-3 lg:border-l lg:border-white/14 lg:pl-6 space-y-2 text-[13.5px] sm:text-[14px] text-[#F8E7E3]/92 leading-snug">
                  <h3 className="font-serif text-[16px] sm:text-[17px] font-bold text-[#F6E1B7] mb-2.5 tracking-tight">
                    Get in Touch
                  </h3>
                  <div className="flex items-start gap-2.5">
                    <Phone className="w-[17px] h-[17px] text-[#F6E1B7] mt-0.5 shrink-0" />
                    <span>{settings.contactPhone}</span>
                  </div>
                  {rawWhatsappHref && (
                    <a
                      href={rawWhatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 text-[#F6E1B7] hover:text-white transition-colors font-medium"
                    >
                      <WhatsAppIcon className="w-[17px] h-[17px] shrink-0" />
                      <span>WhatsApp Saree Concierge</span>
                    </a>
                  )}
                  <div className="flex items-start gap-2.5">
                    <Mail className="w-[17px] h-[17px] text-[#F6E1B7] mt-0.5 shrink-0" />
                    <span className="break-all">{settings.contactEmail}</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-[17px] h-[17px] text-[#F6E1B7] mt-0.5 shrink-0" />
                    <span>{settings.contactAddress}</span>
                  </div>
                  <div className="pt-1">
                    <Link
                      to="/contact-us"
                      className="inline-flex px-4 py-1.5 rounded-lg bg-white/14 hover:bg-[#F6E1B7] border border-white/20 text-[#F6E1B7] hover:text-[#650B26] text-[13px] font-semibold transition-all"
                    >
                      Contact Concierge
                    </Link>
                  </div>
                </div>
              </div>

              {/* Mobile Trust Footer on Cart Page vs Standard Accordion Footer */}
              {cartMinimalFooter ? (
                <div
                  data-cart-mobile-trust-footer="true"
                  className="lg:hidden flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/15 text-[12px] text-[#F8E7E3]/92"
                >
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#F6E1B7]">
                    <ShieldCheck className="w-4 h-4 shrink-0" /> Secure Checkout
                  </span>
                  <Link to="/contact-us" className="text-[#F6E1B7] font-semibold underline underline-offset-2">
                    Help &amp; Support
                  </Link>
                </div>
              ) : (
                <div className={`lg:hidden ${compactFooter ? 'space-y-1.5 pb-2' : 'space-y-2 pb-3'} border-b border-white/15`}>
                <div className="flex items-center justify-between gap-2 pb-1">
                  <AariniLogo variant="dark" size="sm" />
                  <div className="flex items-center gap-2 shrink-0">
                    {hasInstagram && (
                      <a
                        href={instagramHref!}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Instagram"
                        className="w-8 h-8 rounded-full bg-white/12 border border-white/25 text-[#F6E1B7] flex items-center justify-center"
                      >
                        <Instagram className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {hasFacebook && (
                      <a
                        href={settings.socialFacebook}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook"
                        className="w-8 h-8 rounded-full bg-white/12 border border-white/25 text-[#F6E1B7] flex items-center justify-center"
                      >
                        <Facebook className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {hasYoutube && (
                      <a
                        href={settings.socialYoutube}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="YouTube"
                        className="w-8 h-8 rounded-full bg-white/12 border border-white/25 text-[#F6E1B7] flex items-center justify-center"
                      >
                        <Youtube className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {[
                  {
                    key: 'shop',
                    title: 'Shop',
                    content: (
                      <ul className="space-y-2 text-[13.5px] text-[#F8E7E3]/92 pb-2">
                        <li><Link to="/sarees" className="block py-0.5">All Sarees</Link></li>
                        <li><Link to="/new-arrivals" className="block py-0.5">New Arrivals</Link></li>
                        <li><Link to="/sarees?bestseller=true" className="block py-0.5">Bestsellers</Link></li>
                        {categories.slice(0, 3).map((cat) => (
                          <li key={cat.id}>
                            <Link to={`/category/${cat.slug}`} className="block py-0.5">{cat.name}</Link>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    key: 'care',
                    title: 'Customer Care',
                    content: (
                      <ul className="space-y-2 text-[13.5px] text-[#F8E7E3]/92 pb-2">
                        <li><Link to="/account" className="block py-0.5">My Account</Link></li>
                        <li><Link to="/account/orders" className="block py-0.5">Orders</Link></li>
                        <li><Link to="/wishlist" className="block py-0.5">Wishlist</Link></li>
                        <li><Link to="/return-refund-policy" className="block py-0.5">Returns & Refunds</Link></li>
                        <li><Link to="/shipping-policy" className="block py-0.5">Shipping Policy</Link></li>
                        <li><Link to="/faqs" className="block py-0.5">FAQs</Link></li>
                      </ul>
                    ),
                  },
                  {
                    key: 'about',
                    title: 'About',
                    content: (
                      <ul className="space-y-2 text-[13.5px] text-[#F8E7E3]/92 pb-2">
                        <li><Link to="/about-us" className="block py-0.5">Our Story</Link></li>
                        <li><Link to="/contact-us" className="block py-0.5">Contact Us</Link></li>
                        <li><Link to="/track-order" className="block py-0.5">Track Order</Link></li>
                        <li><Link to="/privacy-policy" className="block py-0.5">Privacy Policy</Link></li>
                        <li><Link to="/terms-and-conditions" className="block py-0.5">Terms & Conditions</Link></li>
                      </ul>
                    ),
                  },
                  {
                    key: 'touch',
                    title: 'Get in Touch',
                    content: (
                      <div className="space-y-2 text-[13.5px] text-[#F8E7E3]/92 pb-2">
                        <div className="flex items-start gap-2.5">
                          <Phone className="w-4 h-4 text-[#F6E1B7] mt-0.5 shrink-0" />
                          <span>{settings.contactPhone}</span>
                        </div>
                        {rawWhatsappHref && (
                          <a
                            href={rawWhatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2.5 text-[#F6E1B7] font-medium"
                          >
                            <WhatsAppIcon className="w-4 h-4 shrink-0" />
                            <span>WhatsApp Saree Concierge</span>
                          </a>
                        )}
                        <div className="flex items-start gap-2.5">
                          <Mail className="w-4 h-4 text-[#F6E1B7] mt-0.5 shrink-0" />
                          <span className="break-all">{settings.contactEmail}</span>
                        </div>
                        <div className="flex items-start gap-2.5">
                          <MapPin className="w-4 h-4 text-[#F6E1B7] mt-0.5 shrink-0" />
                          <span>{settings.contactAddress}</span>
                        </div>
                      </div>
                    ),
                  },
                ].map((acc) => {
                  const isOpen = Boolean(openFooterAcc[acc.key]);
                  return (
                    <div key={acc.key} className={`border-t border-white/15 ${compactFooter ? 'pt-1.5' : 'pt-2.5'}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenFooterAcc((prev) => ({ ...prev, [acc.key]: !prev[acc.key] }))
                        }
                        className={`w-full flex items-center justify-between ${compactFooter ? 'py-0.5 text-[14.5px]' : 'py-1 text-[15.5px]'} text-left font-serif font-bold text-[#F6E1B7]`}
                      >
                        <span>{acc.title}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#F6E1B7] transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden pt-1.5"
                          >
                            {acc.content}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
                </div>
              )}
            </>
          )}

          <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 text-[13px] sm:text-[13.5px] text-[#F6E1B7]/90 ${fullFooter ? 'pt-4' : ''}`}>
            <div>© {new Date().getFullYear()} {settings.brandName}. All rights reserved. Handwoven in India.</div>
            <div className="flex flex-wrap items-center gap-3.5">
              {!fullFooter && hasInstagram && (
                <a
                  href={instagramHref!}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="inline-flex items-center gap-1.5 text-[#F6E1B7] hover:text-white"
                >
                  <Instagram className="w-4 h-4" />
                  <span>Instagram</span>
                </a>
              )}
              <PaymentMethodLogos />
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/45"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              className="relative w-72 max-w-[85vw] bg-[#FFF9F6] h-full shadow-2xl p-5 flex flex-col gap-4 z-10 overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E9E1DB]">
                <AariniLogo size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-[#7A0E2E] hover:bg-[#F8E7E3]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-[#E9E1DB]">
                <span className="text-[12px] font-semibold text-[#5B4048]">Language / மொழி</span>
                <div className="inline-flex items-center rounded-md border border-[#DEC9C3] bg-[#FCF7F2] p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    className={`px-2 py-0.5 rounded ${language === 'en' ? 'bg-[#800E30] text-white' : 'text-[#5B4048]'}`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('ta')}
                    className={`px-2 py-0.5 rounded ${language === 'ta' ? 'bg-[#800E30] text-white' : 'text-[#5B4048]'}`}
                  >
                    தமிழ்
                  </button>
                </div>
              </div>
              <nav className="flex flex-col gap-1 text-sm font-medium text-[#3B232A]">
                <div className="px-3 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9E6B24]">
                  Saree Categories
                </div>
                <Link
                  to="/sarees"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 rounded-lg hover:bg-[#F8E7E3] text-[#800E30] font-semibold"
                >
                  All Sarees
                </Link>
                {navCategories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-lg hover:bg-[#F8E7E3] hover:text-[#7A0E2E]"
                  >
                    {cat.name}
                  </Link>
                ))}
                <div className="my-2 border-t border-[#E9E1DB]" />
                {[
                  { to: '/new-arrivals', label: 'New Arrivals' },
                  { to: '/about-us', label: 'About Us' },
                  { to: '/contact-us', label: 'Contact Concierge' },
                  { to: user ? '/account' : '/login', label: user ? 'My Account' : 'Sign In / Register' },
                ].map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="px-3 py-2 rounded-lg hover:bg-[#F8E7E3] hover:text-[#7A0E2E]"
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Slide-out Mini Cart Drawer matching Reference Image 4 */}
      <AnimatePresence>
        {cartDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartDrawerOpen(false)}
              className="fixed inset-0 bg-black/45"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative w-full max-w-md bg-[#FFF9F6] h-full shadow-2xl z-10 flex flex-col"
            >
              <div className="px-5 py-4 bg-white border-b border-[#E9E1DB] flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#7A0E2E]">Your Saree Bag</h2>
                  <p className="text-xs text-[#6B535A]">{itemCount} item{itemCount === 1 ? '' : 's'} selected</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#6B535A] hover:bg-[#F8E7E3] hover:text-[#7A0E2E]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {!cart || cart.items.length === 0 ? (
                  <div className="text-center py-14 space-y-3">
                    <ShoppingCart className="w-10 h-10 text-[#C9A8AE] mx-auto" />
                    <p className="font-serif text-lg text-[#7A0E2E]">Your bag is empty</p>
                    <p className="text-xs text-[#6B535A]">
                      Discover handwoven Banarasi, Kanchipuram, and Paithani silk drapes.
                    </p>
                    <Link
                      to="/sarees"
                      onClick={() => setCartDrawerOpen(false)}
                      className="aarini-btn-primary inline-flex px-5 py-2 text-xs font-semibold"
                    >
                      Explore Sarees
                    </Link>
                  </div>
                ) : (
                  cart.items.map((item) => (
                    <div key={item.id} className="aarini-card p-3 flex gap-3">
                      <Link
                        to={`/product/${item.slug}`}
                        onClick={() => setCartDrawerOpen(false)}
                        className="w-18 h-22 rounded-lg overflow-hidden shrink-0 border border-[#E9E1DB]"
                      >
                        <SareeImage src={item.primaryImage} alt={item.name} />
                      </Link>
                      <div className="flex-1 min-w-0">
                        <Link
                          to={`/product/${item.slug}`}
                          onClick={() => setCartDrawerOpen(false)}
                          className="font-serif text-sm font-semibold text-[#2D181E] hover:text-[#7A0E2E] line-clamp-2"
                        >
                          {item.name}
                        </Link>
                        <div className="text-[11px] text-[#6B535A] mt-0.5">{item.fabricType} • {item.color}</div>
                        <div className="flex items-center justify-between mt-2">
                          <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white">
                            <button
                              type="button"
                              onClick={() => updateCartItemQty(item.id, item.quantity - 1)}
                              className="px-2 py-1 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold tabular-nums">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateCartItemQty(item.id, item.quantity + 1)}
                              className="px-2 py-1 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-[#7A0E2E] tabular-nums">
                              {formatINR(item.lineTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeCartItem(item.id)}
                              className="text-[#9E7D86] hover:text-[#B3263A]"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {cart && cart.items.length > 0 && (
                <div className="p-5 bg-white border-t border-[#E9E1DB] space-y-3">
                  <FreeShippingProgress cart={cart} compact />
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[#5B4048]">Subtotal</span>
                    <span className="font-bold text-[#7A0E2E] text-base tabular-nums">
                      {formatINR(cart.subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#6B535A]">
                    <span>Shipping</span>
                    <span className="font-semibold text-[#800E30] tabular-nums">
                      {cart.shippingFee === 0 ? 'FREE' : formatINR(cart.shippingFee)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      to="/cart"
                      onClick={() => setCartDrawerOpen(false)}
                      className="aarini-btn-outline py-2.5 text-xs font-semibold text-center"
                    >
                      View Cart
                    </Link>
                    <Link
                      to={user ? '/checkout' : `/login?redirect=${encodeURIComponent('/checkout')}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="aarini-btn-primary py-2.5 text-xs font-semibold text-center"
                    >
                      Proceed to Checkout
                    </Link>
                  </div>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Bottom-Right Actions (hidden on checkout/cart/product mobile & when drawers open) */}
      {location.pathname !== '/checkout' &&
        location.pathname !== '/cart' &&
        !mobileSheetOpen &&
        !mobileMenuOpen &&
        !cartDrawerOpen &&
        (showBackToTop || whatsappHref) && (
        <div
          className={`fixed right-3.5 sm:right-5 z-35 flex flex-col items-end gap-2 no-print ${
            location.pathname.startsWith('/product/')
              ? 'bottom-[calc(4.8rem+env(safe-area-inset-bottom))] lg:bottom-5'
              : 'bottom-[calc(4.6rem+env(safe-area-inset-bottom))] lg:bottom-5'
          }`}
        >
          {showBackToTop && (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Back to top"
              title="Back to top"
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/95 hover:bg-[#FAEEE7] text-[#800E30] border border-[#DEC9C3] shadow-lg flex items-center justify-center hover:-translate-y-0.5 transition-all"
            >
              <ArrowUp className="w-4.5 h-4.5 sm:w-5 sm:h-5" strokeWidth={2.1} />
            </button>
          )}
          {whatsappHref && !location.pathname.startsWith('/product/') && (
            <div className="relative group flex items-center">
              <span className="hidden sm:inline-flex pointer-events-none mr-2.5 px-3 py-1.5 rounded-lg bg-[#292020]/90 text-white text-xs font-medium whitespace-nowrap shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150">
                Need help? Chat with us.
              </span>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat on WhatsApp"
                title="Need help? Chat with us."
                className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-full bg-[#1E9E52] hover:bg-[#178443] text-white shadow-[0_6px_20px_rgba(25,130,68,0.34)] flex items-center justify-center hover:-translate-y-0.5 hover:scale-105 transition-all"
              >
                <WhatsAppIcon className="w-5.5 h-5.5 sm:w-[26px] sm:h-[26px]" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Clean 5-Item Mobile Bottom Navigation (Home, Categories, Wishlist, Cart, Account) */}
      {!shouldHideMobileBottomNav && (
        <nav
          aria-label="Mobile bottom navigation"
          data-mobile-bottom-nav="true"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/98 backdrop-blur-md border-t border-[#EBD9CF] shadow-[0_-4px_18px_rgba(85,35,25,0.08)] no-print"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          <div className="grid grid-cols-5 items-center h-[58px]">
            <Link
              to="/"
              className={`flex flex-col items-center justify-center gap-1 h-full transition-colors ${
                location.pathname === '/'
                  ? 'text-[#800E30] font-semibold'
                  : 'text-[#4B3138] hover:text-[#800E30]'
              }`}
            >
              <Home className="w-[21px] h-[21px]" strokeWidth={location.pathname === '/' ? 2.2 : 1.8} />
              <span className="text-[11px] font-medium leading-none">Home</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`flex flex-col items-center justify-center gap-1 h-full transition-colors ${
                location.pathname.startsWith('/category') ||
                location.pathname === '/sarees' ||
                mobileMenuOpen
                  ? 'text-[#800E30] font-semibold'
                  : 'text-[#4B3138] hover:text-[#800E30]'
              }`}
            >
              <LayoutGrid
                className="w-[21px] h-[21px]"
                strokeWidth={
                  location.pathname.startsWith('/category') || location.pathname === '/sarees'
                    ? 2.2
                    : 1.8
                }
              />
              <span className="text-[11px] font-medium leading-none">Categories</span>
            </button>

            <Link
              to="/wishlist"
              className={`flex flex-col items-center justify-center gap-1 h-full transition-colors ${
                location.pathname.startsWith('/wishlist')
                  ? 'text-[#800E30] font-semibold'
                  : 'text-[#4B3138] hover:text-[#800E30]'
              }`}
            >
              <span className="relative inline-flex">
                <Heart
                  className="w-[21px] h-[21px]"
                  strokeWidth={location.pathname.startsWith('/wishlist') ? 2.2 : 1.8}
                />
                {wishlistIds.size > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#C94461] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {wishlistIds.size}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium leading-none">Wishlist</span>
            </Link>

            <Link
              to="/cart"
              className={`flex flex-col items-center justify-center gap-1 h-full transition-colors ${
                location.pathname.startsWith('/cart')
                  ? 'text-[#800E30] font-semibold'
                  : 'text-[#4B3138] hover:text-[#800E30]'
              }`}
            >
              <span className="relative inline-flex">
                <ShoppingCart
                  className="w-[21px] h-[21px]"
                  strokeWidth={location.pathname.startsWith('/cart') ? 2.2 : 1.8}
                />
                {itemCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#800E30] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {itemCount}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium leading-none">Cart</span>
            </Link>

            <Link
              to={user ? '/account' : '/login'}
              className={`flex flex-col items-center justify-center gap-1 h-full transition-colors ${
                location.pathname.startsWith('/account') || location.pathname === '/login'
                  ? 'text-[#800E30] font-semibold'
                  : 'text-[#4B3138] hover:text-[#800E30]'
              }`}
            >
              <UserIcon
                className="w-[21px] h-[21px]"
                strokeWidth={
                  location.pathname.startsWith('/account') || location.pathname === '/login'
                    ? 2.2
                    : 1.8
                }
              />
              <span className="text-[11px] font-medium leading-none">Account</span>
            </Link>
          </div>
        </nav>
      )}

      {/* Global Variant Selection Sheet, Toasts & Admin Announcement Popup */}
      <VariantSelectSheet />
      <GlassToastStack />
      <AnnouncementPopupModal />
    </div>
  );
};
