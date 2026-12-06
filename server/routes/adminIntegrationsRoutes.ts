import nodemailer from 'nodemailer';
import { Router } from 'express';
import { and, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  automatedEmailRules,
  emailCampaigns,
  emailOutbox,
  emailTemplates,
  orders,
  payments,
  users,
} from '../../src/db/schema.ts';
import {
  AuthRequest,
  logAdminAudit,
  requireAdmin,
} from '../middleware/auth.ts';
import {
  getIntegrationRecord,
  maskSecret,
  signUnsubscribeToken,
  upsertIntegrationRecord,
} from '../services/configCryptoService.ts';
import {
  deliverQueuedEmails,
  ensureDefaultEmailContent,
  getEffectiveSmtpConfig,
  getMaskedSmtpSummary,
  queueEmail,
  renderEmailTemplateVars,
  sanitizeEmailLogContent,
  sendEmailCampaign,
  SMTP_PRESETS,
} from '../services/emailService.ts';
import { DEFAULT_EMAIL_TEMPLATES } from '../services/emailTemplateDefaults.ts';

const router = Router();
router.use(requireAdmin);
const RAZORPAY_TEST_DEFAULTS = {
  keyId: 'rzp_test_U8kF57rfWkXupY',
  linkedAccountId: 'acc_SJBBw3A635sYzH',
  merchantId: 'SJBBw3A635sYzH',
};

// ==================== 1. AUTHENTICATION SETTINGS (GOOGLE SIGN-IN) ====================

router.get('/auth-settings', async (_req, res) => {
  try {
    const rec = await getIntegrationRecord('google_auth');
    const cfg = rec.config || {};
    const envClientId = String(process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    const clientId = String(cfg.clientId || envClientId || '').trim();
    const enabled = rec.row ? Boolean(rec.isEnabled) : Boolean(envClientId);
    const configured = Boolean(clientId);

    return res.json({
      success: true,
      settings: {
        enabled,
        configured,
        statusLabel: !configured ? 'Not Configured' : enabled ? 'Configured & Enabled' : 'Disabled',
        clientId,
        hasClientSecret: Boolean(rec.secrets?.clientSecret),
        clientSecretMasked: maskSecret(rec.secrets?.clientSecret || ''),
        authorizedOrigins: String(cfg.authorizedOrigins || process.env.APP_URL || 'http://localhost:5000'),
        redirectUri: String(cfg.redirectUri || `${process.env.APP_URL || 'http://localhost:5000'}/login`),
        firebaseConfigured: Boolean(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL),
        updatedAt: rec.row?.updatedAt || null,
      },
    });
  } catch (err) {
    console.error('Load auth settings error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load authentication settings.' });
  }
});

router.put('/auth-settings', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const enabled = Boolean(b.enabled);
    const clientId = String(b.clientId || '').trim();
    const authorizedOrigins = String(b.authorizedOrigins || '').trim();
    const redirectUri = String(b.redirectUri || '').trim();
    const newSecret = b.clearClientSecret
      ? '__CLEAR__'
      : b.clientSecret !== undefined
      ? String(b.clientSecret || '').trim()
      : undefined;

    if (enabled && !clientId) {
      return res.status(400).json({
        success: false,
        error: 'Enter a valid Google OAuth Client ID before enabling Google Sign-In.',
      });
    }
    if (clientId && clientId.length < 10) {
      return res.status(400).json({ success: false, error: 'Google Client ID looks too short.' });
    }

    const statusLabel = !clientId ? 'Not Configured' : enabled ? 'Configured & Enabled' : 'Disabled';
    await upsertIntegrationRecord({
      integrationKey: 'google_auth',
      config: { clientId, authorizedOrigins, redirectUri },
      newSecrets: newSecret !== undefined ? { clientSecret: newSecret } : undefined,
      isEnabled: enabled && Boolean(clientId),
      statusLabel,
      updatedByEmail: req.authUser!.email,
    });

    await logAdminAudit(req.authUser!.email, 'UPDATE_GOOGLE_AUTH_SETTINGS', 'integration', 'google_auth', {
      enabled,
      hasClientId: Boolean(clientId),
    });

    return res.json({
      success: true,
      message: 'Google Sign-In configuration saved.',
      statusLabel,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save authentication settings.' });
  }
});

// ==================== 2. EMAIL MANAGEMENT HUB ====================

