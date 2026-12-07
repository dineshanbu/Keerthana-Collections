import { Router } from 'express';
import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  addresses,
  adminAuditLogs,
  banners,
  cartItems,
  carts,
  categories,
  contentPages,
  coupons,
  inventoryTransactions,
  notifications,
  notificationPreferences,
  notificationTemplates,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  productAttributes,
  productImages,
  products,
  productVariants,
  returnRequests,
  reviews,
  shipments,
  siteSettings,
  stockAlerts,
  supportTickets,
  testimonials,
  users,
  emailOutbox,
  storefrontAnalyticsEvents,
} from '../../src/db/schema.ts';
import { AuthRequest, logAdminAudit, requireAdmin } from '../middleware/auth.ts';
import { DEFAULT_SITE_SETTINGS, seedDevelopmentCatalog } from '../services/seedService.ts';
import { getCategoryAncestorChain } from '../services/catalogConfigService.ts';
import { getMaskedSmtpSummary, queueOrderEmail, queueTemplateEmail } from '../services/emailService.ts';
import { mediaUpload, saveMedia, validateMedia } from '../services/mediaService.ts';
import { notifyCustomer, renderNotificationTemplate } from '../services/notificationService.ts';

const router = Router();
router.use(requireAdmin);

router.post('/media', (req, res) => {
  mediaUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ success: false, error: err?.message || 'Upload one file, maximum 30 MB.' });
    try {
      if (!req.file) return res.status(400).json({ success: false, error: 'Choose a file.' });
      const savedMedia = saveMedia(req.file);
      res.status(201).json({ success: true, media: savedMedia, url: savedMedia.imageUrl });
    } catch (error: any) { res.status(400).json({ success: false, error: error.message }); }
  });
});

router.get('/email-status', async (_req, res) => {
  const smtp = await getMaskedSmtpSummary();
  const messages = await db.select({ id: emailOutbox.id, recipient: emailOutbox.recipient, subject: emailOutbox.subject,
    status: emailOutbox.status, attempts: emailOutbox.attempts, lastError: emailOutbox.lastError, sentAt: emailOutbox.sentAt,
    createdAt: emailOutbox.createdAt }).from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(100);
  res.json({ success: true, configured: smtp.configured, messages });
});

router.get('/analytics', async (req, res) => {
  try {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [events, productsRows, categoriesRows, userRows] = await Promise.all([
      db.select().from(storefrontAnalyticsEvents).where(sql`${storefrontAnalyticsEvents.createdAt} >= ${cutoff}`).orderBy(desc(storefrontAnalyticsEvents.createdAt)).limit(10000),
      db.select({ id: products.id, name: products.name, slug: products.slug, categoryId: products.categoryId }).from(products),
      db.select({ id: categories.id, name: categories.name, slug: categories.slug }).from(categories),
      db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
    ]);
    const productMap = new Map(productsRows.map((x) => [x.id, x]));
    const categoryMap = new Map(categoriesRows.map((x) => [x.id, x]));
    const userMap = new Map(userRows.map((x) => [x.id, x]));
    const grouped = new Map<string, any>();
    for (const p of productsRows) grouped.set(`product:${p.id}`, { entityType: 'product', entityId: p.id, name: p.name, slug: p.slug, views: 0, loggedInViews: 0, uniqueVisitors: new Set<string>(), durationSeconds: 0 });
    for (const c of categoriesRows) grouped.set(`category:${c.id}`, { entityType: 'category', entityId: c.id, name: c.name, slug: c.slug, views: 0, loggedInViews: 0, uniqueVisitors: new Set<string>(), durationSeconds: 0 });
    const sessions = new Map<string, any>();
    let totalSeconds = 0;
    const uniqueVisitors = new Set(events.map((e) => e.sessionId));
    const loggedInVisitors = new Set(events.filter((e) => e.userId).map((e) => `${e.sessionId}:${e.userId}`));
    const loginUsers = new Set(events.filter((e) => e.eventType === 'login' && e.userId).map((e) => e.userId));
    for (const e of events) {
      const item = e.entityType === 'product' ? productMap.get(e.entityId || -1) : e.entityType === 'category' ? categoryMap.get(e.entityId || -1) : null;
      const user = e.userId ? userMap.get(e.userId) : null;
      const key = e.entityType && e.entityId ? `${e.entityType}:${e.entityId}` : '';
      if (key) {
        const row = grouped.get(key) || { entityType: e.entityType, entityId: e.entityId, name: item?.name || 'Removed item', slug: item?.slug || '', views: 0, loggedInViews: 0, uniqueVisitors: new Set<string>(), durationSeconds: 0 };
        if (e.eventType === 'view') {
          row.views += 1;
          row.uniqueVisitors.add(e.sessionId);
          if (e.userId) row.loggedInViews += 1;
        } else if (e.eventType === 'engagement') row.durationSeconds += e.durationSeconds;
        grouped.set(key, row);
      }
      if (e.eventType === 'engagement' && !e.entityType) totalSeconds += e.durationSeconds;
      const visit = sessions.get(e.sessionId) || { sessionId: e.sessionId, userId: e.userId, events: [] };
      if (!visit.userId && e.userId) visit.userId = e.userId;
      visit.events.push({ eventType: e.eventType, entityType: e.entityType, entityId: e.entityId, name: item?.name || null, createdAt: e.createdAt, durationSeconds: e.durationSeconds, path: e.path });
      sessions.set(e.sessionId, visit);
    }
    const serializeGroup = (row: any) => ({ ...row, uniqueVisitors: row.uniqueVisitors.size });
    const productStats = [...grouped.values()].filter((x) => x.entityType === 'product').map(serializeGroup).sort((a, b) => b.views - a.views);
    const categoryStats = [...grouped.values()].filter((x) => x.entityType === 'category').map(serializeGroup).sort((a, b) => b.views - a.views);
    const sessionList = [...sessions.values()].map((s) => ({
      ...s,
      visitor: s.userId ? userMap.get(s.userId) || null : null,
      views: s.events.filter((x: any) => x.eventType === 'view' && !x.entityType).length,
      durationSeconds: s.events.filter((x: any) => x.eventType === 'engagement').reduce((n: number, x: any) => n + x.durationSeconds, 0),
      firstSeenAt: s.events[s.events.length - 1]?.createdAt,
    }));
    return res.json({ success: true, days, summary: { visitors: uniqueVisitors.size, loggedInVisitors: loggedInVisitors.size, logins: events.filter((e) => e.eventType === 'login').length, loggedInUsers: loginUsers.size, views: events.filter((e) => e.eventType === 'view' && !e.entityType).length, avgDurationSeconds: uniqueVisitors.size ? Math.round(totalSeconds / uniqueVisitors.size) : 0 }, products: productStats, categories: categoryStats, sessions: sessionList });
  } catch (err) {
    console.error('Admin analytics error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load storefront analytics.' });
  }
});

router.get('/inventory', async (_req, res) => {
  try {
    const [productRows, categoryRows, transactionRows] = await Promise.all([
      db.select({ id: products.id, name: products.name, sku: products.sku, categoryId: products.categoryId, stockQuantity: products.stockQuantity, lowStockThreshold: products.lowStockThreshold, status: products.status, sellingPrice: products.sellingPrice, updatedAt: products.updatedAt }).from(products).orderBy(asc(products.name)),
      db.select({ id: categories.id, name: categories.name }).from(categories),
      db.select().from(inventoryTransactions).orderBy(desc(inventoryTransactions.createdAt)).limit(150),
    ]);
    const cats = new Map(categoryRows.map((c) => [c.id, c.name]));
    const transactionProductIds = [...new Set(transactionRows.map((x) => x.productId))];
    const transactionProducts = transactionProductIds.length ? await db.select({ id: products.id, name: products.name, sku: products.sku }).from(products).where(inArray(products.id, transactionProductIds)) : [];
    const txProductMap = new Map(transactionProducts.map((p) => [p.id, p]));
    return res.json({
      success: true,
      products: productRows.map((p) => ({ ...p, sellingPrice: Number(p.sellingPrice), categoryName: p.categoryId ? cats.get(p.categoryId) || 'Uncategorized' : 'Uncategorized' })),
      transactions: transactionRows.map((t) => ({ ...t, product: txProductMap.get(t.productId) || null })),
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load inventory.' });
  }
});

router.patch('/customers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!target) return res.status(404).json({ success: false, error: 'User not found.' });
    if (id === req.authUser!.id || target.role === 'super_admin' ||
      (target.role !== 'customer' && req.authUser!.role !== 'super_admin')) {
      return res.status(403).json({ success: false, error: 'This account cannot be changed by your account.' });
    }
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (typeof req.body?.isActive === 'boolean') {
      updates.isActive = req.body.isActive;
    }
    if (typeof req.body?.role === 'string') {
      if (req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ success: false, error: 'Only super admins can change user roles.' });
      }
      if (!['customer', 'manager', 'admin'].includes(req.body.role)) {
        return res.status(400).json({ success: false, error: 'Invalid role.' });
      }
      updates.role = req.body.role;
    }
    if (updates.isActive === undefined && updates.role === undefined) {
      return res.status(400).json({ success: false, error: 'Account status or role is required.' });
    }
    await db.update(users).set(updates).where(eq(users.id, id));
    await logAdminAudit(req.authUser!.email, 'UPDATE_USER_STATUS', 'user', id, {
      isActive: updates.isActive,
      role: updates.role,
    });
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, error: 'Unable to update user.' }); }
});

