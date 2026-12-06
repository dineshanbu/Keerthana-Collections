import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, Check, CheckCheck, ExternalLink, Settings, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import type { AppNotification } from '../../types';
import {
  formatRelativeTime,
  getNotificationCategoryIcon,
} from '../../components/common/NotificationComponents';

const CATEGORY_FILTER_OPTIONS = [
  { key: 'all', label: 'All Categories' },
  { key: 'order_updates', label: 'Orders' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'offers', label: 'Offers' },
  { key: 'announcements', label: 'Announcements' },
  { key: 'account_updates', label: 'Account Updates' },
];

function getDateGroupLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yest.toDateString()) return 'Yesterday';
  return 'Earlier';
}

function matchesNotificationFilter(n: AppNotification, viewTab: 'all' | 'unread', categoryFilter: string): boolean {
  if (viewTab === 'unread' && n.isRead) return false;
  if (categoryFilter === 'all') return true;
  if (categoryFilter === 'offers') {
    return ['offers', 'new_arrivals', 'new_collection', 'news_articles', 'general', 'general_announcement', 'announcements'].includes(n.category);
  }
  if (categoryFilter === 'announcements') {
    return ['general', 'general_announcement', 'announcements', 'news_articles', 'maintenance'].includes(n.category);
  }
  return n.category === categoryFilter;
}

