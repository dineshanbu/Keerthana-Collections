import nodemailer from 'nodemailer';
import { and, asc, desc, eq, inArray, lt, lte, or } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  automatedEmailRules,
  emailCampaignRecipients,
  emailCampaigns,
  emailOutbox,
  emailTemplates,
  notificationPreferences,
  orders,
  users,
} from '../../src/db/schema.ts';
import {
  getIntegrationRecord,
  maskSecret,
  signUnsubscribeToken,
} from './configCryptoService.ts';
import {
  DEFAULT_AUTOMATED_EMAIL_RULES,
  DEFAULT_EMAIL_TEMPLATES,
} from './emailTemplateDefaults.ts';

export const SMTP_PRESETS: Record<string, { label: string; host: string; port: number; secure: boolean; hint: string }> = {
  gmail: {
    label: 'Gmail SMTP',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    hint: 'Use a Google App Password (16 characters) with 2-Step Verification enabled.',
  },
  outlook: {
    label: 'Microsoft 365 / Outlook',
    host: 'smtp.office365.com',
    port: 587,
    secure: false,
    hint: 'Requires authenticated SMTP enabled on your Microsoft 365 mailbox.',
  },
  zoho: {
    label: 'Zoho Mail',
    host: 'smtp.zoho.in',
    port: 465,
    secure: true,
    hint: 'Use your Zoho Mail address and an application-specific password.',
  },
  custom: {
    label: 'Custom SMTP',
    host: '',
    port: 587,
    secure: false,
    hint: 'Enter your SMTP host, port (465 SSL or 587 STARTTLS), and mailbox credentials.',
  },
};

export interface EffectiveSmtpConfig {
  configured: boolean;
  source: 'admin' | 'env' | 'none';
  preset: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  ratePerMinute: number;
  defaultPromoOptIn: boolean;
}

export async function getEffectiveSmtpConfig(): Promise<EffectiveSmtpConfig> {
  const rec = await getIntegrationRecord('smtp');
  const cfg = rec.config || {};
  const dbHost = String(cfg.host || '').trim();
  const dbFromEmail = String(cfg.fromEmail || '').trim();

  if (rec.isEnabled && dbHost && dbFromEmail) {
    return {
      configured: true,
      source: 'admin',
      preset: String(cfg.preset || 'custom'),
      host: dbHost,
      port: Number(cfg.port || 587),
      secure: Boolean(cfg.secure),
      user: String(cfg.user || ''),
      pass: String(rec.secrets?.pass || ''),
      fromName: String(cfg.fromName || 'Keerthana Collections'),
      fromEmail: dbFromEmail,
      replyTo: String(cfg.replyTo || dbFromEmail),
      ratePerMinute: Math.max(5, Number(cfg.ratePerMinute || 60)),
      defaultPromoOptIn: cfg.defaultPromoOptIn !== false,
    };
  }

  const envHost = String(process.env.SMTP_HOST || '').trim();
  const envFrom = String(process.env.SMTP_FROM || '').trim();
  if (envHost && envFrom) {
    return {
      configured: true,
      source: 'env',
      preset: 'custom',
      host: envHost,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      user: String(process.env.SMTP_USER || ''),
      pass: String(process.env.SMTP_PASS || ''),
      fromName: String(cfg.fromName || 'Keerthana Collections'),
      fromEmail: envFrom,
      replyTo: String(cfg.replyTo || envFrom),
      ratePerMinute: Math.max(5, Number(cfg.ratePerMinute || 60)),
      defaultPromoOptIn: cfg.defaultPromoOptIn !== false,
    };
  }

  return {
    configured: false,
    source: 'none',
    preset: String(cfg.preset || 'custom'),
    host: dbHost,
    port: Number(cfg.port || 587),
    secure: Boolean(cfg.secure),
    user: String(cfg.user || ''),
    pass: '',
    fromName: String(cfg.fromName || 'Keerthana Collections'),
    fromEmail: dbFromEmail,
    replyTo: String(cfg.replyTo || ''),
    ratePerMinute: Math.max(5, Number(cfg.ratePerMinute || 60)),
    defaultPromoOptIn: cfg.defaultPromoOptIn !== false,
  };
}