router.patch('/reviews/:id', async (req: AuthRequest, res) => {
  try {
    const status = req.body?.status;
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid review status.' });
    }
    const reviewId = Number(req.params.id);
    const [prevReview] = await db.select().from(reviews).where(eq(reviews.id, reviewId)).limit(1);
    if (!prevReview) return res.status(404).json({ success: false, error: 'Review not found.' });

    const [review] = await db
      .update(reviews)
      .set({ moderationStatus: status, isApproved: status === 'approved' })
      .where(eq(reviews.id, reviewId))
      .returning();

    await logAdminAudit(req.authUser!.email, 'MODERATE_REVIEW', 'review', review.id, { status });

    if (review.userId && prevReview.moderationStatus !== status && (status === 'approved' || status === 'rejected')) {
      const [prod] = await db.select().from(products).where(eq(products.id, review.productId)).limit(1);
      const eventKey = status === 'approved' ? 'review_approved' : 'review_rejected';
      const rendered = await renderNotificationTemplate(
        eventKey,
        { productName: prod?.name || 'Saree' },
        status === 'approved' ? `Review Approved for ${prod?.name || 'Saree'}` : `Update on Your Review`,
        status === 'approved'
          ? `Thank you for reviewing ${prod?.name || 'your saree'}! It is now published.`
          : `Your review for ${prod?.name || 'this saree'} was not approved.`
      );
      await notifyCustomer({
        userId: review.userId,
        eventType: eventKey,
        category: 'reviews',
        title: rendered.title,
        message: rendered.message,
        entityType: 'review',
        entityId: review.id,
        destinationUrl: prod?.slug ? `/product/${prod.slug}` : '/account/reviews',
        dedupKey: `review-mod:${review.id}:${status}`,
        bypassPreference: true,
      });

      const [revUser] = await db.select().from(users).where(eq(users.id, review.userId)).limit(1);
      if (revUser?.email) {
        const appUrl = process.env.APP_URL || 'http://localhost:5000';
        await queueTemplateEmail({
          recipient: revUser.email,
          userId: revUser.id,
          eventRuleKey: 'review_approved_rejected',
          templateKey: 'order_status_shipping',
          category: 'transactional',
          eventKey: `review-email-${review.id}-${status}`,
          vars: {
            customerName: revUser.fullName,
            orderNumber: `Review (${prod?.name || 'Saree'})`,
            orderStatus: status === 'approved' ? 'Approved & Published' : 'Not Approved',
            carrier: 'Keerthana Moderation Desk',
            trackingNumber: `REV-${review.id}`,
            estimatedLocation: prod?.name || 'Boutique Storefront',
            statusNote: rendered.message,
            trackingUrl: prod?.slug ? `${appUrl}/product/${prod.slug}` : `${appUrl}/account/reviews`,
          },
          fallbackSubject: rendered.title,
          fallbackText: rendered.message,
        }).catch(() => {});
      }
    }

    res.json({ success: true, review });
  } catch {
    res.status(500).json({ success: false, error: 'Unable to moderate review.' });
  }
});

// GET /api/v1/admin/dashboard - Real SQL aggregates (zero fabricated metrics)
router.get('/dashboard', async (_req, res) => {
  try {
    const [
      allOrders,
      customerCountRes,
      productCountRes,
      lowStockRows,
      recentMessages,
      adminNotifications,
      bannerRows,
    ] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select({ value: count() }).from(users).where(eq(users.role, 'customer')),
      db.select({ value: count() }).from(products),
      db
        .select()
        .from(products)
        .where(lte(products.stockQuantity, products.lowStockThreshold))
        .orderBy(asc(products.stockQuantity))
        .limit(10),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(6),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.audience, 'admin'))
        .orderBy(desc(notifications.createdAt))
        .limit(12),
      db.select().from(banners).orderBy(asc(banners.sortOrder)),
    ]);

    const lowIds = lowStockRows.map((p) => p.id);
    const lowImgs =
      lowIds.length > 0
        ? await db
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, lowIds))
            .orderBy(asc(productImages.sortOrder))
        : [];
    const imgMap = new Map<number, string>();
    for (const img of lowImgs) {
      if (!imgMap.has(img.productId)) imgMap.set(img.productId, img.imageUrl);
    }

    const validOrders = allOrders.filter(
      (o) => !['Cancelled', 'Refunded', 'Pending Payment'].includes(o.orderStatus)
    );
    const totalSales = validOrders.reduce((s, o) => s + Number(o.totalAmount), 0);
    const onlineSales = validOrders
      .filter((o) => o.paymentMethod !== 'Cash on Delivery (COD)')
      .reduce((s, o) => s + Number(o.totalAmount), 0);
    const codSales = validOrders
      .filter((o) => o.paymentMethod === 'Cash on Delivery (COD)')
      .reduce((s, o) => s + Number(o.totalAmount), 0);
    const avgOrderValue = validOrders.length > 0 ? Math.round(totalSales / validOrders.length) : 0;

    // 14-day chart strictly from real DB records
    const dayMap = new Map<string, { sales: number; orders: number }>();
    const labels: string[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      labels.push(label);
      dayMap.set(key, { sales: 0, orders: 0 });
    }
    for (const o of validOrders) {
      const key = new Date(o.createdAt).toISOString().slice(0, 10);
      const entry = dayMap.get(key);
      if (entry) {
        entry.sales += Number(o.totalAmount);
        entry.orders += 1;
      }
    }
    const salesSeries = Array.from(dayMap.values()).map((v) => v.sales);
    const orderSeries = Array.from(dayMap.values()).map((v) => v.orders);

    const statusCounts: Record<string, number> = {
      Confirmed: 0,
      Processing: 0,
      Packed: 0,
      Shipped: 0,
      'Out for Delivery': 0,
      Delivered: 0,
      'Pending Payment': 0,
    };
    for (const o of allOrders) {
      statusCounts[o.orderStatus] = (statusCounts[o.orderStatus] || 0) + 1;
    }

    const recentIds = allOrders.slice(0, 8).map((o) => o.id);
    const recentOrderItems =
      recentIds.length > 0
        ? await db.select().from(orderItems).where(inArray(orderItems.orderId, recentIds))
        : [];
    const itemCountMap = new Map<number, number>();
    for (const item of recentOrderItems) {
      itemCountMap.set(item.orderId, (itemCountMap.get(item.orderId) || 0) + item.quantity);
    }

    return res.json({
      success: true,
      kpis: {
        totalSales,
        onlineSales,
        codSales,
        avgOrderValue,
        totalOrders: allOrders.length,
        totalCustomers: Number(customerCountRes[0]?.value || 0),
        totalProducts: Number(productCountRes[0]?.value || 0),
        lowStockCount: lowStockRows.length,
        pendingOrders: (statusCounts['Pending Payment'] || 0) + (statusCounts['Confirmed'] || 0),
      },
      chart: { labels, salesSeries, orderSeries },
      statusCounts,
      recentOrders: allOrders.slice(0, 8).map((o) => ({
        ...o,
        totalAmount: Number(o.totalAmount),
        itemCount: itemCountMap.get(o.id) || 0,
      })),
      lowStockProducts: lowStockRows.map((p) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        stockQuantity: p.stockQuantity,
        lowStockThreshold: p.lowStockThreshold,
        primaryImage: imgMap.get(p.id) || null,
      })),
      recentMessages,
      notifications: adminNotifications,
      banners: bannerRows,
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load dashboard metrics.' });
  }
});

// POST /api/v1/admin/seed-dev
router.post('/seed-dev', async (req: AuthRequest, res) => {
  try {
    const result = await seedDevelopmentCatalog();
    await logAdminAudit(req.authUser!.email, 'SEED_DEV_CATALOG', 'catalog', 'dev', result);
    return res.json({
      success: true,
      message: 'Development saree catalog seeded successfully.',
      ...result,
    });
  } catch (err) {
    console.error('Seed dev error:', err);
    return res.status(500).json({ success: false, error: 'Failed to seed catalog.' });
  }
});

