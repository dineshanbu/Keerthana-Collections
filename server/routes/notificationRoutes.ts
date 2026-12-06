import { Router } from 'express';
import { and, asc, desc, eq, gt, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  articles,
  notificationCampaigns,
  notificationPopupDismissals,
  notificationPreferences,
  notifications,
  notificationTemplates,
  orders,
  products,
  stockAlerts,
  users,
} from '../../src/db/schema.ts';
import {
  AuthRequest,
  logAdminAudit,
  optionalAuth,
  requireAdmin,
  requireAuth,
} from '../middleware/auth.ts';
import {
  getAdminUnreadCount,
  getCustomerUnreadCount,
  publishCampaign,
  sanitizeRichText,
  validateDestinationUrl,
} from '../services/notificationService.ts';
import { emitToAdmins, emitToUser } from '../services/realtimeService.ts';

const router = Router();

// ==================== CUSTOMER & STOREFRONT NOTIFICATIONS ====================

// GET /api/v1/notifications
router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const category = String(req.query.category || 'all').trim();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const now = new Date();

    const conditions = [
      eq(notifications.userId, userId),
      eq(notifications.audience, 'customer'),
      isNull(notifications.dismissedAt),
      or(isNull(notifications.expiresAt), gt(notifications.expiresAt, now)),
    ];

    if (category === 'unread') {
      conditions.push(eq(notifications.isRead, false));
    } else if (category === 'offers') {
      conditions.push(inArray(notifications.category, ['offers', 'new_arrivals', 'new_collection', 'news_articles', 'general', 'general_announcement', 'announcements']));
    } else if (category === 'announcements') {
      conditions.push(inArray(notifications.category, ['general', 'general_announcement', 'announcements', 'news_articles', 'maintenance']));
    } else if (category && category !== 'all') {
      conditions.push(eq(notifications.category, category));
    }

    const whereExpr = and(...conditions);

    const [rows, totalRes, unreadCount] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(whereExpr)
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      db.select({ value: sql<number>`count(*)` }).from(notifications).where(whereExpr),
      getCustomerUnreadCount(userId),
    ]);

    const total = Number(totalRes[0]?.value || 0);
    return res.json({
      success: true,
      notifications: rows,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('Get notifications error:', err);
    return res.status(500).json({ success: false, error: 'Unable to fetch notifications.' });
  }
});

// GET /api/v1/notifications/unread-count
router.get('/notifications/unread-count', requireAuth, async (req: AuthRequest, res) => {
  const unreadCount = await getCustomerUnreadCount(req.authUser!.id);
  return res.json({ success: true, unreadCount });
});

// PATCH /api/v1/notifications/:id/read
router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const notifId = Number(req.params.id);
  const [updated] = await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.id, notifId), eq(notifications.userId, userId), eq(notifications.audience, 'customer')))
    .returning();

  if (!updated) return res.status(404).json({ success: false, error: 'Notification not found.' });
  const unreadCount = await getCustomerUnreadCount(userId);
  emitToUser(userId, 'notification:read', { id: notifId, unreadCount });
  return res.json({ success: true, notification: updated, unreadCount });
});

// POST /api/v1/notifications/mark-read
router.post('/notifications/mark-read', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.audience, 'customer'),
        eq(notifications.isRead, false)
      )
    );
  emitToUser(userId, 'notification:all-read', { unreadCount: 0 });
  return res.json({ success: true, unreadCount: 0 });
});

// DELETE /api/v1/notifications/:id (Dismiss individual notification)
router.delete('/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.authUser!.id;
  const notifId = Number(req.params.id);
  const [updated] = await db
    .update(notifications)
    .set({ dismissedAt: new Date(), isRead: true, readAt: new Date() })
    .where(and(eq(notifications.id, notifId), eq(notifications.userId, userId), eq(notifications.audience, 'customer')))
    .returning();
  if (!updated) return res.status(404).json({ success: false, error: 'Notification not found.' });
  const unreadCount = await getCustomerUnreadCount(userId);
  emitToUser(userId, 'notification:dismissed', { id: notifId, unreadCount });
  return res.json({ success: true, unreadCount });
});

