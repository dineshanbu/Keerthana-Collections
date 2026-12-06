import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Package,
  ShieldAlert,
  Sparkles,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { useApp, type ToastItem } from '../../context/AppContext';
import type { AppNotification } from '../../types';
import { LotusMark } from './BrandElements';

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getNotificationCategoryIcon(category: string) {
  switch (category) {
    case 'order_updates':
      return <Package className="w-4 h-4 text-[#800E30]" />;
    case 'reviews':
      return <Star className="w-4 h-4 text-[#D4A15A]" />;
    case 'offers':
    case 'new_arrivals':
    case 'new_collection':
      return <Tag className="w-4 h-4 text-[#C94461]" />;
    case 'news_articles':
      return <Sparkles className="w-4 h-4 text-[#B68030]" />;
    case 'maintenance':
    case 'account_updates':
      return <ShieldAlert className="w-4 h-4 text-[#800E30]" />;
    default:
      return <Bell className="w-4 h-4 text-[#800E30]" />;
  }
}

type BellFilterTab = 'all' | 'unread' | 'order_updates' | 'offers';

export const NotificationBellControl: React.FC<{
  mode: 'desktop' | 'mobile';
}> = ({ mode }) => {
  const {
    user,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    setMobileSheetOpen,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [filterTab, setFilterTab] = useState<BellFilterTab>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (mode !== 'desktop' || !open) return;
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
  }, [mode, open]);

  useEffect(() => {
    if (mode !== 'mobile') return;
    setMobileSheetOpen(open);
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [mode, open, setMobileSheetOpen]);

  const filteredList = notifications.filter((n) => {
    if (filterTab === 'unread') return !n.isRead;
    if (filterTab === 'order_updates') return n.category === 'order_updates';
    if (filterTab === 'offers') {
      return ['offers', 'new_arrivals', 'new_collection', 'news_articles', 'general'].includes(n.category);
    }
    return true;
  });

  const handleItemClick = async (item: AppNotification) => {
    if (!item.isRead) {
      await markNotificationRead(item.id);
    }
    setOpen(false);
    if (item.destinationUrl) {
      if (item.destinationUrl.startsWith('http')) {
        window.open(item.destinationUrl, '_blank', 'noopener,noreferrer');
      } else {
        navigate(item.destinationUrl);
      }
    } else {
      navigate('/account/notifications');
    }
  };

  const renderPanelContent = (isMobileSheet: boolean) => (
    <div className="flex flex-col max-h-full min-h-0">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#EBD9CF]/85 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-serif text-base sm:text-lg font-bold text-[#800E30]">Notifications</span>
          {user && unreadNotificationCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-[#800E30] text-white text-[11px] font-bold tabular-nums">
              {unreadNotificationCount} unread
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {user && unreadNotificationCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="text-[11.5px] font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          )}
          {isMobileSheet && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close notifications"
              className="w-8 h-8 rounded-full bg-[#FAEEE7] text-[#800E30] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      {user && (
        <div className="px-4 py-2 border-b border-[#EFE3DC]/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'unread', label: 'Unread' },
              { key: 'order_updates', label: 'Orders' },
              { key: 'offers', label: 'Offers' },
            ] as { key: BellFilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterTab(tab.key)}
              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                filterTab === tab.key
                  ? 'bg-[#800E30] text-white'
                  : 'bg-white/80 text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Notification List */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2 min-h-[180px]">
        {!user ? (
          <div className="py-8 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#FAEEE7] border border-[#E5D1BA] flex items-center justify-center mx-auto text-[#800E30]">
              <Bell className="w-5 h-5" />
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#3B232A]">
              Sign in to receive live order updates, restock alerts & festive previews.
            </p>
            <Link
              to="/login"
              onClick={() => setOpen(false)}
              className="aarini-btn-primary inline-flex px-5 py-2 text-xs font-semibold"
            >
              Sign In
            </Link>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2">
            <LotusMark className="w-8 h-5 mx-auto" />
            <p className="text-xs sm:text-sm text-[#6B535A]">
              {filterTab === 'unread' ? 'You are all caught up!' : 'No notifications in this view yet.'}
            </p>
          </div>
        ) : (
          filteredList.slice(0, 15).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleItemClick(item)}
              className={`w-full text-left rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                item.isRead
                  ? 'bg-white/80 border-[#EFE3DB] hover:bg-[#FAEEE7]/45'
                  : 'bg-[#FAEEE7]/90 border-[#D9B7AA] hover:bg-[#FAEEE7]'
              }`}
            >
              <div className="w-8 h-8 rounded-lg bg-white border border-[#EBD2C7] flex items-center justify-center shrink-0 mt-0.5">
                {getNotificationCategoryIcon(item.category)}
              </div>
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-xs text-[#2D181E] leading-snug line-clamp-1">
                    {item.title}
                  </span>
                  {!item.isRead && (
                    <span className="w-2 h-2 rounded-full bg-[#800E30] shrink-0 mt-1" aria-label="Unread" />
                  )}
                </div>
                <p className="text-[11.5px] text-[#5B4048] line-clamp-2 leading-relaxed">{item.message}</p>
                <span className="block text-[10.5px] text-[#8C6D75] pt-0.5">{formatRelativeTime(item.createdAt)}</span>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      {user && (
        <div
          className={`px-4 py-2.5 border-t border-[#EBD9CF]/85 bg-white/70 shrink-0 ${
            isMobileSheet ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))]' : ''
          }`}
        >
          <Link
            to="/account/notifications"
            onClick={() => setOpen(false)}
            className="block w-full text-center text-xs font-bold text-[#800E30] hover:underline py-1"
          >
            View All Notifications →
          </Link>
        </div>
      )}
    </div>
  );

  if (mode === 'mobile') {
    return (
      <>
        <button
          type="button"
          data-mobile-notif-bell="true"
          onClick={() => setOpen(true)}
          aria-label="Notifications"
          aria-expanded={open}
          className="lg:hidden relative p-2 rounded-lg border border-[#E5D1BA]/80 bg-white/90 text-[#800E30] hover:bg-[#FAEEE7] transition-colors"
        >
          <Bell className="w-5 h-5" strokeWidth={1.85} />
          {unreadNotificationCount > 0 && (
            <span
              data-notif-badge="true"
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C94461] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs"
            >
              {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
            </span>
          )}
        </button>

        <AnimatePresence>
          {open && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Notifications"
              data-mobile-notif-sheet="true"
              className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end"
            >
              <motion.button
                type="button"
                aria-label="Close notifications sheet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setOpen(false)}
                className="absolute inset-0 bg-[#2B151B]/45 backdrop-blur-[3px]"
              />
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="relative w-full max-h-[84dvh] rounded-t-[24px] border-t border-[#E5D1BA] shadow-[0_-12px_36px_rgba(70,25,30,0.22)] flex flex-col overflow-hidden"
                style={{
                  background:
                    'linear-gradient(155deg, rgba(255,252,248,0.96) 0%, rgba(252,244,235,0.95) 60%, rgba(250,238,231,0.96) 100%)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                }}
              >
                <div className="w-10 h-1 rounded-full bg-[#D8BFA9] mx-auto mt-2.5 shrink-0" />
                {renderPanelContent(true)}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <div ref={containerRef} className="hidden lg:block relative">
      <button
        type="button"
        data-desktop-notif-bell="true"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative p-2 rounded-lg text-[#3B232A] hover:text-[#800E30] hover:bg-[#FAEEE7]/80 transition-colors cursor-pointer"
      >
        <Bell className="w-[23px] h-[23px]" strokeWidth={1.85} />
        {unreadNotificationCount > 0 && (
          <span
            data-notif-badge="true"
            className="absolute -top-0.5 -right-0.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#800E30] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums shadow-xs"
          >
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notifications panel"
            data-desktop-notif-dropdown="true"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="absolute right-0 top-full mt-2 w-[385px] max-w-[92vw] max-h-[min(78vh,540px)] rounded-2xl border border-[#E5D1BA]/90 shadow-[0_18px_46px_rgba(70,25,30,0.18)] flex flex-col overflow-hidden z-50"
            style={{
              background:
                'linear-gradient(145deg, rgba(255,252,248,0.92) 0%, rgba(252,244,235,0.90) 60%, rgba(250,238,231,0.92) 100%)',
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            }}
          >
            {renderPanelContent(false)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const GlassToastStack: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  const navigate = useNavigate();

  const iconFor = (type: ToastItem['type']) => {
    if (type === 'error') return <AlertCircle className="w-4.5 h-4.5 text-[#B3263A]" />;
    if (type === 'warning') return <AlertTriangle className="w-4.5 h-4.5 text-[#B68030]" />;
    if (type === 'info') return <Info className="w-4.5 h-4.5 text-[#800E30]" />;
    return <CheckCircle2 className="w-4.5 h-4.5 text-[#1F6E3D]" />;
  };

  const borderFor = (type: ToastItem['type']) => {
    if (type === 'error') return 'border-[#E8A4AB]';
    if (type === 'warning') return 'border-[#E5C58A]';
    if (type === 'info') return 'border-[#DFC2B8]';
    return 'border-[#B6DDC0]';
  };

  const handleToastAction = (t: ToastItem) => {
    if (!t.actionUrl) return;
    dismissToast(t.id);
    if (t.actionUrl.startsWith('http')) {
      window.open(t.actionUrl, '_blank', 'noopener,noreferrer');
    } else {
      navigate(t.actionUrl);
    }
  };

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      data-toast-stack="true"
      className="fixed top-[calc(6.4rem+env(safe-area-inset-top))] lg:top-24 right-3.5 sm:right-5 z-50 flex flex-col gap-2.5 w-[min(92vw,375px)] pointer-events-none no-print"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, x: 24, scale: 0.97 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className={`pointer-events-auto relative rounded-2xl border ${borderFor(
              t.type
            )} shadow-[0_14px_34px_rgba(70,25,30,0.18)] overflow-hidden`}
            style={{
              background:
                'linear-gradient(135deg, rgba(255,252,248,0.92) 0%, rgba(252,244,235,0.90) 60%, rgba(250,238,231,0.92) 100%)',
              backdropFilter: 'blur(18px) saturate(165%)',
              WebkitBackdropFilter: 'blur(18px) saturate(165%)',
            }}
          >
            <div className="px-3.5 py-3 flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0">{iconFor(t.type)}</span>
              <div className="flex-1 min-w-0">
                {t.title && (
                  <div className="text-xs font-bold text-[#800E30] leading-tight">{t.title}</div>
                )}
                <div className="text-xs text-[#3B232A] leading-snug mt-0.5">{t.message}</div>
                {t.actionUrl && (
                  <button
                    type="button"
                    onClick={() => handleToastAction(t)}
                    className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#800E30]/10 hover:bg-[#800E30]/18 text-[11px] font-semibold text-[#800E30] transition-colors"
                  >
                    <span>{t.actionLabel || 'View'}</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-full text-[#75645E] hover:text-[#800E30] hover:bg-white/70 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {t.durationMs > 0 && (
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: t.durationMs / 1000, ease: 'linear' }}
                style={{ transformOrigin: 'left' }}
                className="h-[2.5px] w-full bg-gradient-to-r from-[#800E30] via-[#C94461] to-[#D4A15A] motion-reduce:hidden"
              />
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

export const AnnouncementPopupModal: React.FC = () => {
  const { activePopup, dismissPopup, setMobileSheetOpen } = useApp();
  const [dontShowAgain, setDontShowAgain] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const suppressedRoute =
    location.pathname.startsWith('/checkout') ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register') ||
    location.pathname.startsWith('/otp-login') ||
    location.pathname.startsWith('/forgot-password') ||
    location.pathname.startsWith('/reset-password') ||
    location.pathname.startsWith('/payment-failure') ||
    location.pathname.startsWith('/admin');

  const visible = Boolean(activePopup && !suppressedRoute);

  useEffect(() => {
    if (!visible) return;
    setMobileSheetOpen(true);
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [visible, setMobileSheetOpen]);

  if (!activePopup || suppressedRoute) return null;

  const handleCta = async () => {
    const url = activePopup.destinationUrl || '/sarees';
    await dismissPopup(activePopup.id, dontShowAgain);
    if (url.startsWith('http')) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(url);
    }
  };

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={activePopup.title}
        data-announcement-popup="true"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
      >
        <motion.button
          type="button"
          aria-label="Close announcement"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => void dismissPopup(activePopup.id, dontShowAgain)}
          className="absolute inset-0 bg-[#2B151B]/50 backdrop-blur-[3px]"
        />

        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.97 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="relative w-full sm:max-w-md rounded-t-[24px] sm:rounded-[22px] border border-[#E5D1BA] shadow-2xl overflow-hidden"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,252,248,0.96) 0%, rgba(252,244,235,0.95) 60%, rgba(250,238,231,0.97) 100%)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
          }}
        >
          <div className="bg-gradient-to-r from-[#800E30] via-[#6B0B27] to-[#4A0619] px-5 py-3 flex items-center justify-between text-[#F6E1B7]">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em]">
              <img src="/assets/brand/keerthana-logo.png" alt="Keerthana Collections" className="w-5 h-4 object-contain" />
              <span>Keerthana Boutique Update</span>
            </span>
            <button
              type="button"
              onClick={() => void dismissPopup(activePopup.id, dontShowAgain)}
              aria-label="Dismiss announcement"
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {activePopup.imageUrl && (
            <div className="h-44 w-full overflow-hidden border-b border-[#EFE3DB]">
              <img src={activePopup.imageUrl} alt={activePopup.title} className="w-full h-full object-cover" />
            </div>
          )}

          <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            <div className="space-y-2">
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#800E30] leading-snug">
                {activePopup.title}
              </h3>
              <p className="text-sm text-[#4B3138] leading-relaxed">{activePopup.shortMessage}</p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              {activePopup.destinationUrl && (
                <button
                  type="button"
                  onClick={() => void handleCta()}
                  className="flex-1 h-11 rounded-xl bg-gradient-to-b from-[#8B1136] to-[#650B26] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>{activePopup.ctaLabel || 'Explore Now'}</span>
                  {activePopup.destinationUrl.startsWith('http') && <ExternalLink className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => void dismissPopup(activePopup.id, dontShowAgain)}
                className="h-11 px-5 rounded-xl border border-[#DEC9C3] bg-white hover:bg-[#FAEEE7] text-xs font-semibold text-[#4B3138]"
              >
                Close
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#6B535A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="accent-[#800E30]"
              />
              <span>Don&apos;t show this announcement again</span>
            </label>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