export async function getMaskedSmtpSummary() {
  const rec = await getIntegrationRecord('smtp');
  const eff = await getEffectiveSmtpConfig();
  return {
    configured: eff.configured,
    source: eff.source,
    enabled: Boolean(rec.isEnabled || eff.source === 'env'),
    statusLabel: eff.configured ? 'Connected / Ready' : rec.statusLabel || 'SMTP Not Configured',
    preset: String(rec.config?.preset || eff.preset || 'custom'),
    host: String(rec.config?.host || eff.host || ''),
    port: Number(rec.config?.port || eff.port || 587),
    secure: Boolean(rec.config?.secure ?? eff.secure),
    user: String(rec.config?.user || eff.user || ''),
    hasPassword: Boolean(rec.secrets?.pass || (eff.source === 'env' && process.env.SMTP_PASS)),
    passwordMasked: maskSecret(rec.secrets?.pass || ''),
    fromName: eff.fromName,
    fromEmail: String(rec.config?.fromEmail || eff.fromEmail || ''),
    replyTo: String(rec.config?.replyTo || eff.replyTo || ''),
    ratePerMinute: eff.ratePerMinute,
    defaultPromoOptIn: eff.defaultPromoOptIn,
    lastTestedAt: rec.row?.lastTestedAt || null,
    lastTestStatus: rec.row?.lastTestStatus || null,
    lastTestError: rec.row?.lastTestError || null,
  };
}

export const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);

function buildTransport(cfg: EffectiveSmtpConfig) {
  if (!cfg.configured) return null;
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass || '' } : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
}