// Products Management
router.get('/products', async (_req, res) => {
  try {
    const rows = await db.select().from(products).orderBy(desc(products.createdAt), desc(products.id));
    const ids = rows.map((r) => r.id);
    const [imgs, attrs, vars, allCats, orderRows, orderItemRows] =
      ids.length > 0
        ? await Promise.all([
            db
              .select()
              .from(productImages)
              .where(inArray(productImages.productId, ids))
              .orderBy(asc(productImages.sortOrder)),
            db
              .select()
              .from(productAttributes)
              .where(inArray(productAttributes.productId, ids))
              .catch(() => []),
            db.select().from(productVariants).where(inArray(productVariants.productId, ids)),
            db.select().from(categories).where(eq(categories.isArchived, false)),
            db.select({ id: orders.id, userId: orders.userId, guestEmail: orders.guestEmail, guestPhone: orders.guestPhone, orderStatus: orders.orderStatus }).from(orders),
            db.select().from(orderItems).where(inArray(orderItems.productId, ids)),
          ])
        : [[], [], [], [], [], []];
    const imgMap = new Map<number, (typeof productImages.$inferSelect)[]>();
    for (const i of imgs) {
      const arr = imgMap.get(i.productId) || [];
      arr.push(i);
      imgMap.set(i.productId, arr);
    }
    const attrMap = new Map<number, (typeof productAttributes.$inferSelect)[]>();
    for (const a of attrs) {
      const arr = attrMap.get(a.productId) || [];
      arr.push(a);
      attrMap.set(a.productId, arr);
    }
    const varMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    for (const v of vars) {
      const arr = varMap.get(v.productId) || [];
      arr.push(v);
      varMap.set(v.productId, arr);
    }
    const eligibleOrderIds = new Set(
      orderRows
        .filter((order) => !['Cancelled', 'Refunded', 'Pending Payment'].includes(order.orderStatus))
        .map((order) => order.id)
    );
    const buyerKeyByOrder = new Map(orderRows.map((order) => [
      order.id,
      order.userId ? `user:${order.userId}` : order.guestEmail?.trim().toLowerCase() ? `email:${order.guestEmail.trim().toLowerCase()}` : order.guestPhone?.replace(/\D/g, '') ? `phone:${order.guestPhone.replace(/\D/g, '')}` : `order:${order.id}`,
    ]));
    const salesMap = new Map<number, { unitsSold: number; orderIds: Set<number>; buyerIds: Set<string>; grossSales: number }>();
    for (const item of orderItemRows) {
      if (!item.productId || !eligibleOrderIds.has(item.orderId)) continue;
      const sales = salesMap.get(item.productId) || { unitsSold: 0, orderIds: new Set<number>(), buyerIds: new Set<string>(), grossSales: 0 };
      sales.unitsSold += item.quantity;
      sales.orderIds.add(item.orderId);
      const buyerKey = buyerKeyByOrder.get(item.orderId);
      if (buyerKey) sales.buyerIds.add(buyerKey);
      sales.grossSales += Number(item.lineTotal || 0);
      salesMap.set(item.productId, sales);
    }

    return res.json({
      success: true,
      products: rows.map((p) => {
        const chain = p.categoryId ? getCategoryAncestorChain(p.categoryId, allCats, false) : [];
        return {
          ...p,
          regularPrice: Number(p.regularPrice),
          sellingPrice: Number(p.sellingPrice),
          images: imgMap.get(p.id) || [],
          attributes: attrMap.get(p.id) || [],
          variants: varMap.get(p.id) || [],
          categoryBreadcrumb: chain.map((c) => ({ id: c.id, name: c.name })),
          primaryImage: imgMap.get(p.id)?.[0]?.imageUrl || null,
          sales: {
            unitsSold: salesMap.get(p.id)?.unitsSold || 0,
            orderCount: salesMap.get(p.id)?.orderIds.size || 0,
            buyerCount: salesMap.get(p.id)?.buyerIds.size || 0,
            grossSales: salesMap.get(p.id)?.grossSales || 0,
          },
        };
      }),
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load products.' });
  }
});

router.post('/products', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const sku = String(b.sku || `AS-${Date.now().toString().slice(-5)}`).trim().toUpperCase();
    const baseSlug = String(b.slug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${baseSlug || 'saree'}-${sku.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`;

    if (name.length < 3) {
      return res.status(400).json({ success: false, error: 'Product name must be at least 3 characters.' });
    }
    const [skuClash] = await db.select({ id: products.id }).from(products).where(eq(products.sku, sku)).limit(1);
    if (skuClash) {
      return res.status(409).json({ success: false, error: `A saree with SKU "${sku}" already exists. Use a unique SKU.` });
    }
    const categoryId = b.categoryId ? Number(b.categoryId) : null;
    if (categoryId !== null) {
      const [catRow] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).limit(1);
      if (!catRow) {
        return res.status(400).json({ success: false, error: 'Selected category was not found.' });
      }
    }

    const regularPrice = Number(b.regularPrice || b.sellingPrice || 0);
    const sellingPrice = Number(b.sellingPrice || regularPrice || 0);
    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      return res.status(400).json({ success: false, error: 'Valid selling price is required.' });
    }
    const discountPercent =
      regularPrice > sellingPrice
        ? Math.round(((regularPrice - sellingPrice) / regularPrice) * 100)
        : 0;

    const rawMedia = Array.isArray(b.media ?? b.images) ? (b.media ?? b.images) : [];
    const cleanedMedia = rawMedia.filter((item: any) =>
      String(typeof item === 'string' ? item : item?.imageUrl || '').trim().length > 0
    );
    const media = validateMedia(cleanedMedia);
    const created = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(products)
      .values({
        sku,
        name,
        slug,
        categoryId,
        subcategoryName: b.subcategoryName !== undefined ? (b.subcategoryName ? String(b.subcategoryName).trim() : null) : null,
        shortDescription: String(b.shortDescription || ''),
        fullDescription: String(b.fullDescription || b.shortDescription || ''),
        fabricType: String(b.fabricType ?? ''),
        color: String(b.color ?? ''),
        colorHex: String(b.colorHex ?? ''),
        borderType: String(b.borderType ?? ''),
        weaveType: String(b.weaveType ?? ''),
        occasion: String(b.occasion ?? ''),
        sareeLength: String(b.sareeLength || '5.5 meters (Standard)'),
        blouseAvailable: b.blouseAvailable !== false,
        blouseLength: String(b.blouseLength || '0.8 m'),
        styleNotes: b.styleNotes ? String(b.styleNotes) : null,
        careInstructions: String(b.careInstructions || 'Dry clean only. Store in a muslin cloth.'),
        regularPrice: regularPrice.toFixed(2),
        sellingPrice: sellingPrice.toFixed(2),
        discountPercent,
        stockQuantity: Math.max(0, Number(b.stockQuantity || 0)),
        lowStockThreshold: Math.max(1, Number(b.lowStockThreshold || 5)),
        status: ['draft', 'published', 'archived'].includes(b.status) ? b.status : 'published',
        badge: b.badge ? String(b.badge) : null,
        isFeatured: Boolean(b.isFeatured),
        isNewArrival: Boolean(b.isNewArrival),
        isBestseller: Boolean(b.isBestseller),
        seoTitle: b.seoTitle ? String(b.seoTitle) : `${name} | Keerthana Collections`,
        seoDescription: b.seoDescription ? String(b.seoDescription) : String(b.shortDescription || ''),
      })
      .returning();

    for (let i = 0; i < media.length; i++) {
      await tx.insert(productImages).values({
        productId: created.id,
        imageUrl: media[i].imageUrl,
        mediaType: media[i].mediaType,
        altText: created.name,
        sortOrder: i,
        isPrimary: i === 0,
      });
    }

    if (created.stockQuantity > 0) {
      await tx.insert(inventoryTransactions).values({
        productId: created.id,
        changeQuantity: created.stockQuantity,
        reason: 'opening_stock',
        createdBy: req.authUser!.id,
      });
    }

    if (Array.isArray(b.attributes)) {
      for (const attr of b.attributes) {
        if (attr?.groupId && attr?.valueText) {
          await tx.insert(productAttributes).values({
            productId: created.id,
            groupId: Number(attr.groupId),
            valueId: attr.valueId ? Number(attr.valueId) : null,
            valueText: String(attr.valueText).trim(),
          });
        }
      }
    }

    if (Array.isArray(b.variants) && b.variants.length > 0) {
      for (let vi = 0; vi < b.variants.length; vi++) {
        const v = b.variants[vi];
        await tx.insert(productVariants).values({
          productId: created.id,
          sku: String(v.sku || `${created.sku}-V${vi + 1}`).trim().toUpperCase(),
          sareeLength: String(v.sareeLength || created.sareeLength),
          blouseOption: String(v.blouseOption || 'With Unstitched Blouse'),
          colorVariant: String(v.colorVariant || created.color || 'Standard'),
          priceDelta: Number(v.priceDelta || 0).toFixed(2),
          stockQuantity: Math.max(0, Number(v.stockQuantity ?? created.stockQuantity)),
        });
      }
    } else {
      await tx.insert(productVariants).values({
        productId: created.id,
        sku: `${created.sku}-STD`,
        sareeLength: created.sareeLength,
        blouseOption: created.blouseAvailable ? `With Blouse (${created.blouseLength})` : 'Without Blouse',
        colorVariant: created.color,
        priceDelta: '0.00',
        stockQuantity: created.stockQuantity,
      });
    }
    return created;
    });

    await logAdminAudit(req.authUser!.email, 'CREATE_PRODUCT', 'product', created.id, {
      sku: created.sku,
      name: created.name,
    });

    return res.status(201).json({
      success: true,
      product: { ...created, primaryImage: media[0]?.imageUrl || null },
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to create product.' });
  }
});

router.put('/products/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};
    const [prevProduct] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!prevProduct) return res.status(404).json({ success: false, error: 'Product not found.' });

    const nextSku = b.sku !== undefined ? String(b.sku).trim().toUpperCase() : prevProduct.sku;
    if (nextSku !== prevProduct.sku) {
      const [skuClash] = await db.select({ id: products.id }).from(products).where(eq(products.sku, nextSku)).limit(1);
      if (skuClash) return res.status(409).json({ success: false, error: `Another saree already uses SKU "${nextSku}".` });
    }

    const rawMedia = b.media !== undefined || b.images !== undefined ? (b.media ?? b.images) : null;
    const cleanedMedia = Array.isArray(rawMedia)
      ? rawMedia.filter((item: any) => String(typeof item === 'string' ? item : item?.imageUrl || '').trim().length > 0)
      : null;
    const media = cleanedMedia !== null ? validateMedia(cleanedMedia) : null;
    const regularPrice = Number(b.regularPrice || b.sellingPrice || 0);
    const sellingPrice = Number(b.sellingPrice || regularPrice || 0);
    const discountPercent =
      regularPrice > sellingPrice
        ? Math.round(((regularPrice - sellingPrice) / regularPrice) * 100)
        : 0;

    const updated = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(products)
      .set({
        sku: nextSku,
        name: b.name ? String(b.name).trim() : undefined,
        categoryId: b.categoryId !== undefined ? (b.categoryId ? Number(b.categoryId) : null) : undefined,
        subcategoryName: b.subcategoryName !== undefined ? (b.subcategoryName ? String(b.subcategoryName).trim() : null) : undefined,
        shortDescription: b.shortDescription !== undefined ? String(b.shortDescription) : undefined,
        fullDescription: b.fullDescription !== undefined ? String(b.fullDescription) : undefined,
        fabricType: b.fabricType !== undefined ? String(b.fabricType) : undefined,
        color: b.color !== undefined ? String(b.color) : undefined,
        colorHex: b.colorHex !== undefined ? String(b.colorHex) : undefined,
        borderType: b.borderType !== undefined ? String(b.borderType) : undefined,
        weaveType: b.weaveType !== undefined ? String(b.weaveType) : undefined,
        occasion: b.occasion !== undefined ? String(b.occasion) : undefined,
        sareeLength: b.sareeLength ? String(b.sareeLength) : undefined,
        blouseAvailable: b.blouseAvailable !== undefined ? Boolean(b.blouseAvailable) : undefined,
        blouseLength: b.blouseLength ? String(b.blouseLength) : undefined,
        styleNotes: b.styleNotes !== undefined ? (b.styleNotes ? String(b.styleNotes) : null) : undefined,
        careInstructions: b.careInstructions ? String(b.careInstructions) : undefined,
        regularPrice: regularPrice > 0 ? regularPrice.toFixed(2) : undefined,
        sellingPrice: sellingPrice > 0 ? sellingPrice.toFixed(2) : undefined,
        discountPercent: sellingPrice > 0 ? discountPercent : undefined,
        stockQuantity: b.stockQuantity !== undefined ? Math.max(0, Number(b.stockQuantity)) : undefined,
        status: ['draft', 'published', 'archived'].includes(b.status) ? b.status : undefined,
        badge: b.badge !== undefined ? (b.badge ? String(b.badge) : null) : undefined,
        isFeatured: b.isFeatured !== undefined ? Boolean(b.isFeatured) : undefined,
        isNewArrival: b.isNewArrival !== undefined ? Boolean(b.isNewArrival) : undefined,
        isBestseller: b.isBestseller !== undefined ? Boolean(b.isBestseller) : undefined,
        seoTitle: b.seoTitle !== undefined ? String(b.seoTitle) : undefined,
        seoDescription: b.seoDescription !== undefined ? String(b.seoDescription) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    if (!updated) return null;

    if (b.stockQuantity !== undefined && updated.stockQuantity !== prevProduct.stockQuantity) {
      await tx.insert(inventoryTransactions).values({
        productId: id,
        changeQuantity: updated.stockQuantity - prevProduct.stockQuantity,
        reason: 'admin_adjustment',
        createdBy: req.authUser!.id,
      });
    }

    if (Array.isArray(b.attributes)) {
      await tx.delete(productAttributes).where(eq(productAttributes.productId, id));
      for (const attr of b.attributes) {
        if (attr?.groupId && attr?.valueText) {
          await tx.insert(productAttributes).values({
            productId: id,
            groupId: Number(attr.groupId),
            valueId: attr.valueId ? Number(attr.valueId) : null,
            valueText: String(attr.valueText).trim(),
          });
        }
      }
    }

    if (media) {
      await tx.delete(productImages).where(eq(productImages.productId, id));
      for (let i = 0; i < media.length; i++) {
        const url = media[i].imageUrl;
        if (url) {
          await tx.insert(productImages).values({
            productId: id,
            imageUrl: url,
            mediaType: media[i].mediaType,
            altText: updated.name,
            sortOrder: i,
            isPrimary: i === 0,
          });
        }
      }
    }
    if (Array.isArray(b.variants)) {
      await tx.delete(productVariants).where(eq(productVariants.productId, id));
      for (let vi = 0; vi < b.variants.length; vi++) {
        const v = b.variants[vi];
        await tx.insert(productVariants).values({
          productId: id,
          sku: String(v.sku || `${updated.sku}-V${vi + 1}`).trim().toUpperCase(),
          sareeLength: String(v.sareeLength || updated.sareeLength),
          blouseOption: String(v.blouseOption || 'With Unstitched Blouse'),
          colorVariant: String(v.colorVariant || updated.color || 'Standard'),
          priceDelta: Number(v.priceDelta || 0).toFixed(2),
          stockQuantity: Math.max(0, Number(v.stockQuantity ?? updated.stockQuantity)),
        });
      }
    }
    return updated;
    });
    if (!updated) return res.status(404).json({ success: false, error: 'Product not found.' });

    await logAdminAudit(req.authUser!.email, 'UPDATE_PRODUCT', 'product', id, {
      status: updated.status,
      stockQuantity: updated.stockQuantity,
    });

    // Notify waiting stock-alert subscribers when product transitions from out-of-stock to available
    if (prevProduct.stockQuantity <= 0 && updated.stockQuantity > 0 && updated.status === 'published') {
      const waiting = await db
        .select()
        .from(stockAlerts)
        .where(and(eq(stockAlerts.productId, id), isNull(stockAlerts.notifiedAt)));

      for (const alertRow of waiting) {
        const rendered = await renderNotificationTemplate(
          'stock_restocked',
          { productName: updated.name },
          `${updated.name} is Back in Stock`,
          `${updated.name} is now available again. Shop before it sells out!`
        );
        await notifyCustomer({
          userId: alertRow.userId,
          eventType: 'stock_restocked',
          category: 'product_updates',
          priority: 'high',
          title: rendered.title,
          message: rendered.message,
          entityType: 'product',
          entityId: updated.id,
          destinationUrl: `/product/${updated.slug}`,
          dedupKey: `restock:${alertRow.id}:${updated.updatedAt.toISOString()}`,
        });

        const [alertUser] = await db.select().from(users).where(eq(users.id, alertRow.userId)).limit(1);
        const [alertPrefs] = await db
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, alertRow.userId))
          .limit(1);
        if (alertUser?.email && (!alertPrefs || alertPrefs.wishlistAlerts !== false)) {
          const appUrl = process.env.APP_URL || 'http://localhost:5000';
          await queueTemplateEmail({
            recipient: alertUser.email,
            userId: alertUser.id,
            eventRuleKey: 'wishlist_back_in_stock',
            templateKey: 'promotional_announcement',
            category: 'promotional',
            eventKey: `restock-email-${alertRow.id}-${updated.updatedAt.toISOString()}`,
            vars: {
              campaignTitle: `${updated.name} Is Back in Stock`,
              headline: `${updated.name} Is Available Again`,
              heroImageUrl: '',
              bodyHtml: `<p>${rendered.message}</p>`,
              ctaLabel: 'Shop This Saree',
              ctaUrl: `${appUrl}/product/${updated.slug}`,
              unsubscribeUrl: `${appUrl}/account/profile`,
            },
            fallbackSubject: rendered.title,
            fallbackText: `${rendered.message}\nShop now: ${appUrl}/product/${updated.slug}`,
          }).catch(() => {});
        }
        await db.update(stockAlerts).set({ notifiedAt: new Date() }).where(eq(stockAlerts.id, alertRow.id));
      }
    }

    return res.json({ success: true, product: updated });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err.message || 'Failed to update product.' });
  }
});

router.post('/products/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [src] = await db.select().from(products).where(eq(products.id, id)).limit(1);
    if (!src) return res.status(404).json({ success: false, error: 'Source product not found.' });

    const [srcImgs, srcVars, srcAttrs] = await Promise.all([
      db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants).where(eq(productVariants.productId, id)),
      db.select().from(productAttributes).where(eq(productAttributes.productId, id)),
    ]);

    const suffix = Date.now().toString().slice(-4);
    const nextSku = `${src.sku}-COPY-${suffix}`.slice(0, 60);
    const nextSlug = `${src.slug}-copy-${suffix}`;

    const copy = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(products)
        .values({
          ...src,
          id: undefined,
          sku: nextSku,
          name: `${src.name} (Copy)`,
          slug: nextSlug,
          status: 'draft',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      for (const img of srcImgs) {
        await tx.insert(productImages).values({
          productId: created.id,
          imageUrl: img.imageUrl,
          mediaType: img.mediaType,
          altText: created.name,
          sortOrder: img.sortOrder,
          isPrimary: img.isPrimary,
        });
      }
      for (const pa of srcAttrs) {
        await tx.insert(productAttributes).values({
          productId: created.id,
          groupId: pa.groupId,
          valueId: pa.valueId,
          valueText: pa.valueText,
        });
      }
      for (const v of srcVars) {
        await tx.insert(productVariants).values({
          productId: created.id,
          sku: `${created.sku}-${v.sku.split('-').pop() || 'STD'}`,
          sareeLength: v.sareeLength,
          blouseOption: v.blouseOption,
          colorVariant: v.colorVariant,
          priceDelta: v.priceDelta,
          stockQuantity: v.stockQuantity,
        });
      }
      return created;
    });

    await logAdminAudit(req.authUser!.email, 'DUPLICATE_PRODUCT', 'product', copy.id, { fromId: id });
    return res.status(201).json({ success: true, product: copy });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to duplicate product.' });
  }
});

router.post('/products/bulk', async (req: AuthRequest, res) => {
  try {
    const productIds: number[] = Array.isArray(req.body?.productIds)
      ? req.body.productIds.map(Number).filter(Boolean)
      : [];
    const action = String(req.body?.action || '');
    if (productIds.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one product.' });
    }
    if (action === 'publish') {
      await db.update(products).set({ status: 'published', updatedAt: new Date() }).where(inArray(products.id, productIds));
    } else if (action === 'unpublish') {
      await db.update(products).set({ status: 'draft', updatedAt: new Date() }).where(inArray(products.id, productIds));
    } else if (action === 'archive') {
      await db.update(products).set({ status: 'archived', updatedAt: new Date() }).where(inArray(products.id, productIds));
    } else if (action === 'assign_category') {
      const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : null;
      if (!categoryId) return res.status(400).json({ success: false, error: 'Target category is required.' });
      await db.update(products).set({ categoryId, updatedAt: new Date() }).where(inArray(products.id, productIds));
    } else {
      return res.status(400).json({ success: false, error: 'Unsupported bulk action.' });
    }
    await logAdminAudit(req.authUser!.email, 'BULK_UPDATE_PRODUCTS', 'product', productIds.join(','), { action });
    return res.json({ success: true, updatedCount: productIds.length });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Bulk product action failed.' });
  }
});

router.patch('/products/:id/status', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = ['published', 'draft', 'archived'].includes(req.body?.status) ? req.body.status : null;
  const stockQuantity =
    req.body?.stockQuantity !== undefined && req.body?.stockQuantity !== null
      ? Math.max(0, Math.round(Number(req.body.stockQuantity)))
      : undefined;
  if (stockQuantity !== undefined && !Number.isFinite(stockQuantity)) {
    return res.status(400).json({ success: false, error: 'Stock quantity must be a valid number.' });
  }
  if (!status && stockQuantity === undefined) {
    return res.status(400).json({ success: false, error: 'Valid status or stockQuantity is required.' });
  }
  const updateSet: Record<string, any> = { updatedAt: new Date() };
  if (status) updateSet.status = status;
  if (stockQuantity !== undefined && Number.isFinite(stockQuantity)) updateSet.stockQuantity = stockQuantity;

  const result = await db.transaction(async (tx) => {
    const [previous] = await tx.select().from(products).where(eq(products.id, id)).limit(1);
    if (!previous) return null;
    const [updated] = await tx
      .update(products)
      .set(updateSet)
      .where(eq(products.id, id))
      .returning();
    if (!updated) return null;
    if (stockQuantity !== undefined && updated.stockQuantity !== previous.stockQuantity) {
      await tx.insert(inventoryTransactions).values({
        productId: id,
        changeQuantity: updated.stockQuantity - previous.stockQuantity,
        reason: 'admin_adjustment',
        createdBy: req.authUser!.id,
      });
    }
    return updated;
  });
  if (!result) return res.status(404).json({ success: false, error: 'Product not found.' });
  await logAdminAudit(req.authUser!.email, status ? 'STATUS_PRODUCT' : 'STOCK_PRODUCT', 'product', id, updateSet);
  return res.json({ success: true, product: result });
});

router.delete('/products/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [orderRef] = await db
    .select({ value: count() })
    .from(orderItems)
    .where(eq(orderItems.productId, id));

  if (Number(orderRef?.value || 0) > 0) {
    await db.update(products).set({ status: 'archived', updatedAt: new Date() }).where(eq(products.id, id));
    await logAdminAudit(req.authUser!.email, 'ARCHIVE_PRODUCT', 'product', id, { reason: 'has_order_history' });
    return res.json({
      success: true,
      archived: true,
      message: 'Product has historical orders and was safely archived instead of permanently deleted.',
    });
  }

  await db.delete(products).where(eq(products.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_PRODUCT', 'product', id);
  return res.json({ success: true, archived: false });
});

// Orders Management
router.get('/orders', async (_req, res) => {
  const list = await db.select().from(orders).orderBy(desc(orders.createdAt));
  const ids = list.map((o) => o.id);
  const [items, shipRows, payRows] = await Promise.all([
    ids.length > 0 ? db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [],
    ids.length > 0 ? db.select().from(shipments).where(inArray(shipments.orderId, ids)) : [],
    ids.length > 0 ? db.select().from(payments).where(inArray(payments.orderId, ids)) : [],
  ]);
  const itemsByOrder = new Map<number, (typeof orderItems.$inferSelect)[]>();
  const itemCountMap = new Map<number, number>();
  for (const i of items) {
    const arr = itemsByOrder.get(i.orderId) || [];
    arr.push(i);
    itemsByOrder.set(i.orderId, arr);
    itemCountMap.set(i.orderId, (itemCountMap.get(i.orderId) || 0) + i.quantity);
  }
  const shipMap = new Map(shipRows.map((s) => [s.orderId, s]));
  const payMap = new Map(payRows.map((p) => [p.orderId, p]));

  return res.json({
    success: true,
    orders: list.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      shippingFee: Number(o.shippingFee),
      taxAmount: Number(o.taxAmount),
      totalAmount: Number(o.totalAmount),
      itemCount: itemCountMap.get(o.id) || 0,
      items: (itemsByOrder.get(o.id) || []).map((it) => ({
        ...it,
        unitPriceSnapshot: Number(it.unitPriceSnapshot),
        lineTotal: Number(it.lineTotal),
      })),
      shipment: shipMap.get(o.id) || null,
      payment: payMap.get(o.id) || null,
    })),
  });
});

router.patch('/orders/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '').trim();
    const note = String(req.body?.note || '').trim();
    const location = String(req.body?.location || 'Bengaluru, KA').trim();
    const trackingNumber = String(req.body?.trackingNumber || '').trim();
    const carrier = String(req.body?.carrier || '').trim();

    const validStatuses = [
      'Pending Payment',
      'Order Placed',
      'Confirmed',
      'Processing',
      'Packed',
      'Shipped',
      'Out for Delivery',
      'Delivered',
      'Cancelled',
      'Return Requested',
      'Return Approved',
      'Returned',
      'Refund Initiated',
      'Refunded',
    ];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid order status.' });
    }

    const [previous] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!previous) return res.status(404).json({ success: false, error: 'Order not found.' });
    if (previous.orderStatus === 'Cancelled' && status !== 'Cancelled') return res.status(400).json({ success: false, error: 'Cancelled orders cannot be reopened.' });
    const [updated] = await db
      .update(orders)
      .set({
        orderStatus: status,
        fulfillmentStatus: status,
        paymentStatus: status === 'Refunded' ? 'Refunded' : undefined,
        refundStatus: status === 'Refund Initiated' || status === 'Refunded' ? status : undefined,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    if (!updated) return res.status(404).json({ success: false, error: 'Order not found.' });

    await db.insert(orderStatusHistory).values({
      orderId: id,
      status,
      note: note || `Order status updated to ${status}.`,
      location,
      changedBy: req.authUser!.fullName,
    });

    if (trackingNumber || carrier || ['Packed', 'Shipped', 'Out for Delivery', 'Delivered'].includes(status)) {
      const existingShip = await db.select().from(shipments).where(eq(shipments.orderId, id)).limit(1);
      if (existingShip.length > 0) {
        await db
          .update(shipments)
          .set({
            status,
            currentLocation: location,
            trackingNumber: trackingNumber || existingShip[0].trackingNumber,
            carrier: carrier || existingShip[0].carrier,
            shippedAt: status === 'Shipped' ? new Date() : existingShip[0].shippedAt,
            deliveredAt: status === 'Delivered' ? new Date() : existingShip[0].deliveredAt,
          })
          .where(eq(shipments.id, existingShip[0].id));
      } else {
        await db.insert(shipments).values({
          orderId: id,
          carrier: carrier || 'Keerthana Express Logistics',
          trackingNumber: trackingNumber || '',
          currentLocation: location,
          status,
        });
      }
    }

    if (status === 'Cancelled' && previous.orderStatus !== 'Cancelled') {
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
      for (const it of items) {
        if (it.productId) {
          await db
            .update(products)
            .set({ stockQuantity: sql`${products.stockQuantity} + ${it.quantity}` })
            .where(eq(products.id, it.productId));
          await db.insert(inventoryTransactions).values({
            productId: it.productId,
            changeQuantity: it.quantity,
            reason: 'order_cancelled',
            referenceId: updated.orderNumber,
            createdBy: req.authUser!.id,
          });
        }
      }
    }

    if (updated.userId && previous.orderStatus !== status) {
      const statusEventMap: Record<string, string> = {
        Confirmed: 'order_confirmed',
        Packed: 'order_packed',
        Shipped: 'order_shipped',
        'Out for Delivery': 'order_out_for_delivery',
        Delivered: 'order_delivered',
        Cancelled: 'order_cancelled',
        'Refund Initiated': 'refund_updated',
        Refunded: 'refund_updated',
      };
      const evKey = statusEventMap[status] || 'order_status_update';
      const rendered = await renderNotificationTemplate(
        evKey,
        {
          customerName: updated.customerName,
          orderNumber: updated.orderNumber,
          orderStatus: status,
          carrier: carrier || 'Keerthana Express Logistics',
        },
        `Order #${updated.orderNumber}: ${status}`,
        note || `Your Keerthana Collections order #${updated.orderNumber} is now ${status}.`
      );
      await notifyCustomer({
        userId: updated.userId,
        eventType: evKey,
        category: 'order_updates',
        priority: ['Out for Delivery', 'Delivered', 'Cancelled'].includes(status) ? 'high' : 'normal',
        title: rendered.title,
        message: rendered.message,
        entityType: 'order',
        entityId: updated.orderNumber,
        destinationUrl: `/orders/${updated.orderNumber}`,
        dedupKey: `order-status:${updated.id}:${status}`,
        bypassPreference: true,
      });
    }

    await logAdminAudit(req.authUser!.email, 'UPDATE_ORDER_STATUS', 'order', updated.orderNumber, {
      status,
      location,
    });

    if (previous.orderStatus !== status) {
      await queueOrderEmail(
        {
          ...updated,
          trackingNumber,
          carrier,
          estimatedLocation: location,
          statusNote: note,
        },
        `order-status-${updated.id}-${updated.updatedAt.toISOString()}`
      ).catch(() => console.error('Order email queue failed.'));
    }
    return res.json({ success: true, order: updated });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to update order status.' });
  }
});

