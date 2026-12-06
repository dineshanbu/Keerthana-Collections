import { and, desc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  notificationCampaigns,
  notificationPreferences,
  notifications,
  notificationTemplates,
  orders,
  users,
} from '../../src/db/schema.ts';
import { emitToAdmins, emitToUser } from './realtimeService.ts';
import { signUnsubscribeToken } from './configCryptoService.ts';
import { queueTemplateEmail } from './emailService.ts';

export type NotificationCategory =
  | 'order_updates'
  | 'reviews'
  | 'offers'
  | 'new_arrivals'
  | 'new_collection'
  | 'news_articles'
  | 'product_updates'
  | 'maintenance'
  | 'account_updates'
  | 'general';

export function sanitizeRichText(raw: string): string {
  const input = String(raw || '');
  return input
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|style|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\b(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, '$1="#"')
    .trim();
}

export function validateDestinationUrl(raw?: string | null): string | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  const normalized =
    !cleaned.startsWith('/') && !cleaned.includes('://') && !cleaned.includes(':')
      ? `/${cleaned}`
      : cleaned;
  if (normalized.startsWith('/') && !normalized.startsWith('//')) {
    return normalized.slice(0, 300);
  }
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 300);
    }
  } catch {
    return null;
  }
  return null;
}

export function applyTemplateVars(text: string, vars: Record<string, string | number | undefined | null>): string {
  return String(text || '').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export async function renderNotificationTemplate(
  eventKey: string,
  vars: Record<string, string | number | undefined | null>,
  fallbackTitle: string,
  fallbackMessage: string
): Promise<{ title: string; message: string; category: string }> {
  try {
    const [tpl] = await db
      .select()
      .from(notificationTemplates)
      .where(and(eq(notificationTemplates.eventKey, eventKey), eq(notificationTemplates.isActive, true)))
      .limit(1);
    if (!tpl) {
      return {
        title: applyTemplateVars(fallbackTitle, vars),
        message: applyTemplateVars(fallbackMessage, vars),
        category: 'order_updates',
      };
    }
    return {
      title: applyTemplateVars(tpl.subject, vars) || applyTemplateVars(fallbackTitle, vars),
      message: applyTemplateVars(tpl.bodyTemplate, vars) || applyTemplateVars(fallbackMessage, vars),
      category: tpl.category || 'order_updates',
    };
  } catch {
    return {
      title: applyTemplateVars(fallbackTitle, vars),
      message: applyTemplateVars(fallbackMessage, vars),
      category: 'general',
    };
  }
}

export async function getCustomerUnreadCount(userId: number): Promise<number> {
  const now = new Date();
  const [res] = await db
    .select({ value: sql<number>`count(*)` })
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.audience, 'customer'),
        eq(notifications.isRead, false),
        isNull(notifications.dismissedAt),
        or(isNull(notifications.expiresAt), gt(notifications.expiresAt, now))
      )
    );
  return Number(res?.value || 0);
}

export async function getAdminUnreadCount(): Promise<number> {
  const [res] = await db
    .select({ value: sql<number>`count(*)` })
    .from(notifications)
    .where(
      and(
        eq(notifications.audience, 'admin'),
        eq(notifications.isRead, false),
        isNull(notifications.dismissedAt)
      )
    );
  return Number(res?.value || 0);
}

function allowForPreference(
  prefs: typeof notificationPreferences.$inferSelect | undefined,
  category: string
): boolean {
  if (!prefs) return true;
  if (category === 'offers') return prefs.exclusiveOffers !== false;
  if (category === 'new_arrivals' || category === 'new_collection') return prefs.newCollections !== false;
  if (category === 'news_articles') return prefs.newCollections !== false || prefs.newsletters !== false;
  if (category === 'product_updates') return prefs.wishlistAlerts !== false;
  // Transactional updates (order_updates, reviews, account_updates, maintenance) are always delivered
  return true;
}

export interface CreateCustomerNotificationInput {
  userId: number;
  eventType: string;
  category: NotificationCategory | string;
  title: string;
  message: string;
  detailedContent?: string | null;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  entityType?: string | null;
  entityId?: string | number | null;
  destinationUrl?: string | null;
  imageUrl?: string | null;
  iconKey?: string | null;
  ctaLabel?: string | null;
  campaignId?: number | null;
  expiresAt?: Date | null;
  dedupKey?: string | null;
  bypassPreference?: boolean;
  prefs?: typeof notificationPreferences.$inferSelect;
}

