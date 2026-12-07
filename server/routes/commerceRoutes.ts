import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  addresses,
  cartItems,
  carts,
  categories,
  coupons,
  inventoryTransactions,
  invoices,
  notifications,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  productImages,
  products,
  productVariants,
  returnRequests,
  shipments,
  siteSettings,
  supportTickets,
  wishlistItems,
} from '../../src/db/schema.ts';
import { AuthRequest, optionalAuth, requireAuth } from '../middleware/auth.ts';
import { DEFAULT_SITE_SETTINGS } from '../services/seedService.ts';
import { queueOrderEmail, queueTemplateEmail } from '../services/emailService.ts';
import { createRazorpayOrder, getRazorpayConfig } from '../services/razorpayService.ts';
import {
  calculateShipping,
  ensureDefaultShippingSettings,
  fromPaise,
  toPaise,
} from '../services/shippingService.ts';
import {
  notifyAdmin,
  notifyCustomer,
  renderNotificationTemplate,
} from '../services/notificationService.ts';
import {
  createOrderAccessToken,
  normalizeIndianState,
  sanitizeOrderHistoryNote,
  verifyOrderAccessToken,
} from '../utils/addressUtils.ts';
import { getProductStatsMap } from '../utils/productStats.ts';

const router = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
      cb(null, `aarini_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error('Only PDF, PNG, JPG, and WEBP files are accepted.'));
  },
});

async function getSettings() {
  const [row] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.settingKey, 'general'))
    .limit(1);
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...((row?.settingValue as Record<string, unknown>) || {}),
  };
}

async function resolveOrCreateCart(req: AuthRequest) {
  const sessionToken = String(req.headers['x-cart-session'] || '').trim() || 'guest-default';
  if (req.authUser) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.userId, req.authUser.id))
      .limit(1);

    const [guestCart] = await db
      .select()
      .from(carts)
      .where(and(eq(carts.sessionToken, sessionToken), isNull(carts.userId)))
      .limit(1);

    if (existing) {
      if (guestCart && guestCart.id !== existing.id) {
        const guestItems = await db.select().from(cartItems).where(eq(cartItems.cartId, guestCart.id));
        if (guestItems.length > 0) {
          const userItems = await db.select().from(cartItems).where(eq(cartItems.cartId, existing.id));
          const prodIds = Array.from(new Set(guestItems.map((i) => i.productId)));
          const prodRows = prodIds.length > 0 ? await db.select().from(products).where(inArray(products.id, prodIds)) : [];
          const stockMap = new Map(prodRows.map((p) => [p.id, p.stockQuantity]));

          for (const gItem of guestItems) {
            const match = userItems.find(
              (u) =>
                u.productId === gItem.productId &&
                (u.variantLabel || null) === (gItem.variantLabel || null) &&
                u.savedForLater === gItem.savedForLater
            );
            const maxStock = Math.max(1, stockMap.get(gItem.productId) ?? 10);
            if (match) {
              const mergedQty = Math.min(maxStock, match.quantity + gItem.quantity);
              await db.update(cartItems).set({ quantity: mergedQty }).where(eq(cartItems.id, match.id));
            } else {
              await db.update(cartItems).set({ cartId: existing.id }).where(eq(cartItems.id, gItem.id));
            }
          }
        }
        const updates: Partial<typeof carts.$inferInsert> = { updatedAt: new Date() };
        if (!existing.couponCode && guestCart.couponCode) updates.couponCode = guestCart.couponCode;
        if (!existing.giftNote && guestCart.giftNote) updates.giftNote = guestCart.giftNote;
        await db.update(carts).set(updates).where(eq(carts.id, existing.id));
        await db.delete(carts).where(eq(carts.id, guestCart.id));
      }
      return existing;
    }

    if (guestCart) {
      const [claimed] = await db
        .update(carts)
        .set({ userId: req.authUser.id, updatedAt: new Date() })
        .where(eq(carts.id, guestCart.id))
        .returning();
      return claimed;
    }

    const [created] = await db
      .insert(carts)
      .values({ userId: req.authUser.id, sessionToken })
      .returning();
    return created;
  }

  const [existing] = await db
    .select()
    .from(carts)
    .where(eq(carts.sessionToken, sessionToken))
    .limit(1);
  if (existing) return existing;

  const [created] = await db.insert(carts).values({ sessionToken }).returning();
  return created;
}

async function buildSummaryFromLineItems(
  rows: { item: { id: number; quantity: number; variantLabel: string | null; savedForLater: boolean }; product: typeof products.$inferSelect }[],
  opts: {
    cartId: number;
    couponCode?: string | null;
    giftNote?: string | null;
    deliveryMethod?: string;
    stateOrPincode?: string | null;
  }
) {
  const deliveryMethod = opts.deliveryMethod || 'Standard Delivery';
  const stateOrPincode = opts.stateOrPincode;
  const prodIds = rows.map((r) => r.product.id);
  const [imgs, varRows, activeCoupons] = await Promise.all([
    prodIds.length > 0
      ? db
          .select()
          .from(productImages)
          .where(inArray(productImages.productId, prodIds))
          .orderBy(asc(productImages.sortOrder))
      : Promise.resolve([]),
    prodIds.length > 0
      ? db.select().from(productVariants).where(inArray(productVariants.productId, prodIds))
      : Promise.resolve([]),
    db.select().from(coupons).where(eq(coupons.isActive, true)).orderBy(asc(coupons.minOrderAmount)),
  ]);
  const imgMap = new Map<number, string>();
  for (const i of imgs) {
    if (!imgMap.has(i.productId)) imgMap.set(i.productId, i.imageUrl);
  }
  const variantMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
  for (const v of varRows) {
    const arr = variantMap.get(v.productId) || [];
    arr.push(v);
    variantMap.set(v.productId, arr);
  }

  const mapped = rows.map(({ item, product }) => {
    const pVars = variantMap.get(product.id) || [];
    const defaultLegacyLabel = `${product.sareeLength} • ${product.blouseAvailable ? 'With Blouse' : 'No Blouse'}`;
    const matchedVar = item.variantLabel
      ? pVars.find(
          (v) =>
            `${v.sareeLength} • ${v.blouseOption}` === item.variantLabel ||
            v.sareeLength === item.variantLabel
        )
      : null;
    const variantDeltaPaise = matchedVar ? toPaise(matchedVar.priceDelta) : 0;
    const unitPricePaise = toPaise(product.sellingPrice) + variantDeltaPaise;
    const regularUnitPricePaise = Math.max(unitPricePaise, toPaise(product.regularPrice) + variantDeltaPaise);
    const lineTotalPaise = unitPricePaise * item.quantity;

    let unavailableReason: string | null = null;
    if (product.status !== 'published') {
      unavailableReason = 'This saree is currently unavailable.';
    } else if (product.stockQuantity <= 0) {
      unavailableReason = 'Currently out of stock.';
    } else if (item.quantity > product.stockQuantity) {
      unavailableReason = `Only ${product.stockQuantity} left in stock.`;
    } else if (
      item.variantLabel &&
      pVars.length > 0 &&
      !matchedVar &&
      item.variantLabel !== defaultLegacyLabel
    ) {
      unavailableReason = 'Selected finishing option is unavailable. Please choose an available option.';
    }

    return {
      id: item.id,
      productId: product.id,
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      fabricType: product.fabricType,
      color: product.color,
      sareeLength: product.sareeLength,
      blouseAvailable: Boolean(product.blouseAvailable),
      blouseLength: product.blouseLength,
      productStatus: product.status,
      variantLabel: item.variantLabel || defaultLegacyLabel,
      availableVariants: pVars.map((v) => ({
        id: v.id,
        productId: v.productId,
        sku: v.sku,
        sareeLength: v.sareeLength,
        blouseOption: v.blouseOption,
        colorVariant: v.colorVariant,
        priceDelta: Number(v.priceDelta),
        stockQuantity: v.stockQuantity,
      })),
      quantity: item.quantity,
      savedForLater: item.savedForLater,
      stockQuantity: product.stockQuantity,
      unitPrice: fromPaise(unitPricePaise),
      regularPrice: fromPaise(regularUnitPricePaise),
      lineTotal: fromPaise(lineTotalPaise),
      unavailableReason,
      primaryImage: imgMap.get(product.id) || null,
    };
  });

  const activeItems = mapped.filter((i) => !i.savedForLater);
  const savedItems = mapped.filter((i) => i.savedForLater);
  const subtotalPaise = activeItems.reduce((s, i) => s + toPaise(i.lineTotal), 0);
  const originalSubtotalPaise = activeItems.reduce(
    (s, i) => s + toPaise(i.regularPrice) * i.quantity,
    0
  );
  const productDiscountPaise = Math.max(0, originalSubtotalPaise - subtotalPaise);
  const subtotal = fromPaise(subtotalPaise);
  const originalSubtotal = fromPaise(originalSubtotalPaise);
  const productDiscountAmount = fromPaise(productDiscountPaise);
  const itemCount = activeItems.reduce((s, i) => s + i.quantity, 0);
  const hasInvalidItems = activeItems.some((i) => Boolean(i.unavailableReason));

  const now = new Date();
  const validCouponsList = activeCoupons.filter(
    (c) =>
      c.isActive &&
      (!c.startsAt || new Date(c.startsAt) <= now) &&
      (!c.expiresAt || new Date(c.expiresAt) >= now) &&
      (c.usageLimit === null || c.usageLimit === undefined || c.usedCount < c.usageLimit)
  );
  const availableCoupons = validCouponsList.map((c) => {
    const minOrderAmount = Number(c.minOrderAmount || 0);
    const isEligible = subtotalPaise > 0 && subtotalPaise >= toPaise(minOrderAmount);
    return {
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: Number(c.discountValue),
      minOrderAmount,
      maxDiscountAmount: c.maxDiscountAmount != null ? Number(c.maxDiscountAmount) : null,
      expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString() : null,
      isEligible,
      amountNeeded: isEligible ? 0 : fromPaise(Math.max(0, toPaise(minOrderAmount) - subtotalPaise)),
    };
  });

  let discountPaise = 0;
  let appliedCoupon: { code: string; description: string | null } | null = null;
  let couponNotice: string | null = null;
  if (opts.couponCode && subtotalPaise > 0) {
    const requestedCode = opts.couponCode.toUpperCase();
    const cp = validCouponsList.find((c) => c.code === requestedCode);
    if (!cp) {
      couponNotice = `Coupon ${requestedCode} has expired or is no longer active.`;
    } else if (subtotalPaise < toPaise(cp.minOrderAmount)) {
      couponNotice = `Add ₹${fromPaise(toPaise(cp.minOrderAmount) - subtotalPaise).toLocaleString('en-IN')} more to apply ${cp.code}.`;
    } else {
      if (cp.discountType === 'fixed') {
        discountPaise = Math.min(subtotalPaise, toPaise(cp.discountValue));
      } else {
        discountPaise = Math.round((subtotalPaise * Number(cp.discountValue)) / 100);
        if (cp.maxDiscountAmount) {
          discountPaise = Math.min(discountPaise, toPaise(cp.maxDiscountAmount));
        }
      }
      appliedCoupon = { code: cp.code, description: cp.description };
    }
  }

  const shippingCalc = await calculateShipping({
    itemsSubtotal: subtotal,
    discountAmount: fromPaise(discountPaise),
    itemCount: activeItems.length,
    deliveryMethod,
    stateOrPincode,
  });

  return {
    id: opts.cartId,
    items: activeItems,
    savedItems,
    itemCount,
    originalSubtotal,
    productDiscountAmount,
    subtotal: shippingCalc.merchandiseSubtotal,
    discountAmount: shippingCalc.discountAmount,
    totalSavings: fromPaise(productDiscountPaise + toPaise(shippingCalc.discountAmount)),
    eligibleShippingSubtotal: shippingCalc.eligibleShippingSubtotal,
    shippingFee: shippingCalc.shippingCharge,
    taxAmount: shippingCalc.taxAmount,
    totalAmount: shippingCalc.finalOrderTotal,
    freeShippingThreshold: shippingCalc.freeShippingThreshold,
    freeShippingEnabled: shippingCalc.freeShippingEnabled,
    freeShippingAvailable: shippingCalc.freeShippingAvailable,
    freeShippingQualified: shippingCalc.freeShippingQualified,
    remainingForFreeShipping: shippingCalc.remainingForFreeShipping,
    progressPercent: shippingCalc.progressPercent,
    shippingMessage: shippingCalc.shippingMessage,
    matchedZoneName: shippingCalc.matchedZoneName,
    shippingDetails: shippingCalc,
    couponCode: appliedCoupon?.code || null,
    couponDescription: appliedCoupon?.description || null,
    couponNotice,
    availableCoupons,
    hasInvalidItems,
    giftNote: opts.giftNote || '',
  };
}

async function resolveBuyNowRows(buyNowItem: { productId?: unknown; quantity?: unknown; variantLabel?: unknown }) {
  const productId = Number(buyNowItem?.productId);
  const quantity = Math.max(1, Math.min(10, Number(buyNowItem?.quantity || 1)));
  if (!Number.isFinite(productId) || productId <= 0) return null;
  const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!product || product.status !== 'published') return null;
  return [
    {
      item: {
        id: -productId,
        quantity,
        variantLabel: buyNowItem?.variantLabel ? String(buyNowItem.variantLabel) : null,
        savedForLater: false,
      },
      product,
    },
  ];
}

async function buildCartSummary(
  cart: typeof carts.$inferSelect,
  deliveryMethod = 'Standard Delivery',
  stateOrPincode?: string | null
) {
  const rows = await db
    .select({ item: cartItems, product: products })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(eq(cartItems.cartId, cart.id))
    .orderBy(asc(cartItems.createdAt));

  return buildSummaryFromLineItems(rows, {
    cartId: cart.id,
    couponCode: cart.couponCode,
    giftNote: cart.giftNote,
    deliveryMethod,
    stateOrPincode,
  });
}

// Cart Routes
router.get('/cart', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await resolveOrCreateCart(req);
    const deliveryMethod = String(req.query.deliveryMethod || 'Standard Delivery');
    const stateOrPincode = req.query.stateOrPincode ? String(req.query.stateOrPincode) : null;
    const summary = await buildCartSummary(cart, deliveryMethod, stateOrPincode);
    return res.json({ success: true, cart: summary });
  } catch (err) {
    console.error('Get cart error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load shopping cart.' });
  }
});

router.post('/checkout/calculate', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await resolveOrCreateCart(req);
    const deliveryMethod = String(req.body?.deliveryMethod || 'Standard Delivery');
    const stateOrPincode = String(req.body?.pincode || req.body?.state || '').trim() || null;
    const buyNowInput = req.body?.buyNowItem;
    if (buyNowInput && typeof buyNowInput === 'object') {
      const rows = await resolveBuyNowRows(buyNowInput);
      if (!rows) {
        return res.status(404).json({ success: false, error: 'Selected Buy Now saree was not found.' });
      }
      const couponOverride = req.body?.couponCode !== undefined ? (req.body.couponCode ? String(req.body.couponCode) : null) : cart.couponCode;
      const summary = await buildSummaryFromLineItems(rows, {
        cartId: cart.id,
        couponCode: couponOverride,
        giftNote: cart.giftNote,
        deliveryMethod,
        stateOrPincode,
      });
      return res.json({ success: true, cart: summary, calculation: summary.shippingDetails });
    }
    const summary = await buildCartSummary(cart, deliveryMethod, stateOrPincode);
    return res.json({ success: true, cart: summary, calculation: summary.shippingDetails });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to calculate shipping totals.' });
  }
});

router.post('/cart/items', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    const quantity = Math.max(1, Math.min(10, Number(req.body?.quantity || 1)));
    const variantLabel = req.body?.variantLabel ? String(req.body.variantLabel) : null;

    const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!product || product.status !== 'published') {
      return res.status(404).json({ success: false, error: 'Saree is currently unavailable.' });
    }
    if (product.stockQuantity < quantity) {
      return res.status(400).json({ success: false, error: `Only ${product.stockQuantity} left in stock.` });
    }

    const cart = await resolveOrCreateCart(req);
    const variantCond = variantLabel
      ? eq(cartItems.variantLabel, variantLabel)
      : isNull(cartItems.variantLabel);
    const existing = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.productId, productId), eq(cartItems.savedForLater, false), variantCond))
      .limit(1);

    if (existing.length > 0) {
      if (existing[0].quantity >= product.stockQuantity) {
        return res.status(400).json({
          success: false,
          error: `Only ${product.stockQuantity} left in stock — maximum quantity already in bag.`,
        });
      }
      const nextQty = Math.min(product.stockQuantity, existing[0].quantity + quantity);
      await db
        .update(cartItems)
        .set({ quantity: nextQty })
        .where(eq(cartItems.id, existing[0].id));
    } else {
      await db.insert(cartItems).values({
        cartId: cart.id,
        productId,
        quantity,
        variantLabel,
        savedForLater: false,
      });
    }

    const summary = await buildCartSummary(cart);
    return res.json({ success: true, cart: summary });
  } catch (err) {
    console.error('Add to cart error:', err);
    return res.status(500).json({ success: false, error: 'Unable to add item to cart.' });
  }
});

router.patch('/cart/items/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const cart = await resolveOrCreateCart(req);
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cart.id)))
      .limit(1);
    if (!existing) return res.status(404).json({ success: false, error: 'Cart item not found.' });

    const [prod] = await db.select().from(products).where(eq(products.id, existing.productId)).limit(1);
    let notice: string | null = null;
    let targetItemId = itemId;
    let targetVariant = existing.variantLabel;
    let targetSaved = existing.savedForLater;

    if (req.body?.variantLabel !== undefined) {
      const nextVariant = req.body.variantLabel ? String(req.body.variantLabel).trim() : null;
      const pVars = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, existing.productId));
      if (pVars.length > 0 && nextVariant) {
        const valid = pVars.some(
          (v) => `${v.sareeLength} • ${v.blouseOption}` === nextVariant || v.sareeLength === nextVariant
        );
        if (!valid) {
          return res.status(400).json({ success: false, error: 'Selected finishing option is unavailable.' });
        }
      }
      targetVariant = nextVariant;
      const variantCond = nextVariant ? eq(cartItems.variantLabel, nextVariant) : isNull(cartItems.variantLabel);
      const [duplicate] = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.cartId, cart.id),
            eq(cartItems.productId, existing.productId),
            eq(cartItems.savedForLater, existing.savedForLater),
            variantCond
          )
        )
        .limit(1);

      if (duplicate && duplicate.id !== itemId) {
        const mergedQty = Math.min(Math.max(1, prod?.stockQuantity || 10), duplicate.quantity + existing.quantity);
        await db.update(cartItems).set({ quantity: mergedQty }).where(eq(cartItems.id, duplicate.id));
        await db.delete(cartItems).where(eq(cartItems.id, itemId));
        targetItemId = duplicate.id;
      } else {
        await db.update(cartItems).set({ variantLabel: nextVariant }).where(eq(cartItems.id, itemId));
      }
    }

    if (req.body?.savedForLater !== undefined) {
      const nextSaved = Boolean(req.body.savedForLater);
      if (!nextSaved) {
        if (!prod || prod.status !== 'published' || prod.stockQuantity <= 0) {
          return res.status(400).json({
            success: false,
            error: 'This saree is currently out of stock or unavailable.',
          });
        }
        const safeMoveQty = Math.min(existing.quantity, prod.stockQuantity);
        if (safeMoveQty < existing.quantity) {
          notice = `Quantity adjusted to ${safeMoveQty} based on available stock.`;
        }
        const variantCond = targetVariant ? eq(cartItems.variantLabel, targetVariant) : isNull(cartItems.variantLabel);
        const [existingActive] = await db
          .select()
          .from(cartItems)
          .where(
            and(
              eq(cartItems.cartId, cart.id),
              eq(cartItems.productId, existing.productId),
              eq(cartItems.savedForLater, false),
              variantCond
            )
          )
          .limit(1);
        if (existingActive && existingActive.id !== targetItemId) {
          const combined = Math.min(prod.stockQuantity, existingActive.quantity + safeMoveQty);
          await db.update(cartItems).set({ quantity: combined }).where(eq(cartItems.id, existingActive.id));
          await db.delete(cartItems).where(eq(cartItems.id, targetItemId));
          targetItemId = existingActive.id;
        } else {
          await db
            .update(cartItems)
            .set({ savedForLater: false, quantity: safeMoveQty })
            .where(eq(cartItems.id, targetItemId));
        }
      } else {
        await db.update(cartItems).set({ savedForLater: true }).where(eq(cartItems.id, targetItemId));
      }
      targetSaved = nextSaved;
    }

    if (req.body?.quantity !== undefined && !targetSaved) {
      const qty = Number(req.body.quantity);
      if (qty <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, targetItemId));
      } else {
        if (!prod || prod.status !== 'published' || prod.stockQuantity <= 0) {
          return res.status(400).json({ success: false, error: 'This saree is currently out of stock.' });
        }
        const safeQty = Math.min(prod.stockQuantity, qty);
        if (qty > prod.stockQuantity) {
          notice = `Only ${prod.stockQuantity} available in stock.`;
        }
        await db.update(cartItems).set({ quantity: safeQty }).where(eq(cartItems.id, targetItemId));
      }
    } else if (req.body?.quantity !== undefined) {
      const qty = Number(req.body.quantity);
      if (qty <= 0) await db.delete(cartItems).where(eq(cartItems.id, targetItemId));
      else await db.update(cartItems).set({ quantity: qty }).where(eq(cartItems.id, targetItemId));
    }

    const summary = await buildCartSummary(cart);
    return res.json({ success: true, cart: summary, notice });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to update cart item.' });
  }
});

router.delete('/cart/items/:id', optionalAuth, async (req: AuthRequest, res) => {
  const cart = await resolveOrCreateCart(req);
  await db
    .delete(cartItems)
    .where(and(eq(cartItems.id, Number(req.params.id)), eq(cartItems.cartId, cart.id)));
  const summary = await buildCartSummary(cart);
  return res.json({ success: true, cart: summary });
});

router.delete('/cart/clear', optionalAuth, async (req: AuthRequest, res) => {
  const cart = await resolveOrCreateCart(req);
  await db.delete(cartItems).where(and(eq(cartItems.cartId, cart.id), eq(cartItems.savedForLater, false)));
  await db.update(carts).set({ couponCode: null, updatedAt: new Date() }).where(eq(carts.id, cart.id));
  const summary = await buildCartSummary(cart);
  return res.json({ success: true, cart: summary });
});

router.post('/cart/coupon', optionalAuth, async (req: AuthRequest, res) => {
  const cart = await resolveOrCreateCart(req);
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) {
    await db.update(carts).set({ couponCode: null }).where(eq(carts.id, cart.id));
    const summary = await buildCartSummary({ ...cart, couponCode: null });
    return res.json({ success: true, message: 'Coupon removed.', cart: summary });
  }

  const [cp] = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, code), eq(coupons.isActive, true)))
    .limit(1);
  const now = new Date();
  const couponValid =
    cp &&
    (!cp.startsAt || new Date(cp.startsAt) <= now) &&
    (!cp.expiresAt || new Date(cp.expiresAt) >= now) &&
    (cp.usageLimit === null || cp.usageLimit === undefined || cp.usedCount < cp.usageLimit);
  if (!couponValid) {
    return res.status(400).json({ success: false, error: 'Coupon code is invalid, expired, or usage limit reached.' });
  }

  const preCheck = await buildCartSummary(cart);
  if (preCheck.subtotal < Number(cp.minOrderAmount)) {
    return res.status(400).json({
      success: false,
      error: `Minimum order of ₹${Number(cp.minOrderAmount).toLocaleString('en-IN')} required for ${cp.code}.`,
    });
  }

  await db.update(carts).set({ couponCode: cp.code, updatedAt: new Date() }).where(eq(carts.id, cart.id));
  const summary = await buildCartSummary({ ...cart, couponCode: cp.code });
  return res.json({ success: true, message: `Coupon ${cp.code} applied!`, cart: summary });
});

router.patch('/cart/gift-note', optionalAuth, async (req: AuthRequest, res) => {
  const cart = await resolveOrCreateCart(req);
  const giftNote = String(req.body?.giftNote || '').slice(0, 300);
  await db.update(carts).set({ giftNote, updatedAt: new Date() }).where(eq(carts.id, cart.id));
  const summary = await buildCartSummary({ ...cart, giftNote });
  return res.json({ success: true, cart: summary });
});

async function syncWishlistOwner(req: AuthRequest) {
  const sessionToken = String(req.headers['x-cart-session'] || '').trim() || 'guest-default';
  if (req.authUser) {
    // Merge any guest wishlist items into authenticated user's wishlist
    const guestRows = await db
      .select()
      .from(wishlistItems)
      .where(eq(wishlistItems.sessionToken, sessionToken));
    if (guestRows.length > 0) {
      const userRows = await db
        .select({ productId: wishlistItems.productId })
        .from(wishlistItems)
        .where(eq(wishlistItems.userId, req.authUser.id));
      const existingProductIds = new Set(userRows.map((r) => r.productId));
      for (const g of guestRows) {
        if (existingProductIds.has(g.productId)) {
          await db.delete(wishlistItems).where(eq(wishlistItems.id, g.id));
        } else {
          await db
            .update(wishlistItems)
            .set({ userId: req.authUser.id, sessionToken: null })
            .where(eq(wishlistItems.id, g.id));
          existingProductIds.add(g.productId);
        }
      }
    }
    return { userId: req.authUser.id, sessionToken: null as string | null };
  }
  return { userId: null as number | null, sessionToken };
}

// Dynamic Wishlist Routes (works for both signed-in users and guests, with auto-merge on login)
router.get('/wishlist', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const owner = await syncWishlistOwner(req);
    const whereClause = owner.userId
      ? eq(wishlistItems.userId, owner.userId)
      : eq(wishlistItems.sessionToken, owner.sessionToken!);

    const rows = await db
      .select({ item: wishlistItems, product: products })
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .where(and(whereClause, eq(products.status, 'published')))
      .orderBy(desc(wishlistItems.createdAt));

    const ids = rows.map((r) => r.product.id);
    const [imgs, catRows, varRows, statsMap] = await Promise.all([
      ids.length > 0
        ? db
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, ids))
            .orderBy(asc(productImages.sortOrder))
        : [],
      db.select().from(categories),
      ids.length > 0
        ? db.select().from(productVariants).where(inArray(productVariants.productId, ids))
        : [],
      getProductStatsMap(ids),
    ]);
    const imgMap = new Map<number, string>();
    for (const i of imgs) {
      if (!imgMap.has(i.productId)) imgMap.set(i.productId, i.imageUrl);
    }
    const catMap = new Map(catRows.map((c) => [c.id, c]));
    const varMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    for (const v of varRows) {
      const arr = varMap.get(v.productId) || [];
      arr.push(v);
      varMap.set(v.productId, arr);
    }

    return res.json({
      success: true,
      items: rows.map((r) => {
        const cat = r.product.categoryId ? catMap.get(r.product.categoryId) : null;
        const st = statsMap.get(r.product.id);
        return {
          id: r.item.id,
          productId: r.product.id,
          createdAt: r.item.createdAt,
          product: {
            ...r.product,
            regularPrice: Number(r.product.regularPrice),
            sellingPrice: Number(r.product.sellingPrice),
            categoryName: cat?.name || null,
            categorySlug: cat?.slug || null,
            primaryImage: imgMap.get(r.product.id) || null,
            variants: (varMap.get(r.product.id) || []).map((v) => ({
              ...v,
              priceDelta: Number(v.priceDelta),
            })),
            averageRating: st?.averageRating ?? 0,
            reviewCount: st?.totalApprovedReviews ?? 0,
            totalApprovedReviews: st?.totalApprovedReviews ?? 0,
            totalPurchasingCustomers: st?.totalPurchasingCustomers ?? 0,
          },
        };
      }),
    });
  } catch (err) {
    console.error('Get wishlist error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load wishlist.' });
  }
});

router.post('/wishlist/toggle', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid saree ID.' });
    }
    const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!product || product.status !== 'published') {
      return res.status(404).json({ success: false, error: 'Saree not found.' });
    }

    const owner = await syncWishlistOwner(req);
    const whereClause = owner.userId
      ? and(eq(wishlistItems.userId, owner.userId), eq(wishlistItems.productId, productId))
      : and(eq(wishlistItems.sessionToken, owner.sessionToken!), eq(wishlistItems.productId, productId));

    const existing = await db.select().from(wishlistItems).where(whereClause).limit(1);

    if (existing.length > 0) {
      await db.delete(wishlistItems).where(eq(wishlistItems.id, existing[0].id));
      return res.json({ success: true, wishlisted: false });
    }
    await db.insert(wishlistItems).values({
      userId: owner.userId,
      sessionToken: owner.sessionToken,
      productId,
    });
    return res.json({ success: true, wishlisted: true });
  } catch (err) {
    console.error('Toggle wishlist error:', err);
    return res.status(500).json({ success: false, error: 'Unable to update wishlist.' });
  }
});

router.delete('/wishlist/:id', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const owner = await syncWishlistOwner(req);
    const id = Number(req.params.id);
    const whereClause = owner.userId
      ? and(eq(wishlistItems.id, id), eq(wishlistItems.userId, owner.userId))
      : and(eq(wishlistItems.id, id), eq(wishlistItems.sessionToken, owner.sessionToken!));
    await db.delete(wishlistItems).where(whereClause);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to remove wishlist item.' });
  }
});

router.delete('/wishlist', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const owner = await syncWishlistOwner(req);
    const whereClause = owner.userId
      ? eq(wishlistItems.userId, owner.userId)
      : eq(wishlistItems.sessionToken, owner.sessionToken!);
    await db.delete(wishlistItems).where(whereClause);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to clear wishlist.' });
  }
});

// Upload Custom Blouse Measurement / Tailoring Reference
router.post('/uploads/blouse-doc', optionalAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'Please choose a PDF or image file.' });
  }
  return res.status(201).json({
    success: true,
    url: `/uploads/${req.file.filename}`,
    name: req.file.originalname,
  });
});

// Transactional Checkout & Order Creation
router.post('/checkout/place-order', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const cart = await resolveOrCreateCart(req);
    const deliveryMethod = String(req.body?.deliveryMethod || 'Standard Delivery');
    const paymentMethod = String(req.body?.paymentMethod || 'Cash on Delivery (COD)');
    const rawShipAddr = req.body?.shippingAddress || {};
    const shipAddr = {
      ...rawShipAddr,
      state: normalizeIndianState(rawShipAddr.state, rawShipAddr.pincode),
      country: 'India',
    };
    const rawBillAddr = req.body?.sameBillingAsShipping ? shipAddr : req.body?.billingAddress || shipAddr;
    const billAddr = {
      ...rawBillAddr,
      state: normalizeIndianState(rawBillAddr.state, rawBillAddr.pincode),
      country: 'India',
    };
    if (!shipAddr.fullName || !shipAddr.phone || !shipAddr.addressLine1 || !shipAddr.city || !shipAddr.pincode) {
      return res.status(400).json({ success: false, error: 'Please complete all required shipping address fields.' });
    }

    const buyNowInput = req.body?.buyNowItem;
    const isBuyNow = Boolean(buyNowInput && typeof buyNowInput === 'object');
    let summary: Awaited<ReturnType<typeof buildCartSummary>>;
    if (isBuyNow) {
      const buyRows = await resolveBuyNowRows(buyNowInput);
      if (!buyRows) {
        return res.status(404).json({ success: false, error: 'Selected saree was not found.' });
      }
      const couponOverride = req.body?.couponCode !== undefined ? (req.body.couponCode ? String(req.body.couponCode) : null) : cart.couponCode;
      summary = await buildSummaryFromLineItems(buyRows, {
        cartId: cart.id,
        couponCode: couponOverride,
        giftNote: cart.giftNote,
        deliveryMethod,
        stateOrPincode: String(shipAddr.pincode || shipAddr.state || '').trim() || null,
      });
    } else {
      summary = await buildCartSummary(
        cart,
        deliveryMethod,
        String(shipAddr.pincode || shipAddr.state || '').trim() || null
      );
    }

    if (summary.items.length === 0) {
      return res.status(400).json({ success: false, error: 'Your shopping cart is empty.' });
    }

    // Authoritative checkout total validation if client sent expectedTotal snapshot
    if (req.body?.expectedTotal !== undefined && req.body?.expectedTotal !== null) {
      const expectedPaise = toPaise(req.body.expectedTotal);
      const actualPaise = toPaise(summary.totalAmount);
      if (Math.abs(expectedPaise - actualPaise) > 50) {
        return res.status(409).json({
          success: false,
          error: 'Product prices or shipping rates were updated. Please review the refreshed total before placing your order.',
          refreshedCart: summary,
        });
      }
    }

    const orderNumber = `AS${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
    const isCOD = paymentMethod === 'Cash on Delivery (COD)';
    if (isCOD && process.env.PAYMENTS_TEST_ALLOW_COD !== 'true') {
      return res.status(400).json({ success: false, error: 'Cash on Delivery is disabled. Please pay online through Razorpay.' });
    }
    let razorpayOrder: Awaited<ReturnType<typeof createRazorpayOrder>> | null = null;
    if (!isCOD) {
      try {
        const config = await getRazorpayConfig();
        razorpayOrder = await createRazorpayOrder({
          amountPaise: toPaise(summary.totalAmount),
          currency: config.currency,
          receipt: orderNumber,
          notes: { orderNumber },
        });
      } catch (error: any) {
        return res.status(400).json({ success: false, error: error?.message || 'Unable to start Razorpay checkout.' });
      }
    }
    const initialOrderStatus = isCOD ? 'Confirmed' : 'Pending Payment';
    const initialPaymentStatus = isCOD ? 'COD Pending' : 'Pending';
    const estDays = deliveryMethod === 'Same-Day Delivery' ? 1 : deliveryMethod === 'Express Delivery' ? 3 : 6;
    const estDate = new Date(Date.now() + estDays * 86400000).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const settings = await getSettings();

    const createdOrder = await db.transaction(async (tx) => {
      const lowStockHits: { id: number; name: string; sku: string; nextStock: number }[] = [];
      // Lock & validate stock
      for (const item of summary.items) {
        const [prod] = await tx.select().from(products).where(eq(products.id, item.productId)).limit(1);
        if (!prod || prod.stockQuantity < item.quantity) {
          throw new Error(`Insufficient stock for ${item.name}.`);
        }
        const nextStock = prod.stockQuantity - item.quantity;
        await tx
          .update(products)
          .set({ stockQuantity: nextStock, updatedAt: new Date() })
          .where(eq(products.id, prod.id));

        await tx.insert(inventoryTransactions).values({
          productId: prod.id,
          changeQuantity: -item.quantity,
          reason: 'order_placed',
          referenceId: orderNumber,
          createdBy: req.authUser?.id || null,
        });

        if (nextStock <= prod.lowStockThreshold) {
          lowStockHits.push({ id: prod.id, name: prod.name, sku: prod.sku, nextStock });
        }
      }

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: req.authUser?.id || null,
          guestEmail: String(req.body?.email || req.authUser?.email || ''),
          guestPhone: String(shipAddr.phone || ''),
          customerName: String(shipAddr.fullName),
          orderStatus: initialOrderStatus,
          paymentStatus: initialPaymentStatus,
          fulfillmentStatus: isCOD ? 'Confirmed' : 'Awaiting Payment',
          paymentMethod,
          deliveryMethod,
          subtotal: summary.subtotal.toFixed(2),
          discountAmount: summary.discountAmount.toFixed(2),
          shippingFee: summary.shippingFee.toFixed(2),
          taxAmount: summary.taxAmount.toFixed(2),
          totalAmount: summary.totalAmount.toFixed(2),
          freeShippingApplied: Boolean(summary.freeShippingQualified),
          appliedShippingThreshold: Number(summary.freeShippingThreshold).toFixed(2),
          shippingRuleSnapshot: {
            ...summary.shippingDetails.ruleSnapshot,
            checkoutMode: isBuyNow ? 'buy_now' : 'cart',
          },
          couponCode: summary.couponCode,
          giftNote: req.body?.giftNote ? String(req.body.giftNote) : summary.giftNote || null,
          orderNote: req.body?.orderNote ? String(req.body.orderNote) : null,
          documentUrl: req.body?.documentUrl ? String(req.body.documentUrl) : null,
          documentName: req.body?.documentName ? String(req.body.documentName) : null,
          estimatedDelivery: estDate,
          shippingAddressJson: shipAddr,
          billingAddressJson: billAddr,
        })
        .returning();

      for (const item of summary.items) {
        await tx.insert(orderItems).values({
          orderId: order.id,
          productId: item.productId,
          skuSnapshot: item.sku,
          productNameSnapshot: item.name,
          imageSnapshot: item.primaryImage,
          fabricSnapshot: item.fabricType,
          colorSnapshot: item.color,
          variantSnapshot: item.variantLabel,
          unitPriceSnapshot: item.unitPrice.toFixed(2),
          taxRateSnapshot: '5.00',
          quantity: item.quantity,
          lineTotal: item.lineTotal.toFixed(2),
        });
      }

      await tx.insert(orderStatusHistory).values({
        orderId: order.id,
        status: initialOrderStatus,
        note: isCOD
          ? 'Cash on Delivery order confirmed. Your saree is being prepared for dispatch.'
          : 'Order initiated. Awaiting payment confirmation.',
        location: null,
        changedBy: 'System',
      });

      if (isCOD) {
        await tx.insert(invoices).values({
          orderId: order.id,
          invoiceNumber: `INV-${orderNumber}`,
          gstin: String(settings.gstin || '29AAACA1234B1Z5'),
          subtotal: summary.subtotal.toFixed(2),
          taxAmount: summary.taxAmount.toFixed(2),
          totalAmount: summary.totalAmount.toFixed(2),
        });
      }

      if (summary.couponCode) {
        await tx
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1` })
          .where(eq(coupons.code, summary.couponCode));
      }

      const [payment] = await tx
        .insert(payments)
        .values({
          orderId: order.id,
          gateway: isCOD ? 'cod' : 'razorpay',
          gatewayOrderId: razorpayOrder?.orderId || null,
          amount: summary.totalAmount.toFixed(2),
          currency: 'INR',
          method: paymentMethod,
          status: isCOD ? 'COD Pending' : 'Created',
          isTestMode: isCOD ? false : razorpayOrder?.config.mode !== 'live',
        })
        .returning();

      // Save new shipping address to customer's address book if requested
      if (req.authUser && req.body?.saveAddress === true) {
        const existingSaved = await tx
          .select()
          .from(addresses)
          .where(eq(addresses.userId, req.authUser.id));
        const duplicate = existingSaved.some(
          (a) =>
            a.addressLine1.trim().toLowerCase() === String(shipAddr.addressLine1).trim().toLowerCase() &&
            a.pincode.trim() === String(shipAddr.pincode).trim()
        );
        if (!duplicate) {
          await tx.insert(addresses).values({
            userId: req.authUser.id,
            label: String(shipAddr.label || 'Home'),
            fullName: String(shipAddr.fullName),
            phone: String(shipAddr.phone),
            addressLine1: String(shipAddr.addressLine1),
            addressLine2: shipAddr.addressLine2 ? String(shipAddr.addressLine2) : null,
            landmark: shipAddr.landmark ? String(shipAddr.landmark) : null,
            city: String(shipAddr.city),
            state: String(shipAddr.state || ''),
            pincode: String(shipAddr.pincode),
            country: String(shipAddr.country || 'India'),
            isDefault: existingSaved.length === 0,
          });
        }
      }

      // Clear active cart items for regular cart COD immediately (never wipe cart during Buy Now)
      if (isCOD && !isBuyNow) {
        await tx
          .delete(cartItems)
          .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.savedForLater, false)));
        await tx.update(carts).set({ couponCode: null, giftNote: null }).where(eq(carts.id, cart.id));
      }

      return { order, payment, lowStockHits };
    });

    // Post-commit real-time & persistent notifications
    for (const low of createdOrder.lowStockHits) {
      await notifyAdmin({
        eventType: 'low_stock_alert',
        category: 'product_updates',
        priority: 'high',
        title: `Low Stock: ${low.name}`,
        message: `SKU ${low.sku} now has ${low.nextStock} units remaining after order #${orderNumber}.`,
        entityType: 'product',
        entityId: low.id,
        destinationUrl: '/admin',
        dedupKey: `low-stock:${low.id}:${orderNumber}`,
      });
    }

    await notifyAdmin({
      eventType: 'new_order',
      category: 'order_updates',
      priority: 'normal',
      title: `New Order #${orderNumber}`,
      message: `${createdOrder.order.customerName} placed an order worth ₹${summary.totalAmount.toLocaleString('en-IN')} (${paymentMethod}).`,
      entityType: 'order',
      entityId: orderNumber,
      destinationUrl: '/admin',
      dedupKey: `new-order-admin:${orderNumber}`,
    });

    if (req.authUser) {
      const rendered = await renderNotificationTemplate(
        'order_confirmed',
        {
          customerName: createdOrder.order.customerName,
          orderNumber,
          orderStatus: initialOrderStatus,
        },
        isCOD ? `Order #${orderNumber} Confirmed` : `Order #${orderNumber} Placed`,
        isCOD
          ? `Thank you for shopping with Keerthana Collections! Estimated delivery: ${estDate}.`
          : `Order #${orderNumber} placed. Complete payment to confirm dispatch.`
      );
      await notifyCustomer({
        userId: req.authUser.id,
        eventType: isCOD ? 'order_confirmed' : 'order_placed',
        category: 'order_updates',
        title: rendered.title,
        message: rendered.message,
        entityType: 'order',
        entityId: orderNumber,
        destinationUrl: `/orders/${orderNumber}`,
        dedupKey: `order-placed:${orderNumber}`,
        bypassPreference: true,
      });
    }

    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    const itemsSummaryHtml = summary.items
      .map((it) => {
        const imgTag = it.primaryImage
          ? `<img src="${it.primaryImage.startsWith('http') ? it.primaryImage : `${appUrl}${it.primaryImage}`}" alt="${it.name}" width="44" height="44" style="border-radius:6px;object-fit:cover;vertical-align:middle;margin-right:10px;" />`
          : '';
        return `<div style="padding:8px 0;border-bottom:1px solid #EFE3DB;font-size:13px;">${imgTag}<strong>${it.name}</strong> &times; ${it.quantity} — ₹${Math.round(Number(it.lineTotal || 0)).toLocaleString('en-IN')}</div>`;
      })
      .join('');
    const shippingSummary = [shipAddr.fullName, shipAddr.addressLine1, shipAddr.city, shipAddr.state, shipAddr.pincode]
      .filter(Boolean)
      .join(', ');

    await queueOrderEmail(
      {
        ...createdOrder.order,
        subtotal: summary.subtotal,
        shippingCost: summary.shippingFee,
        discountAmount: summary.discountAmount,
        taxAmount: summary.taxAmount,
        totalAmount: summary.totalAmount,
        paymentMethod,
        paymentStatus: initialPaymentStatus,
        shippingAddressSummary: shippingSummary,
        itemsSummaryHtml,
      },
      `order-placed-${createdOrder.order.id}`
    ).catch(() => console.error('Order email queue failed.'));
    return res.status(201).json({
      success: true,
      order: { ...createdOrder.order, totalAmount: Number(createdOrder.order.totalAmount) },
      orderAccessToken: createOrderAccessToken(orderNumber),
      payment: isCOD
        ? null
        : {
            gatewayOrderId: createdOrder.payment.gatewayOrderId,
            amountPaise: Math.round(summary.totalAmount * 100),
            currency: 'INR',
            keyId: razorpayOrder?.config.keyId,
            isTestMode: razorpayOrder?.config.mode !== 'live',
            linkedAccountId: razorpayOrder?.config.linkedAccountId || null,
          },
    });
  } catch (err: any) {
    console.error('Checkout error:', err);
    return res.status(400).json({ success: false, error: err?.message || 'Unable to place order.' });
  }
});