// Categories
router.get('/categories', async (_req, res) => {
  try {
    const [rows, prodRows] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.displayOrder), asc(categories.id)),
      db.select({ categoryId: products.categoryId }).from(products),
    ]);
    const counts = new Map<number, number>();
    for (const p of prodRows) {
      if (p.categoryId) counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1);
    }
    return res.json({
      success: true,
      categories: rows.map((c) => ({ ...c, productCount: counts.get(c.id) || 0 })),
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load categories.' });
  }
});

router.post('/categories', async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const rawSlug = req.body?.slug ? String(req.body.slug).trim() : '';
    const baseSlug = (rawSlug || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'category';
    if (!name) return res.status(400).json({ success: false, error: 'Category name is required.' });

    let slug = baseSlug;
    const [existingSlug] = await db.select().from(categories).where(eq(categories.slug, baseSlug)).limit(1);
    if (existingSlug) {
      if (rawSlug && !existingSlug.isArchived) {
        return res.status(409).json({ success: false, error: `A category with slug "${baseSlug}" already exists.` });
      }
      slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
    }

    const [created] = await db
      .insert(categories)
      .values({
        name,
        slug,
        parentId: req.body?.parentId ? Number(req.body.parentId) : null,
        description: String(req.body?.description || ''),
        imageUrl: req.body?.imageUrl ? String(req.body.imageUrl) : null,
        bannerUrl: req.body?.bannerUrl ? String(req.body.bannerUrl) : null,
        iconName: req.body?.iconName ? String(req.body.iconName) : 'sparkles',
        displayOrder: Number(req.body?.displayOrder || 0),
        showOnHomepage: req.body?.showOnHomepage !== false,
        showInNavigation: req.body?.showInNavigation !== false,
        isActive: req.body?.isActive !== false,
        isPublished: req.body?.isPublished !== false,
        isArchived: false,
        seoTitle: req.body?.seoTitle ? String(req.body.seoTitle) : `${name} | Keerthana Collections`,
        seoDescription: req.body?.seoDescription ? String(req.body.seoDescription) : String(req.body?.description || ''),
      })
      .returning();
    await logAdminAudit(req.authUser!.email, 'CREATE_CATEGORY', 'category', created.id);
    return res.status(201).json({ success: true, category: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create category.' });
  }
});

router.put('/categories/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const b = req.body || {};
    const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!existing) return res.status(404).json({ success: false, error: 'Category not found.' });

    const nextName = b.name !== undefined ? String(b.name).trim() : existing.name;
    if (!nextName) return res.status(400).json({ success: false, error: 'Category name is required.' });

    const nextSlug =
      b.slug !== undefined
        ? String(b.slug || nextName)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '')
        : existing.slug;

    const [updated] = await db
      .update(categories)
      .set({
        name: nextName,
        slug: nextSlug || existing.slug,
        parentId: b.parentId !== undefined ? (b.parentId ? Number(b.parentId) : null) : existing.parentId,
        description: b.description !== undefined ? String(b.description || '') : existing.description,
        imageUrl: b.imageUrl !== undefined ? (b.imageUrl ? String(b.imageUrl) : null) : existing.imageUrl,
        bannerUrl: b.bannerUrl !== undefined ? (b.bannerUrl ? String(b.bannerUrl) : null) : existing.bannerUrl,
        iconName: b.iconName !== undefined ? String(b.iconName || 'sparkles') : existing.iconName,
        displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : existing.displayOrder,
        showOnHomepage: b.showOnHomepage !== undefined ? Boolean(b.showOnHomepage) : existing.showOnHomepage,
        showInNavigation: b.showInNavigation !== undefined ? Boolean(b.showInNavigation) : existing.showInNavigation,
        isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
        isPublished: b.isPublished !== undefined ? Boolean(b.isPublished) : existing.isPublished,
        isArchived: b.isArchived !== undefined ? Boolean(b.isArchived) : existing.isArchived,
        seoTitle: b.seoTitle !== undefined ? String(b.seoTitle || '') : existing.seoTitle,
        seoDescription: b.seoDescription !== undefined ? String(b.seoDescription || '') : existing.seoDescription,
        draftConfig: b.isPublished === true ? null : existing.draftConfig,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, id))
      .returning();

    await logAdminAudit(req.authUser!.email, 'UPDATE_CATEGORY', 'category', id, {
      name: updated.name,
      isActive: updated.isActive,
    });
    return res.json({ success: true, category: updated });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to update category.' });
  }
});