router.get('/email/overview', async (_req, res) => {
  try {
    await ensureDefaultEmailContent();
    const [smtp, allOutbox, allCampaigns, allTemplates, allRules] = await Promise.all([
      getMaskedSmtpSummary(),
      db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(500),
      db.select().from(emailCampaigns).orderBy(desc(emailCampaigns.createdAt)).limit(100),
      db.select().from(emailTemplates),
      db.select().from(automatedEmailRules),
    ]);

    const sentCount = allOutbox.filter((m) => m.status === 'sent').length;
    const queuedCount = allOutbox.filter((m) => m.status === 'queued' || m.status === 'retry').length;
    const failedCount = allOutbox.filter((m) => m.status === 'failed').length;

    return res.json({
      success: true,
      smtp,
      stats: {
        totalLogged: allOutbox.length,
        sentCount,
        queuedCount,
        failedCount,
        campaignsCount: allCampaigns.length,
        scheduledCampaignsCount: allCampaigns.filter((c) => c.status === 'scheduled').length,
        activeTemplatesCount: allTemplates.filter((t) => t.isActive).length,
        activeRulesCount: allRules.filter((r) => r.isActive && r.emailEnabled).length,
      },
      recentLogs: allOutbox.slice(0, 8).map((l) => ({
        ...l,
        body: l.category === 'auth' ? sanitizeEmailLogContent(l.body) : l.body,
        htmlBody: null,
      })),
    });
  } catch (err) {
    console.error('Email overview error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load email dashboard.' });
  }
});

router.get('/email/smtp', async (_req, res) => {
  try {
    const smtp = await getMaskedSmtpSummary();
    return res.json({ success: true, smtp, presets: SMTP_PRESETS });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load SMTP configuration.' });
  }
});

router.put('/email/smtp', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const preset = String(b.preset || 'custom');
    const host = String(b.host || '').trim();
    const port = Number(b.port || 587);
    const secure = Boolean(b.secure);
    const user = String(b.user || '').trim();
    const fromName = String(b.fromName || 'Keerthana Collections').trim();
    const fromEmail = String(b.fromEmail || '').trim();
    const replyTo = String(b.replyTo || '').trim();
    const ratePerMinute = Math.max(5, Number(b.ratePerMinute || 60));
    const defaultPromoOptIn = b.defaultPromoOptIn !== false;
    const enabled = Boolean(b.enabled);

    if (enabled && (!host || !fromEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail))) {
      return res.status(400).json({
        success: false,
        error: 'Provide valid SMTP host and Sender From email before enabling SMTP delivery.',
      });
    }
    if (!Number.isFinite(port) || port < 1 || port > 65535) {
      return res.status(400).json({ success: false, error: 'Enter a valid SMTP port (e.g., 465 or 587).' });
    }

    const newPass = b.clearPassword
      ? '__CLEAR__'
      : b.pass !== undefined
      ? String(b.pass)
      : undefined;

    await upsertIntegrationRecord({
      integrationKey: 'smtp',
      config: {
        preset,
        host,
        port,
        secure,
        user,
        fromName,
        fromEmail,
        replyTo,
        ratePerMinute,
        defaultPromoOptIn,
      },
      newSecrets: newPass !== undefined ? { pass: newPass } : undefined,
      isEnabled: enabled && Boolean(host && fromEmail),
      statusLabel: enabled && host && fromEmail ? 'Connected / Ready' : 'Not Configured',
      updatedByEmail: req.authUser!.email,
    });

    await logAdminAudit(req.authUser!.email, 'UPDATE_SMTP_CONFIG', 'integration', 'smtp', {
      preset,
      host,
      port,
      enabled,
    });

    const summary = await getMaskedSmtpSummary();
    return res.json({ success: true, smtp: summary, message: 'SMTP settings saved securely.' });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to update SMTP settings.' });
  }
});