// GET /api/v1/notifications/popups - Single active eligible popup campaign
router.get('/notifications/popups', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const now = new Date();
    const sessionToken = String(req.headers['x-cart-session'] || '').trim() || 'guest-default';

    if (req.authUser) {
      const [prefs] = await db
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, req.authUser.id))
        .limit(1);
      if (prefs && prefs.announcementPopups === false) {
        return res.json({ success: true, popup: null });
      }
    }

    const candidates = await db
      .select()
      .from(notificationCampaigns)
      .where(
        and(
          eq(notificationCampaigns.status, 'published'),
          eq(notificationCampaigns.displayPopup, true),
          or(isNull(notificationCampaigns.expiresAt), gt(notificationCampaigns.expiresAt, now)),
          or(isNull(notificationCampaigns.publishedAt), lte(notificationCampaigns.publishedAt, now))
        )
      )
      .orderBy(desc(notificationCampaigns.publishedAt), desc(notificationCampaigns.createdAt))
      .limit(10);

    if (candidates.length === 0) return res.json({ success: true, popup: null });

    const dismissals = await db
      .select()
      .from(notificationPopupDismissals)
      .where(
        req.authUser
          ? or(
              eq(notificationPopupDismissals.userId, req.authUser.id),
              eq(notificationPopupDismissals.sessionToken, sessionToken)
            )
          : eq(notificationPopupDismissals.sessionToken, sessionToken)
      );

    const dismissedIds = new Set(dismissals.map((d) => d.campaignId));
    const eligible = candidates.find((c) => !dismissedIds.has(c.id)) || null;
    return res.json({ success: true, popup: eligible });
  } catch {
    return res.json({ success: true, popup: null });
  }
});

// POST /api/v1/notifications/popups/:campaignId/dismiss
router.post('/notifications/popups/:campaignId/dismiss', optionalAuth, async (req: AuthRequest, res) => {
  const campaignId = Number(req.params.campaignId);
  const sessionToken = String(req.headers['x-cart-session'] || '').trim() || 'guest-default';
  const dontShowAgain = Boolean(req.body?.dontShowAgain);
  if (!Number.isFinite(campaignId)) {
    return res.status(400).json({ success: false, error: 'Invalid campaign.' });
  }
  await db.insert(notificationPopupDismissals).values({
    campaignId,
    userId: req.authUser?.id ?? null,
    sessionToken,
    dontShowAgain,
  });
  return res.json({ success: true });
});

// Stock Restock Alerts
router.get('/products/:id/stock-alert', requireAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  const rows = await db
    .select()
    .from(stockAlerts)
    .where(
      and(
        eq(stockAlerts.productId, productId),
        eq(stockAlerts.userId, req.authUser!.id),
        isNull(stockAlerts.notifiedAt)
      )
    )
    .limit(1);
  return res.json({ success: true, subscribed: rows.length > 0 });
});

router.post('/products/:id/stock-alert', requireAuth, async (req: AuthRequest, res) => {
  const productId = Number(req.params.id);
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) return res.status(404).json({ success: false, error: 'Product not found.' });

  const existing = await db
    .select()
    .from(stockAlerts)
    .where(
      and(
        eq(stockAlerts.productId, productId),
        eq(stockAlerts.userId, req.authUser!.id),
        isNull(stockAlerts.notifiedAt)
      )
    )
    .limit(1);

  if (existing.length === 0) {
    await db.insert(stockAlerts).values({ productId, userId: req.authUser!.id });
  }
  return res.json({ success: true, subscribed: true, message: 'We will notify you once back in stock.' });
});

// ==================== ADMIN NOTIFICATION MANAGEMENT ====================