router.delete('/categories/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [prodRef] = await db.select({ value: count() }).from(products).where(eq(products.categoryId, id));
  if (Number(prodRef?.value || 0) > 0) {
    await db.update(categories).set({ isArchived: true, isActive: false }).where(eq(categories.id, id));
    await logAdminAudit(req.authUser!.email, 'ARCHIVE_CATEGORY', 'category', id);
    return res.json({ success: true, archived: true, message: 'Category has products and was safely archived.' });
  }
  await db.delete(categories).where(eq(categories.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_CATEGORY', 'category', id);
  return res.json({ success: true, archived: false });
});

// Coupons CRUD
router.get('/coupons', async (_req, res) => {
  const list = await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  return res.json({ success: true, coupons: list });
});

router.post('/coupons', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ success: false, error: 'Coupon code is required.' });
    const [created] = await db
      .insert(coupons)
      .values({
        code,
        description: String(b.description || `${code} discount`),
        discountType: b.discountType === 'fixed' ? 'fixed' : 'percentage',
        discountValue: Number(b.discountValue || 10).toFixed(2),
        minOrderAmount: Number(b.minOrderAmount || 0).toFixed(2),
        maxDiscountAmount: b.maxDiscountAmount ? Number(b.maxDiscountAmount).toFixed(2) : null,
        usageLimit: b.usageLimit != null && Number(b.usageLimit) > 0 ? Number(b.usageLimit) : null,
        startsAt: b.startsAt ? new Date(b.startsAt) : null,
        expiresAt: b.expiresAt ? new Date(b.expiresAt) : null,
        isActive: b.isActive !== false,
      })
      .returning();
    await logAdminAudit(req.authUser!.email, 'CREATE_COUPON', 'coupon', created.code);
    return res.status(201).json({ success: true, coupon: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create coupon.' });
  }
});

