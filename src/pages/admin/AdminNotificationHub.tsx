import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  Monitor,
  Newspaper,
  Plus,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { SAREE_ASSETS } from '../../components/common/BrandElements';
import { EmailStatus } from './EmailStatus';

type HubTab = 'dashboard' | 'create' | 'history' | 'scheduled' | 'articles' | 'templates' | 'settings';
type PreviewMode = 'desktop_dropdown' | 'mobile_sheet' | 'toast' | 'popup';

const CATEGORY_OPTIONS = [
  { value: 'general_announcement', label: 'General Announcement' },
  { value: 'new_collection', label: 'New Collection' },
  { value: 'new_arrivals', label: 'New Arrivals' },
  { value: 'offers', label: 'Special Offers' },
  { value: 'news_articles', label: 'News and Articles' },
  { value: 'product_updates', label: 'Product Updates' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'account_updates', label: 'Important Account Updates' },
];

const IMAGE_PRESETS = [
  { label: 'No Image', url: '' },
  { label: 'Banarasi Maroon Silk', url: SAREE_ASSETS.banarasiMaroon },
  { label: 'Kanchipuram Temple Zari', url: SAREE_ASSETS.kanchipuramZari },
  { label: 'Chanderi Blush Silk', url: SAREE_ASSETS.chanderiBlush },
  { label: 'Hero Bridal Drape', url: SAREE_ASSETS.heroBridal },
];