router.get('/admin/notifications', requireAdmin, async (_req, res) => {
  try {
    const [adminFeed, templates, allCampaigns, customerNotifs, unreadAdminCount] = await Promise.all([
      db
        .select()
        .from(notifications)
        .where(eq(notifications.audience, 'admin'))
        .orderBy(desc(notifications.createdAt))
        .limit(50),
      db.select().from(notificationTemplates).orderBy(asc(notificationTemplates.eventKey)),
      db.select().from(notificationCampaigns).orderBy(desc(notificationCampaigns.createdAt)).limit(50),
      db
        .select({
          id: notifications.id,
          isRead: notifications.isRead,
          campaignId: notifications.campaignId,
        })
        .from(notifications)
        .where(eq(notifications.audience, 'customer')),
      getAdminUnreadCount(),
    ]);

    const publishedCampaigns = allCampaigns.filter((c) => c.status === 'published').length;
    const scheduledCampaigns = allCampaigns.filter((c) => c.status === 'scheduled').length;
    const draftCampaigns = allCampaigns.filter((c) => c.status === 'draft').length;
    const readCount = customerNotifs.filter((n) => n.isRead).length;
    const unreadCount = customerNotifs.length - readCount;
    const readRate =
      customerNotifs.length > 0 ? Math.round((readCount / customerNotifs.length) * 100) : 0;

    return res.json({
      success: true,
      notifications: adminFeed,
      templates,
      campaigns: allCampaigns,
      unreadAdminCount,
      stats: {
        totalNotifications: customerNotifs.length,
        publishedCampaigns,
        scheduledCampaigns,
        draftCampaigns,
        totalRecipients: customerNotifs.length,
        readCount,
        unreadCount,
        readRate,
      },
    });
  } catch (err) {
    console.error('Admin notifications dashboard error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load notifications.' });
  }
});

router.post('/admin/notifications/mark-read', requireAdmin, async (_req, res) => {
  await db
    .update(notifications)
    .set({ isRead: true, readAt: new Date() })
    .where(and(eq(notifications.audience, 'admin'), eq(notifications.isRead, false)));
  emitToAdmins('admin:notification:all-read', { unreadCount: 0 });
  return res.json({ success: true });
});