router.post('/email/smtp/test', async (req: AuthRequest, res) => {
  try {
    const testEmail = String(req.body?.testEmail || req.authUser!.email || '').trim();
    const smtpCfg = await getEffectiveSmtpConfig();
    if (!smtpCfg.configured) {
      return res.status(400).json({
        success: false,
        error: 'SMTP host and Sender email are not configured yet. Save valid SMTP settings first.',
      });
    }

    const transport = nodemailer.createTransport({
      host: smtpCfg.host,
      port: smtpCfg.port,
      secure: smtpCfg.secure,
      auth: smtpCfg.user ? { user: smtpCfg.user, pass: smtpCfg.pass || '' } : undefined,
      connectionTimeout: 10000,
      socketTimeout: 15000,
    });

    await transport.verify();
    let infoMsgId: string | null = null;
    if (testEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)) {
      const info = await transport.sendMail({
        from: smtpCfg.fromName ? `"${smtpCfg.fromName}" <${smtpCfg.fromEmail}>` : smtpCfg.fromEmail,
        to: testEmail,
        subject: 'Keerthana Collections — SMTP Connection Test Passed',
        text: `This is a live SMTP verification email sent from your Keerthana Collections Admin Email Studio at ${new Date().toISOString()}.`,
        html: `<div style="font-family:Georgia,serif;padding:20px;background:#FCF7F2;border:1px solid #E5D1BA;border-radius:12px;"><h2 style="color:#800E30;margin:0 0 8px;">Keerthana Collections SMTP Test Successful</h2><p style="color:#3B232A;margin:0;">Your SMTP transport verified and delivered this test message cleanly.</p></div>`,
      });
      infoMsgId = info.messageId || null;

      await db
        .insert(emailOutbox)
        .values({
          recipient: testEmail,
          subject: 'Keerthana Collections — SMTP Connection Test Passed',
          body: 'Admin SMTP connection test email.',
          eventKey: `smtp-test-${Date.now()}`,
          category: 'test',
          status: 'sent',
          attempts: 1,
          providerMessageId: infoMsgId,
          sentAt: new Date(),
        })
        .onConflictDoNothing();
    }

    const existing = await getIntegrationRecord('smtp');
    if (existing.row) {
      await upsertIntegrationRecord({
        integrationKey: 'smtp',
        config: existing.config,
        isEnabled: existing.isEnabled,
        statusLabel: 'Connected / Verified',
        lastTestedAt: new Date(),
        lastTestStatus: 'passed',
        lastTestError: null,
      });
    }

    return res.json({
      success: true,
      message: `SMTP connection verified${testEmail ? ` and test email sent to ${testEmail}` : ''}.`,
      messageId: infoMsgId,
    });
  } catch (err: any) {
    const errMsg = String(err?.message || err?.code || 'SMTP verification failed').slice(0, 220);
    const existing = await getIntegrationRecord('smtp');
    if (existing.row) {
      await upsertIntegrationRecord({
        integrationKey: 'smtp',
        config: existing.config,
        isEnabled: existing.isEnabled,
        statusLabel: 'Connection Error',
        lastTestedAt: new Date(),
        lastTestStatus: 'failed',
        lastTestError: errMsg,
      });
    }
    return res.status(400).json({ success: false, error: `SMTP Test Failed: ${errMsg}` });
  }
});

// Email Templates
router.get('/email/templates', async (_req, res) => {
  await ensureDefaultEmailContent();
  const list = await db.select().from(emailTemplates).orderBy(emailTemplates.id);
  return res.json({ success: true, templates: list });
});

router.put('/email/templates/:key', async (req: AuthRequest, res) => {
  const templateKey = String(req.params.key || '').trim();
  const [existing] = await db
    .select()
    .from(emailTemplates)
    .where(eq(emailTemplates.templateKey, templateKey))
    .limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Email template not found.' });

  const b = req.body || {};
  const [updated] = await db
    .update(emailTemplates)
    .set({
      name: b.name !== undefined ? String(b.name).trim() : existing.name,
      subject: b.subject !== undefined ? String(b.subject).trim() : existing.subject,
      preheader: b.preheader !== undefined ? String(b.preheader).trim() : existing.preheader,
      htmlBody: b.htmlBody !== undefined ? String(b.htmlBody) : existing.htmlBody,
      textBody: b.textBody !== undefined ? String(b.textBody) : existing.textBody,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
      updatedAt: new Date(),
    })
    .where(eq(emailTemplates.id, existing.id))
    .returning();

  await logAdminAudit(req.authUser!.email, 'UPDATE_EMAIL_TEMPLATE', 'email_template', templateKey);
  return res.json({ success: true, template: updated });
});

router.post('/email/templates/:key/restore', async (req: AuthRequest, res) => {
  const templateKey = String(req.params.key || '').trim();
  const seed = DEFAULT_EMAIL_TEMPLATES.find((t) => t.templateKey === templateKey);
  if (!seed) {
    return res.status(404).json({ success: false, error: 'Default seed not found for this template.' });
  }
  const [updated] = await db
    .update(emailTemplates)
    .set({
      name: seed.name,
      subject: seed.subject,
      preheader: seed.preheader,
      htmlBody: seed.htmlBody,
      textBody: seed.textBody,
      isActive: true,
      updatedAt: new Date(),
    })
    .where(eq(emailTemplates.templateKey, templateKey))
    .returning();
  return res.json({ success: true, template: updated, message: 'Template restored to Keerthana Collections default.' });
});