router.post('/payments/cancel', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const gatewayOrderId = String(req.body?.gatewayOrderId || '').trim();
    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found.' });
    if ((req.authUser && order.userId !== req.authUser.id) || (!req.authUser && order.userId)) {
      return res.status(403).json({ success: false, error: 'This order does not belong to this checkout.' });
    }
    const [payment] = await db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(desc(payments.createdAt)).limit(1);
    if (!payment || payment.gateway !== 'razorpay' || payment.gatewayOrderId !== gatewayOrderId) {
      return res.status(400).json({ success: false, error: 'Razorpay order does not match this checkout.' });
    }
    if (payment.status === 'Captured' || order.paymentStatus === 'Paid') {
      return res.status(409).json({ success: false, error: 'This payment has already completed.' });
    }
    await db.transaction(async (tx) => {
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      for (const item of items) {
        if (!item.productId) continue;
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`, updatedAt: new Date() }).where(eq(products.id, item.productId));
        await tx.insert(inventoryTransactions).values({
          productId: item.productId,
          changeQuantity: item.quantity,
          reason: 'payment_cancelled_release',
          referenceId: order.orderNumber,
          createdBy: req.authUser?.id || null,
        });
      }
      await tx.update(payments).set({ status: 'Cancelled' }).where(eq(payments.id, payment.id));
      await tx.update(orders).set({ orderStatus: 'Cancelled', paymentStatus: 'Failed', fulfillmentStatus: 'Cancelled', updatedAt: new Date() }).where(eq(orders.id, order.id));
      await tx.update(shipments).set({ status: 'Cancelled' }).where(eq(shipments.orderId, order.id));
      await tx.insert(orderStatusHistory).values({ orderId: order.id, status: 'Cancelled', note: 'Razorpay checkout was cancelled or failed; reserved inventory was released.', location: 'Payment Gateway', changedBy: 'System' });
    });
    return res.json({ success: true, cancelled: true, inventoryReleased: true });
  } catch (err) {
    console.error('Cancel payment error:', err);
    return res.status(500).json({ success: false, error: 'Unable to cancel this checkout.' });
  }
});

// POST /api/v1/payments/verify - Server-side HMAC-SHA256 verification
router.post('/payments/verify', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const gatewayOrderId = String(req.body?.gatewayOrderId || '').trim();
    const paymentId = String(req.body?.gatewayPaymentId || '').trim();
    const providedSig = String(req.body?.gatewaySignature || '').trim();

    const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found.' });
    if (req.authUser && order.userId !== req.authUser.id) {
      return res.status(403).json({ success: false, error: 'This order does not belong to the signed-in account.' });
    }

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.orderId, order.id))
      .orderBy(desc(payments.createdAt))
      .limit(1);
    if (!payment || payment.gateway !== 'razorpay' || !gatewayOrderId || payment.gatewayOrderId !== gatewayOrderId) {
      return res.status(400).json({ success: false, error: 'Razorpay order does not match this checkout.' });
    }
    if (!paymentId || !providedSig) {
      return res.status(400).json({ success: false, error: 'Razorpay payment details are incomplete.' });
    }
    if (payment.status === 'Captured' && payment.gatewayPaymentId === paymentId) {
      return res.json({ success: true, orderNumber: order.orderNumber, paymentId });
    }
    const config = await getRazorpayConfig();
    if (!config.enabled || !config.keySecret || !config.keyId) {
      return res.status(503).json({ success: false, error: 'Razorpay is not configured for payment verification.' });
    }
    const expectedSig = crypto
      .createHmac('sha256', config.keySecret)
      .update(`${gatewayOrderId}|${paymentId}`)
      .digest('hex');
    if (
      !providedSig ||
      providedSig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig))
    ) {
      return res.status(400).json({ success: false, error: 'Payment signature verification failed.' });
    }

    const remotePaymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
      },
      signal: AbortSignal.timeout(15000),
    });
    let remotePayment = await remotePaymentResponse.json().catch(() => ({}));
    if (!remotePaymentResponse.ok || remotePayment.order_id !== gatewayOrderId || Number(remotePayment.amount) !== toPaise(order.totalAmount) || remotePayment.currency !== payment.currency) {
      return res.status(402).json({ success: false, error: 'Razorpay has not confirmed a captured payment for this order.' });
    }
    if (remotePayment.status === 'authorized' && config.captureMethod === 'manual') {
      const captureResponse = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: toPaise(order.totalAmount), currency: payment.currency }),
        signal: AbortSignal.timeout(15000),
      });
      remotePayment = await captureResponse.json().catch(() => ({}));
      if (!captureResponse.ok) return res.status(402).json({ success: false, error: 'Razorpay authorized the payment but could not capture it.' });
    }
    if (remotePayment.status !== 'captured') {
      return res.status(402).json({ success: false, error: 'Razorpay has not confirmed a captured payment for this order.' });
    }

    await db
      .update(payments)
      .set({
        gatewayPaymentId: paymentId,
        gatewaySignature: providedSig,
        status: 'Captured',
      })
      .where(eq(payments.id, payment.id));

    await db
      .update(orders)
      .set({
        orderStatus: 'Confirmed',
        paymentStatus: 'Paid',
        fulfillmentStatus: 'Confirmed',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));

    await db.insert(orderStatusHistory).values({
      orderId: order.id,
      status: 'Confirmed',
      note: 'Payment confirmed. Your saree order is confirmed for preparation.',
      location: null,
      changedBy: 'System',
    });

    const existingInv = await db.select().from(invoices).where(eq(invoices.orderId, order.id)).limit(1);
    if (existingInv.length === 0) {
      const storeCfg = await getSettings();
      await db.insert(invoices).values({
        orderId: order.id,
        invoiceNumber: `INV-${order.orderNumber}`,
        gstin: String(storeCfg.gstin || '29AAACA1234B1Z5'),
        subtotal: Number(order.subtotal).toFixed(2),
        taxAmount: Number(order.taxAmount).toFixed(2),
        totalAmount: Number(order.totalAmount).toFixed(2),
      });
    }

    if (order.userId) {
      await notifyCustomer({
        userId: order.userId,
        eventType: 'order_confirmed',
        category: 'order_updates',
        priority: 'high',
        title: `Payment Received & Order #${order.orderNumber} Confirmed`,
        message: `Your payment of ₹${Number(order.totalAmount).toLocaleString('en-IN')} succeeded.`,
        entityType: 'order',
        entityId: order.orderNumber,
        destinationUrl: `/orders/${order.orderNumber}`,
        dedupKey: `payment-paid:${order.id}`,
        bypassPreference: true,
      });
    }

    // Clear active cart now that payment succeeded (only for cart checkout, never Buy Now)
    const ruleSnapshot = (order.shippingRuleSnapshot || {}) as Record<string, any>;
    if (ruleSnapshot.checkoutMode !== 'buy_now') {
      const cart = await resolveOrCreateCart(req);
      await db
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.savedForLater, false)));
      await db.update(carts).set({ couponCode: null, giftNote: null }).where(eq(carts.id, cart.id));
    }

    return res.json({
      success: true,
      orderNumber: order.orderNumber,
      orderAccessToken: createOrderAccessToken(order.orderNumber),
    });
  } catch (err) {
    console.error('Verify payment error:', err);
    return res.status(500).json({ success: false, error: 'Payment verification error.' });
  }
});