export async function notifyCustomer(input: CreateCustomerNotificationInput) {
  if (!input.userId) return null;

  if (!input.bypassPreference) {
    const prefs =
      input.prefs ||
      (
        await db
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, input.userId))
          .limit(1)
      )[0];
    if (!allowForPreference(prefs, input.category)) {
      return null;
    }
  }

  if (input.dedupKey) {
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.userId, input.userId), eq(notifications.dedupKey, input.dedupKey)))
      .limit(1);
    if (existing.length > 0) return null;
  }

  const [created] = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      campaignId: input.campaignId ?? null,
      audience: 'customer',
      eventType: input.eventType,
      category: input.category,
      priority: input.priority || 'normal',
      title: input.title.slice(0, 180),
      message: input.message.slice(0, 600),
      detailedContent: input.detailedContent ? sanitizeRichText(input.detailedContent) : null,
      entityType: input.entityType ?? null,
      entityId: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
      destinationUrl: validateDestinationUrl(input.destinationUrl),
      imageUrl: input.imageUrl ?? null,
      iconKey: input.iconKey ?? null,
      ctaLabel: input.ctaLabel ?? null,
      expiresAt: input.expiresAt ?? null,
      dedupKey: input.dedupKey ?? null,
      channel: 'in_app',
      deliveryStatus: 'delivered',
      isRead: false,
    })
    .returning();

  if (created) {
    const unreadCount = await getCustomerUnreadCount(input.userId);
    emitToUser(input.userId, 'notification:new', {
      notification: created,
      unreadCount,
    });
  }
  return created;
}

export async function notifyAdmin(input: {
  eventType: string;
  category?: string;
  title: string;
  message: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  entityType?: string | null;
  entityId?: string | number | null;
  destinationUrl?: string | null;
  dedupKey?: string | null;
}) {
  if (input.dedupKey) {
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.audience, 'admin'), eq(notifications.dedupKey, input.dedupKey)))
      .limit(1);
    if (existing.length > 0) return null;
  }

  const [created] = await db
    .insert(notifications)
    .values({
      userId: null,
      audience: 'admin',
      eventType: input.eventType,
      category: input.category || 'order_updates',
      priority: input.priority || 'normal',
      title: input.title.slice(0, 180),
      message: input.message.slice(0, 600),
      entityType: input.entityType ?? null,
      entityId: input.entityId !== undefined && input.entityId !== null ? String(input.entityId) : null,
      destinationUrl: validateDestinationUrl(input.destinationUrl),
      dedupKey: input.dedupKey ?? null,
      channel: 'in_app',
      deliveryStatus: 'delivered',
      isRead: false,
    })
    .returning();

  if (created) {
    const unreadCount = await getAdminUnreadCount();
    emitToAdmins('admin:notification:new', { notification: created, unreadCount });
  }
  return created;
}

export async function resolveCampaignRecipients(campaign: typeof notificationCampaigns.$inferSelect) {
  const activeUsers = await db
    .select()
    .from(users)
    .where(eq(users.isActive, true));

  const activeCustomers = activeUsers.filter((u) => u.role === 'customer');
  const prefsList = await db.select().from(notificationPreferences);
  const prefsMap = new Map(prefsList.map((p) => [p.userId, p]));
  const cfg = (campaign.targetConfig as Record<string, any>) || {};

  let targets = activeCustomers;
  if (campaign.audienceType === 'selected' && Array.isArray(cfg.userIds)) {
    const idSet = new Set(cfg.userIds.map((id: any) => Number(id)));
    targets = activeUsers.filter((u) => idSet.has(u.id));
  } else if (campaign.audienceType === 'order_customers') {
    const ordUsers = await db.select({ userId: orders.userId }).from(orders);
    const orderedIds = new Set(ordUsers.map((o) => o.userId).filter(Boolean) as number[]);
    targets = activeCustomers.filter((u) => orderedIds.has(u.id));
  } else if (campaign.audienceType === 'promotional_subscribers') {
    targets = activeCustomers.filter((u) => {
      const pr = prefsMap.get(u.id);
      return !pr || pr.exclusiveOffers !== false || pr.newCollections !== false;
    });
  } else if (campaign.audienceType === 'loyalty_tier' && cfg.tier) {
    targets = activeCustomers.filter((u) => u.loyaltyTier.toLowerCase() === String(cfg.tier).toLowerCase());
  }

  return { targets, prefsMap };
}