router.post('/email/templates/:key/test', async (req: AuthRequest, res) => {
  const templateKey = String(req.params.key || '').trim();
  const recipient = String(req.body?.testEmail || req.authUser!.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return res.status(400).json({ success: false, error: 'Enter a valid destination email address.' });
  }
  const [tpl] = await db.select().from(emailTemplates).where(eq(emailTemplates.templateKey, templateKey)).limit(1);
  if (!tpl) return res.status(404).json({ success: false, error: 'Template not found.' });

  const sampleVars: Record<string, string> = {
    brandName: 'Keerthana Collections',
    customerName: 'Ananya Deshmukh',
    otpCode: '000000 (Sample)',
    resetOtp: '000000 (Sample)',
    expiryMinutes: '10',
    rewardPoints: '100',
    exploreUrl: `${process.env.APP_URL || 'http://localhost:5000'}/sarees`,
    resetUrl: `${process.env.APP_URL || 'http://localhost:5000'}/login`,
    orderNumber: 'AS240888',
    orderDate: new Date().toLocaleDateString('en-IN'),
    subtotal: '₹12,990',
    shippingCost: '₹0',
    discountAmount: '₹1,299',
    taxAmount: '₹585',
    totalAmount: '₹12,276',
    paymentMethod: 'Cash on Delivery (COD)',
    paymentStatus: 'COD Pending',
    shippingAddress: 'Bengaluru, Karnataka 560076',
    itemsHtml: '<p><strong>Royal Banarasi Maroon Katan Silk Saree</strong> &times; 1 — ₹12,990</p>',
    orderUrl: `${process.env.APP_URL || 'http://localhost:5000'}/track-order`,
    orderStatus: 'Shipped',
    carrier: 'Keerthana Express Logistics',
    trackingNumber: 'BLR88991234',
    estimatedLocation: 'Bengaluru Hub',
    statusNote: 'Sample dispatch preview',
    trackingUrl: `${process.env.APP_URL || 'http://localhost:5000'}/track-order`,
    campaignTitle: 'Festive Silk Showcase',
    headline: 'Handwoven Banarasi Heirlooms — Sample Preview',
    heroImageUrl: '',
    bodyHtml: '<p>Discover luminous zari brocades curated directly from master weavers.</p>',
    ctaLabel: 'Explore Sarees',
    ctaUrl: `${process.env.APP_URL || 'http://localhost:5000'}/sarees`,
    unsubscribeUrl: `${process.env.APP_URL || 'http://localhost:5000'}/unsubscribe`,
  };

  const smtpCfg = await getEffectiveSmtpConfig();
  if (!smtpCfg.configured) {
    return res.status(400).json({ success: false, error: 'Configure and enable SMTP settings before sending a test email.' });
  }

  try {
    const transport = nodemailer.createTransport({
      host: smtpCfg.host,
      port: smtpCfg.port,
      secure: smtpCfg.secure,
      auth: smtpCfg.user ? { user: smtpCfg.user, pass: smtpCfg.pass || '' } : undefined,
    });
    const subject = `[Test Preview] ${renderEmailTemplateVars(tpl.subject, sampleVars)}`;
    const html = renderEmailTemplateVars(tpl.htmlBody, sampleVars);
    const text = renderEmailTemplateVars(tpl.textBody, sampleVars);
    await transport.sendMail({
      from: smtpCfg.fromName ? `"${smtpCfg.fromName}" <${smtpCfg.fromEmail}>` : smtpCfg.fromEmail,
      to: recipient,
      subject,
      html,
      text,
    });
    return res.json({ success: true, message: `Sample template sent to ${recipient}.` });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to send template test.' });
  }
});

// Automated Event Rules (All 21 events)
router.get('/email/rules', async (_req, res) => {
  await ensureDefaultEmailContent();
  const rules = await db.select().from(automatedEmailRules).orderBy(automatedEmailRules.id);
  return res.json({ success: true, rules });
});