// Razorpay Webhook Endpoint
router.post('/payments/webhook', async (req, res) => {
  const sig = String(req.headers['x-razorpay-signature'] || '');
  const config = await getRazorpayConfig();
  const rawBody = (req as any).rawBody as Buffer | undefined;
  if (!config.webhookEnabled || !config.webhookSecret || !rawBody) {
    return res.status(503).json({ success: false, error: 'Razorpay webhooks are not configured.' });
  }
  const expected = crypto.createHmac('sha256', config.webhookSecret).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(sig);
  if (!sig || receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
    return res.status(401).json({ success: false, error: 'Invalid webhook signature.' });
  }
  const event = String(req.body?.event || '');
  if (event === 'payment.captured') {
    const remotePayment = req.body?.payload?.payment?.entity;
    const gatewayOrderId = String(remotePayment?.order_id || '');
    if (gatewayOrderId) {
      const [payment] = await db.select().from(payments).where(eq(payments.gatewayOrderId, gatewayOrderId)).limit(1);
      if (payment && Number(remotePayment.amount) === toPaise(payment.amount) && remotePayment.currency === payment.currency) {
        await db.update(payments).set({ gatewayPaymentId: String(remotePayment.id), status: 'Captured' }).where(eq(payments.id, payment.id));
        const [paidOrd] = await db.update(orders).set({ orderStatus: 'Confirmed', paymentStatus: 'Paid', fulfillmentStatus: 'Confirmed', updatedAt: new Date() }).where(eq(orders.id, payment.orderId)).returning();
        if (paidOrd) {
          const existingInv = await db.select().from(invoices).where(eq(invoices.orderId, paidOrd.id)).limit(1);
          if (existingInv.length === 0) {
            const storeCfg = await getSettings();
            await db.insert(invoices).values({
              orderId: paidOrd.id,
              invoiceNumber: `INV-${paidOrd.orderNumber}`,
              gstin: String(storeCfg.gstin || '29AAACA1234B1Z5'),
              subtotal: Number(paidOrd.subtotal).toFixed(2),
              taxAmount: Number(paidOrd.taxAmount).toFixed(2),
              totalAmount: Number(paidOrd.totalAmount).toFixed(2),
            });
          }
        }
      }
    }
  }
  return res.json({ success: true, received: true });
});