export async function publishCampaign(campaignId: number) {
  const now = new Date();
  // Atomically claim draft/scheduled -> published to guarantee idempotency across workers/restarts
  const [claimed] = await db
    .update(notificationCampaigns)
    .set({ status: 'published', publishedAt: now, updatedAt: now })
    .where(
      and(
        eq(notificationCampaigns.id, campaignId),
        or(eq(notificationCampaigns.status, 'draft'), eq(notificationCampaigns.status, 'scheduled'))
      )
    )
    .returning();

  if (!claimed) return null;

  const { targets, prefsMap } = await resolveCampaignRecipients(claimed);
  const channel = (claimed as any).deliveryChannel || 'in_app';
  const sendInApp = channel === 'in_app' || channel === 'both';
  const sendEmail = channel === 'email' || channel === 'both';
  const appUrl = process.env.APP_URL || 'http://localhost:5000';
  const isPromoCategory = ['offers', 'new_arrivals', 'new_collection', 'news_articles'].includes(claimed.category);

  let sentCount = 0;
  let emailSentCount = 0;

  for (const user of targets) {
    const prefs = prefsMap.get(user.id);
    if (sendInApp) {
      const created = await notifyCustomer({
        userId: user.id,
        campaignId: claimed.id,
        eventType: 'admin_campaign',
        category: claimed.category || 'general',
        priority: (claimed.priority as any) || 'normal',
        title: claimed.title,
        message: claimed.shortMessage,
        detailedContent: claimed.detailedContent,
        imageUrl: claimed.imageUrl,
        iconKey: claimed.iconKey,
        ctaLabel: claimed.ctaLabel,
        destinationUrl: claimed.destinationUrl,
        expiresAt: claimed.expiresAt,
        dedupKey: `campaign:${claimed.id}:user:${user.id}`,
        bypassPreference: claimed.audienceType === 'selected',
        prefs,
      });

      if (created) {
        sentCount += 1;
        if (claimed.displayPopup && (!prefs || prefs.announcementPopups !== false)) {
          emitToUser(user.id, 'notification:popup', {
            campaign: claimed,
          });
        }
      }
    }

    if (sendEmail && user.email) {
      const promoAllowed = !isPromoCategory || claimed.audienceType === 'selected' || !prefs || (prefs.newsletters !== false && prefs.exclusiveOffers !== false);
      if (promoAllowed) {
        const unsubToken = signUnsubscribeToken(user.id, user.email);
        const destHref = claimed.destinationUrl
          ? claimed.destinationUrl.startsWith('http')
            ? claimed.destinationUrl
            : `${appUrl}${claimed.destinationUrl}`
          : `${appUrl}/sarees`;
        const heroImgHtml = claimed.imageUrl
          ? `<div style="margin:0 0 16px;"><img src="${claimed.imageUrl.startsWith('http') ? claimed.imageUrl : `${appUrl}${claimed.imageUrl}`}" alt="${claimed.title}" style="width:100%;max-height:240px;object-fit:cover;border-radius:10px;"/></div>`
          : '';
        const q = await queueTemplateEmail({
          recipient: user.email,
          userId: user.id,
          campaignId: null,
          templateKey: (claimed as any).emailTemplateKey || 'promotional_announcement',
          category: isPromoCategory ? 'promotional' : 'transactional',
          eventKey: `notif-campaign-${claimed.id}-user-${user.id}`,
          vars: {
            campaignTitle: claimed.title,
            headline: claimed.title,
            heroImageUrl: heroImgHtml,
            bodyHtml: `<p>${claimed.detailedContent || claimed.shortMessage}</p>`,
            ctaLabel: claimed.ctaLabel || 'Explore Collections',
            ctaUrl: destHref,
            unsubscribeUrl: `${appUrl}/unsubscribe?token=${encodeURIComponent(unsubToken)}`,
            customerName: user.fullName,
          },
          fallbackSubject: claimed.title,
          fallbackText: `${claimed.shortMessage}\n\nExplore: ${destHref}`,
        }).catch(() => null);
        if (q) emailSentCount += 1;
      }
    }
  }

  const [finalRow] = await db
    .update(notificationCampaigns)
    .set({
      recipientCount: sendInApp ? sentCount : emailSentCount,
      emailSentCount,
      updatedAt: new Date(),
    })
    .where(eq(notificationCampaigns.id, claimed.id))
    .returning();

  return finalRow || claimed;
}

let schedulerTimer: NodeJS.Timeout | null = null;
let schedulerBusy = false;

export async function processDueScheduledCampaigns() {
  if (schedulerBusy) return;
  schedulerBusy = true;
  try {
    const due = await db
      .select({ id: notificationCampaigns.id })
      .from(notificationCampaigns)
      .where(
        and(
          eq(notificationCampaigns.status, 'scheduled'),
          lte(notificationCampaigns.scheduledAt, new Date())
        )
      )
      .orderBy(desc(notificationCampaigns.scheduledAt))
      .limit(20);

    for (const row of due) {
      await publishCampaign(row.id);
    }
  } catch (err) {
    console.error('Notification scheduler error:', err);
  } finally {
    schedulerBusy = false;
  }
}

export function startNotificationScheduler() {
  void processDueScheduledCampaigns();
  if (!schedulerTimer) {
    schedulerTimer = setInterval(() => {
      void processDueScheduledCampaigns();
    }, 20_000);
  }
}