router.get('/admin/notifications/campaigns', requireAdmin, async (req, res) => {
  const status = String(req.query.status || '').trim();
  const category = String(req.query.category || '').trim();
  const search = String(req.query.search || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

  const [allCampaigns, readStats] = await Promise.all([
    db.select().from(notificationCampaigns).orderBy(desc(notificationCampaigns.createdAt)),
    db
      .select({
        campaignId: notifications.campaignId,
        isRead: notifications.isRead,
      })
      .from(notifications)
      .where(eq(notifications.audience, 'customer')),
  ]);

  const readMap = new Map<number, { sent: number; read: number }>();
  for (const r of readStats) {
    if (!r.campaignId) continue;
    const cur = readMap.get(r.campaignId) || { sent: 0, read: 0 };
    cur.sent += 1;
    if (r.isRead) cur.read += 1;
    readMap.set(r.campaignId, cur);
  }

  const filtered = allCampaigns.filter((c) => {
    if (status && c.status !== status) return false;
    if (category && c.category !== category) return false;
    if (search && !`${c.title} ${c.shortMessage}`.toLowerCase().includes(search)) return false;
    return true;
  });

  const total = filtered.length;
  const items = filtered.slice((page - 1) * limit, page * limit).map((c) => ({
    ...c,
    recipientCount: readMap.get(c.id)?.sent ?? c.recipientCount,
    readCount: readMap.get(c.id)?.read ?? 0,
  }));

  return res.json({
    success: true,
    campaigns: items,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

router.post('/admin/notifications/campaigns', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const shortMessage = String(b.shortMessage || b.message || '').trim();
    if (!title || !shortMessage) {
      return res.status(400).json({ success: false, error: 'Title and short message are required.' });
    }

    const action = String(b.action || 'publish');
    const scheduledAt = b.scheduledAt ? new Date(b.scheduledAt) : null;
    if (action === 'schedule' && (!scheduledAt || Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date())) {
      return res.status(400).json({ success: false, error: 'Choose a valid future schedule date & time.' });
    }

    const destinationUrl = validateDestinationUrl(b.destinationUrl);
    if (b.destinationUrl && !destinationUrl) {
      return res.status(400).json({ success: false, error: 'Destination must be a valid internal route or https URL.' });
    }

    const audienceType = ['all', 'selected', 'order_customers', 'promotional_subscribers', 'loyalty_tier'].includes(
      b.audienceType
    )
      ? b.audienceType
      : 'all';
    if (
      audienceType === 'selected' &&
      (!b.targetConfig || !Array.isArray(b.targetConfig.userIds) || b.targetConfig.userIds.length === 0)
    ) {
      return res.status(400).json({ success: false, error: 'Please select at least one target customer.' });
    }

    const status = action === 'draft' ? 'draft' : action === 'schedule' ? 'scheduled' : 'draft';

    const [created] = await db
      .insert(notificationCampaigns)
      .values({
        title: title.slice(0, 180),
        shortMessage: shortMessage.slice(0, 500),
        detailedContent: b.detailedContent ? sanitizeRichText(String(b.detailedContent)) : null,
        category: String(b.category || 'general'),
        priority: ['low', 'normal', 'high', 'urgent'].includes(b.priority) ? b.priority : 'normal',
        imageUrl: b.imageUrl ? String(b.imageUrl) : null,
        iconKey: b.iconKey ? String(b.iconKey) : null,
        ctaLabel: b.ctaLabel ? String(b.ctaLabel).slice(0, 60) : null,
        destinationUrl,
        audienceType,
        targetConfig: b.targetConfig || null,
        displayPopup: Boolean(b.displayPopup),
        deliveryChannel: ['in_app', 'email', 'both'].includes(b.deliveryChannel) ? b.deliveryChannel : 'in_app',
        emailTemplateKey: b.emailTemplateKey ? String(b.emailTemplateKey) : null,
        scheduledAt: action === 'schedule' ? scheduledAt : null,
        expiresAt: b.expiresAt ? new Date(b.expiresAt) : null,
        status,
        createdByEmail: req.authUser!.email,
        createdById: req.authUser!.id,
      })
      .returning();

    let resultCampaign = created;
    if (action === 'publish') {
      const published = await publishCampaign(created.id);
      if (published) resultCampaign = published;
    }

    await logAdminAudit(req.authUser!.email, 'CREATE_NOTIFICATION_CAMPAIGN', 'notification_campaign', created.id, {
      action,
      status: resultCampaign.status,
      audienceType: created.audienceType,
      recipientCount: resultCampaign.recipientCount,
    });

    return res.status(201).json({ success: true, campaign: resultCampaign, recipients: resultCampaign.recipientCount });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create notification.' });
  }
});

// Keep backward-compatible /admin/notifications/broadcast endpoint reusing publishCampaign
router.post('/admin/notifications/broadcast', requireAdmin, async (req: AuthRequest, res) => {
  const title = String(req.body?.title || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!title || !message) {
    return res.status(400).json({ success: false, error: 'Title and message are required.' });
  }
  const [created] = await db
    .insert(notificationCampaigns)
    .values({
      title: title.slice(0, 180),
      shortMessage: message.slice(0, 500),
      category: String(req.body?.category || 'offers'),
      audienceType: 'all',
      status: 'draft',
      createdByEmail: req.authUser!.email,
      createdById: req.authUser!.id,
    })
    .returning();
  const published = await publishCampaign(created.id);
  const recipients = published?.recipientCount || 0;
  await logAdminAudit(req.authUser!.email, 'BROADCAST_NOTIFICATION', 'notification_campaign', created.id, { recipients });
  return res.json({ success: true, recipients, campaign: published });
});

router.put('/admin/notifications/campaigns/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(notificationCampaigns).where(eq(notificationCampaigns.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Notification campaign not found.' });
  if (existing.status === 'published') {
    return res.status(400).json({ success: false, error: 'Published campaigns cannot be edited. Duplicate instead.' });
  }

  const b = req.body || {};
  const nextDest = b.destinationUrl !== undefined ? validateDestinationUrl(b.destinationUrl) : existing.destinationUrl;
  const [updated] = await db
    .update(notificationCampaigns)
    .set({
      title: b.title !== undefined ? String(b.title).trim().slice(0, 180) : existing.title,
      shortMessage: b.shortMessage !== undefined ? String(b.shortMessage).trim().slice(0, 500) : existing.shortMessage,
      detailedContent:
        b.detailedContent !== undefined
          ? b.detailedContent
            ? sanitizeRichText(String(b.detailedContent))
            : null
          : existing.detailedContent,
      category: b.category || existing.category,
      priority: b.priority || existing.priority,
      imageUrl: b.imageUrl !== undefined ? b.imageUrl || null : existing.imageUrl,
      ctaLabel: b.ctaLabel !== undefined ? b.ctaLabel || null : existing.ctaLabel,
      destinationUrl: nextDest,
      audienceType: b.audienceType || existing.audienceType,
      targetConfig: b.targetConfig !== undefined ? b.targetConfig : existing.targetConfig,
      displayPopup: b.displayPopup !== undefined ? Boolean(b.displayPopup) : existing.displayPopup,
      deliveryChannel: ['in_app', 'email', 'both'].includes(b.deliveryChannel) ? b.deliveryChannel : (existing as any).deliveryChannel || 'in_app',
      emailTemplateKey: b.emailTemplateKey !== undefined ? (b.emailTemplateKey || null) : (existing as any).emailTemplateKey,
      scheduledAt: b.scheduledAt !== undefined ? (b.scheduledAt ? new Date(b.scheduledAt) : null) : existing.scheduledAt,
      expiresAt: b.expiresAt !== undefined ? (b.expiresAt ? new Date(b.expiresAt) : null) : existing.expiresAt,
      updatedAt: new Date(),
    })
    .where(eq(notificationCampaigns.id, id))
    .returning();

  await logAdminAudit(req.authUser!.email, 'UPDATE_NOTIFICATION_CAMPAIGN', 'notification_campaign', id);
  return res.json({ success: true, campaign: updated });
});