// Orders List & Detail
router.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  const list = await db
    .select()
    .from(orders)
    .where(eq(orders.userId, req.authUser!.id))
    .orderBy(desc(orders.createdAt));

  const ids = list.map((o) => o.id);
  const items = ids.length > 0 ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
  const itemMap = new Map<number, typeof items>();
  for (const it of items) {
    const arr = itemMap.get(it.orderId) || [];
    arr.push(it);
    itemMap.set(it.orderId, arr);
  }

  return res.json({
    success: true,
    orders: list.map((o) => ({
      ...o,
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      shippingFee: Number(o.shippingFee),
      taxAmount: Number(o.taxAmount),
      totalAmount: Number(o.totalAmount),
      itemCount: (itemMap.get(o.id) || []).reduce((sum, it) => sum + it.quantity, 0),
      items: (itemMap.get(o.id) || []).map((i) => ({
        ...i,
        unitPriceSnapshot: Number(i.unitPriceSnapshot),
        lineTotal: Number(i.lineTotal),
      })),
    })),
  });
});

router.get('/orders/:orderNumber', optionalAuth, async (req: AuthRequest, res) => {
  const orderNumber = String(req.params.orderNumber).replace(/^#/, '').trim();
  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  if (!order) return res.status(404).json({ success: false, error: 'Order not found.' });

  const isAdmin = req.authUser?.role === 'admin';
  const accessHeader = String(req.headers['x-order-access'] || req.query.access || '').trim();
  const hasSignedAccess = verifyOrderAccessToken(orderNumber, accessHeader);
  const verifyParam = String(req.query.verify || '').trim().toLowerCase();
  const verifyDigits = verifyParam.replace(/\D/g, '');
  const phoneDigits = String(order.guestPhone || '').replace(/\D/g, '');
  const matchesGuestVerify =
    Boolean(verifyParam) &&
    ((order.guestEmail && order.guestEmail.trim().toLowerCase() === verifyParam) ||
      (verifyDigits.length >= 6 && phoneDigits.endsWith(verifyDigits)));

  if (!isAdmin) {
    if (order.userId !== null && order.userId !== undefined) {
      if (!req.authUser || req.authUser.id !== order.userId) {
        if (!matchesGuestVerify) {
          return res.status(req.authUser ? 403 : 401).json({
            success: false,
            requiresAuth: true,
            error: 'Please sign in to the account that placed this order to view order details.',
          });
        }
      }
    } else if (!hasSignedAccess && !matchesGuestVerify) {
      return res.status(401).json({
        success: false,
        requiresGuestVerify: true,
        error: 'Please enter the email or phone number used at checkout to view this order.',
      });
    }
  }

  const [items, history, shipRows, invRows, payRows, shipSettings] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
    db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, order.id))
      .orderBy(asc(orderStatusHistory.createdAt)),
    db.select().from(shipments).where(eq(shipments.orderId, order.id)).limit(1),
    db.select().from(invoices).where(eq(invoices.orderId, order.id)).limit(1),
    db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(desc(payments.createdAt)).limit(1),
    ensureDefaultShippingSettings(),
  ]);

  const rawShipment = shipRows[0] || null;
  const hasRealTracking = Boolean(rawShipment && rawShipment.trackingNumber && rawShipment.trackingNumber.trim());
  const rawPay = payRows[0] || null;
  const hasValidInvoice =
    invRows[0] &&
    (order.paymentStatus === 'Paid' ||
      order.paymentStatus === 'COD Pending' ||
      order.paymentMethod === 'Cash on Delivery (COD)') &&
    order.orderStatus !== 'Cancelled' &&
    order.orderStatus !== 'Pending Payment';

  return res.json({
    success: true,
    orderAccessToken: createOrderAccessToken(order.orderNumber),
    order: {
      ...order,
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      shippingFee: Number(order.shippingFee),
      taxAmount: Number(order.taxAmount),
      totalAmount: Number(order.totalAmount),
      items: items.map((i) => ({
        ...i,
        unitPriceSnapshot: Number(i.unitPriceSnapshot),
        lineTotal: Number(i.lineTotal),
      })),
      history: history.map((h) => ({
        id: h.id,
        orderId: h.orderId,
        status: h.status,
        note: sanitizeOrderHistoryNote(h.note),
        location: h.location,
        createdAt: h.createdAt,
      })),
      shipment: hasRealTracking ? rawShipment : null,
      invoice: hasValidInvoice ? invRows[0] : null,
      payment: rawPay
        ? {
            id: rawPay.id,
            method: rawPay.method,
            status: rawPay.status,
            amount: Number(rawPay.amount),
            currency: rawPay.currency,
            createdAt: rawPay.createdAt,
          }
        : null,
      returnsEligible: Boolean(
        shipSettings.returnsEnabled &&
          order.orderStatus === 'Delivered'
      ),
      returnPeriodDays: shipSettings.returnPeriodDays,
    },
  });
});