router.delete('/coupons/:id', async (req: AuthRequest, res) => {
  await db.delete(coupons).where(eq(coupons.id, Number(req.params.id)));
  await logAdminAudit(req.authUser!.email, 'DELETE_COUPON', 'coupon', req.params.id);
  return res.json({ success: true });
});

// Banners & CMS
router.get('/banners', async (_req, res) => {
  const rows = await db.select().from(banners).orderBy(asc(banners.sortOrder));
  return res.json({ success: true, banners: rows });
});

router.post('/banners', async (req: AuthRequest, res) => {
  const b = req.body || {};
  const [created] = await db
    .insert(banners)
    .values({
      title: String(b.title || 'New Collection Banner'),
      subtitle: String(b.subtitle || ''),
      eyebrow: String(b.eyebrow || 'OUR EXCLUSIVE'),
      ctaLabel: String(b.ctaLabel || 'Explore Collection'),
      ctaLink: String(b.ctaLink || '/sarees'),
      placement: String(b.placement || 'hero'),
      imageUrl: b.imageUrl ? String(b.imageUrl) : null,
      dimensionsLabel: String(b.dimensionsLabel || '1200 x 600'),
      status: ['Live', 'Scheduled', 'Draft'].includes(b.status) ? b.status : 'Live',
    })
    .returning();
  await logAdminAudit(req.authUser!.email, 'CREATE_BANNER', 'banner', created.id);
  return res.status(201).json({ success: true, banner: created });
});

