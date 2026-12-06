import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileCode2,
  History,
  Mail,
  Monitor,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Sliders,
  Smartphone,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useApp } from '../../context/AppContext';

type EmailTab =
  | 'dashboard'
  | 'compose'
  | 'campaigns'
  | 'templates'
  | 'automated'
  | 'scheduled'
  | 'logs'
  | 'smtp'
  | 'settings';

export const AdminEmailHub: React.FC = () => {
  const { showToast } = useApp();
  const [tab, setTab] = useState<EmailTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [overview, setOverview] = useState<any>(null);
  const [smtp, setSmtp] = useState<any>(null);
  const [presets, setPresets] = useState<Record<string, any>>({});
  const [templates, setTemplates] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [logTotalPages, setLogTotalPages] = useState(1);
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState('');

  // Compose individual email
  const [composeForm, setComposeForm] = useState({
    recipient: '',
    subject: '',
    category: 'transactional',
    textBody: '',
  });

  // Bulk Campaign composer
  const [campaignForm, setCampaignForm] = useState({
    title: '',
    subject: '',
    templateKey: 'promotional_announcement',
    audienceType: 'promotional_subscribers',
    scheduledAt: '',
    headline: 'Festive Handloom Sarees — Limited Preview',
    bodyText: 'Discover handpicked Banarasi & Kanchipuram weaves crafted directly with master artisans.',
    ctaLabel: 'Explore Collections',
    ctaUrl: 'http://localhost:5000/sarees',
  });

  // Template editor
  const [selectedTplKey, setSelectedTplKey] = useState<string>('email_otp_verification');
  const [tplDraft, setTplDraft] = useState<any>(null);
  const [tplPreviewDevice, setTplPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [tplTestEmail, setTplTestEmail] = useState('');

  // SMTP form
  const [smtpForm, setSmtpForm] = useState({
    enabled: false,
    preset: 'gmail',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    user: '',
    pass: '',
    clearPassword: false,
    fromName: 'Keerthana Collections',
    fromEmail: '',
    replyTo: '',
    ratePerMinute: 60,
    defaultPromoOptIn: true,
  });
  const [smtpTestEmail, setSmtpTestEmail] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, smtpRes, tplRes, ruleRes, campRes] = await Promise.all([
        api.get('/admin/email/overview'),
        api.get('/admin/email/smtp'),
        api.get('/admin/email/templates'),
        api.get('/admin/email/rules'),
        api.get('/admin/email/campaigns'),
      ]);
      if (ovRes.data?.success) setOverview(ovRes.data);
      if (smtpRes.data?.success) {
        setSmtp(smtpRes.data.smtp);
        setPresets(smtpRes.data.presets || {});
        const s = smtpRes.data.smtp;
        setSmtpForm((prev) => ({
          ...prev,
          enabled: Boolean(s.enabled),
          preset: s.preset || 'custom',
          host: s.host || '',
          port: Number(s.port || 587),
          secure: Boolean(s.secure),
          user: s.user || '',
          pass: '',
          clearPassword: false,
          fromName: s.fromName || 'Keerthana Collections',
          fromEmail: s.fromEmail || '',
          replyTo: s.replyTo || '',
          ratePerMinute: Number(s.ratePerMinute || 60),
          defaultPromoOptIn: s.defaultPromoOptIn !== false,
        }));
      }
      if (tplRes.data?.success) {
        const list = tplRes.data.templates || [];
        setTemplates(list);
        const match = list.find((t: any) => t.templateKey === selectedTplKey) || list[0];
        if (match) {
          setSelectedTplKey(match.templateKey);
          setTplDraft({ ...match });
        }
      }
      if (ruleRes.data?.success) setRules(ruleRes.data.rules || []);
      if (campRes.data?.success) setCampaigns(campRes.data.campaigns || []);
    } catch {
      showToast('Failed to load Email Management Hub.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedTplKey, showToast]);

  const loadLogs = useCallback(async (page = 1) => {
    try {
      const { data } = await api.get('/admin/email/logs', {
        params: { page, limit: 15, search: logSearch || undefined, status: logStatusFilter || undefined },
      });
      if (data?.success) {
        setLogs(data.logs || []);
        setLogPage(data.pagination?.page || 1);
        setLogTotalPages(data.pagination?.totalPages || 1);
      }
    } catch {
      // ignore
    }
  }, [logSearch, logStatusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'logs') void loadLogs(1);
  }, [tab, loadLogs]);

  const applySmtpPreset = (presetKey: string) => {
    const p = presets[presetKey];
    if (!p) {
      setSmtpForm((f) => ({ ...f, preset: presetKey }));
      return;
    }
    setSmtpForm((f) => ({
      ...f,
      preset: presetKey,
      host: p.host || f.host,
      port: p.port || f.port,
      secure: p.secure,
    }));
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.put('/admin/email/smtp', {
        ...smtpForm,
        pass: smtpForm.pass || undefined,
      });
      if (data?.success) {
        showToast(data.message || 'SMTP configuration saved.', 'success');
        await loadAll();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not save SMTP settings.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTestSmtp = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/admin/email/smtp/test', { testEmail: smtpTestEmail || undefined });
      showToast(data.message || 'SMTP test passed!', 'success');
      await loadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'SMTP test failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleComposeSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { data } = await api.post('/admin/email/compose', composeForm);
      showToast(data.message || 'Email queued/sent!', 'success');
      setComposeForm({ recipient: '', subject: '', category: 'transactional', textBody: '' });
      await loadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to send email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCampaign = async (action: 'send' | 'schedule') => {
    if (busy) return;
    setBusy(true);
    try {
      const tpl = templates.find((t) => t.templateKey === campaignForm.templateKey);
      const htmlRaw = (tpl?.htmlBody || '<p>{{bodyHtml}}</p>')
        .replace(/\{\{campaignTitle\}\}/g, campaignForm.title || campaignForm.subject)
        .replace(/\{\{headline\}\}/g, campaignForm.headline)
        .replace(/\{\{heroImageUrl\}\}/g, '')
        .replace(/\{\{bodyHtml\}\}/g, `<p>${campaignForm.bodyText.replace(/\n/g, '<br/>')}</p>`)
        .replace(/\{\{ctaLabel\}\}/g, campaignForm.ctaLabel)
        .replace(/\{\{ctaUrl\}\}/g, campaignForm.ctaUrl);

      const { data } = await api.post('/admin/email/campaigns', {
        title: campaignForm.title || campaignForm.subject,
        subject: campaignForm.subject,
        templateKey: campaignForm.templateKey,
        audienceType: campaignForm.audienceType,
        scheduledAt: action === 'schedule' ? campaignForm.scheduledAt : null,
        action,
        htmlBody: htmlRaw,
        textBody: `${campaignForm.headline}\n\n${campaignForm.bodyText}\n\nExplore: ${campaignForm.ctaUrl}`,
      });
      showToast(
        action === 'schedule'
          ? 'Email campaign scheduled!'
          : `Email campaign processed (${data.campaign?.totalRecipients || 0} recipients).`,
        'success'
      );
      await loadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to process email campaign.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveTemplate = async () => {
    if (!tplDraft || busy) return;
    setBusy(true);
    try {
      await api.put(`/admin/email/templates/${tplDraft.templateKey}`, tplDraft);
      showToast('Email template saved.', 'success');
      await loadAll();
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Unable to save template.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const restoreTemplateDefault = async () => {
    if (!tplDraft || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/email/templates/${tplDraft.templateKey}/restore`);
      if (data?.template) setTplDraft(data.template);
      showToast(data.message || 'Default template restored.', 'success');
      await loadAll();
    } catch {
      showToast('Unable to restore default template.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleRule = async (rule: any, patch: Record<string, any>) => {
    try {
      const { data } = await api.put(`/admin/email/rules/${rule.eventKey}`, patch);
      if (data?.rule) {
        setRules((prev) => prev.map((r) => (r.eventKey === rule.eventKey ? data.rule : r)));
        showToast(`Updated rule: ${rule.name}`, 'success');
      }
    } catch {
      showToast('Failed updating automation rule.', 'error');
    }
  };

  const navTabs: { key: EmailTab; label: string; icon: React.ReactNode }[] = [
    { key: 'dashboard', label: 'Email Dashboard', icon: <Activity className="w-3.5 h-3.5" /> },
    { key: 'compose', label: 'Compose Email', icon: <Send className="w-3.5 h-3.5" /> },
    { key: 'campaigns', label: 'Email Campaigns', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { key: 'templates', label: 'Email Templates', icon: <FileCode2 className="w-3.5 h-3.5" /> },
    { key: 'automated', label: 'Automated Emails', icon: <Sliders className="w-3.5 h-3.5" /> },
    { key: 'scheduled', label: 'Scheduled Emails', icon: <Clock className="w-3.5 h-3.5" /> },
    { key: 'logs', label: 'Email History & Logs', icon: <History className="w-3.5 h-3.5" /> },
    { key: 'smtp', label: 'SMTP Configuration', icon: <Settings className="w-3.5 h-3.5" /> },
    { key: 'settings', label: 'Email Settings', icon: <Mail className="w-3.5 h-3.5" /> },
  ];

  const stats = overview?.stats || {};
  const scheduledCampaigns = campaigns.filter((c) => c.status === 'scheduled');

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="aarini-card p-3 sm:p-4 bg-[#FFFDFB] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#800E30]">Centralized Email Management System</h2>
            <p className="text-xs text-[#6B535A]">
              Manage Nodemailer SMTP credentials, 6 Keerthana Collections HTML templates, 21 automated event rules, bulk campaigns, and delivery logs.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
              smtp?.configured
                ? 'bg-[#EEF9F1] border border-[#B6DFC2] text-[#1F6E3D]'
                : 'bg-[#FFF5E8] border border-[#E6C79C] text-[#8A5A17]'
            }`}
          >
            {smtp?.configured ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            <span>{smtp?.configured ? 'SMTP Connected' : 'SMTP Not Configured'}</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {navTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === t.key
                  ? 'bg-[#800E30] text-white'
                  : 'bg-[#FFFBF6] text-[#4B3138] border border-[#E5D1BA] hover:bg-[#FAEEE7]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 aarini-card aarini-skeleton" />
      ) : (
        <>
          {/* 1. EMAIL DASHBOARD */}
          {tab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                {[
                  { label: 'Emails Sent', value: stats.sentCount || 0 },
                  { label: 'Queued / Retry', value: stats.queuedCount || 0 },
                  { label: 'Failed Deliveries', value: stats.failedCount || 0 },
                  { label: 'Active Event Rules', value: stats.activeRulesCount || 0 },
                ].map((k) => (
                  <div key={k.label} className="aarini-card p-4 bg-[#FFFDFB]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#75645E]">{k.label}</div>
                    <div className="font-serif text-2xl font-bold text-[#800E30] mt-1 tabular-nums">{k.value}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 aarini-card p-5 space-y-3 bg-[#FFFBF6] text-xs">
                  <h3 className="font-serif text-lg font-bold text-[#800E30]">SMTP Transport Health</h3>
                  <div className="space-y-1.5 text-[#4B3138]">
                    <div><strong>Host:</strong> {smtp?.host || 'Not Configured'}</div>
                    <div><strong>From:</strong> {smtp?.fromEmail || '—'}</div>
                    <div><strong>Last Tested:</strong> {smtp?.lastTestedAt ? new Date(smtp.lastTestedAt).toLocaleString('en-IN') : 'Never tested'}</div>
                    {smtp?.lastTestError && (
                      <div className="text-[#B3263A]"><strong>Last Error:</strong> {smtp.lastTestError}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('smtp')}
                    className="aarini-btn-outline px-4 py-2 text-xs font-semibold"
                  >
                    Configure &amp; Test SMTP
                  </button>
                </div>

                <div className="lg:col-span-7 aarini-card p-5 space-y-3 bg-[#FFFDFB]">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-bold text-[#800E30]">Recent Email Activity</h3>
                    <button type="button" onClick={() => setTab('logs')} className="text-xs font-semibold text-[#800E30] hover:underline">
                      View All Logs &rarr;
                    </button>
                  </div>
                  {!overview?.recentLogs?.length ? (
                    <p className="text-xs text-[#6B535A]">No emails recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {overview.recentLogs.map((l: any) => (
                        <div key={l.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#EFE6DF]">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#2D181E] truncate">{l.subject}</div>
                            <div className="text-[11px] text-[#75645E] truncate">{l.recipient} &bull; {l.category}</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            l.status === 'sent' ? 'bg-[#EEF9F1] text-[#1F6E3D]' : l.status === 'failed' ? 'bg-[#FCE7EA] text-[#800E30]' : 'bg-[#FAEEE7] text-[#800E30]'
                          }`}>
                            {l.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. COMPOSE INDIVIDUAL EMAIL */}
          {tab === 'compose' && (
            <form onSubmit={handleComposeSend} className="aarini-card p-5 sm:p-6 space-y-4 bg-[#FFFDFB] max-w-2xl text-xs">
              <h3 className="font-serif text-lg font-bold text-[#800E30]">Compose Direct Customer Email</h3>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Recipient Email *</label>
                <input
                  type="email"
                  required
                  value={composeForm.recipient}
                  onChange={(e) => setComposeForm({ ...composeForm, recipient: e.target.value })}
                  placeholder="customer@example.com"
                  className="aarini-input text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Subject *</label>
                  <input
                    required
                    value={composeForm.subject}
                    onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
                    placeholder="Personal styling concierge note"
                    className="aarini-input text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Category</label>
                  <select
                    value={composeForm.category}
                    onChange={(e) => setComposeForm({ ...composeForm, category: e.target.value })}
                    className="aarini-input text-xs"
                  >
                    <option value="transactional">Customer Care / Order Follow-up</option>
                    <option value="promotional">Promotional Showcase</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Message Body *</label>
                <textarea
                  required
                  rows={6}
                  value={composeForm.textBody}
                  onChange={(e) => setComposeForm({ ...composeForm, textBody: e.target.value })}
                  placeholder="Write your personalized message..."
                  className="aarini-input text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="aarini-btn-primary px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" /> {busy ? 'Sending…' : 'Send Email Now'}
              </button>
            </form>
          )}

          {/* 3. BULK EMAIL CAMPAIGNS */}
          {tab === 'campaigns' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 aarini-card p-5 space-y-3.5 bg-[#FFFDFB] text-xs">
                <h3 className="font-serif text-lg font-bold text-[#800E30]">Create Promotional Email Campaign</h3>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Campaign Title *</label>
                  <input
                    value={campaignForm.title}
                    onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })}
                    placeholder="Diwali Kanchipuram Silk Showcase"
                    className="aarini-input text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Email Subject Line *</label>
                  <input
                    value={campaignForm.subject}
                    onChange={(e) => setCampaignForm({ ...campaignForm, subject: e.target.value })}
                    placeholder="Festive Pure Zari Sarees — Early Access"
                    className="aarini-input text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Audience Segment</label>
                    <select
                      value={campaignForm.audienceType}
                      onChange={(e) => setCampaignForm({ ...campaignForm, audienceType: e.target.value })}
                      className="aarini-input text-xs"
                    >
                      <option value="promotional_subscribers">Promotional Subscribers (Opted-In)</option>
                      <option value="all">All Eligible Customers</option>
                      <option value="order_customers">Past Customers with Orders</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Schedule (Optional)</label>
                    <input
                      type="datetime-local"
                      value={campaignForm.scheduledAt}
                      onChange={(e) => setCampaignForm({ ...campaignForm, scheduledAt: e.target.value })}
                      className="aarini-input text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Headline</label>
                  <input
                    value={campaignForm.headline}
                    onChange={(e) => setCampaignForm({ ...campaignForm, headline: e.target.value })}
                    className="aarini-input text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Email Copy</label>
                  <textarea
                    rows={4}
                    value={campaignForm.bodyText}
                    onChange={(e) => setCampaignForm({ ...campaignForm, bodyText: e.target.value })}
                    className="aarini-input text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy || !campaignForm.subject.trim()}
                    onClick={() => void handleCreateCampaign('send')}
                    className="aarini-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Send Campaign Now
                  </button>
                  <button
                    type="button"
                    disabled={busy || !campaignForm.subject.trim() || !campaignForm.scheduledAt}
                    onClick={() => void handleCreateCampaign('schedule')}
                    className="aarini-btn-outline px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Clock className="w-3.5 h-3.5" /> Schedule Campaign
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 aarini-card p-5 space-y-3 bg-[#FFFDFB]">
                <h3 className="font-serif text-lg font-bold text-[#800E30]">Campaign History</h3>
                {campaigns.length === 0 ? (
                  <p className="text-xs text-[#6B535A]">No bulk email campaigns created yet.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {campaigns.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl border border-[#EFE6DF] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[#800E30] truncate">{c.title}</div>
                          <div className="text-[11px] text-[#6B535A] truncate">{c.subject}</div>
                          <div className="text-[10.5px] text-[#8C6D75] mt-0.5">
                            Recipients: {c.totalRecipients || 0} &bull; Sent: {c.sentCount || 0} &bull; Failed: {c.failedCount || 0}
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FAEEE7] text-[#800E30] text-[10.5px] font-bold capitalize shrink-0">
                          {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4. EMAIL TEMPLATES (6 RESPONSIVE HTML TEMPLATES) */}
          {tab === 'templates' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-4 aarini-card p-4 space-y-2 bg-[#FFFDFB]">
                <h3 className="font-serif text-base font-bold text-[#800E30] px-1">6 Core Keerthana Templates</h3>
                <div className="space-y-1.5">
                  {templates.map((t) => (
                    <button
                      key={t.templateKey}
                      type="button"
                      onClick={() => {
                        setSelectedTplKey(t.templateKey);
                        setTplDraft({ ...t });
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition-colors text-xs ${
                        selectedTplKey === t.templateKey
                          ? 'bg-[#FAEEE7] border-[#800E30]/35 font-semibold text-[#800E30]'
                          : 'bg-white border-[#EFE6DF] text-[#4B3138] hover:bg-[#FFFBF6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{t.name}</span>
                        <span className="text-[10px] uppercase text-[#75645E]">{t.category}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {tplDraft && (
                <div className="xl:col-span-8 space-y-4">
                  <div className="aarini-card p-5 space-y-3.5 bg-[#FFFDFB] text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFE6DF]">
                      <h3 className="font-serif text-lg font-bold text-[#800E30] flex items-center gap-1.5">
                        <Edit3 className="w-4 h-4 text-[#D4A15A]" /> {tplDraft.name}
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void restoreTemplateDefault()}
                          className="aarini-btn-outline px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore Default
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void saveTemplate()}
                          className="aarini-btn-primary px-4 py-1.5 text-[11px] font-semibold"
                        >
                          Save Template
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#6B535A]">
                      Available placeholders:{' '}
                      {(tplDraft.variablesJson || []).map((v: string) => (
                        <code key={v} className="mr-1.5 px-1.5 py-0.5 rounded bg-[#FAEEE7] text-[#800E30]">
                          {`{{${v}}}`}
                        </code>
                      ))}
                    </div>

                    <div>
                      <label className="block font-semibold text-[#5B4048] mb-1">Subject</label>
                      <input
                        value={tplDraft.subject}
                        onChange={(e) => setTplDraft({ ...tplDraft, subject: e.target.value })}
                        className="aarini-input text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#5B4048] mb-1">HTML Body</label>
                      <textarea
                        rows={7}
                        value={tplDraft.htmlBody}
                        onChange={(e) => setTplDraft({ ...tplDraft, htmlBody: e.target.value })}
                        className="aarini-input font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#5B4048] mb-1">Plain Text Fallback</label>
                      <textarea
                        rows={3}
                        value={tplDraft.textBody}
                        onChange={(e) => setTplDraft({ ...tplDraft, textBody: e.target.value })}
                        className="aarini-input font-mono text-[11px]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EFE6DF]">
                      <input
                        type="email"
                        value={tplTestEmail}
                        onChange={(e) => setTplTestEmail(e.target.value)}
                        placeholder="Send test preview to email..."
                        className="aarini-input text-xs flex-1 min-w-[200px]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const { data } = await api.post(`/admin/email/templates/${tplDraft.templateKey}/test`, {
                              testEmail: tplTestEmail,
                            });
                            showToast(data.message || 'Test template sent!', 'success');
                          } catch (err: any) {
                            showToast(err?.response?.data?.error || 'Could not send test template.', 'error');
                          }
                        }}
                        className="aarini-btn-outline px-4 py-2 text-xs font-semibold"
                      >
                        Send Test Email
                      </button>
                    </div>
                  </div>

                  {/* Live Email Preview */}
                  <div className="aarini-card p-4 bg-[#FFFBF6] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-serif text-base font-bold text-[#800E30] inline-flex items-center gap-1.5">
                        <Eye className="w-4 h-4 text-[#D4A15A]" /> Rendered HTML Preview
                      </span>
                      <div className="flex gap-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setTplPreviewDevice('desktop')}
                          className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                            tplPreviewDevice === 'desktop' ? 'bg-[#800E30] text-white' : 'bg-white text-[#4B3138]'
                          }`}
                        >
                          <Monitor className="w-3.5 h-3.5" /> Desktop
                        </button>
                        <button
                          type="button"
                          onClick={() => setTplPreviewDevice('mobile')}
                          className={`px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                            tplPreviewDevice === 'mobile' ? 'bg-[#800E30] text-white' : 'bg-white text-[#4B3138]'
                          }`}
                        >
                          <Smartphone className="w-3.5 h-3.5" /> Mobile
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-center bg-[#F4ECE4] p-3 rounded-xl overflow-auto">
                      <iframe
                        title="Email Template Preview"
                        sandbox=""
                        srcDoc={tplDraft.htmlBody}
                        className="bg-white border border-[#E5D1BA] rounded-xl shadow-sm transition-all"
                        style={{
                          width: tplPreviewDevice === 'mobile' ? '360px' : '100%',
                          maxWidth: '640px',
                          height: '440px',
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. AUTOMATED EVENT EMAIL RULES (ALL 21 TRIGGERS) */}
          {tab === 'automated' && (
            <div className="aarini-card p-5 space-y-4 bg-[#FFFDFB]">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#800E30]">Automated Event Triggers ({rules.length})</h3>
                <p className="text-xs text-[#6B535A]">
                  Control In-App Notifications, Automated Emails, and Linked Templates independently for every customer &amp; admin event.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#EFE6DF] text-[#75645E] text-left">
                      <th className="py-2 pr-3">Event</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">In-App</th>
                      <th className="py-2 pr-3">Email</th>
                      <th className="py-2 pr-3">Template</th>
                      <th className="py-2">Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((r) => (
                      <tr key={r.eventKey} className="border-b border-[#F7EFE9]">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[#800E30]">{r.name}</div>
                          <div className="text-[11px] text-[#75645E]">{r.description}</div>
                        </td>
                        <td className="py-2.5 pr-3 capitalize">{r.category}</td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={Boolean(r.inAppEnabled)}
                            onChange={(e) => void toggleRule(r, { inAppEnabled: e.target.checked })}
                            className="accent-[#800E30]"
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={Boolean(r.emailEnabled)}
                            onChange={(e) => void toggleRule(r, { emailEnabled: e.target.checked })}
                            className="accent-[#800E30]"
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={r.templateKey || ''}
                            onChange={(e) => void toggleRule(r, { templateKey: e.target.value })}
                            className="aarini-input py-1 text-[11px]"
                          >
                            {templates.map((t) => (
                              <option key={t.templateKey} value={t.templateKey}>{t.name}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(r.isActive)}
                            onChange={(e) => void toggleRule(r, { isActive: e.target.checked })}
                            className="accent-[#1F6E3D]"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. SCHEDULED EMAILS */}
          {tab === 'scheduled' && (
            <div className="aarini-card p-5 space-y-3 bg-[#FFFDFB] text-xs">
              <h3 className="font-serif text-lg font-bold text-[#800E30]">Scheduled Email Campaigns</h3>
              {scheduledCampaigns.length === 0 ? (
                <p className="text-[#6B535A]">No scheduled email campaigns queued right now.</p>
              ) : (
                <div className="space-y-2.5">
                  {scheduledCampaigns.map((c) => (
                    <div key={c.id} className="p-3.5 rounded-xl border border-[#EFE6DF] flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#800E30]">{c.title}</div>
                        <div className="text-[11px] text-[#6B535A]">
                          Subject: {c.subject} &bull; Scheduled for: {c.scheduledAt ? new Date(c.scheduledAt).toLocaleString('en-IN') : '—'}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.post(`/admin/email/campaigns/${c.id}/send`);
                            showToast('Scheduled campaign dispatched!', 'success');
                            await loadAll();
                          }}
                          className="aarini-btn-primary px-3.5 py-1.5 text-[11px] font-semibold"
                        >
                          Send Now
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/admin/email/campaigns/${c.id}/status`, { status: 'cancelled' });
                            showToast('Scheduled campaign cancelled.', 'info');
                            await loadAll();
                          }}
                          className="aarini-btn-outline px-3.5 py-1.5 text-[11px] font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 7. EMAIL HISTORY & LOGS */}
          {tab === 'logs' && (
            <div className="aarini-card p-5 space-y-4 bg-[#FFFDFB] text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#800E30]">Email History &amp; Delivery Logs</h3>
                  <p className="text-[11px] text-[#6B535A]">OTP codes and password reset secrets are automatically redacted from logs.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Search recipient or subject..."
                    className="aarini-input w-48 py-1.5 text-xs"
                  />
                  <select
                    value={logStatusFilter}
                    onChange={(e) => setLogStatusFilter(e.target.value)}
                    className="aarini-input w-32 py-1.5 text-xs"
                  >
                    <option value="">All Status</option>
                    <option value="sent">Sent</option>
                    <option value="queued">Queued</option>
                    <option value="retry">Retry</option>
                    <option value="failed">Failed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadLogs(1)}
                    className="aarini-btn-outline px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[#EFE6DF] text-left text-[#75645E]">
                      <th className="py-2 pr-3">Recipient</th>
                      <th className="py-2 pr-3">Subject &amp; Category</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Timestamp</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-[#F7EFE9]">
                        <td className="py-2.5 pr-3 font-medium text-[#2D181E]">{l.recipient}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-[#800E30]">{l.subject}</div>
                          <div className="text-[11px] text-[#75645E]">{l.templateKey || l.category}</div>
                          {l.lastError && <div className="text-[10.5px] text-[#B3263A]">{l.lastError}</div>}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            l.status === 'sent' ? 'bg-[#EEF9F1] text-[#1F6E3D]' : l.status === 'failed' ? 'bg-[#FCE7EA] text-[#800E30]' : 'bg-[#FAEEE7] text-[#800E30]'
                          }`}>
                            {l.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[11px] text-[#75645E]">
                          {new Date(l.sentAt || l.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 text-right">
                          {l.status === 'failed' && l.category !== 'auth' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.post(`/admin/email/logs/${l.id}/retry`);
                                showToast('Retry queued!', 'info');
                                await loadLogs(logPage);
                              }}
                              className="text-[#800E30] font-semibold hover:underline"
                            >
                              Retry
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {logTotalPages > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={logPage <= 1}
                    onClick={() => void loadLogs(logPage - 1)}
                    className="px-3 py-1 rounded border bg-white disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <span>Page {logPage} / {logTotalPages}</span>
                  <button
                    type="button"
                    disabled={logPage >= logTotalPages}
                    onClick={() => void loadLogs(logPage + 1)}
                    className="px-3 py-1 rounded border bg-white disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 8. SMTP CONFIGURATION */}
          {tab === 'smtp' && (
            <form onSubmit={handleSaveSmtp} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
              <div className="lg:col-span-7 aarini-card p-5 space-y-4 bg-[#FFFDFB]">
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FCF7F2] border border-[#E5D1BA]">
                  <div>
                    <div className="font-semibold text-sm text-[#800E30]">Enable SMTP Email Delivery</div>
                    <div className="text-[11px] text-[#6B535A]">Password is encrypted with AES-256-GCM before storing in database.</div>
                  </div>
                  <label className="inline-flex items-center gap-2 font-semibold text-[#800E30] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={smtpForm.enabled}
                      onChange={(e) => setSmtpForm({ ...smtpForm, enabled: e.target.checked })}
                      className="w-4 h-4 accent-[#800E30]"
                    />
                    <span>{smtpForm.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>

                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Provider Preset</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {Object.entries(presets).map(([key, info]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applySmtpPreset(key)}
                        className={`px-3 py-2 rounded-xl border text-left font-semibold ${
                          smtpForm.preset === key
                            ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30]'
                            : 'bg-white border-[#E5D1BA] text-[#4B3138]'
                        }`}
                      >
                        {info.label}
                      </button>
                    ))}
                  </div>
                  {presets[smtpForm.preset]?.hint && (
                    <p className="text-[11px] text-[#6B535A] mt-1.5">{presets[smtpForm.preset].hint}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-[#5B4048] mb-1">SMTP Host *</label>
                    <input
                      value={smtpForm.host}
                      onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                      placeholder="smtp.gmail.com"
                      className="aarini-input text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Port *</label>
                    <input
                      type="number"
                      value={smtpForm.port}
                      onChange={(e) => setSmtpForm({ ...smtpForm, port: Number(e.target.value || 587) })}
                      className="aarini-input text-xs font-mono"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 font-semibold text-[#5B4048] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={smtpForm.secure}
                    onChange={(e) => setSmtpForm({ ...smtpForm, secure: e.target.checked })}
                    className="accent-[#800E30]"
                  />
                  <span>Use SSL / Implicit TLS (Port 465; uncheck for STARTTLS on Port 587)</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">SMTP Username</label>
                    <input
                      value={smtpForm.user}
                      onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
                      placeholder="care@keerthanacollections.com"
                      className="aarini-input text-xs"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-[#5B4048]">App Password / SMTP Secret</label>
                      {smtp?.hasPassword && (
                        <span className="text-[10.5px] text-[#1F6E3D] font-semibold">Saved {smtp.passwordMasked}</span>
                      )}
                    </div>
                    <input
                      type="password"
                      value={smtpForm.pass}
                      onChange={(e) => setSmtpForm({ ...smtpForm, pass: e.target.value, clearPassword: false })}
                      placeholder={smtp?.hasPassword ? 'Leave blank to keep stored password' : 'Enter SMTP / App Password'}
                      className="aarini-input text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Sender Name</label>
                    <input
                      value={smtpForm.fromName}
                      onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })}
                      className="aarini-input text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Sender From Email *</label>
                    <input
                      type="email"
                      value={smtpForm.fromEmail}
                      onChange={(e) => setSmtpForm({ ...smtpForm, fromEmail: e.target.value })}
                      placeholder="care@keerthanacollections.com"
                      className="aarini-input text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Reply-To Email</label>
                    <input
                      type="email"
                      value={smtpForm.replyTo}
                      onChange={(e) => setSmtpForm({ ...smtpForm, replyTo: e.target.value })}
                      className="aarini-input text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="aarini-btn-primary px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Save SMTP Configuration'}
                </button>
              </div>

              <div className="lg:col-span-5 aarini-card p-5 space-y-4 bg-[#FFFBF6]">
                <h3 className="font-serif text-base font-bold text-[#800E30]">Verify Live SMTP Connection</h3>
                <p className="text-[#4B3138] leading-relaxed">
                  Click below after saving credentials to run a real Nodemailer SMTP handshake and deliver a test message.
                </p>
                <input
                  type="email"
                  value={smtpTestEmail}
                  onChange={(e) => setSmtpTestEmail(e.target.value)}
                  placeholder="Recipient test email (defaults to admin email)"
                  className="aarini-input text-xs"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTestSmtp()}
                  className="aarini-btn-outline w-full py-2.5 text-xs font-semibold"
                >
                  {busy ? 'Testing SMTP…' : 'Test SMTP Connection & Send Test Email'}
                </button>
                {smtp?.lastTestedAt && (
                  <div className="text-[11px] text-[#6B535A]">
                    Last Tested: {new Date(smtp.lastTestedAt).toLocaleString('en-IN')} ({smtp.lastTestStatus || 'unknown'})
                  </div>
                )}
              </div>
            </form>
          )}

          {/* 9. GENERAL EMAIL SETTINGS */}
          {tab === 'settings' && (
            <form onSubmit={handleSaveSmtp} className="aarini-card p-5 space-y-4 bg-[#FFFDFB] max-w-xl text-xs">
              <h3 className="font-serif text-lg font-bold text-[#800E30]">Email Sending &amp; Unsubscribe Settings</h3>
              <div>
                <label className="block font-semibold text-[#5B4048] mb-1">Max Campaign Batch Rate (Emails / Minute)</label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={smtpForm.ratePerMinute}
                  onChange={(e) => setSmtpForm({ ...smtpForm, ratePerMinute: Number(e.target.value || 60) })}
                  className="aarini-input text-xs w-40"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-[#3B232A]">
                <input
                  type="checkbox"
                  checked={smtpForm.defaultPromoOptIn}
                  onChange={(e) => setSmtpForm({ ...smtpForm, defaultPromoOptIn: e.target.checked })}
                  className="accent-[#800E30]"
                />
                <span>Opt newly verified customers into curated festive promotions (one-click unsubscribe included on every campaign)</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="aarini-btn-primary px-5 py-2 text-xs font-semibold"
              >
                Save Email Settings
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};
