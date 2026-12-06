import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Gift,
  Megaphone,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../services/api';

interface AnnouncementItem {
  id: number;
  message: string;
  iconKey?: string | null;
  linkUrl?: string | null;
  linkLabel?: string | null;
  sortOrder: number;
  isActive: boolean;
  isDefault: boolean;
  startAt?: string | null;
  endAt?: string | null;
}

interface AnnouncementDisplaySettings {
  enabled: boolean;
  scrollSpeed: number;
  direction: 'left' | 'right';
  desktopMode: 'static' | 'ticker';
  mobileMode: 'marquee' | 'static';
  showSocialIcons: boolean;
}

interface AdminAnnouncementHubProps {
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onChanged?: () => void;
}

const ICON_OPTIONS = [
  { key: 'truck', label: 'Shipping Truck', Icon: Truck },
  { key: 'rotate', label: 'Return Policy', Icon: RotateCcw },
  { key: 'sparkles', label: 'Heritage Sparkles', Icon: Sparkles },
  { key: 'tag', label: 'Offer Tag', Icon: Tag },
  { key: 'star', label: 'Star', Icon: Star },
  { key: 'gift', label: 'Festive Gift', Icon: Gift },
];

export const AdminAnnouncementHub: React.FC<AdminAnnouncementHubProps> = ({ showToast, onChanged }) => {
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<AnnouncementItem[]>([]);
  const [previewText, setPreviewText] = useState('');
  const [resolvedVars, setResolvedVars] = useState({
    free_shipping_threshold: '2,500',
    return_days: 7,
    freeShippingEnabled: true,
    returnsEnabled: true,
  });
  const [settings, setSettings] = useState<AnnouncementDisplaySettings>({
    enabled: true,
    scrollSpeed: 28,
    direction: 'left',
    desktopMode: 'static',
    mobileMode: 'marquee',
    showSocialIcons: true,
  });

  // New announcement form
  const [newMsg, setNewMsg] = useState('');
  const [newIcon, setNewIcon] = useState('sparkles');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newStartAt, setNewStartAt] = useState('');
  const [newEndAt, setNewEndAt] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit existing item
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<AnnouncementItem>>({});

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/announcements');
      if (data?.success) {
        setMessages(data.messages || []);
        setPreviewText(data.previewCombinedText || '');
        if (data.displaySettings) setSettings(data.displaySettings);
        if (data.resolvedVariables) setResolvedVars(data.resolvedVariables);
      }
    } catch {
      showToast('Unable to load announcements.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const saveDisplaySettings = async (next: AnnouncementDisplaySettings) => {
    setSettings(next);
    try {
      await api.put('/admin/announcements/settings', next);
      await loadAnnouncements();
      onChanged?.();
      showToast('Announcement display settings saved.', 'success');
    } catch {
      showToast('Unable to update display settings.', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsg.trim()) return;
    setCreating(true);
    try {
      const { data } = await api.post('/admin/announcements', {
        message: newMsg.trim(),
        iconKey: newIcon,
        linkLabel: newLinkLabel.trim() || null,
        linkUrl: newLinkUrl.trim() || null,
        startAt: newStartAt || null,
        endAt: newEndAt || null,
        sortOrder: messages.length + 1,
        isActive: true,
      });
      if (data?.success) {
        setNewMsg('');
        setNewLinkLabel('');
        setNewLinkUrl('');
        setNewStartAt('');
        setNewEndAt('');
        await loadAnnouncements();
        onChanged?.();
        showToast('Announcement added!', 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not add announcement.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (id: number) => {
    try {
      await api.put(`/admin/announcements/${id}`, {
        message: editDraft.message,
        iconKey: editDraft.iconKey,
        linkLabel: editDraft.linkLabel || null,
        linkUrl: editDraft.linkUrl || null,
        isActive: editDraft.isActive,
        startAt: editDraft.startAt || null,
        endAt: editDraft.endAt || null,
      });
      setEditingId(null);
      await loadAnnouncements();
      onChanged?.();
      showToast('Announcement updated.', 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to update announcement.', 'error');
    }
  };

  const handleToggleActive = async (item: AnnouncementItem) => {
    try {
      await api.put(`/admin/announcements/${item.id}`, { isActive: !item.isActive });
      await loadAnnouncements();
      onChanged?.();
    } catch {
      showToast('Unable to toggle announcement.', 'error');
    }
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const target = messages[idx + dir];
    const current = messages[idx];
    if (!target || !current) return;
    try {
      await Promise.all([
        api.put(`/admin/announcements/${current.id}`, { sortOrder: target.sortOrder }),
        api.put(`/admin/announcements/${target.id}`, { sortOrder: current.sortOrder }),
      ]);
      await loadAnnouncements();
      onChanged?.();
    } catch {
      showToast('Unable to reorder announcements.', 'error');
    }
  };

  const handleDelete = async (item: AnnouncementItem) => {
    try {
      await api.delete(`/admin/announcements/${item.id}`);
      await loadAnnouncements();
      onChanged?.();
      showToast('Announcement deleted.', 'success');
    } catch {
      showToast('Unable to delete announcement.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Preview Strip */}
      <div className="aarini-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#D4A353]" /> Announcement Bar Management
            </h2>
            <p className="text-xs text-[#6B535A] mt-0.5">
              Dynamic placeholders{' '}
              <code className="bg-[#FDF4EF] px-1.5 py-0.5 rounded border border-[#EEDAD0] text-[#7A0E2E]">
                {'{{free_shipping_threshold}}'}
              </code>{' '}
              (currently ₹{resolvedVars.free_shipping_threshold}) and{' '}
              <code className="bg-[#FDF4EF] px-1.5 py-0.5 rounded border border-[#EEDAD0] text-[#7A0E2E]">
                {'{{return_days}}'}
              </code>{' '}
              (currently {resolvedVars.return_days} days) automatically sync with Store Shipping & Return Policy.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] text-xs font-semibold text-[#7A0E2E] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => saveDisplaySettings({ ...settings, enabled: e.target.checked })}
              className="accent-[#7A0E2E]"
            />
            <span>Announcement Bar Enabled</span>
          </label>
        </div>

        <div className="rounded-xl overflow-hidden border border-[#5B0921]">
          <div className="bg-[#7A0E2E] text-[#FDF8F5] px-4 py-2 text-xs text-center tracking-wide">
            {settings.enabled
              ? previewText || 'No active scheduled announcements right now.'
              : 'Announcement Bar is currently hidden on storefront.'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Display Modes + Add Form */}
        <div className="lg:col-span-5 space-y-5">
          <div className="aarini-card p-5 space-y-3.5">
            <h3 className="font-serif text-lg font-semibold text-[#7A0E2E] border-b border-[#EFE6DF] pb-2">
              Behavior & Marquee Settings
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Desktop Display</label>
                <select
                  value={settings.desktopMode}
                  onChange={(e) =>
                    saveDisplaySettings({ ...settings, desktopMode: e.target.value as 'static' | 'ticker' })
                  }
                  className="aarini-input text-xs py-1.5"
                >
                  <option value="static">Static Centered Text</option>
                  <option value="ticker">Scrolling Ticker</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Mobile Display</label>
                <select
                  value={settings.mobileMode}
                  onChange={(e) =>
                    saveDisplaySettings({ ...settings, mobileMode: e.target.value as 'marquee' | 'static' })
                  }
                  className="aarini-input text-xs py-1.5"
                >
                  <option value="marquee">Smooth Marquee</option>
                  <option value="static">Static Centered Text</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Scroll Direction</label>
                <select
                  value={settings.direction}
                  onChange={(e) =>
                    saveDisplaySettings({ ...settings, direction: e.target.value as 'left' | 'right' })
                  }
                  className="aarini-input text-xs py-1.5"
                >
                  <option value="left">Right to Left (Standard)</option>
                  <option value="right">Left to Right</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">
                  Marquee Speed ({settings.scrollSpeed}s loop)
                </label>
                <input
                  type="range"
                  min={12}
                  max={60}
                  step={2}
                  value={settings.scrollSpeed}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, scrollSpeed: Number(e.target.value) }))
                  }
                  onMouseUp={() => saveDisplaySettings(settings)}
                  onTouchEnd={() => saveDisplaySettings(settings)}
                  className="w-full accent-[#7A0E2E] mt-2"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#3B232A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={settings.showSocialIcons}
                onChange={(e) => saveDisplaySettings({ ...settings, showSocialIcons: e.target.checked })}
                className="accent-[#7A0E2E]"
              />
              <span>Show Instagram / Facebook / YouTube links in desktop announcement bar</span>
            </label>
          </div>

          <form onSubmit={handleCreate} className="aarini-card p-5 space-y-3">
            <h3 className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#D4A353]" /> Add New Announcement
            </h3>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-[#5B4048]">Message *</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setNewMsg((m) => `${m} ₹{{free_shipping_threshold}}`.trim())}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-[#FDF4EF] border border-[#EEDAD0] text-[#7A0E2E]"
                  >
                    + Shipping Var
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewMsg((m) => `${m} {{return_days}}-Day`.trim())}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-[#FDF4EF] border border-[#EEDAD0] text-[#7A0E2E]"
                  >
                    + Return Var
                  </button>
                </div>
              </div>
              <textarea
                required
                rows={2}
                maxLength={240}
                placeholder="e.g. Festive Silk Edit — Complimentary Shipping Above ₹{{free_shipping_threshold}}"
                value={newMsg}
                onChange={(e) => setNewMsg(e.target.value)}
                className="aarini-input text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Icon</label>
                <select
                  value={newIcon}
                  onChange={(e) => setNewIcon(e.target.value)}
                  className="aarini-input text-xs py-1.5"
                >
                  {ICON_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Link Label (Optional)</label>
                <input
                  placeholder="e.g. Shop Edit"
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  className="aarini-input text-xs py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Link URL (Optional)</label>
              <input
                placeholder="/new-arrivals or /sarees"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                className="aarini-input text-xs py-1.5"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Schedule Start (Optional)</label>
                <input
                  type="datetime-local"
                  value={newStartAt}
                  onChange={(e) => setNewStartAt(e.target.value)}
                  className="aarini-input text-xs py-1.5"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4048] mb-1">Schedule End (Optional)</label>
                <input
                  type="datetime-local"
                  value={newEndAt}
                  onChange={(e) => setNewEndAt(e.target.value)}
                  className="aarini-input text-xs py-1.5"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full aarini-btn-primary py-2.5 text-xs font-semibold"
            >
              {creating ? 'Adding…' : 'Publish Announcement'}
            </button>
          </form>
        </div>

        {/* Right: Ordered List of Announcements */}
        <div className="lg:col-span-7 aarini-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#EFE6DF] pb-3">
            <h3 className="font-serif text-lg font-semibold text-[#7A0E2E]">
              Configured Announcements ({messages.length})
            </h3>
            <span className="text-[11px] text-[#8C6D75]">{loading ? 'Syncing…' : 'Drag-free ordering via arrows'}</span>
          </div>

          <div className="space-y-3">
            {messages.map((item, idx) => {
              const isShippingTpl = item.message.includes('{{free_shipping_threshold}}');
              const isReturnTpl = item.message.includes('{{return_days}}');
              const hiddenByPolicy =
                (isShippingTpl && !resolvedVars.freeShippingEnabled) ||
                (isReturnTpl && !resolvedVars.returnsEnabled);
              const isEditing = editingId === item.id;
              const IconObj = ICON_OPTIONS.find((o) => o.key === item.iconKey)?.Icon || Sparkles;

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#EFE6DF] bg-[#FFFDFB] p-4 space-y-2.5 text-xs"
                >
                  {isEditing ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={2}
                        value={editDraft.message || ''}
                        onChange={(e) => setEditDraft((d) => ({ ...d, message: e.target.value }))}
                        className="aarini-input text-xs"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={editDraft.iconKey || 'sparkles'}
                          onChange={(e) => setEditDraft((d) => ({ ...d, iconKey: e.target.value }))}
                          className="aarini-input text-xs py-1.5"
                        >
                          {ICON_OPTIONS.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <input
                          placeholder="Link label"
                          value={editDraft.linkLabel || ''}
                          onChange={(e) => setEditDraft((d) => ({ ...d, linkLabel: e.target.value }))}
                          className="aarini-input text-xs py-1.5"
                        />
                        <input
                          placeholder="/sarees"
                          value={editDraft.linkUrl || ''}
                          onChange={(e) => setEditDraft((d) => ({ ...d, linkUrl: e.target.value }))}
                          className="aarini-input text-xs py-1.5"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(item.id)}
                          className="aarini-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="aarini-btn-outline px-3 py-1.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-lg bg-[#FDF4EF] border border-[#EEDAD0] text-[#7A0E2E] flex items-center justify-center shrink-0">
                            <IconObj className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#2D181E] leading-relaxed">{item.message}</p>
                            {item.linkUrl && (
                              <div className="text-[11px] text-[#7A0E2E] mt-0.5">
                                CTA: {item.linkLabel || 'View'} → {item.linkUrl}
                              </div>
                            )}
                            {hiddenByPolicy && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#9A4D00] bg-[#FEF4E6] px-2 py-0.5 rounded-full border border-[#F5D6AA]">
                                <AlertTriangle className="w-3 h-3" /> Auto-hidden because{' '}
                                {isShippingTpl ? 'Free Shipping' : 'Returns'} is disabled
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMove(idx, -1)}
                            disabled={idx === 0}
                            className="aarini-btn-outline p-1.5 disabled:opacity-40"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(idx, 1)}
                            disabled={idx === messages.length - 1}
                            className="aarini-btn-outline p-1.5 disabled:opacity-40"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              item.isActive ? 'bg-[#DDF1E2] text-[#1F6E3D]' : 'bg-[#F3ECE8] text-[#8C6D75]'
                            }`}
                          >
                            {item.isActive ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(item.id);
                              setEditDraft({ ...item });
                            }}
                            className="aarini-btn-outline p-1.5"
                            aria-label="Edit announcement"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="aarini-btn-outline p-1.5 text-[#B3263A]"
                            aria-label="Delete announcement"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