router.patch('/banners/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const [updated] = await db
    .update(banners)
    .set({
      title: b.title !== undefined ? String(b.title) : undefined,
      subtitle: b.subtitle !== undefined ? String(b.subtitle) : undefined,
      eyebrow: b.eyebrow !== undefined ? String(b.eyebrow) : undefined,
      ctaLabel: b.ctaLabel !== undefined ? String(b.ctaLabel) : undefined,
      ctaLink: b.ctaLink !== undefined ? String(b.ctaLink) : undefined,
      placement: b.placement !== undefined ? String(b.placement) : undefined,
      status: ['Live', 'Scheduled', 'Draft'].includes(b.status) ? b.status : undefined,
      imageUrl: b.imageUrl !== undefined ? String(b.imageUrl) : undefined,
      sortOrder: b.sortOrder !== undefined ? Number(b.sortOrder) : undefined,
      updatedAt: new Date(),
    })
    .where(eq(banners.id, id))
    .returning();
  await logAdminAudit(req.authUser!.email, 'UPDATE_BANNER', 'banner', id);
  return res.json({ success: true, banner: updated });
});

router.delete('/banners/:id', async (req: AuthRequest, res) => {
  await db.delete(banners).where(eq(banners.id, Number(req.params.id)));
  await logAdminAudit(req.authUser!.email, 'DELETE_BANNER', 'banner', req.params.id);
  return res.json({ success: true });
});

router.get('/cms', async (_req, res) => {
  const [settingsRows, pages, tests] = await Promise.all([
    db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1),
    db.select().from(contentPages).orderBy(asc(contentPages.slug)),
    db.select().from(testimonials).orderBy(desc(testimonials.createdAt)),
  ]);
  return res.json({
    success: true,
    settings: {
      ...DEFAULT_SITE_SETTINGS,
      ...((settingsRows[0]?.settingValue as Record<string, unknown>) || {}),
    },
    pages,
    testimonials: tests,
  });
});

router.put('/cms/settings', async (req: AuthRequest, res) => {
  const value = { ...DEFAULT_SITE_SETTINGS, ...(req.body || {}) };
  await db
    .insert(siteSettings)
    .values({ settingKey: 'general', settingValue: value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: siteSettings.settingKey,
      set: { settingValue: value, updatedAt: new Date() },
    });
  await logAdminAudit(req.authUser!.email, 'UPDATE_SITE_SETTINGS', 'settings', 'general');
  return res.json({ success: true, settings: value });
});

router.put('/cms/pages/:slug', async (req: AuthRequest, res) => {
  const slug = String(req.params.slug);
  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  const [updated] = await db
    .update(contentPages)
    .set({ title, content, updatedAt: new Date() })
    .where(eq(contentPages.slug, slug))
    .returning();
  await logAdminAudit(req.authUser!.email, 'UPDATE_CMS_PAGE', 'content_page', slug);
  return res.json({ success: true, page: updated });
});

// Customers (User Management), Carts List, Addresses Management
router.get('/customers', async (_req, res) => {
  const [userRows, orderRows, addrRows, cartRows, cartItemRows] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select({ userId: orders.userId, totalAmount: orders.totalAmount, orderStatus: orders.orderStatus }).from(orders),
    db.select({ userId: addresses.userId }).from(addresses),
    db.select({ id: carts.id, userId: carts.userId }).from(carts),
    db.select({ cartId: cartItems.cartId, quantity: cartItems.quantity, savedForLater: cartItems.savedForLater }).from(cartItems),
  ]);

  const orderStats = new Map<number, { count: number; totalSpent: number }>();
  for (const o of orderRows) {
    if (!o.userId) continue;
    const cur = orderStats.get(o.userId) || { count: 0, totalSpent: 0 };
    cur.count += 1;
    if (!['Cancelled', 'Refunded', 'Pending Payment'].includes(o.orderStatus)) {
      cur.totalSpent += Number(o.totalAmount);
    }
    orderStats.set(o.userId, cur);
  }

  const addrCounts = new Map<number, number>();
  for (const a of addrRows) {
    addrCounts.set(a.userId, (addrCounts.get(a.userId) || 0) + 1);
  }

  const cartUserMap = new Map<number, number>();
  for (const c of cartRows) {
    if (c.userId) cartUserMap.set(c.id, c.userId);
  }
  const cartCounts = new Map<number, number>();
  for (const ci of cartItemRows) {
    if (ci.savedForLater) continue;
    const uid = cartUserMap.get(ci.cartId);
    if (uid) cartCounts.set(uid, (cartCounts.get(uid) || 0) + ci.quantity);
  }

  return res.json({
    success: true,
    customers: userRows.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      dateOfBirth: u.dateOfBirth,
      gender: u.gender,
      role: u.role,
      loyaltyTier: u.loyaltyTier,
      rewardPoints: u.rewardPoints,
      isEmailVerified: u.isEmailVerified,
      isActive: u.isActive,
      authProvider: u.uid ? 'Google' : u.passwordHash ? 'Email' : 'Mobile OTP',
      orderCount: orderStats.get(u.id)?.count || 0,
      totalSpent: orderStats.get(u.id)?.totalSpent || 0,
      addressCount: addrCounts.get(u.id) || 0,
      cartItemCount: cartCounts.get(u.id) || 0,
      createdAt: u.createdAt,
    })),
  });
});

// GET /api/v1/admin/carts - Active & Guest Shopping Carts List
router.get('/carts', async (_req, res) => {
  try {
    const [allCarts, allItems, allUsers, allProducts, allImages] = await Promise.all([
      db.select().from(carts).orderBy(desc(carts.updatedAt)),
      db.select().from(cartItems).orderBy(asc(cartItems.createdAt)),
      db.select({ id: users.id, fullName: users.fullName, email: users.email, phone: users.phone }).from(users),
      db.select().from(products),
      db.select().from(productImages).orderBy(asc(productImages.sortOrder)),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const prodMap = new Map(allProducts.map((p) => [p.id, p]));
    const imgMap = new Map<number, string>();
    for (const img of allImages) {
      if (!imgMap.has(img.productId)) imgMap.set(img.productId, img.imageUrl);
    }

    const itemsByCart = new Map<number, any[]>();
    for (const ci of allItems) {
      const prod = prodMap.get(ci.productId);
      if (!prod) continue;
      const unitPrice = Number(prod.sellingPrice);
      const arr = itemsByCart.get(ci.cartId) || [];
      arr.push({
        id: ci.id,
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        slug: prod.slug,
        fabricType: prod.fabricType,
        color: prod.color,
        variantLabel: ci.variantLabel,
        quantity: ci.quantity,
        savedForLater: ci.savedForLater,
        unitPrice,
        lineTotal: unitPrice * ci.quantity,
        primaryImage: imgMap.get(prod.id) || null,
        createdAt: ci.createdAt,
      });
      itemsByCart.set(ci.cartId, arr);
    }

    const mappedCarts = allCarts
      .map((c) => {
        const items = itemsByCart.get(c.id) || [];
        const activeItems = items.filter((i) => !i.savedForLater);
        const savedItems = items.filter((i) => i.savedForLater);
        const owner = c.userId ? userMap.get(c.userId) : null;
        return {
          id: c.id,
          userId: c.userId,
          sessionToken: c.sessionToken,
          isGuest: !c.userId,
          customerName: owner?.fullName || 'Guest Shopper',
          customerEmail: owner?.email || null,
          customerPhone: owner?.phone || null,
          couponCode: c.couponCode,
          giftNote: c.giftNote,
          itemCount: activeItems.reduce((s, i) => s + i.quantity, 0),
          savedCount: savedItems.reduce((s, i) => s + i.quantity, 0),
          subtotal: activeItems.reduce((s, i) => s + i.lineTotal, 0),
          items,
          updatedAt: c.updatedAt,
        };
      })
      .filter((c) => c.items.length > 0 || Boolean(c.couponCode) || Boolean(c.giftNote));

    return res.json({ success: true, carts: mappedCarts });
  } catch (err) {
    console.error('Admin carts error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load carts list.' });
  }
});

router.delete('/carts/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await db.delete(carts).where(eq(carts.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_CART', 'cart', id);
  return res.json({ success: true });
});