router.post('/admin/notifications/campaigns/:id/publish', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(notificationCampaigns).where(eq(notificationCampaigns.id, id)).limit(1);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Notification campaign not found.' });
  }
  if (
    existing.audienceType === 'selected' &&
    (!Array.isArray((existing.targetConfig as any)?.userIds) || (existing.targetConfig as any).userIds.length === 0)
  ) {
    return res.status(400).json({ success: false, error: 'Selected audience has no target customers.' });
  }
  const published = await publishCampaign(id);
  if (!published) {
    return res.status(400).json({ success: false, error: 'Campaign not eligible or already published.' });
  }
  await logAdminAudit(req.authUser!.email, 'PUBLISH_NOTIFICATION_CAMPAIGN', 'notification_campaign', id, {
    recipients: published.recipientCount,
  });
  return res.json({ success: true, campaign: published, recipients: published.recipientCount });
});

router.post('/admin/notifications/campaigns/:id/duplicate', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [src] = await db.select().from(notificationCampaigns).where(eq(notificationCampaigns.id, id)).limit(1);
  if (!src) return res.status(404).json({ success: false, error: 'Campaign not found.' });
  const [copy] = await db
    .insert(notificationCampaigns)
    .values({
      title: `${src.title} (Copy)`,
      shortMessage: src.shortMessage,
      detailedContent: src.detailedContent,
      category: src.category,
      priority: src.priority,
      imageUrl: src.imageUrl,
      iconKey: src.iconKey,
      ctaLabel: src.ctaLabel,
      destinationUrl: src.destinationUrl,
      audienceType: src.audienceType,
      targetConfig: src.targetConfig,
      displayPopup: src.displayPopup,
      status: 'draft',
      createdByEmail: req.authUser!.email,
      createdById: req.authUser!.id,
    })
    .returning();
  return res.status(201).json({ success: true, campaign: copy });
});