export const CustomerNotificationsView: React.FC = () => {
  const {
    notifications: liveNotifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    showToast,
  } = useApp();

  const [viewTab, setViewTab] = useState<'all' | 'unread'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const navigate = useNavigate();

  const activeApiCategory = viewTab === 'unread' ? 'unread' : categoryFilter;

  const fetchHistory = useCallback(
    async (targetView: 'all' | 'unread', targetCategory: string, targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const { data } = await api.get('/notifications', {
          params: {
            category: targetView === 'unread' ? 'unread' : targetCategory,
            page: targetPage,
            limit: 20,
          },
        });
        if (data?.success) {
          let fetched = (data.notifications || []) as AppNotification[];
          if (targetView === 'unread' && targetCategory !== 'all') {
            fetched = fetched.filter((n) => matchesNotificationFilter(n, 'unread', targetCategory));
          }
          setItems((prev) => (append ? [...prev, ...fetched] : fetched));
          setTotalPages(data.pagination?.totalPages || 1);
          setPage(targetPage);
        }
      } catch {
        if (!append) setItems([]);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchHistory(viewTab, categoryFilter, 1, false);
  }, [viewTab, categoryFilter, fetchHistory]);

  // Keep notification list synchronized live with Socket.IO arrivals & read updates
  useEffect(() => {
    if (page !== 1 || liveNotifications.length === 0) return;
    setItems((prev) => {
      const mergedMap = new Map<number, AppNotification>();
      for (const n of liveNotifications) {
        if (matchesNotificationFilter(n, viewTab, categoryFilter)) {
          mergedMap.set(n.id, n);
        }
      }
      for (const n of prev) {
        if (!mergedMap.has(n.id) && matchesNotificationFilter(n, viewTab, categoryFilter)) {
          mergedMap.set(n.id, n);
        }
      }
      return Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  }, [liveNotifications, viewTab, categoryFilter, page]);

  const grouped = items.reduce<Record<string, AppNotification[]>>((acc, item) => {
    const label = getDateGroupLabel(item.createdAt);
    acc[label] = acc[label] || [];
    acc[label].push(item);
    return acc;
  }, {});

  const handleNavigateItem = async (n: AppNotification) => {
    if (!n.isRead) await markNotificationRead(n.id);
    if (n.destinationUrl) {
      if (n.destinationUrl.startsWith('http')) {
        window.open(n.destinationUrl, '_blank', 'noopener,noreferrer');
      } else {
        navigate(n.destinationUrl);
      }
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    setItems((prev) =>
      viewTab === 'unread' ? [] : prev.map((n) => ({ ...n, isRead: true }))
    );
    showToast('All notifications marked read.', 'info');
  };

  const emptyMessage =
    viewTab === 'unread'
      ? 'You are all caught up — no unread notifications.'
      : categoryFilter !== 'all'
      ? `No ${CATEGORY_FILTER_OPTIONS.find((c) => c.key === categoryFilter)?.label.toLowerCase() || ''} alerts right now.`
      : 'Order milestones, review updates, and boutique offers will appear here.';

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Compact Dedicated Mobile Header (removes bulky My Account banner + selector card) */}
      <div className="lg:hidden rounded-2xl bg-[#FFFDFB] border border-[#E5D1BA] px-3.5 py-3 shadow-[0_4px_14px_rgba(90,45,25,0.05)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/account"
              aria-label="Back to My Account"
              className="w-8 h-8 rounded-full bg-[#FAEEE7] border border-[#EBD2C7] text-[#800E30] flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-serif text-lg font-bold text-[#800E30] leading-tight truncate">
                Notifications
              </h1>
              <p className="text-[11px] text-[#75645E]">
                {unreadNotificationCount > 0
                  ? `${unreadNotificationCount} unread alert${unreadNotificationCount === 1 ? '' : 's'}`
                  : 'All caught up'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="px-2.5 py-1.5 rounded-full bg-[#FAEEE7] border border-[#E5C9BE] text-[11px] font-semibold text-[#800E30] inline-flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark Read</span>
              </button>
            )}
            <Link
              to="/account/profile"
              aria-label="Notification preferences"
              className="w-8 h-8 rounded-full bg-[#FFFBF6] border border-[#E5D1BA] text-[#5B4048] hover:text-[#800E30] flex items-center justify-center"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Notification Container */}
      <div className="aarini-card p-3.5 sm:p-6 space-y-3.5 bg-[#FFFDFB]">
        {/* Desktop Header */}
        <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE6DF]">
          <div className="flex items-center gap-2.5">
            <h2 className="font-serif text-2xl font-bold text-[#800E30]">Notifications</h2>
            {unreadNotificationCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FAEEE7] border border-[#E5C9BE] text-xs font-bold text-[#800E30] tabular-nums">
                {unreadNotificationCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-xs font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1.5"
              >
                <CheckCheck className="w-4 h-4" /> Mark All Read
              </button>
            )}
            <Link
              to="/account/profile"
              className="text-xs font-medium text-[#5B4048] hover:text-[#800E30] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#EFE6DF] bg-[#FFFBF6]"
            >
              <Settings className="w-3.5 h-3.5" /> Preferences
            </Link>
          </div>
        </div>

        {/* Clean Filter Row: All + Unread Tabs & Compact Category Select (No horizontal scrollbars) */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5" role="tablist" aria-label="Notification status">
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'all'}
              data-notif-history-tab="all"
              onClick={() => setViewTab('all')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                viewTab === 'all'
                  ? 'bg-[#800E30] text-white shadow-xs'
                  : 'bg-[#FFFBF6] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewTab === 'unread'}
              data-notif-history-tab="unread"
              onClick={() => setViewTab('unread')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewTab === 'unread'
                  ? 'bg-[#800E30] text-white shadow-xs'
                  : 'bg-[#FFFBF6] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
              }`}
            >
              <span>Unread</span>
              {unreadNotificationCount > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                    viewTab === 'unread' ? 'bg-white/20 text-white' : 'bg-[#FAEEE7] text-[#800E30]'
                  }`}
                >
                  {unreadNotificationCount}
                </span>
              )}
            </button>
          </div>

          <select
            aria-label="Filter notifications by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full border border-[#E5D1BA] bg-[#FFFBF6] text-xs font-semibold text-[#4B3138] focus:outline-none focus:border-[#800E30]"
          >
            {CATEGORY_FILTER_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Notification List */}
        {loading ? (
          <div className="space-y-2.5">
            <div className="h-20 rounded-xl aarini-skeleton" />
            <div className="h-20 rounded-xl aarini-skeleton" />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFBF6] border border-[#E5D1BA]/85 py-6 px-4 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-full bg-[#FAEEE7] border border-[#EBD2C7] text-[#800E30] flex items-center justify-center mx-auto">
              <Bell className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-base sm:text-lg font-bold text-[#800E30]">No Notifications Yet</h3>
            <p className="text-xs text-[#6B535A] max-w-xs mx-auto leading-relaxed">{emptyMessage}</p>
            {viewTab === 'all' && categoryFilter === 'all' && (
              <div className="pt-1">
                <Link to="/sarees" className="aarini-btn-primary inline-flex px-4 py-2 text-xs font-semibold">
                  Explore Collections
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {['Today', 'Yesterday', 'Earlier'].map((groupKey) => {
              const groupRows = grouped[groupKey];
              if (!groupRows || groupRows.length === 0) return null;
              return (
                <div key={groupKey} className="space-y-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#9E6B24] px-0.5">
                    {groupKey}
                  </div>
                  <div className="space-y-2">
                    {groupRows.map((n) => (
                      <div
                        key={n.id}
                        data-history-notif-id={n.id}
                        className={`rounded-xl border p-3 sm:p-3.5 flex items-start gap-2.5 sm:gap-3 transition-colors ${
                          n.isRead
                            ? 'bg-white border-[#EFE6DF]'
                            : 'bg-[#FAEEE7]/75 border-[#D9B7AA]'
                        }`}
                      >
                        {n.imageUrl ? (
                          <img
                            src={n.imageUrl}
                            alt=""
                            className="w-10 h-10 rounded-lg object-cover border border-[#EBD2C7] shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-white border border-[#EBD2C7] flex items-center justify-center shrink-0 mt-0.5">
                            {getNotificationCategoryIcon(n.category)}
                          </div>
                        )}

                        <div
                          className={`flex-1 min-w-0 space-y-0.5 ${n.destinationUrl ? 'cursor-pointer' : ''}`}
                          onClick={() => (n.destinationUrl ? void handleNavigateItem(n) : undefined)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-serif text-[14px] sm:text-[15px] font-bold text-[#800E30] leading-snug">
                              {n.title}
                            </span>
                            <span className="text-[10.5px] text-[#8C6D75] whitespace-nowrap pt-0.5">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#4B3138] leading-relaxed">{n.message}</p>
                          {n.destinationUrl && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#800E30] pt-0.5">
                              <span>{n.ctaLabel || 'View details'}</span>
                              <ExternalLink className="w-3 h-3" />
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-1 shrink-0">
                          {!n.isRead && (
                            <button
                              type="button"
                              title="Mark as read"
                              aria-label="Mark as read"
                              onClick={async () => {
                                await markNotificationRead(n.id);
                                setItems((prev) =>
                                  viewTab === 'unread'
                                    ? prev.filter((row) => row.id !== n.id)
                                    : prev.map((row) => (row.id === n.id ? { ...row, isRead: true } : row))
                                );
                              }}
                              className="p-1.5 rounded-lg border border-[#E5D1BA] bg-white hover:bg-[#FAEEE7] text-[#800E30]"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Dismiss notification"
                            aria-label="Dismiss notification"
                            onClick={async () => {
                              await dismissNotification(n.id);
                              setItems((prev) => prev.filter((row) => row.id !== n.id));
                              showToast('Notification dismissed.', 'info');
                            }}
                            className="p-1.5 rounded-lg border border-[#EFE3DB] bg-white hover:bg-[#FFE4E4] text-[#8C6D75] hover:text-[#B3263A]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {page < totalPages && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void fetchHistory(viewTab, categoryFilter, page + 1, true)}
                  className="aarini-btn-outline px-6 py-2.5 text-xs font-semibold"
                >
                  {loadingMore ? 'Loading…' : 'Load More Notifications'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