export function renderEmailTemplateVars(
  templateText: string,
  vars: Record<string, string | number | undefined | null>
): string {
  return String(templateText || '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export function sanitizeEmailLogContent(raw: string): string {
  return String(raw || '')
    .replace(/\b\d{6}\b/g, '••••••')
    .replace(/token=[A-Za-z0-9_\-.%]+/gi, 'token=[REDACTED]');
}

let defaultsSeeded = false;
export async function ensureDefaultEmailContent() {
  if (defaultsSeeded) return;
  try {
    for (const tpl of DEFAULT_EMAIL_TEMPLATES) {
      await db
        .insert(emailTemplates)
        .values({
          templateKey: tpl.templateKey,
          name: tpl.name,
          category: tpl.category,
          subject: tpl.subject,
          preheader: tpl.preheader,
          htmlBody: tpl.htmlBody,
          textBody: tpl.textBody,
          variablesJson: tpl.variablesJson,
          isActive: true,
          isDefault: true,
        })
        .onConflictDoNothing({ target: emailTemplates.templateKey });
    }

    for (const rule of DEFAULT_AUTOMATED_EMAIL_RULES) {
      await db
        .insert(automatedEmailRules)
        .values({
          eventKey: rule.eventKey,
          name: rule.name,
          description: rule.description,
          category: rule.category,
          inAppEnabled: rule.inAppEnabled,
          emailEnabled: rule.emailEnabled,
          templateKey: rule.templateKey,
          notificationEventKey: rule.notificationEventKey,
          isActive: true,
        })
        .onConflictDoNothing({ target: automatedEmailRules.eventKey });
    }
    defaultsSeeded = true;
  } catch (err) {
    console.error('Failed seeding default email templates/rules:', err);
  }
}

export async function renderConfiguredTemplate(
  templateKey: string,
  vars: Record<string, string | number | undefined | null>
): Promise<{ subject: string; htmlBody: string; textBody: string } | null> {
  await ensureDefaultEmailContent();
  const [row] = await db
    .select()
    .from(emailTemplates)
    .where(and(eq(emailTemplates.templateKey, templateKey), eq(emailTemplates.isActive, true)))
    .limit(1);
  if (!row) return null;
  const fullVars = { brandName: 'Keerthana Collections', ...vars };
  return {
    subject: renderEmailTemplateVars(row.subject, fullVars),
    htmlBody: renderEmailTemplateVars(row.htmlBody, fullVars),
    textBody: renderEmailTemplateVars(row.textBody, fullVars),
  };
}

export async function isAutomatedRuleEmailEnabled(eventKey: string): Promise<boolean> {
  try {
    await ensureDefaultEmailContent();
    const [rule] = await db
      .select()
      .from(automatedEmailRules)
      .where(eq(automatedEmailRules.eventKey, eventKey))
      .limit(1);
    if (!rule) return true;
    return Boolean(rule.isActive && rule.emailEnabled);
  } catch {
    return true;
  }
}

function isValidDeliverableEmail(recipient: string): boolean {
  const cleaned = String(recipient || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return false;
  if ((cleaned.endsWith('@keerthanacollections.in') || cleaned.endsWith('@aarinisarees.in')) && cleaned.startsWith('guest.')) return false;
  return true;
}

/**
 * Dispatches sensitive auth emails (OTP / Password Reset) directly in memory via Nodemailer
 * and records ONLY a sanitized audit record (without plaintext OTP/token) in emailOutbox.
 */
export async function sendSensitiveAuthEmail(input: {
  recipient: string;
  userId?: number | null;
  templateKey: string;
  vars: Record<string, string | number | undefined | null>;
  fallbackSubject: string;
  fallbackText: string;
  eventKey: string;
}): Promise<{ delivered: boolean; smtpConfigured: boolean }> {
  if (!isValidDeliverableEmail(input.recipient)) {
    return { delivered: false, smtpConfigured: false };
  }

  const rendered = (await renderConfiguredTemplate(input.templateKey, input.vars)) || {
    subject: renderEmailTemplateVars(input.fallbackSubject, input.vars),
    htmlBody: `<p>${renderEmailTemplateVars(input.fallbackText, input.vars)}</p>`,
    textBody: renderEmailTemplateVars(input.fallbackText, input.vars),
  };

  const smtpCfg = await getEffectiveSmtpConfig();
  const safeText = sanitizeEmailLogContent(rendered.textBody);
  const safeHtml = sanitizeEmailLogContent(rendered.htmlBody);

  const [outboxRow] = await db
    .insert(emailOutbox)
    .values({
      recipient: input.recipient,
      subject: rendered.subject,
      body: safeText,
      htmlBody: safeHtml,
      eventKey: input.eventKey,
      templateKey: input.templateKey,
      userId: input.userId ?? null,
      category: 'auth',
      status: smtpCfg.configured ? 'queued' : 'failed',
      lastError: smtpCfg.configured ? null : 'SMTP_NOT_CONFIGURED',
    })
    .onConflictDoNothing({ target: emailOutbox.eventKey })
    .returning();

  const transport = buildTransport(smtpCfg);
  if (!transport) {
    return { delivered: false, smtpConfigured: false };
  }

  try {
    const info = await transport.sendMail({
      from: smtpCfg.fromName ? `"${smtpCfg.fromName}" <${smtpCfg.fromEmail}>` : smtpCfg.fromEmail,
      replyTo: smtpCfg.replyTo || undefined,
      to: input.recipient,
      subject: rendered.subject,
      text: rendered.textBody,
      html: rendered.htmlBody,
    });
    if (outboxRow) {
      await db
        .update(emailOutbox)
        .set({
          status: 'sent',
          attempts: 1,
          sentAt: new Date(),
          lastError: null,
          providerMessageId: info.messageId || null,
        })
        .where(eq(emailOutbox.id, outboxRow.id));
    }
    return { delivered: true, smtpConfigured: true };
  } catch (err: any) {
    if (outboxRow) {
      await db
        .update(emailOutbox)
        .set({
          status: 'failed',
          attempts: 1,
          lastError: String(err?.code || err?.message || 'SMTP_DELIVERY_FAILED').slice(0, 180),
        })
        .where(eq(emailOutbox.id, outboxRow.id));
    }
    return { delivered: false, smtpConfigured: true };
  }
}

export async function queueEmail(
  recipient: string,
  subject: string,
  body: string,
  eventKey: string,
  opts?: {
    htmlBody?: string | null;
    templateKey?: string | null;
    campaignId?: number | null;
    userId?: number | null;
    category?: string;
    metadata?: Record<string, any>;
  }
) {
  if (!isValidDeliverableEmail(recipient)) return null;
  const [inserted] = await db
    .insert(emailOutbox)
    .values({
      recipient,
      subject,
      body,
      htmlBody: opts?.htmlBody ?? null,
      eventKey,
      templateKey: opts?.templateKey ?? null,
      campaignId: opts?.campaignId ?? null,
      userId: opts?.userId ?? null,
      category: opts?.category || 'transactional',
      metadata: opts?.metadata ?? null,
    })
    .onConflictDoNothing({ target: emailOutbox.eventKey })
    .returning();
  return inserted || null;
}

export async function queueTemplateEmail(input: {
  recipient: string;
  userId?: number | null;
  eventRuleKey?: string;
  templateKey: string;
  vars: Record<string, string | number | undefined | null>;
  fallbackSubject: string;
  fallbackText: string;
  eventKey: string;
  category?: 'transactional' | 'promotional' | 'auth' | 'test';
  campaignId?: number | null;
}) {
  if (!isValidDeliverableEmail(input.recipient)) return null;
  if (input.eventRuleKey && !(await isAutomatedRuleEmailEnabled(input.eventRuleKey))) {
    return null;
  }
  const rendered = (await renderConfiguredTemplate(input.templateKey, input.vars)) || {
    subject: renderEmailTemplateVars(input.fallbackSubject, input.vars),
    htmlBody: `<p>${renderEmailTemplateVars(input.fallbackText, input.vars)}</p>`,
    textBody: renderEmailTemplateVars(input.fallbackText, input.vars),
  };

  const row = await queueEmail(input.recipient, rendered.subject, rendered.textBody, input.eventKey, {
    htmlBody: rendered.htmlBody,
    templateKey: input.templateKey,
    userId: input.userId,
    category: input.category || 'transactional',
    campaignId: input.campaignId,
  });
  void deliverQueuedEmails().catch(() => {});
  return row;
}

export async function queueOrderEmail(
  order: {
    userId: number | null;
    guestEmail: string | null;
    orderNumber: string;
    orderStatus: string;
    trackingNumber?: string;
    carrier?: string;
    estimatedLocation?: string;
    statusNote?: string;
    totalAmount?: string | number;
    subtotal?: string | number;
    shippingCost?: string | number;
    discountAmount?: string | number;
    taxAmount?: string | number;
    paymentMethod?: string;
    paymentStatus?: string;
    shippingAddressSummary?: string;
    itemsSummaryHtml?: string;
  },
  eventKey: string
) {
  const [user] = order.userId ? await db.select().from(users).where(eq(users.id, order.userId)).limit(1) : [];
  const recipient = user?.email || order.guestEmail || '';
  if (!isValidDeliverableEmail(recipient)) return null;

  const appUrl = process.env.APP_URL || 'http://localhost:5000';
  const isInitialPlaced = eventKey.startsWith('order-placed-');
  const templateKey = isInitialPlaced ? 'order_confirmation' : 'order_status_shipping';
  const ruleKey = isInitialPlaced
    ? 'order_placed'
    : `order_${order.orderStatus.toLowerCase().replace(/[^a-z]+/g, '_')}`;

  return queueTemplateEmail({
    recipient,
    userId: order.userId,
    eventRuleKey: ruleKey,
    templateKey,
    category: 'transactional',
    eventKey,
    vars: {
      customerName: user?.fullName || 'Valued Guest',
      orderNumber: order.orderNumber,
      orderDate: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      orderStatus: order.orderStatus,
      trackingNumber: order.trackingNumber || 'Will update upon dispatch',
      carrier: order.carrier || 'Keerthana Express Logistics',
      estimatedLocation: order.estimatedLocation || 'Bengaluru Fulfillment Center',
      statusNote: order.statusNote || `Your order status has been updated to ${order.orderStatus}.`,
      trackingUrl: `${appUrl}/track-order?order=${encodeURIComponent(order.orderNumber)}`,
      orderUrl: `${appUrl}/orders/${encodeURIComponent(order.orderNumber)}`,
      subtotal: order.subtotal !== undefined ? `₹${Math.round(Number(order.subtotal)).toLocaleString('en-IN')}` : '',
      shippingCost: order.shippingCost !== undefined ? `₹${Math.round(Number(order.shippingCost)).toLocaleString('en-IN')}` : '',
      discountAmount: order.discountAmount !== undefined ? `₹${Math.round(Number(order.discountAmount)).toLocaleString('en-IN')}` : '₹0',
      taxAmount: order.taxAmount !== undefined ? `₹${Math.round(Number(order.taxAmount)).toLocaleString('en-IN')}` : '',
      totalAmount: order.totalAmount !== undefined ? `₹${Math.round(Number(order.totalAmount)).toLocaleString('en-IN')}` : '',
      paymentMethod: order.paymentMethod || 'Cash on Delivery',
      paymentStatus: order.paymentStatus || 'Pending',
      shippingAddress: order.shippingAddressSummary || '',
      itemsHtml: order.itemsSummaryHtml || `<p>Order #${order.orderNumber} items are listed in your account order details.</p>`,
    },
    fallbackSubject: `Keerthana Collections order #${order.orderNumber}: ${order.orderStatus}`,
    fallbackText: `Your order #${order.orderNumber} is now ${order.orderStatus}.\nTrack your order: ${appUrl}/track-order`,
  });
}

let working = false;
export async function deliverQueuedEmails() {
  if (working) return;
  const smtpCfg = await getEffectiveSmtpConfig();
  const transport = buildTransport(smtpCfg);
  if (!transport) return;

  working = true;
  try {
    const messages = await db
      .select()
      .from(emailOutbox)
      .where(
        and(
          inArray(emailOutbox.status, ['queued', 'retry']),
          lt(emailOutbox.attempts, 5),
          lte(emailOutbox.nextAttemptAt, new Date())
        )
      )
      .orderBy(asc(emailOutbox.id))
      .limit(20);

    for (const mail of messages) {
      if (mail.category === 'auth' && mail.body.includes('••••••')) {
        continue;
      }
      try {
        const info = await transport.sendMail({
          from: smtpCfg.fromName ? `"${smtpCfg.fromName}" <${smtpCfg.fromEmail}>` : smtpCfg.fromEmail,
          replyTo: smtpCfg.replyTo || undefined,
          to: mail.recipient,
          subject: mail.subject,
          text: mail.body,
          html: mail.htmlBody || undefined,
          messageId: `<aarini-${mail.id}@${(smtpCfg.fromEmail || '').split('@').pop()?.replace(/[<>]/g, '') || 'localhost'}>`,
        });
        await db
          .update(emailOutbox)
          .set({
            status: 'sent',
            attempts: mail.attempts + 1,
            sentAt: new Date(),
            lastError: null,
            providerMessageId: info.messageId || null,
          })
          .where(eq(emailOutbox.id, mail.id));

        if (mail.campaignId) {
          await db
            .update(emailCampaignRecipients)
            .set({ status: 'sent', sentAt: new Date(), errorMessage: null })
            .where(and(eq(emailCampaignRecipients.campaignId, mail.campaignId), eq(emailCampaignRecipients.outboxId, mail.id)));
        }
      } catch (err: any) {
        const nextStatus = mail.attempts >= 4 ? 'failed' : 'retry';
        const errCode = String(err?.code || err?.message || 'SMTP_DELIVERY_FAILED').slice(0, 180);
        await db
          .update(emailOutbox)
          .set({
            status: nextStatus,
            attempts: mail.attempts + 1,
            lastError: errCode,
            nextAttemptAt: new Date(Date.now() + 60000 * 2 ** mail.attempts),
          })
          .where(eq(emailOutbox.id, mail.id));

        if (mail.campaignId && nextStatus === 'failed') {
          await db
            .update(emailCampaignRecipients)
            .set({ status: 'failed', errorMessage: errCode })
            .where(and(eq(emailCampaignRecipients.campaignId, mail.campaignId), eq(emailCampaignRecipients.outboxId, mail.id)));
        }
      }
    }
  } finally {
    working = false;
  }
}

export async function sendEmailCampaign(campaignId: number) {
  const now = new Date();
  const [claimed] = await db
    .update(emailCampaigns)
    .set({ status: 'sending', updatedAt: now })
    .where(
      and(
        eq(emailCampaigns.id, campaignId),
        or(eq(emailCampaigns.status, 'draft'), eq(emailCampaigns.status, 'scheduled'))
      )
    )
    .returning();
  if (!claimed) return null;

  const activeUsers = await db.select().from(users).where(and(eq(users.role, 'customer'), eq(users.isActive, true)));
  const prefsRows = await db.select().from(notificationPreferences);
  const prefsMap = new Map(prefsRows.map((p) => [p.userId, p]));
  const cfg = (claimed.targetConfig as Record<string, any>) || {};

  let targets = activeUsers.filter((u) => isValidDeliverableEmail(u.email));
  if (claimed.audienceType === 'selected' && Array.isArray(cfg.userIds)) {
    const idSet = new Set(cfg.userIds.map((id: any) => Number(id)));
    targets = targets.filter((u) => idSet.has(u.id));
  } else if (claimed.audienceType === 'order_customers') {
    const ordUsers = await db.select({ userId: orders.userId }).from(orders);
    const idSet = new Set(ordUsers.map((o) => o.userId).filter(Boolean) as number[]);
    targets = targets.filter((u) => idSet.has(u.id));
  } else if (claimed.audienceType === 'loyalty_tier' && cfg.tier) {
    targets = targets.filter((u) => u.loyaltyTier.toLowerCase() === String(cfg.tier).toLowerCase());
  } else {
    // Promotional subscribers / general broadcast honor promotional opt-outs
    targets = targets.filter((u) => {
      const p = prefsMap.get(u.id);
      return !p || (p.newsletters !== false && p.exclusiveOffers !== false);
    });
  }

  const appUrl = process.env.APP_URL || 'http://localhost:5000';
  let queuedCount = 0;

  for (const recipientUser of targets) {
    const token = signUnsubscribeToken(recipientUser.id, recipientUser.email);
    const unsubUrl = `${appUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
    const htmlWithUnsub = claimed.htmlBody.includes('{{unsubscribeUrl}}')
      ? renderEmailTemplateVars(claimed.htmlBody, { unsubscribeUrl: unsubUrl, customerName: recipientUser.fullName })
      : claimed.htmlBody;
    const textWithUnsub = claimed.textBody.includes('{{unsubscribeUrl}}')
      ? renderEmailTemplateVars(claimed.textBody, { unsubscribeUrl: unsubUrl, customerName: recipientUser.fullName })
      : `${claimed.textBody}\n\nUnsubscribe: ${unsubUrl}`;

    const outboxRow = await queueEmail(
      recipientUser.email,
      claimed.subject,
      textWithUnsub,
      `email-campaign-${claimed.id}-user-${recipientUser.id}`,
      {
        htmlBody: htmlWithUnsub,
        templateKey: claimed.templateKey,
        campaignId: claimed.id,
        userId: recipientUser.id,
        category: 'promotional',
      }
    );

    if (outboxRow) {
      queuedCount += 1;
      await db.insert(emailCampaignRecipients).values({
        campaignId: claimed.id,
        userId: recipientUser.id,
        email: recipientUser.email,
        status: 'queued',
        outboxId: outboxRow.id,
      });
    }
  }

  const smtpCfg = await getEffectiveSmtpConfig();
  if (smtpCfg.configured) {
    await deliverQueuedEmails();
  }

  const sentRows = await db
    .select()
    .from(emailCampaignRecipients)
    .where(eq(emailCampaignRecipients.campaignId, claimed.id));
  const sentCount = sentRows.filter((r) => r.status === 'sent').length;
  const failedCount = sentRows.filter((r) => r.status === 'failed').length;
  const finalStatus =
    targets.length === 0
      ? 'sent'
      : failedCount === targets.length && smtpCfg.configured
      ? 'failed'
      : sentCount > 0 && failedCount > 0
      ? 'partial'
      : smtpCfg.configured
      ? 'sent'
      : 'queued';

  const [updated] = await db
    .update(emailCampaigns)
    .set({
      status: finalStatus,
      sentAt: now,
      totalRecipients: targets.length,
      sentCount: sentCount || queuedCount,
      failedCount,
      updatedAt: new Date(),
    })
    .where(eq(emailCampaigns.id, claimed.id))
    .returning();

  return updated || claimed;
}

let emailSchedBusy = false;
export async function processDueScheduledEmailCampaigns() {
  if (emailSchedBusy) return;
  emailSchedBusy = true;
  try {
    const due = await db
      .select({ id: emailCampaigns.id })
      .from(emailCampaigns)
      .where(and(eq(emailCampaigns.status, 'scheduled'), lte(emailCampaigns.scheduledAt, new Date())))
      .orderBy(desc(emailCampaigns.scheduledAt))
      .limit(10);
    for (const row of due) {
      await sendEmailCampaign(row.id);
    }
  } catch (err) {
    console.error('Scheduled email processor error:', err);
  } finally {
    emailSchedBusy = false;
  }
}

export function startEmailWorker() {
  void ensureDefaultEmailContent();
  const deliver = () => {
    void processDueScheduledEmailCampaigns();
    return deliverQueuedEmails().catch(() => console.error('Email queue could not be processed.'));
  };
  void deliver();
  const timer = setInterval(deliver, 20000);
  timer.unref();
}