router.patch('/admin/notifications/campaigns/:id/status', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = ['cancelled', 'archived', 'draft'].includes(req.body?.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ success: false, error: 'Invalid status.' });
  const [updated] = await db
    .update(notificationCampaigns)
    .set({ status, updatedAt: new Date() })
    .where(eq(notificationCampaigns.id, id))
    .returning();
  if (!updated) return res.status(404).json({ success: false, error: 'Campaign not found.' });
  await logAdminAudit(req.authUser!.email, 'STATUS_NOTIFICATION_CAMPAIGN', 'notification_campaign', id, { status });
  return res.json({ success: true, campaign: updated });
});

// Paginated & Searchable Admin Customer Selector
router.get('/admin/notifications/customers', requireAdmin, async (req, res) => {
  const search = String(req.query.search || '').trim();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(40, Math.max(1, Number(req.query.limit || 12)));

  const whereExpr = search
    ? and(
        eq(users.role, 'customer'),
        eq(users.isActive, true),
        or(ilike(users.fullName, `%${search}%`), ilike(users.email, `%${search}%`))
      )
    : and(eq(users.role, 'customer'), eq(users.isActive, true));

  const [rows, totalRes, prefsList, ordCounts] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        loyaltyTier: users.loyaltyTier,
      })
      .from(users)
      .where(whereExpr)
      .orderBy(asc(users.fullName))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ value: sql<number>`count(*)` }).from(users).where(whereExpr),
    db.select().from(notificationPreferences),
    db.select({ userId: orders.userId }).from(orders),
  ]);

  const prefMap = new Map(prefsList.map((p) => [p.userId, p]));
  const ordMap = new Map<number, number>();
  for (const o of ordCounts) {
    if (o.userId) ordMap.set(o.userId, (ordMap.get(o.userId) || 0) + 1);
  }

  const total = Number(totalRes[0]?.value || 0);
  return res.json({
    success: true,
    customers: rows.map((u) => ({
      ...u,
      orderCount: ordMap.get(u.id) || 0,
      promotionalOptIn:
        !prefMap.get(u.id) ||
        prefMap.get(u.id)!.exclusiveOffers !== false ||
        prefMap.get(u.id)!.newCollections !== false,
    })),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// Edit Notification Template
router.put('/admin/notifications/templates/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const [updated] = await db
    .update(notificationTemplates)
    .set({
      name: b.name !== undefined ? String(b.name).trim() : undefined,
      subject: b.subject !== undefined ? String(b.subject).trim() : undefined,
      bodyTemplate: b.bodyTemplate !== undefined ? String(b.bodyTemplate).trim() : undefined,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
      updatedAt: new Date(),
    })
    .where(eq(notificationTemplates.id, id))
    .returning();
  if (!updated) return res.status(404).json({ success: false, error: 'Template not found.' });
  await logAdminAudit(req.authUser!.email, 'UPDATE_NOTIFICATION_TEMPLATE', 'notification_template', id);
  return res.json({ success: true, template: updated });
});

// ==================== ADMIN NEWS & ARTICLES ====================

router.get('/admin/articles', requireAdmin, async (_req, res) => {
  const list = await db.select().from(articles).orderBy(desc(articles.createdAt)).limit(50);
  return res.json({ success: true, articles: list });
});

router.post('/admin/articles', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) return res.status(400).json({ success: false, error: 'Article title is required.' });
    const baseSlug = String(b.slug || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug || 'story'}-${Date.now().toString().slice(-4)}`;
    const status = b.status === 'published' ? 'published' : 'draft';
    const [created] = await db
      .insert(articles)
      .values({
        slug,
        title: title.slice(0, 180),
        excerpt: b.excerpt ? String(b.excerpt).slice(0, 400) : null,
        content: sanitizeRichText(String(b.content || '')),
        featuredImageUrl: b.featuredImageUrl ? String(b.featuredImageUrl) : null,
        category: String(b.category || 'News & Stories'),
        ctaLabel: b.ctaLabel ? String(b.ctaLabel) : null,
        ctaUrl: validateDestinationUrl(b.ctaUrl),
        status,
        publishedAt: status === 'published' ? (b.publishedAt ? new Date(b.publishedAt) : new Date()) : null,
        authorName: req.authUser!.fullName,
      })
      .returning();

    if (status === 'published' && b.sendNotification === true) {
      const [camp] = await db
        .insert(notificationCampaigns)
        .values({
          title: created.title,
          shortMessage: created.excerpt || 'Read our latest boutique story and weave journal update.',
          detailedContent: created.content,
          category: 'news_articles',
          imageUrl: created.featuredImageUrl,
          ctaLabel: created.ctaLabel || 'Read Article',
          destinationUrl: `/news/${created.slug}`,
          audienceType: 'all',
          status: 'draft',
          createdByEmail: req.authUser!.email,
          createdById: req.authUser!.id,
        })
        .returning();
      await publishCampaign(camp.id);
    }

    await logAdminAudit(req.authUser!.email, 'CREATE_ARTICLE', 'article', created.id, { status });
    return res.status(201).json({ success: true, article: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save article.' });
  }
});

router.put('/admin/articles/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const [existing] = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Article not found.' });

  const status = b.status === 'published' ? 'published' : b.status === 'draft' ? 'draft' : existing.status;
  const [updated] = await db
    .update(articles)
    .set({
      title: b.title !== undefined ? String(b.title).trim().slice(0, 180) : existing.title,
      excerpt: b.excerpt !== undefined ? String(b.excerpt).slice(0, 400) : existing.excerpt,
      content: b.content !== undefined ? sanitizeRichText(String(b.content)) : existing.content,
      featuredImageUrl:
        b.featuredImageUrl !== undefined ? b.featuredImageUrl || null : existing.featuredImageUrl,
      category: b.category || existing.category,
      ctaLabel: b.ctaLabel !== undefined ? b.ctaLabel || null : existing.ctaLabel,
      ctaUrl: b.ctaUrl !== undefined ? validateDestinationUrl(b.ctaUrl) : existing.ctaUrl,
      status,
      publishedAt: status === 'published' ? existing.publishedAt || new Date() : existing.publishedAt,
      updatedAt: new Date(),
    })
    .where(eq(articles.id, id))
    .returning();

  if (status === 'published' && b.sendNotification === true) {
    const [camp] = await db
      .insert(notificationCampaigns)
      .values({
        title: updated.title,
        shortMessage: updated.excerpt || 'Read our latest boutique story and collection journal.',
        detailedContent: updated.content,
        category: 'news_articles',
        imageUrl: updated.featuredImageUrl,
        ctaLabel: updated.ctaLabel || 'Read Article',
        destinationUrl: `/news/${updated.slug}`,
        audienceType: 'all',
        status: 'draft',
        createdByEmail: req.authUser!.email,
        createdById: req.authUser!.id,
      })
      .returning();
    await publishCampaign(camp.id);
  }

  await logAdminAudit(req.authUser!.email, 'UPDATE_ARTICLE', 'article', id, { status });
  return res.json({ success: true, article: updated });
});

router.delete('/admin/articles/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await db.delete(articles).where(eq(articles.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_ARTICLE', 'article', id);
  return res.json({ success: true });
});

export default router;