// Returns & Refunds
router.get('/returns', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select({ req: returnRequests, orderNumber: orders.orderNumber })
    .from(returnRequests)
    .innerJoin(orders, eq(returnRequests.orderId, orders.id))
    .where(eq(returnRequests.userId, req.authUser!.id))
    .orderBy(desc(returnRequests.createdAt));

  return res.json({
    success: true,
    returns: rows.map((r) => ({ ...r.req, orderNumber: r.orderNumber })),
  });
});

router.post('/returns', requireAuth, async (req: AuthRequest, res) => {
  const orderNumber = String(req.body?.orderNumber || '').trim();
  const reason = String(req.body?.reason || '').trim();
  const details = String(req.body?.details || '').trim();
  const requestType = req.body?.requestType === 'Exchange' ? 'Exchange' : 'Return';

  const shipCfg = await ensureDefaultShippingSettings();
  if (!shipCfg.returnsEnabled) {
    return res.status(400).json({
      success: false,
      error: 'Returns & exchanges are currently disabled under store return policy.',
    });
  }

  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, req.authUser!.id)))
    .limit(1);
  if (!order) return res.status(404).json({ success: false, error: 'Matching order not found.' });

  if (order.orderStatus === 'Cancelled') {
    return res.status(400).json({ success: false, error: 'Cancelled orders are not eligible for return requests.' });
  }

  const [shipment] = await db.select().from(shipments).where(eq(shipments.orderId, order.id)).limit(1);
  if (order.orderStatus === 'Delivered' || shipment?.deliveredAt) {
    const deliveredRef = shipment?.deliveredAt ? new Date(shipment.deliveredAt) : new Date(order.updatedAt);
    const daysSinceDelivery = Math.floor((Date.now() - deliveredRef.getTime()) / 86400000);
    if (daysSinceDelivery > Number(shipCfg.returnPeriodDays || 7)) {
      return res.status(400).json({
        success: false,
        error: `The ${shipCfg.returnPeriodDays}-day return & exchange eligibility window for this delivered order has expired.`,
      });
    }
  }

  const [created] = await db
    .insert(returnRequests)
    .values({
      orderId: order.id,
      userId: req.authUser!.id,
      requestType,
      reason,
      details: details || null,
      status: 'Return Requested',
      refundAmount: order.totalAmount,
    })
    .returning();

  await db.update(orders).set({ orderStatus: 'Return Requested' }).where(eq(orders.id, order.id));
  await notifyAdmin({
    eventType: 'return_request',
    category: 'order_updates',
    title: `${requestType} Request for #${orderNumber}`,
    message: `${req.authUser!.fullName} requested a ${requestType.toLowerCase()}: ${reason}`,
    entityType: 'order',
    entityId: orderNumber,
    destinationUrl: '/admin',
    dedupKey: `return-admin:${created.id}`,
  });

  if (req.authUser?.email) {
    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await queueTemplateEmail({
      recipient: req.authUser.email,
      userId: req.authUser.id,
      eventRuleKey: 'return_requested',
      templateKey: 'order_status_shipping',
      category: 'transactional',
      eventKey: `return-requested-${created.id}`,
      vars: {
        customerName: req.authUser.fullName,
        orderNumber,
        orderStatus: `${requestType} Requested`,
        carrier: 'Keerthana Returns Concierge',
        trackingNumber: 'Pickup pending review',
        estimatedLocation: 'Bengaluru Concierge Desk',
        statusNote: `Reason: ${reason}`,
        trackingUrl: `${appUrl}/account/returns`,
      },
      fallbackSubject: `${requestType} Request Received for Order #${orderNumber}`,
      fallbackText: `We received your ${requestType.toLowerCase()} request for order #${orderNumber}. Track progress at ${appUrl}/account/returns.`,
    }).catch(() => {});
  }

  return res.status(201).json({ success: true, returnRequest: created });
});