export const AdminNotificationHub: React.FC = () => {
  const { showToast, settings, refreshStorefront } = useApp();
  const [tab, setTab] = useState<HubTab>('dashboard');
  const [loading, setLoading] = useState(true);

  const [stats, setStats] = useState({
    totalNotifications: 0,
    publishedCampaigns: 0,
    scheduledCampaigns: 0,
    draftCampaigns: 0,
    totalRecipients: 0,
    readCount: 0,
    unreadCount: 0,
    readRate: 0,
  });
  const [adminFeed, setAdminFeed] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);

  // History filter state
  const [histSearch, setHistSearch] = useState('');
  const [histCategory, setHistCategory] = useState('');

  // Create / Edit campaign form state
  const [editingCampaignId, setEditingCampaignId] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('desktop_dropdown');
  const [confirmBroadcastOpen, setConfirmBroadcastOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [campaignError, setCampaignError] = useState('');
  const [form, setForm] = useState({
    title: '',
    shortMessage: '',
    detailedContent: '',
    category: 'offers',
    priority: 'normal',
    imageUrl: '',
    ctaLabel: 'Explore Sarees',
    destinationUrl: '/sarees',
    audienceType: 'all',
    tierFilter: 'Gold',
    scheduledAt: '',
    expiresAt: '',
    displayPopup: false,
    deliveryChannel: 'in_app',
  });

  // Paginated customer selector for "selected" audience
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [custSearch, setCustSearch] = useState('');
  const [custPage, setCustPage] = useState(1);
  const [custRows, setCustRows] = useState<any[]>([]);
  const [custTotalPages, setCustTotalPages] = useState(1);

  // Template inline edit
  const [editingTplId, setEditingTplId] = useState<number | null>(null);
  const [tplDraft, setTplDraft] = useState({ subject: '', bodyTemplate: '', isActive: true });

  // Articles state
  const [editingArticleId, setEditingArticleId] = useState<number | null>(null);
  const [artForm, setArtForm] = useState({
    title: '',
    excerpt: '',
    content: '',
    featuredImageUrl: SAREE_ASSETS.banarasiMaroon,
    category: 'News & Stories',
    ctaLabel: 'Explore Collection',
    ctaUrl: '/sarees',
    status: 'published',
    sendNotification: false,
  });

  const loadHubData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, campRes, artRes] = await Promise.all([
        api.get('/admin/notifications'),
        api.get('/admin/notifications/campaigns', { params: { limit: 40 } }),
        api.get('/admin/articles'),
      ]);
      if (dashRes.data?.success) {
        setStats(dashRes.data.stats || stats);
        setAdminFeed(dashRes.data.notifications || []);
        setTemplates(dashRes.data.templates || []);
      }
      if (campRes.data?.success) setCampaigns(campRes.data.campaigns || []);
      if (artRes.data?.success) setArticles(artRes.data.articles || []);
    } catch {
      showToast('Failed to load notification hub.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData]);

  const loadCustomers = useCallback(async (search: string, page: number) => {
    try {
      const { data } = await api.get('/admin/notifications/customers', {
        params: { search, page, limit: 8 },
      });
      if (data?.success) {
        setCustRows(data.customers || []);
        setCustTotalPages(data.pagination?.totalPages || 1);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (tab === 'create' && form.audienceType === 'selected') {
      void loadCustomers(custSearch, custPage);
    }
  }, [tab, form.audienceType, custSearch, custPage, loadCustomers]);

  const submitCampaign = async (action: 'draft' | 'schedule' | 'publish') => {
    if (submitting) return;
    setCampaignError('');

    if (!form.title.trim() || !form.shortMessage.trim()) {
      setCampaignError('Notification title and short message are required.');
      return;
    }
    if (form.audienceType === 'selected' && selectedUserIds.length === 0) {
      setCampaignError('Select at least one recipient customer before sending.');
      return;
    }
    if (action === 'schedule' && (!form.scheduledAt || new Date(form.scheduledAt) <= new Date())) {
      setCampaignError('Choose a valid future schedule date and time.');
      return;
    }

    const rawDest = form.destinationUrl.trim();
    const normalizedDest =
      rawDest && !rawDest.startsWith('/') && !rawDest.includes('://') ? `/${rawDest}` : rawDest;

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        destinationUrl: normalizedDest,
        action,
        targetConfig:
          form.audienceType === 'selected'
            ? { userIds: selectedUserIds }
            : form.audienceType === 'loyalty_tier'
            ? { tier: form.tierFilter }
            : null,
      };
      if (editingCampaignId) {
        await api.put(`/admin/notifications/campaigns/${editingCampaignId}`, payload);
        if (action === 'publish') {
          const pubRes = await api.post(`/admin/notifications/campaigns/${editingCampaignId}/publish`);
          const count = Number(pubRes.data?.recipients ?? pubRes.data?.campaign?.recipientCount ?? 0);
          showToast(`Notification sent to ${count} customer${count === 1 ? '' : 's'}!`, 'success');
        } else {
          showToast(action === 'schedule' ? 'Notification scheduled.' : 'Notification draft saved.', 'success');
        }
      } else {
        const { data } = await api.post('/admin/notifications/campaigns', payload);
        const count = Number(data?.recipients ?? data?.campaign?.recipientCount ?? 0);
        showToast(
          action === 'publish'
            ? `Notification sent to ${count} customer${count === 1 ? '' : 's'}!`
            : action === 'schedule'
            ? 'Notification scheduled.'
            : 'Notification saved as draft.',
          'success'
        );
      }
      setConfirmBroadcastOpen(false);
      setEditingCampaignId(null);
      setSelectedUserIds([]);
      setForm({
        title: '',
        shortMessage: '',
        detailedContent: '',
        category: 'offers',
        priority: 'normal',
        imageUrl: '',
        ctaLabel: 'Explore Sarees',
        destinationUrl: '/sarees',
        audienceType: 'all',
        tierFilter: 'Gold',
        scheduledAt: '',
        expiresAt: '',
        displayPopup: false,
        deliveryChannel: 'in_app',
      });
      await loadHubData();
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not save or publish notification campaign.';
      setCampaignError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingArticleId) {
        await api.put(`/admin/articles/${editingArticleId}`, artForm);
        showToast('Article updated!', 'success');
      } else {
        await api.post('/admin/articles', artForm);
        showToast('Article saved!', 'success');
      }
      setEditingArticleId(null);
      setArtForm({
        title: '',
        excerpt: '',
        content: '',
        featuredImageUrl: SAREE_ASSETS.banarasiMaroon,
        category: 'News & Stories',
        ctaLabel: 'Explore Collection',
        ctaUrl: '/sarees',
        status: 'published',
        sendNotification: false,
      });
      await loadHubData();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to save article.', 'error');
    }
  };

  const tabItems: { key: HubTab; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Notification Dashboard', icon: <Bell className="w-3.5 h-3.5" /> },
    { key: 'create', label: 'Create Notification', icon: <Send className="w-3.5 h-3.5" /> },
    { key: 'history', label: 'Notification History', icon: <FileText className="w-3.5 h-3.5" /> },
    { key: 'scheduled', label: 'Scheduled Notifications', icon: <Clock className="w-3.5 h-3.5" /> },
    { key: 'articles', label: 'News & Announcements', icon: <Newspaper className="w-3.5 h-3.5" /> },
    { key: 'templates', label: 'Notification Templates', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { key: 'settings', label: 'Notification Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const filteredCampaigns = campaigns.filter((c) => {
    if (tab === 'scheduled' && c.status !== 'scheduled') return false;
    if (histCategory && c.category !== histCategory) return false;
    if (histSearch && !`${c.title} ${c.shortMessage}`.toLowerCase().includes(histSearch.toLowerCase())) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2 pb-1">
        {tabItems.map((t) => (
          <button
            key={t.key}
            type="button"
            data-admin-notif-tab={t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              tab === t.key
                ? 'bg-[#800E30] text-white border-[#800E30] shadow-xs'
                : 'bg-[#FFFDFB] text-[#4B3138] border-[#E5D1BA] hover:bg-[#FAEEE7]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* 1. NOTIFICATION DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: 'Total Notifications', val: stats.totalNotifications },
              { label: 'Published Campaigns', val: stats.publishedCampaigns },
              { label: 'Scheduled', val: stats.scheduledCampaigns },
              { label: 'Drafts', val: stats.draftCampaigns },
              { label: 'Total Recipients', val: stats.totalRecipients },
              { label: 'Read Count', val: stats.readCount },
              { label: 'Unread Count', val: stats.unreadCount },
              { label: 'Read Rate', val: `${stats.readRate}%` },
            ].map((k) => (
              <div key={k.label} className="aarini-card p-4 bg-[#FFFBF6]">
                <div className="text-[11px] uppercase tracking-wider text-[#75645E] font-semibold">{k.label}</div>
                <div className="font-serif text-2xl font-bold text-[#800E30] mt-1 tabular-nums">{k.val}</div>
              </div>
            ))}
          </div>

          <div className="aarini-card p-5 space-y-3 bg-[#FFFDFB]">
            <div className="flex items-center justify-between pb-2 border-b border-[#EFE6DF]">
              <h3 className="font-serif text-lg font-bold text-[#800E30]">Recent Admin Activity Alerts</h3>
              {adminFeed.some((a) => !a.isRead) && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.post('/admin/notifications/mark-read');
                    await loadHubData();
                    showToast('Admin alerts marked read.', 'info');
                  }}
                  className="text-xs font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
                </button>
              )}
            </div>
            {loading ? (
              <div className="h-24 rounded-xl aarini-skeleton" />
            ) : adminFeed.length === 0 ? (
              <p className="text-xs text-[#6B535A] py-4">No operational admin alerts yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {adminFeed.slice(0, 15).map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 text-xs flex justify-between gap-3 ${
                      item.isRead ? 'bg-white border-[#EFE6DF]' : 'bg-[#FAEEE7] border-[#D9B7AA]'
                    }`}
                  >
                    <div>
                      <strong className="text-[#800E30]">{item.title}</strong>
                      <p className="text-[#4B3138] mt-0.5">{item.message}</p>
                    </div>
                    <span className="text-[11px] text-[#8C6D75] whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. CREATE NOTIFICATION & LIVE PREVIEW */}
      {tab === 'create' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 aarini-card p-5 space-y-4 bg-[#FFFDFB]">
            <h3 className="font-serif text-lg font-bold text-[#800E30]">
              {editingCampaignId ? 'Edit Notification Campaign' : 'Compose Customer Notification'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#5B4048] mb-1">Notification Title *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. Festive Kanchipuram Preview Live Now"
                  className="aarini-input text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#5B4048] mb-1">Short Message *</label>
                <textarea
                  required
                  rows={2}
                  value={form.shortMessage}
                  onChange={(e) => setForm({ ...form, shortMessage: e.target.value })}
                  placeholder="Concise message shown in notification bell & toast..."
                  className="aarini-input text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="aarini-input text-xs"
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="aarini-input text-xs"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">CTA Button Label</label>
                <input
                  value={form.ctaLabel}
                  onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                  placeholder="Explore Now"
                  className="aarini-input text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Destination Route or HTTPS URL</label>
                <input
                  value={form.destinationUrl}
                  onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                  placeholder="/new-arrivals or /sarees"
                  className="aarini-input text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Optional Image</label>
                <select
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="aarini-input text-xs"
                >
                  {IMAGE_PRESETS.map((p) => (
                    <option key={p.label} value={p.url}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Target Audience</label>
                <select
                  value={form.audienceType}
                  onChange={(e) => setForm({ ...form, audienceType: e.target.value })}
                  className="aarini-input text-xs"
                >
                  <option value="all">All Registered Customers</option>
                  <option value="selected">Selected Customers</option>
                  <option value="order_customers">Customers with Orders</option>
                  <option value="promotional_subscribers">Promotional Subscribers</option>
                  <option value="loyalty_tier">By Loyalty Tier</option>
                </select>
              </div>

              {form.audienceType === 'loyalty_tier' && (
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Loyalty Tier</label>
                  <select
                    value={form.tierFilter}
                    onChange={(e) => setForm({ ...form, tierFilter: e.target.value })}
                    className="aarini-input text-xs"
                  >
                    <option value="Bronze">Bronze</option>
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="Platinum">Platinum</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Schedule Date/Time (Optional)</label>
                <input
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                  className="aarini-input text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Expiration Date (Optional)</label>
                <input
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="aarini-input text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Delivery Channel</label>
                <select
                  value={(form as any).deliveryChannel || 'in_app'}
                  onChange={(e) => setForm({ ...form, deliveryChannel: e.target.value } as any)}
                  className="aarini-input text-xs"
                >
                  <option value="in_app">In-App Notification Only (Real-time + Bell)</option>
                  <option value="email">Email Only</option>
                  <option value="both">Both In-App Notification &amp; Email</option>
                </select>
              </div>
            </div>

            {form.audienceType === 'selected' && (
              <div className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#800E30] inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Select Customers ({selectedUserIds.length} selected)
                  </span>
                  <input
                    value={custSearch}
                    onChange={(e) => {
                      setCustSearch(e.target.value);
                      setCustPage(1);
                    }}
                    placeholder="Search name or email..."
                    className="aarini-input w-48 py-1 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                  {custRows.map((c) => {
                    const checked = selectedUserIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-[#EFE3DC] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedUserIds((prev) =>
                              checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                            )
                          }
                          className="accent-[#800E30]"
                        />
                        <span className="truncate">{c.fullName} ({c.email})</span>
                      </label>
                    );
                  })}
                </div>
                {custTotalPages > 1 && (
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={custPage <= 1}
                      onClick={() => setCustPage((p) => p - 1)}
                      className="px-2.5 py-1 rounded border bg-white disabled:opacity-50"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={custPage >= custTotalPages}
                      onClick={() => setCustPage((p) => p + 1)}
                      className="px-2.5 py-1 rounded border bg-white disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-semibold text-[#3B232A] bg-[#FAEEE7] border border-[#E5D1BA] px-3.5 py-2.5 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={form.displayPopup}
                onChange={(e) => setForm({ ...form, displayPopup: e.target.checked })}
                className="accent-[#800E30]"
              />
              <span>Display as Glassmorphism Announcement Popup on storefront</span>
            </label>

            {campaignError && (
              <div role="alert" className="rounded-xl bg-[#FCE7EA] border border-[#E5AEB6] px-3.5 py-2.5 text-xs font-medium text-[#800E30]">
                {campaignError}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting || !form.title.trim() || !form.shortMessage.trim()}
                onClick={() => void submitCampaign('draft')}
                className="aarini-btn-outline px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {submitting ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={submitting || !form.title.trim() || !form.shortMessage.trim() || !form.scheduledAt}
                onClick={() => void submitCampaign('schedule')}
                className="aarini-btn-soft px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Clock className="w-3.5 h-3.5" /> {submitting ? 'Scheduling…' : 'Schedule'}
              </button>
              <button
                type="button"
                disabled={submitting || !form.title.trim() || !form.shortMessage.trim()}
                onClick={() =>
                  form.audienceType === 'all' ? setConfirmBroadcastOpen(true) : void submitCampaign('publish')
                }
                className="aarini-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> {submitting ? 'Sending…' : 'Publish Now'}
              </button>
            </div>
          </div>

          {/* LIVE MULTI-MODE PREVIEW */}
          <div className="xl:col-span-5 aarini-card p-5 space-y-4 bg-[#FFFBF6]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EFE6DF]">
              <span className="font-serif text-base font-bold text-[#800E30] inline-flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#D4A15A]" /> Live Preview
              </span>
              <div className="flex flex-wrap gap-1 text-[11px]">
                {[
                  { key: 'desktop_dropdown', label: 'Dropdown', icon: <Monitor className="w-3 h-3" /> },
                  { key: 'mobile_sheet', label: 'Sheet', icon: <Smartphone className="w-3 h-3" /> },
                  { key: 'toast', label: 'Toast', icon: <Bell className="w-3 h-3" /> },
                  { key: 'popup', label: 'Popup', icon: <Sparkles className="w-3 h-3" /> },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPreviewMode(m.key as PreviewMode)}
                    className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 font-semibold ${
                      previewMode === m.key ? 'bg-[#800E30] text-white' : 'bg-white border border-[#E5D1BA] text-[#4B3138]'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {previewMode === 'popup' ? (
              <div className="rounded-2xl border border-[#E5D1BA] bg-white shadow-lg overflow-hidden">
                <div className="bg-gradient-to-r from-[#800E30] to-[#4A0619] px-4 py-2.5 text-[#F6E1B7] text-[11px] font-bold uppercase tracking-wider">
                  Keerthana Boutique Update
                </div>
                {form.imageUrl && (
                  <img src={form.imageUrl} alt="" className="w-full h-32 object-cover" />
                )}
                <div className="p-4 space-y-2">
                  <div className="font-serif text-lg font-bold text-[#800E30]">
                    {form.title || 'Announcement Headline'}
                  </div>
                  <p className="text-xs text-[#4B3138]">
                    {form.shortMessage || 'Concise announcement copy appears here cleanly for your customers.'}
                  </p>
                  <div className="pt-1">
                    <span className="inline-block px-4 py-2 rounded-lg bg-[#800E30] text-white text-xs font-semibold">
                      {form.ctaLabel || 'Explore Sarees'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#E5D1BA] bg-[#FCF7F2] p-4 shadow-md space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider font-bold text-[#9E6B24]">
                  {previewMode.replace('_', ' ')} preview
                </div>
                <div className="rounded-xl border border-[#D9B7AA] bg-[#FAEEE7] p-3 flex items-start gap-2.5">
                  <Bell className="w-4 h-4 text-[#800E30] mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#800E30]">
                      {form.title || 'Notification Title'}
                    </div>
                    <p className="text-xs text-[#3B232A] mt-0.5">
                      {form.shortMessage || 'Your short notification description will appear here.'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3 & 4. HISTORY & SCHEDULED CAMPAIGNS */}
      {(tab === 'history' || tab === 'scheduled') && (
        <div className="aarini-card p-5 space-y-4 bg-[#FFFDFB]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE6DF]">
            <h3 className="font-serif text-lg font-bold text-[#800E30]">
              {tab === 'scheduled' ? 'Scheduled Notifications' : 'Notification Campaign History'}
            </h3>
            <div className="flex flex-wrap gap-2">
              <input
                value={histSearch}
                onChange={(e) => setHistSearch(e.target.value)}
                placeholder="Search title or message..."
                className="aarini-input w-52 py-1.5 text-xs"
              />
              <select
                value={histCategory}
                onChange={(e) => setHistCategory(e.target.value)}
                className="aarini-input w-auto py-1.5 text-xs"
              >
                <option value="">All Categories</option>
                {CATEGORY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FDF4EF] text-[#5B4048]">
                <tr className="text-left">
                  <th className="py-2.5 px-3">Title & Category</th>
                  <th className="py-2.5 px-3">Audience</th>
                  <th className="py-2.5 px-3">Dates</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Sent / Reads</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5ECE7]">
                {filteredCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#75645E]">
                      No notifications matching your filter.
                    </td>
                  </tr>
                ) : (
                  filteredCampaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#2D181E]">{c.title}</div>
                        <div className="text-[11px] text-[#8C6D75]">{c.category} {c.displayPopup ? '• Popup' : ''}</div>
                      </td>
                      <td className="py-2.5 px-3 capitalize">{String(c.audienceType).replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-[11px] text-[#6B535A]">
                        <div>Created: {new Date(c.createdAt).toLocaleDateString('en-IN')}</div>
                        {c.scheduledAt && <div>Sched: {new Date(c.scheduledAt).toLocaleString('en-IN')}</div>}
                        {c.publishedAt && <div>Pub: {new Date(c.publishedAt).toLocaleDateString('en-IN')}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold capitalize bg-[#FAEEE7] text-[#800E30]">
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {c.recipientCount || 0} / {c.readCount || 0}
                      </td>
                      <td className="py-2.5 px-3 text-right space-x-2 whitespace-nowrap">
                        {(c.status === 'draft' || c.status === 'scheduled') && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={async () => {
                              setSubmitting(true);
                              try {
                                const res = await api.post(`/admin/notifications/campaigns/${c.id}/publish`);
                                const count = Number(res.data?.recipients ?? res.data?.campaign?.recipientCount ?? 0);
                                showToast(`Notification sent to ${count} customer${count === 1 ? '' : 's'}!`, 'success');
                                await loadHubData();
                              } catch (err: any) {
                                showToast(err?.response?.data?.error || 'Could not publish notification.', 'error');
                              } finally {
                                setSubmitting(false);
                              }
                            }}
                            className="text-[#1F6E3D] font-semibold hover:underline disabled:opacity-50"
                          >
                            Publish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await api.post(`/admin/notifications/campaigns/${c.id}/duplicate`);
                            showToast('Campaign duplicated as draft.', 'info');
                            await loadHubData();
                          }}
                          className="text-[#800E30] hover:underline inline-flex items-center gap-0.5"
                        >
                          <Copy className="w-3 h-3" /> Duplicate
                        </button>
                        {c.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/admin/notifications/campaigns/${c.id}/status`, { status: 'cancelled' });
                              showToast('Scheduled notification cancelled.', 'info');
                              await loadHubData();
                            }}
                            className="text-[#B3263A] hover:underline"
                          >
                            Cancel
                          </button>
                        )}
                        {c.status === 'published' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/admin/notifications/campaigns/${c.id}/status`, { status: 'archived' });
                              showToast('Announcement archived.', 'info');
                              await loadHubData();
                            }}
                            className="text-[#6B535A] hover:underline"
                          >
                            Archive
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. NEWS & ARTICLES */}
      {tab === 'articles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleSaveArticle} className="lg:col-span-5 aarini-card p-5 space-y-3 bg-[#FFFDFB]">
            <h3 className="font-serif text-lg font-bold text-[#800E30]">
              {editingArticleId ? 'Edit Article / Announcement' : 'Create News or Boutique Story'}
            </h3>
            <input
              required
              value={artForm.title}
              onChange={(e) => setArtForm({ ...artForm, title: e.target.value })}
              placeholder="Article Title *"
              className="aarini-input text-xs"
            />
            <input
              value={artForm.excerpt}
              onChange={(e) => setArtForm({ ...artForm, excerpt: e.target.value })}
              placeholder="Short summary / excerpt"
              className="aarini-input text-xs"
            />
            <textarea
              required
              rows={4}
              value={artForm.content}
              onChange={(e) => setArtForm({ ...artForm, content: e.target.value })}
              placeholder="Detailed article content..."
              className="aarini-input text-xs"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={artForm.featuredImageUrl}
                onChange={(e) => setArtForm({ ...artForm, featuredImageUrl: e.target.value })}
                className="aarini-input text-xs"
              >
                {IMAGE_PRESETS.filter((p) => p.url).map((p) => (
                  <option key={p.url} value={p.url}>{p.label}</option>
                ))}
              </select>
              <select
                value={artForm.status}
                onChange={(e) => setArtForm({ ...artForm, status: e.target.value })}
                className="aarini-input text-xs"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={artForm.ctaLabel}
                onChange={(e) => setArtForm({ ...artForm, ctaLabel: e.target.value })}
                placeholder="CTA Label"
                className="aarini-input text-xs"
              />
              <input
                value={artForm.ctaUrl}
                onChange={(e) => setArtForm({ ...artForm, ctaUrl: e.target.value })}
                placeholder="CTA Route (/sarees)"
                className="aarini-input text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#3B232A] cursor-pointer">
              <input
                type="checkbox"
                checked={artForm.sendNotification}
                onChange={(e) => setArtForm({ ...artForm, sendNotification: e.target.checked })}
                className="accent-[#800E30]"
              />
              <span>Notify customers in real time when published</span>
            </label>
            <button type="submit" className="aarini-btn-primary px-5 py-2 text-xs font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> {editingArticleId ? 'Update Article' : 'Save Article'}
            </button>
          </form>

          <div className="lg:col-span-7 aarini-card p-5 space-y-3 bg-[#FFFDFB]">
            <h3 className="font-serif text-lg font-bold text-[#800E30]">Published & Draft Articles</h3>
            {articles.length === 0 ? (
              <p className="text-xs text-[#6B535A]">No news or boutique articles created yet.</p>
            ) : (
              <div className="space-y-2.5">
                {articles.map((a) => (
                  <div key={a.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFBF6] p-3.5 flex items-start justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#800E30]">{a.title}</div>
                      <p className="text-[#5B4048] line-clamp-2 mt-0.5">{a.excerpt}</p>
                      <div className="text-[11px] text-[#8C6D75] mt-1">
                        /news/{a.slug} • <strong className="capitalize">{a.status}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingArticleId(a.id);
                          setArtForm({
                            title: a.title,
                            excerpt: a.excerpt || '',
                            content: a.content,
                            featuredImageUrl: a.featuredImageUrl || SAREE_ASSETS.banarasiMaroon,
                            category: a.category,
                            ctaLabel: a.ctaLabel || '',
                            ctaUrl: a.ctaUrl || '',
                            status: a.status,
                            sendNotification: false,
                          });
                        }}
                        className="text-[#800E30] hover:underline"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/admin/articles/${a.id}`);
                          showToast('Article deleted.', 'info');
                          await loadHubData();
                        }}
                        className="text-[#B3263A] hover:underline"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. NOTIFICATION TEMPLATES */}
      {tab === 'templates' && (
        <div className="aarini-card p-5 space-y-3 bg-[#FFFDFB]">
          <h3 className="font-serif text-lg font-bold text-[#800E30]">Automated Notification Templates</h3>
          <p className="text-xs text-[#6B535A]">
            Supported placeholders: <code>{'{{customerName}}'}</code>, <code>{'{{orderNumber}}'}</code>,{' '}
            <code>{'{{productName}}'}</code>, <code>{'{{orderStatus}}'}</code>, <code>{'{{carrier}}'}</code>
          </p>
          <div className="space-y-2.5">
            {templates.map((t) => (
              <div key={t.id} className="rounded-xl border border-[#EFE6DF] bg-[#FFFBF6] p-3.5 text-xs space-y-2">
                {editingTplId === t.id ? (
                  <div className="space-y-2">
                    <input
                      value={tplDraft.subject}
                      onChange={(e) => setTplDraft({ ...tplDraft, subject: e.target.value })}
                      className="aarini-input text-xs"
                    />
                    <textarea
                      rows={2}
                      value={tplDraft.bodyTemplate}
                      onChange={(e) => setTplDraft({ ...tplDraft, bodyTemplate: e.target.value })}
                      className="aarini-input text-xs"
                    />
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-1.5 font-semibold">
                        <input
                          type="checkbox"
                          checked={tplDraft.isActive}
                          onChange={(e) => setTplDraft({ ...tplDraft, isActive: e.target.checked })}
                          className="accent-[#800E30]"
                        />
                        Template Active
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditingTplId(null)} className="aarini-btn-outline px-3 py-1">
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.put(`/admin/notifications/templates/${t.id}`, tplDraft);
                            setEditingTplId(null);
                            showToast('Template saved.', 'success');
                            await loadHubData();
                          }}
                          className="aarini-btn-primary px-3 py-1"
                        >
                          Save Template
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <strong className="text-[#800E30]">{t.name}</strong>{' '}
                      <span className="text-[10.5px] text-[#8C6D75]">({t.eventKey})</span>
                      <div className="font-medium text-[#2D181E] mt-0.5">{t.subject}</div>
                      <div className="text-[#5B4048] mt-0.5">{t.bodyTemplate}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTplId(t.id);
                        setTplDraft({
                          subject: t.subject,
                          bodyTemplate: t.bodyTemplate,
                          isActive: t.isActive !== false,
                        });
                      }}
                      className="text-[#800E30] hover:underline font-semibold shrink-0"
                    >
                      Edit
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. NOTIFICATION SETTINGS & EMAIL QUEUE */}
      {tab === 'settings' && (
        <div className="space-y-5">
          <div className="aarini-card p-5 space-y-3 bg-[#FFFDFB] text-xs">
            <h3 className="font-serif text-lg font-bold text-[#800E30]">Delivery & Governance Controls</h3>
            <p className="text-[#5B4048] leading-relaxed">
              Essential order lifecycle alerts, review moderation updates, and security confirmations remain active for
              affected customers regardless of promotional preferences. Customers manage optional offers, new arrivals,
              wishlist restock alerts, and announcement popups directly in their Account Profile Preferences.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={async () => {
                  await api.put('/admin/cms/settings', {
                    ...settings,
                    announcementEnabled: settings.announcementEnabled !== false,
                  });
                  await refreshStorefront();
                  showToast('Notification settings synchronized.', 'success');
                }}
                className="aarini-btn-outline px-4 py-2 text-xs font-semibold"
              >
                Sync Storefront Banner Settings
              </button>
            </div>
          </div>
          <EmailStatus />
        </div>
      )}

      {/* Confirmation Dialog before Broadcast to All Customers */}
      {confirmBroadcastOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-[#FCF7F2] rounded-2xl border border-[#E5D1BA] max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="font-serif text-lg font-bold text-[#800E30]">Confirm Broadcast?</h4>
              <button type="button" onClick={() => setConfirmBroadcastOpen(false)} className="text-[#800E30]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#4B3138] leading-relaxed">
              This will immediately deliver <strong>{form.title}</strong> to all eligible active customers via
              real-time Socket.IO & in-app history.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmBroadcastOpen(false)}
                className="aarini-btn-outline px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitCampaign('publish')}
                className="aarini-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {submitting ? 'Sending…' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