router.put('/email/rules/:eventKey', async (req: AuthRequest, res) => {
  const eventKey = String(req.params.eventKey || '').trim();
  const [existing] = await db
    .select()
    .from(automatedEmailRules)
    .where(eq(automatedEmailRules.eventKey, eventKey))
    .limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Automation rule not found.' });

  const b = req.body || {};
  const [updated] = await db
    .update(automatedEmailRules)
    .set({
      inAppEnabled: b.inAppEnabled !== undefined ? Boolean(b.inAppEnabled) : existing.inAppEnabled,
      emailEnabled: b.emailEnabled !== undefined ? Boolean(b.emailEnabled) : existing.emailEnabled,
      templateKey: b.templateKey !== undefined ? String(b.templateKey || existing.templateKey || '') : existing.templateKey,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
      updatedAt: new Date(),
    })
    .where(eq(automatedEmailRules.id, existing.id))
    .returning();

  await logAdminAudit(req.authUser!.email, 'UPDATE_EMAIL_RULE', 'automated_email_rule', eventKey, {
    inAppEnabled: updated.inAppEnabled,
    emailEnabled: updated.emailEnabled,
    isActive: updated.isActive,
  });

  return res.json({ success: true, rule: updated });
});

// Compose Individual Email & Campaigns
router.post('/email/compose', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const recipient = String(b.recipient || '').trim().toLowerCase();
    const subject = String(b.subject || '').trim();
    const bodyText = String(b.textBody || b.message || '').trim();
    const htmlBody = String(b.htmlBody || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return res.status(400).json({ success: false, error: 'Enter a valid customer recipient email.' });
    }
    if (!subject || !bodyText) {
      return res.status(400).json({ success: false, error: 'Subject and message body are required.' });
    }

    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    const [targetUser] = await db.select().from(users).where(eq(users.email, recipient)).limit(1);
    const unsubUrl = targetUser
      ? `${appUrl}/unsubscribe?token=${encodeURIComponent(signUnsubscribeToken(targetUser.id, targetUser.email))}`
      : `${appUrl}/account/profile`;

    const renderedHtml =
      htmlBody ||
      `<div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;padding:24px;background:#FFFDFB;border:1px solid #E5D1BA;border-radius:14px;"><h2 style="color:#800E30;margin:0 0 12px;">${subject}</h2><div style="font-family:sans-serif;font-size:14px;line-height:1.65;color:#3B232A;">${bodyText.replace(/\n/g, '<br/>')}</div><hr style="border:none;border-top:1px solid #EFE3DB;margin:20px 0;"/><p style="font-size:11px;color:#75645E;">Keerthana Collections &bull; <a href="${unsubUrl}" style="color:#800E30;">Manage Email Preferences</a></p></div>`;

    const row = await queueEmail(recipient, subject, bodyText, `compose-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, {
      htmlBody: renderedHtml,
      userId: targetUser?.id ?? null,
      category: b.category === 'promotional' ? 'promotional' : 'transactional',
    });

    await deliverQueuedEmails();
    const [latest] = row ? await db.select().from(emailOutbox).where(eq(emailOutbox.id, row.id)).limit(1) : [];

    await logAdminAudit(req.authUser!.email, 'COMPOSE_EMAIL_SEND', 'email_outbox', row?.id);

    return res.status(201).json({
      success: true,
      email: latest || row,
      message:
        latest?.status === 'sent'
          ? `Email delivered to ${recipient}.`
          : `Email queued for ${recipient} (${latest?.status || 'queued'}).`,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to send composed email.' });
  }
});

router.get('/email/campaigns', async (_req, res) => {
  const list = await db.select().from(emailCampaigns).orderBy(desc(emailCampaigns.createdAt)).limit(100);
  return res.json({ success: true, campaigns: list });
});

router.post('/email/campaigns', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || b.subject || '').trim();
    const subject = String(b.subject || '').trim();
    const textBody = String(b.textBody || '').trim();
    const htmlBody = String(b.htmlBody || '').trim() || `<p>${textBody.replace(/\n/g, '<br/>')}</p>`;
    const action = String(b.action || 'send');
    const scheduledAt = b.scheduledAt ? new Date(b.scheduledAt) : null;

    if (!subject || (!textBody && !htmlBody)) {
      return res.status(400).json({ success: false, error: 'Campaign subject and message body are required.' });
    }
    if (action === 'schedule' && (!scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date())) {
      return res.status(400).json({ success: false, error: 'Choose a valid future schedule date & time.' });
    }

    const status = action === 'schedule' ? 'scheduled' : 'draft';
    const [created] = await db
      .insert(emailCampaigns)
      .values({
        title: title.slice(0, 180),
        subject: subject.slice(0, 220),
        templateKey: b.templateKey ? String(b.templateKey) : 'promotional_announcement',
        htmlBody,
        textBody: textBody || htmlBody.replace(/<[^>]+>/g, ' '),
        audienceType: String(b.audienceType || 'promotional_subscribers'),
        targetConfig: b.targetConfig || null,
        scheduledAt: action === 'schedule' ? scheduledAt : null,
        status,
        createdByEmail: req.authUser!.email,
        createdById: req.authUser!.id,
      })
      .returning();

    let finalCampaign = created;
    if (action === 'send') {
      const sent = await sendEmailCampaign(created.id);
      if (sent) finalCampaign = sent;
    }

    await logAdminAudit(req.authUser!.email, 'CREATE_EMAIL_CAMPAIGN', 'email_campaign', created.id, {
      action,
      status: finalCampaign.status,
      totalRecipients: finalCampaign.totalRecipients,
    });

    return res.status(201).json({ success: true, campaign: finalCampaign });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save email campaign.' });
  }
});

router.post('/email/campaigns/:id/send', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const sent = await sendEmailCampaign(id);
  if (!sent) {
    return res.status(400).json({ success: false, error: 'Campaign not eligible or already dispatched.' });
  }
  await logAdminAudit(req.authUser!.email, 'SEND_EMAIL_CAMPAIGN', 'email_campaign', id);
  return res.json({ success: true, campaign: sent });
});

router.patch('/email/campaigns/:id/status', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = ['cancelled', 'draft'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ success: false, error: 'Invalid status.' });
  const [updated] = await db
    .update(emailCampaigns)
    .set({ status, updatedAt: new Date() })
    .where(eq(emailCampaigns.id, id))
    .returning();
  if (!updated) return res.status(404).json({ success: false, error: 'Campaign not found.' });
  return res.json({ success: true, campaign: updated });
});

router.get('/email/logs', async (req, res) => {
  const status = String(req.query.status || '').trim();
  const category = String(req.query.category || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

  const conds: any[] = [];
  if (status) conds.push(eq(emailOutbox.status, status));
  if (category) conds.push(eq(emailOutbox.category, category));
  if (search) {
    conds.push(or(ilike(emailOutbox.recipient, `%${search}%`), ilike(emailOutbox.subject, `%${search}%`)));
  }

  const whereExpr = conds.length > 0 ? and(...conds) : undefined;
  const rows = whereExpr
    ? await db.select().from(emailOutbox).where(whereExpr).orderBy(desc(emailOutbox.createdAt))
    : await db.select().from(emailOutbox).orderBy(desc(emailOutbox.createdAt));

  const total = rows.length;
  const paginated = rows.slice((page - 1) * limit, page * limit).map((r) => ({
    ...r,
    body: r.category === 'auth' ? sanitizeEmailLogContent(r.body) : r.body,
    htmlBody: null,
  }));

  return res.json({
    success: true,
    logs: paginated,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

router.post('/email/logs/:id/retry', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [row] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, id)).limit(1);
  if (!row) return res.status(404).json({ success: false, error: 'Log entry not found.' });
  if (row.category === 'auth') {
    return res.status(400).json({ success: false, error: 'One-time authentication codes cannot be replayed from logs.' });
  }
  await db
    .update(emailOutbox)
    .set({ status: 'retry', attempts: 0, nextAttemptAt: new Date(), lastError: null })
    .where(eq(emailOutbox.id, id));
  await deliverQueuedEmails();
  const [refreshed] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, id)).limit(1);
  return res.json({ success: true, log: refreshed });
});

// ==================== 3. PAYMENT MANAGEMENT & RAZORPAY CONFIG ONLY ====================

router.get('/payments/overview', async (_req, res) => {
  try {
    const [allOrders, allPayments, razorpayRec] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(payments).orderBy(desc(payments.createdAt)),
      getIntegrationRecord('razorpay'),
    ]);

    const codOrders = allOrders.filter((o) => o.paymentMethod.toLowerCase().includes('cod'));
    const codCollectedOrders = codOrders.filter((o) => ['paid', 'collected', 'captured'].includes(o.paymentStatus.toLowerCase()));
    const codPendingOrders = codOrders.filter((o) => !['paid', 'collected', 'captured'].includes(o.paymentStatus.toLowerCase()) && o.orderStatus !== 'Cancelled');
    const onlineCaptured = allPayments.filter((p) => p.gateway === 'razorpay' && p.status.toLowerCase() === 'captured');

    const cfg = razorpayRec.config || {};
    const keyId = String(cfg.keyId || RAZORPAY_TEST_DEFAULTS.keyId);
    const linkedAccountId = String(cfg.linkedAccountId || RAZORPAY_TEST_DEFAULTS.linkedAccountId);
    const merchantId = String(cfg.merchantId || RAZORPAY_TEST_DEFAULTS.merchantId);
    const hasKeys = Boolean(keyId && razorpayRec.secrets?.keySecret);

    return res.json({
      success: true,
      stats: {
        totalOrdersCount: allOrders.length,
        codOrdersCount: codOrders.length,
        codCollectedAmount: codCollectedOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0),
        codPendingAmount: codPendingOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0),
        onlineCapturedCount: onlineCaptured.length,
        onlineCapturedAmount: onlineCaptured.reduce((s, p) => s + Number(p.amount || 0), 0),
      },
      razorpay: {
        configured: hasKeys,
        enabled: Boolean(razorpayRec.isEnabled && cfg.keyId && razorpayRec.secrets?.keySecret),
        adminToggleSaved: Boolean(razorpayRec.isEnabled),
        integrationStatus: hasKeys ? (razorpayRec.isEnabled ? 'Configured & Enabled' : 'Configured — Disabled') : 'Test Key ID Set — Key Secret Required',
        checkoutStatus: hasKeys && razorpayRec.isEnabled ? 'Razorpay Checkout Enabled' : 'Key Secret Required — Checkout Inactive',
        mode: String(cfg.mode || 'test'),
        keyId,
        linkedAccountId,
        merchantId,
        routeTransferPercent: Number(cfg.routeTransferPercent || 0),
        hasKeySecret: Boolean(razorpayRec.secrets?.keySecret),
        keySecretMasked: maskSecret(razorpayRec.secrets?.keySecret || ''),
        hasWebhookSecret: Boolean(razorpayRec.secrets?.webhookSecret),
        webhookSecretMasked: maskSecret(razorpayRec.secrets?.webhookSecret || ''),
        currency: String(cfg.currency || 'INR'),
        captureMethod: String(cfg.captureMethod || 'automatic'),
        webhookEnabled: Boolean(cfg.webhookEnabled),
        updatedAt: razorpayRec.row?.updatedAt || null,
      },
    });
  } catch (err) {
    console.error('Payment overview error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load payment overview.' });
  }
});

router.get('/payments/transactions', async (req, res) => {
  const filter = String(req.query.filter || 'all');
  const search = String(req.query.search || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

  const [allOrders, allPayments, allUsers] = await Promise.all([
    db.select().from(orders).orderBy(desc(orders.createdAt)),
    db.select().from(payments),
    db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
  ]);

  const payMap = new Map(allPayments.map((p) => [p.orderId, p]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const rows = allOrders.map((o) => {
    const pay = payMap.get(o.id);
    const u = o.userId ? userMap.get(o.userId) : undefined;
    const customerName =
      u?.fullName ||
      String((o.shippingAddressJson as any)?.fullName || '') ||
      'Guest Customer';
    const customerEmail = u?.email || o.guestEmail || '—';
    const isCod = o.paymentMethod.toLowerCase().includes('cod');
    return {
      id: o.id,
      orderNumber: o.orderNumber,
      customerName,
      customerEmail,
      paymentMethod: o.paymentMethod,
      gateway: pay?.gateway || (isCod ? 'cod' : 'unconfigured'),
      gatewayPaymentId: pay?.gatewayPaymentId || null,
      amount: Number(o.totalAmount || 0),
      currency: pay?.currency || 'INR',
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      type: isCod ? 'cod' : 'online',
      createdAt: o.createdAt,
    };
  });

  const filtered = rows.filter((r) => {
    if (filter === 'cod_pending') return r.type === 'cod' && !['paid', 'collected', 'captured'].includes(r.paymentStatus.toLowerCase());
    if (filter === 'cod_collected') return r.type === 'cod' && ['paid', 'collected', 'captured'].includes(r.paymentStatus.toLowerCase());
    if (filter === 'online') return r.type === 'online';
    return true;
  }).filter((r) => {
    if (!search) return true;
    return `${r.orderNumber} ${r.customerName} ${r.customerEmail} ${r.paymentMethod}`.toLowerCase().includes(search);
  });

  const total = filtered.length;
  return res.json({
    success: true,
    transactions: filtered.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

router.put('/payments/razorpay', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const keyId = String(b.keyId || '').trim();
    const mode = b.mode === 'live' ? 'live' : 'test';
    const currency = String(b.currency || 'INR').trim().toUpperCase();
    const captureMethod = b.captureMethod === 'manual' ? 'manual' : 'automatic';
    const webhookEnabled = Boolean(b.webhookEnabled);
    const adminToggleSaved = Boolean(b.enabled);
    const linkedAccountId = String(b.linkedAccountId || '').trim();
    const merchantId = String(b.merchantId || '').trim();
    const routeTransferPercent = Number(b.routeTransferPercent || 0);

    if (keyId && !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId)) {
      return res.status(400).json({
        success: false,
        error: 'Razorpay Key ID must start with rzp_test_ or rzp_live_.',
      });
    }
    if (keyId && ((mode === 'live') !== keyId.startsWith('rzp_live_'))) {
      return res.status(400).json({ success: false, error: 'Selected environment mode must match the Razorpay Key ID.' });
    }
    if (linkedAccountId && !/^acc_[A-Za-z0-9]+$/.test(linkedAccountId)) {
      return res.status(400).json({ success: false, error: 'Razorpay Route linked account ID must start with acc_.' });
    }
    if (merchantId && !/^[A-Za-z0-9]+$/.test(merchantId)) {
      return res.status(400).json({ success: false, error: 'Enter a valid Razorpay Merchant ID.' });
    }
    if (!Number.isFinite(routeTransferPercent) || routeTransferPercent < 0 || routeTransferPercent >= 100) {
      return res.status(400).json({ success: false, error: 'Route transfer share must be from 0% up to (but not including) 100%.' });
    }

    const newKeySecret = b.clearKeySecret
      ? '__CLEAR__'
      : b.keySecret !== undefined
      ? String(b.keySecret).trim()
      : undefined;
    const newWebhookSecret = b.clearWebhookSecret
      ? '__CLEAR__'
      : b.webhookSecret !== undefined
      ? String(b.webhookSecret).trim()
      : undefined;

    const existingRazorpay = await getIntegrationRecord('razorpay');
    const effectiveKeySecret = newKeySecret === '__CLEAR__' ? '' : newKeySecret || existingRazorpay.secrets.keySecret || '';
    const effectiveEnabled = adminToggleSaved && Boolean(keyId && effectiveKeySecret);

    await upsertIntegrationRecord({
      integrationKey: 'razorpay',
      config: { keyId, mode, currency, captureMethod, webhookEnabled, linkedAccountId, merchantId, routeTransferPercent },
      newSecrets: {
        ...(newKeySecret !== undefined ? { keySecret: newKeySecret } : {}),
        ...(newWebhookSecret !== undefined ? { webhookSecret: newWebhookSecret } : {}),
      },
      isEnabled: effectiveEnabled,
      statusLabel: keyId ? (effectiveEnabled ? 'Configured & Enabled' : 'Configured — Disabled') : 'Not Configured',
      updatedByEmail: req.authUser!.email,
    });

    await logAdminAudit(req.authUser!.email, 'UPDATE_RAZORPAY_CONFIG', 'integration', 'razorpay', {
      mode,
      hasKeyId: Boolean(keyId),
      hasLinkedAccount: Boolean(linkedAccountId),
      adminToggleSaved: effectiveEnabled,
      webhookEnabled,
    });

    return res.json({
      success: true,
      message: effectiveEnabled ? 'Razorpay settings saved securely. Checkout is enabled.' : 'Razorpay settings saved securely. Enter the Key Secret to enable checkout.',
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save Razorpay configuration.' });
  }
});

router.post('/payments/razorpay/test', async (_req, res) => {
  try {
    const record = await getIntegrationRecord('razorpay');
    const keyId = String(record.config.keyId || RAZORPAY_TEST_DEFAULTS.keyId);
    const keySecret = String(record.secrets.keySecret || '');
    const mode = String(record.config.mode || 'test');
    if (!keySecret) {
      return res.status(400).json({ success: false, error: 'Save the Razorpay Key Secret before testing the connection.' });
    }
    if ((mode === 'live') !== keyId.startsWith('rzp_live_')) {
      return res.status(400).json({ success: false, error: 'The selected mode and Key ID do not match.' });
    }

    const response = await fetch('https://api.razorpay.com/v1/payments?count=1', {
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}` },
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401 || response.status === 403) {
      return res.status(400).json({ success: false, error: 'Razorpay rejected these credentials. Use the Key ID and Secret from the same Test Mode key pair; if regenerated, update both.' });
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(400).json({ success: false, error: String(data?.error?.description || 'Razorpay credential check failed.') });
    }
    return res.json({ success: true, message: `Razorpay ${mode === 'live' ? 'Live' : 'Test'} credentials authenticated. No payment was created.` });
  } catch (err: any) {
    return res.status(502).json({ success: false, error: err?.name === 'TimeoutError' ? 'Razorpay did not respond in time.' : 'Unable to reach Razorpay to verify credentials.' });
  }
});

export default router;