// GET /api/v1/admin/addresses - Saved Customer Addresses & Order Delivery Addresses
router.get('/addresses', async (_req, res) => {
  try {
    const [addrRows, userRows, orderRows] = await Promise.all([
      db.select().from(addresses).orderBy(desc(addresses.createdAt)),
      db.select({ id: users.id, fullName: users.fullName, email: users.email, phone: users.phone }).from(users),
      db.select().from(orders).orderBy(desc(orders.createdAt)),
    ]);
    const userMap = new Map(userRows.map((u) => [u.id, u]));

    const savedAddresses = addrRows.map((a) => {
      const owner = userMap.get(a.userId);
      return {
        ...a,
        userName: owner?.fullName || a.fullName,
        userEmail: owner?.email || null,
        userPhone: owner?.phone || a.phone,
      };
    });

    const orderAddresses = orderRows.map((o) => {
      const owner = o.userId ? userMap.get(o.userId) : null;
      return {
        orderId: o.id,
        orderNumber: o.orderNumber,
        userId: o.userId,
        customerName: o.customerName,
        email: o.guestEmail || owner?.email || null,
        phone: o.guestPhone || owner?.phone || (o.shippingAddressJson as any)?.phone || null,
        orderStatus: o.orderStatus,
        paymentMethod: o.paymentMethod,
        totalAmount: Number(o.totalAmount),
        shippingAddress: o.shippingAddressJson,
        billingAddress: o.billingAddressJson,
        createdAt: o.createdAt,
      };
    });

    return res.json({ success: true, savedAddresses, orderAddresses });
  } catch (err) {
    console.error('Admin addresses error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load addresses.' });
  }
});

router.delete('/addresses/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await db.delete(addresses).where(eq(addresses.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_ADDRESS', 'address', id);
  return res.json({ success: true });
});

router.get('/messages', async (_req, res) => {
  const list = await db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt));
  return res.json({ success: true, messages: list });
});

router.patch('/messages/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const adminReply = String(req.body?.adminReply || '').trim();
  const status = ['Open', 'In Progress', 'Resolved'].includes(req.body?.status)
    ? req.body.status
    : 'Resolved';
  const [previous] = await db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
  if (!previous) return res.status(404).json({ success: false, error: 'Support ticket not found.' });

  const [updated] = await db
    .update(supportTickets)
    .set({ adminReply, status, updatedAt: new Date() })
    .where(eq(supportTickets.id, id))
    .returning();
  await logAdminAudit(req.authUser!.email, 'REPLY_SUPPORT_TICKET', 'support_ticket', id);

  if (updated.userId && adminReply && adminReply !== previous.adminReply) {
    const rendered = await renderNotificationTemplate(
      'support_replied',
      { subject: updated.subject },
      `Support Update: ${updated.subject}`,
      `Our concierge team replied: ${adminReply.slice(0, 140)}`
    );
    await notifyCustomer({
      userId: updated.userId,
      eventType: 'support_replied',
      category: 'account_updates',
      title: rendered.title,
      message: rendered.message,
      entityType: 'support_ticket',
      entityId: updated.id,
      destinationUrl: '/account/support',
      dedupKey: `support-reply:${updated.id}:${status}:${adminReply.slice(0, 24)}`,
      bypassPreference: true,
    });
  }

  if (updated.customerEmail && adminReply && adminReply !== previous.adminReply) {
    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await queueTemplateEmail({
      recipient: updated.customerEmail,
      userId: updated.userId,
      eventRuleKey: 'support_ticket_reply',
      templateKey: 'order_status_shipping',
      category: 'transactional',
      eventKey: `support-reply-email-${updated.id}-${Date.now()}`,
      vars: {
        customerName: updated.customerName,
        orderNumber: updated.orderNumber || `Ticket #${updated.id}`,
        orderStatus: status || 'Replied',
        carrier: 'Keerthana Concierge Desk',
        trackingNumber: `TKT-${updated.id}`,
        estimatedLocation: 'Bengaluru Concierge Studio',
        statusNote: adminReply,
        trackingUrl: `${appUrl}/account/support`,
      },
      fallbackSubject: `Support Reply: ${updated.subject}`,
      fallbackText: `Hello ${updated.customerName},\n\nOur concierge team replied to your ticket (${updated.subject}):\n${adminReply}`,
    }).catch(() => {});
  }

  return res.json({ success: true, message: updated });
});

router.get('/returns', async (_req, res) => {
  const rows = await db
    .select({ req: returnRequests, orderNumber: orders.orderNumber, customerName: orders.customerName })
    .from(returnRequests)
    .innerJoin(orders, eq(returnRequests.orderId, orders.id))
    .orderBy(desc(returnRequests.createdAt));
  return res.json({
    success: true,
    returns: rows.map((r) => ({ ...r.req, orderNumber: r.orderNumber, customerName: r.customerName })),
  });
});

router.patch('/returns/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || 'Return Approved');
  const [previous] = await db.select().from(returnRequests).where(eq(returnRequests.id, id)).limit(1);
  if (!previous) return res.status(404).json({ success: false, error: 'Return request not found.' });

  const [updated] = await db
    .update(returnRequests)
    .set({ status, updatedAt: new Date() })
    .where(eq(returnRequests.id, id))
    .returning();
  if (updated) {
    const [ord] = await db
      .update(orders)
      .set({
        orderStatus: status,
        refundStatus: status === 'Refunded' || status === 'Refund Initiated' ? status : 'None',
      })
      .where(eq(orders.id, updated.orderId))
      .returning();

    if (updated.userId && previous.status !== status) {
      const evKey = status.includes('Refund') ? 'refund_updated' : 'return_approved';
      const rendered = await renderNotificationTemplate(
        evKey,
        { orderNumber: ord?.orderNumber || String(updated.orderId), orderStatus: status },
        `Return Update for #${ord?.orderNumber || updated.orderId}`,
        `Your return request status has been updated to ${status}.`
      );
      await notifyCustomer({
        userId: updated.userId,
        eventType: evKey,
        category: 'order_updates',
        priority: 'high',
        title: rendered.title,
        message: rendered.message,
        entityType: 'return_request',
        entityId: updated.id,
        destinationUrl: '/account/returns',
        dedupKey: `return:${updated.id}:${status}`,
        bypassPreference: true,
      });

      const [retUser] = await db.select().from(users).where(eq(users.id, updated.userId)).limit(1);
      if (retUser?.email) {
        const appUrl = process.env.APP_URL || 'http://localhost:5000';
        const isRefund = status.includes('Refund');
        await queueTemplateEmail({
          recipient: retUser.email,
          userId: retUser.id,
          eventRuleKey: isRefund ? 'refund_processed' : 'return_approved_rejected',
          templateKey: 'order_status_shipping',
          category: 'transactional',
          eventKey: `return-email-${updated.id}-${status}-${Date.now()}`,
          vars: {
            customerName: retUser.fullName,
            orderNumber: ord?.orderNumber || String(updated.orderId),
            orderStatus: status,
            carrier: 'Keerthana Returns & Refunds',
            trackingNumber: `RET-${updated.id}`,
            estimatedLocation: 'Bengaluru Fulfillment Center',
            statusNote: rendered.message,
            trackingUrl: `${appUrl}/account/returns`,
          },
          fallbackSubject: rendered.title,
          fallbackText: rendered.message,
        }).catch(() => {});
      }
    }
  }
  await logAdminAudit(req.authUser!.email, 'UPDATE_RETURN_STATUS', 'return_request', id, { status });
  return res.json({ success: true, returnRequest: updated });
});

router.get('/reviews', async (_req, res) => {
  const [rows, userRows] = await Promise.all([
    db
      .select({ review: reviews, productName: products.name })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .orderBy(desc(reviews.createdAt)),
    db.select({ id: users.id, email: users.email, fullName: users.fullName }).from(users),
  ]);
  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const comboMap = new Map<string, { userId: number; productId: number; productName: string; customerName: string; customerEmail: string; count: number }>();

  for (const r of rows) {
    if (!r.review.userId) continue;
    const key = `${r.review.userId}:${r.review.productId}`;
    const u = userMap.get(r.review.userId);
    const cur = comboMap.get(key) || {
      userId: r.review.userId,
      productId: r.review.productId,
      productName: r.productName,
      customerName: u?.fullName || r.review.authorName,
      customerEmail: u?.email || '',
      count: 0,
    };
    cur.count += 1;
    comboMap.set(key, cur);
  }

  const exceededReport = Array.from(comboMap.values()).filter((c) => c.count > 3);

  return res.json({
    success: true,
    reviews: rows.map((r) => ({ ...r.review, productName: r.productName })),
    exceededReport,
  });
});

router.get('/audit-logs', async (_req, res) => {
  const logs = await db
    .select()
    .from(adminAuditLogs)
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(50);
  return res.json({ success: true, logs });
});

export default router;