// Support Tickets
router.get('/support', requireAuth, async (req: AuthRequest, res) => {
  const tickets = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, req.authUser!.id))
    .orderBy(desc(supportTickets.createdAt));
  return res.json({ success: true, tickets });
});

router.post('/support', optionalAuth, async (req: AuthRequest, res) => {
  const name = String(req.body?.name || req.authUser?.fullName || '').trim();
  const email = String(req.body?.email || req.authUser?.email || '').trim();
  const phone = req.body?.phone ? String(req.body.phone).trim() : null;
  const orderNumber = req.body?.orderNumber ? String(req.body.orderNumber).trim() : null;
  const subject = String(req.body?.subject || 'Customer Inquiry').trim();
  const message = String(req.body?.message || '').trim();

  if (!name || !email || message.length < 5) {
    return res.status(400).json({ success: false, error: 'Please complete your name, email, and message.' });
  }

  const [created] = await db
    .insert(supportTickets)
    .values({
      userId: req.authUser?.id || null,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      orderNumber,
      subject,
      message,
      status: 'Open',
    })
    .returning();

  await notifyAdmin({
    eventType: 'customer_message',
    category: 'account_updates',
    title: `New Message: ${subject}`,
    message: `${name} (${email}) wrote: ${message.slice(0, 120)}`,
    entityType: 'support_ticket',
    entityId: created.id,
    destinationUrl: '/admin',
    dedupKey: `ticket-admin:${created.id}`,
  });

  return res.status(201).json({ success: true, ticket: created });
});

export default router;
