import { Router } from 'express';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  articles,
  attributeGroups,
  attributeValues,
  banners,
  categories,
  categoryAttributes,
  contentPages,
  coupons,
  productAttributes,
  productImages,
  products,
  productVariants,
  reviews,
  siteSettings,
  testimonials,
  orderItems,
  orders,
  users,
} from '../../src/db/schema.ts';
import { AuthRequest, optionalAuth, requireAuth } from '../middleware/auth.ts';
import { DEFAULT_SITE_SETTINGS } from '../services/seedService.ts';
import {
  getCategoryAncestorChain,
  getCategoryDescendantIds,
  getDynamicAnnouncementsPayload,
  getDynamicAttributeGroupsWithValues,
  resolveEffectiveCategoryAttributes,
} from '../services/catalogConfigService.ts';
import { ensureDefaultShippingSettings, getActiveShippingZones } from '../services/shippingService.ts';
import { getIndianStateFromPincode, getSuggestedCityFromPincode } from '../utils/addressUtils.ts';
import { computeFairProductRating, getProductStatsMap } from '../utils/productStats.ts';
import { getRazorpayConfig } from '../services/razorpayService.ts';
import { notifyAdmin, notifyCustomer } from '../services/notificationService.ts';
import { queueTemplateEmail } from '../services/emailService.ts';
import { mediaUpload, saveMedia } from '../services/mediaService.ts';

function sanitizeReviewImageUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((u) => String(u || '').trim())
    .filter((u) => (/^\/uploads\/[a-z0-9_.-]+$/i.test(u) || /^https?:\/\//i.test(u)) && !u.includes('..'))
    .slice(0, 3);
}

function isCouponCurrentlyEligible(
  cp: typeof coupons.$inferSelect | undefined,
  now = new Date()
): cp is typeof coupons.$inferSelect {
  if (!cp || !cp.isActive) return false;
  if (cp.startsAt && new Date(cp.startsAt) > now) return false;
  if (cp.expiresAt && new Date(cp.expiresAt) < now) return false;
  if (cp.usageLimit !== null && cp.usageLimit !== undefined && cp.usedCount >= cp.usageLimit) return false;
  return true;
}

const router = Router();

/**
 * Computes fair customer-weighted product rating:
 * each contributing customer's approved reviews count once (via their mean rating),
 * preventing any single customer from skewing overall average.
 */
function isAdminPreviewRequest(req: AuthRequest): boolean {
  return (
    req.query.previewDraft === '1' &&
    Boolean(req.authUser && ['admin', 'super_admin', 'manager'].includes(req.authUser.role))
  );
}

// GET /api/v1/products - Filterable, sortable, paginated catalog
router.get('/products', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const previewDraft = isAdminPreviewRequest(req);
    const q = String(req.query.q || '').trim().toLowerCase();
    const categorySlugs = String(req.query.category || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const fabricsFilter = String(req.query.fabric || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const colorsFilter = String(req.query.color || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const occasionsFilter = String(req.query.occasion || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const bordersFilter = String(req.query.border || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const attrFilterPairs = String(req.query.attr || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes(':'))
      .map((s) => {
        const [groupSlug, valueSlug] = s.split(':', 2);
        return { groupSlug: groupSlug.trim(), valueSlug: valueSlug.trim() };
      })
      .filter((x) => x.groupSlug && x.valueSlug);
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : 0;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : 0;
    const inStockOnly = req.query.inStock === 'true';
    const featured = req.query.featured === 'true';
    const newArrival = req.query.newArrival === 'true';
    const bestseller = req.query.bestseller === 'true';
    const idsFilter = String(req.query.ids || '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    const sort = String(req.query.sort || 'featured');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(48, Math.max(1, Number(req.query.limit || 12)));

    const [rawProdRows, rawCatRows, allApprovedReviews, attrGroups, allProdAttrs, categoryAttrRows] = await Promise.all([
      previewDraft
        ? db.select().from(products).orderBy(desc(products.createdAt))
        : db.select().from(products).where(eq(products.status, 'published')).orderBy(desc(products.createdAt)),
      db.select().from(categories).where(eq(categories.isArchived, false)).orderBy(asc(categories.displayOrder), asc(categories.id)),
      db.select().from(reviews).where(eq(reviews.isApproved, true)),
      getDynamicAttributeGroupsWithValues(false),
      db.select().from(productAttributes),
      db.select().from(categoryAttributes),
    ]);

    const allRows = previewDraft ? rawProdRows.filter((p) => p.status !== 'archived') : rawProdRows;
    const catRows = rawCatRows
      .map((c) => {
        if (!previewDraft) return c;
        const dMeta = (c.draftConfig as any)?.categoryMeta;
        return dMeta
          ? {
              ...c,
              name: dMeta.name ?? c.name,
              slug: dMeta.slug ?? c.slug,
              parentId: dMeta.parentId !== undefined ? (dMeta.parentId ? Number(dMeta.parentId) : null) : c.parentId,
              description: dMeta.description ?? c.description,
              imageUrl: dMeta.imageUrl !== undefined ? dMeta.imageUrl : c.imageUrl,
              bannerUrl: dMeta.bannerUrl !== undefined ? dMeta.bannerUrl : c.bannerUrl,
              displayOrder: dMeta.displayOrder !== undefined ? Number(dMeta.displayOrder) : c.displayOrder,
              showOnHomepage: dMeta.showOnHomepage !== undefined ? Boolean(dMeta.showOnHomepage) : c.showOnHomepage,
              showInNavigation: dMeta.showInNavigation !== undefined ? Boolean(dMeta.showInNavigation) : c.showInNavigation,
              isActive: dMeta.isActive !== undefined ? Boolean(dMeta.isActive) : c.isActive,
            }
          : c;
      })
      .filter((c) => c.isActive && (previewDraft || c.isPublished));

    // Map productId -> Set of "groupSlug:valueSlug" for dynamic attribute filtering
    const prodAttrKeyMap = new Map<number, Set<string>>();
    const groupById = new Map<number, (typeof attrGroups)[number]>(attrGroups.map((g) => [g.id, g]));
    const valById = new Map<number, { slug: string; groupSlug: string }>();
    const prodAttrRowsByProduct = new Map<number, (typeof allProdAttrs)[number][]>();
    const slugifyAttributeValue = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    for (const g of attrGroups) {
      for (const v of g.values || []) {
        valById.set(v.id, { slug: String(v.slug).toLowerCase(), groupSlug: String(g.slug).toLowerCase() });
      }
    }
    for (const pa of allProdAttrs) {
      const productRows = prodAttrRowsByProduct.get(pa.productId) || [];
      productRows.push(pa);
      prodAttrRowsByProduct.set(pa.productId, productRows);
      const grp = groupById.get(pa.groupId);
      const value = pa.valueId ? valById.get(pa.valueId) : null;
      const valueSlug = value?.slug || slugifyAttributeValue(String(pa.valueText || ''));
      if (grp && valueSlug) {
        const set = prodAttrKeyMap.get(pa.productId) || new Set<string>();
        set.add(`${String(grp.slug).toLowerCase()}:${valueSlug}`);
        prodAttrKeyMap.set(pa.productId, set);
      }
    }

    const catById = new Map(catRows.map((c) => [c.id, c]));

    const approvedByProduct = new Map<number, (typeof allApprovedReviews)[number][]>();
    for (const r of allApprovedReviews) {
      const list = approvedByProduct.get(r.productId) || [];
      list.push(r);
      approvedByProduct.set(r.productId, list);
    }
    const revMap = new Map<number, { averageRating: number; count: number }>();
    for (const [pid, rows] of approvedByProduct.entries()) {
      const fair = computeFairProductRating(rows);
      revMap.set(pid, { averageRating: fair.averageRating, count: fair.totalApproved });
    }

    // Hierarchy-aware category descendant selection + inherited attribute resolution
    const directMatchedCatIds = catRows
      .filter((c) => categorySlugs.includes(c.slug.toLowerCase()))
      .map((c) => c.id);
    const selectedCategoryIds =
      directMatchedCatIds.length > 0
        ? getCategoryDescendantIds(directMatchedCatIds, catRows)
        : new Set<number>();

    const targetCategoryIdsForAttrs =
      directMatchedCatIds.length > 0 ? directMatchedCatIds : catRows.map((c) => c.id);
    const mappedGroupOrder = new Map<number, number>();
    const mappedAllowedValues = new Map<number, Set<number> | null>();

    for (const cid of targetCategoryIdsForAttrs) {
      const resolved = resolveEffectiveCategoryAttributes(cid, catRows, categoryAttrRows, previewDraft);
      for (const mapping of resolved) {
        if (mapping.isInheritedDisabled || !mapping.showInFilters) continue;
        const prevOrder = mappedGroupOrder.get(mapping.groupId);
        if (prevOrder === undefined || mapping.displayOrder < prevOrder) {
          mappedGroupOrder.set(mapping.groupId, mapping.displayOrder);
        }
        if (Array.isArray(mapping.allowedValueIds)) {
          const curSet = mappedAllowedValues.get(mapping.groupId);
          if (curSet !== null) {
            const nextSet = curSet || new Set<number>();
            for (const vid of mapping.allowedValueIds) nextSet.add(Number(vid));
            mappedAllowedValues.set(mapping.groupId, nextSet);
          }
        } else {
          mappedAllowedValues.set(mapping.groupId, null);
        }
      }
    }

    const visibleAttributeGroups = attrGroups
      .filter((group) => (mappedGroupOrder.size > 0 ? mappedGroupOrder.has(group.id) : true))
      .map((group) => {
        const allowed = mappedAllowedValues.get(group.id);
        return {
          ...group,
          categoryDisplayOrder: mappedGroupOrder.get(group.id) ?? group.displayOrder,
          values:
            allowed && allowed.size > 0
              ? group.values.filter((v) => allowed.has(v.id))
              : allowed !== undefined && allowed !== null && allowed.size === 0
              ? []
              : group.values,
        };
      })
      .sort((a, b) => a.categoryDisplayOrder - b.categoryDisplayOrder || a.displayOrder - b.displayOrder);

    // Build facets for the selected category so option counts describe that category.
    const facetSourceRows = allRows.filter((p) => {
      if (newArrival && !p.isNewArrival) return false;
      if (categorySlugs.length > 0 && (!p.categoryId || !selectedCategoryIds.has(p.categoryId))) return false;
      return true;
    });
    const fabricsCount = new Map<string, number>();
    const colorsCount = new Map<string, { hex: string; count: number }>();
    const occasionsCount = new Map<string, number>();
    const bordersCount = new Map<string, number>();
    const weavesCount = new Map<string, number>();
    const categoryCounts: Record<string, number> = {};
    const dynamicValueCounts = new Map<number, Map<number, number>>();
    let minAvailablePrice = Number.POSITIVE_INFINITY;
    let maxAvailablePrice = 0;

    for (const p of facetSourceRows) {
      const pr = Number(p.sellingPrice);
      if (pr < minAvailablePrice) minAvailablePrice = pr;
      if (pr > maxAvailablePrice) maxAvailablePrice = pr;
      if (p.categoryId) {
        const cat = catById.get(p.categoryId);
        if (cat) categoryCounts[cat.slug] = (categoryCounts[cat.slug] || 0) + 1;
      }
      if (p.fabricType) fabricsCount.set(p.fabricType, (fabricsCount.get(p.fabricType) || 0) + 1);
      if (p.color) {
        const existing = colorsCount.get(p.color) || { hex: p.colorHex || '#7A0E2E', count: 0 };
        colorsCount.set(p.color, { hex: existing.hex, count: existing.count + 1 });
      }
      if (p.occasion) occasionsCount.set(p.occasion, (occasionsCount.get(p.occasion) || 0) + 1);
      if (p.borderType) bordersCount.set(p.borderType, (bordersCount.get(p.borderType) || 0) + 1);
      if (p.weaveType) weavesCount.set(p.weaveType, (weavesCount.get(p.weaveType) || 0) + 1);

      for (const group of visibleAttributeGroups) {
        const storedRows = (prodAttrRowsByProduct.get(p.id) || []).filter((row) => row.groupId === group.id);
        const matchedValueIds = new Set<number>();
        for (const row of storedRows) {
          const matched = row.valueId
            ? group.values.find((value) => value.id === row.valueId)
            : group.values.find((value) => slugifyAttributeValue(value.value) === slugifyAttributeValue(row.valueText));
          if (matched) matchedValueIds.add(matched.id);
        }
        if (matchedValueIds.size === 0) {
          const legacyValueBySlug: Record<string, string> = {
            fabric: p.fabricType,
            occasion: p.occasion,
            colour: p.color,
            color: p.color,
            'weave-type': p.weaveType,
            weave: p.weaveType,
            'zari-type': p.borderType,
            border: p.borderType,
            'border-zari': p.borderType,
          };
          const legacyValue = legacyValueBySlug[String(group.slug).toLowerCase()];
          const matched = legacyValue
            ? group.values.find((value) => slugifyAttributeValue(value.value) === slugifyAttributeValue(legacyValue))
            : undefined;
          if (matched) matchedValueIds.add(matched.id);
        }
        if (matchedValueIds.size > 0) {
          const groupCounts = dynamicValueCounts.get(group.id) || new Map<number, number>();
          for (const valueId of matchedValueIds) groupCounts.set(valueId, (groupCounts.get(valueId) || 0) + 1);
          dynamicValueCounts.set(group.id, groupCounts);
        }
      }
    }
    if (!Number.isFinite(minAvailablePrice)) minAvailablePrice = 0;

    let filtered = allRows.filter((p) => {
      const cat = p.categoryId ? catById.get(p.categoryId) : null;
      const price = Number(p.sellingPrice);

      if (q) {
        const hay = `${p.name} ${p.sku} ${p.fabricType} ${p.color} ${p.occasion} ${p.weaveType} ${p.shortDescription || ''} ${cat?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categorySlugs.length > 0 && (!p.categoryId || !selectedCategoryIds.has(p.categoryId))) return false;
      if (fabricsFilter.length > 0 && !fabricsFilter.some((f) => p.fabricType.toLowerCase().includes(f))) return false;
      if (colorsFilter.length > 0 && !colorsFilter.some((c) => p.color.toLowerCase().includes(c))) return false;
      if (occasionsFilter.length > 0 && !occasionsFilter.some((o) => p.occasion.toLowerCase().includes(o))) return false;
      if (bordersFilter.length > 0 && !bordersFilter.some((b) => p.borderType.toLowerCase().includes(b))) return false;
      if (attrFilterPairs.length > 0) {
        const groupedRequested = new Map<string, string[]>();
        for (const pair of attrFilterPairs) {
          const list = groupedRequested.get(pair.groupSlug) || [];
          list.push(pair.valueSlug);
          groupedRequested.set(pair.groupSlug, list);
        }
        const assignedSet = prodAttrKeyMap.get(p.id) || new Set<string>();
        const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        for (const [grpSlug, valSlugs] of groupedRequested.entries()) {
          const hasMatch = valSlugs.some((valSlug) => {
            if (assignedSet.has(`${grpSlug}:${valSlug}`)) return true;
            if ((grpSlug === 'weave-type' || grpSlug === 'weave') && slugify(p.weaveType) === valSlug) return true;
            if ((grpSlug === 'border-zari' || grpSlug === 'zari-type' || grpSlug === 'border') && slugify(p.borderType) === valSlug) return true;
            if (grpSlug === 'fabric' && slugify(p.fabricType) === valSlug) return true;
            if (grpSlug === 'occasion' && slugify(p.occasion) === valSlug) return true;
            if ((grpSlug === 'colour' || grpSlug === 'color') && slugify(p.color) === valSlug) return true;
            return false;
          });
          if (!hasMatch) return false;
        }
      }
      if (minPrice > 0 && price < minPrice) return false;
      if (maxPrice > 0 && price > maxPrice) return false;
      if (inStockOnly && p.stockQuantity <= 0) return false;
      if (featured && !p.isFeatured) return false;
      if (newArrival && !p.isNewArrival) return false;
      if (bestseller && !p.isBestseller) return false;
      if (idsFilter.length > 0 && !idsFilter.includes(p.id)) return false;
      return true;
    });

    if (sort === 'price_asc') {
      filtered.sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
    } else if (sort === 'price_desc') {
      filtered.sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
    } else if (sort === 'newest') {
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sort === 'discount') {
      filtered.sort((a, b) => b.discountPercent - a.discountPercent);
    } else if (sort === 'bestseller') {
      filtered.sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller) || Number(b.isFeatured) - Number(a.isFeatured));
    } else if (sort === 'rating') {
      filtered.sort((a, b) => {
        const ra = revMap.get(a.id);
        const rb = revMap.get(b.id);
        const avgA = ra?.averageRating || 0;
        const avgB = rb?.averageRating || 0;
        return avgB - avgA || (rb?.count || 0) - (ra?.count || 0);
      });
    } else {
      filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const slice = filtered.slice((page - 1) * limit, page * limit);
    const ids = slice.map((p) => p.id);

    const [imgs, pVarRows, statsMap] =
      ids.length > 0
        ? await Promise.all([
            db
              .select()
              .from(productImages)
              .where(inArray(productImages.productId, ids))
              .orderBy(asc(productImages.sortOrder)),
            db
              .select()
              .from(productVariants)
              .where(inArray(productVariants.productId, ids)),
            getProductStatsMap(ids),
          ])
        : [[], [], new Map()];

    const imgMap = new Map<number, (typeof productImages.$inferSelect)[]>();
    for (const i of imgs) {
      const arr = imgMap.get(i.productId) || [];
      arr.push(i);
      imgMap.set(i.productId, arr);
    }
    const varMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    for (const v of pVarRows) {
      const arr = varMap.get(v.productId) || [];
      arr.push(v);
      varMap.set(v.productId, arr);
    }

    const items = slice.map((p) => {
      const pImgs = imgMap.get(p.id) || [];
      const pVars = (varMap.get(p.id) || []).map((v) => ({
        ...v,
        priceDelta: Number(v.priceDelta),
      }));
      const rev = revMap.get(p.id);
      const stats = statsMap.get(p.id);
      const cat = p.categoryId ? catById.get(p.categoryId) : null;
      const totalApprovedReviews = stats?.totalApprovedReviews ?? rev?.count ?? 0;
      return {
        ...p,
        regularPrice: Number(p.regularPrice),
        sellingPrice: Number(p.sellingPrice),
        taxRate: Number(p.taxRate),
        categoryName: cat?.name || null,
        categorySlug: cat?.slug || null,
        images: pImgs,
        variants: pVars,
        primaryImage: pImgs[0]?.imageUrl || null,
        averageRating: stats?.averageRating ?? rev?.averageRating ?? 0,
        reviewCount: totalApprovedReviews,
        totalApprovedReviews,
        totalPurchasingCustomers: stats?.totalPurchasingCustomers ?? 0,
      };
    });

    return res.json({
      success: true,
      products: items,
      pagination: { page, limit, total, totalPages },
      facets: {
        fabrics: Array.from(fabricsCount.keys()).sort(),
        colors: Array.from(colorsCount.keys()).sort(),
        occasions: Array.from(occasionsCount.keys()).sort(),
        borders: Array.from(bordersCount.keys()).sort(),
        borderCounts: Array.from(bordersCount.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        weaveCounts: Array.from(weavesCount.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        fabricCounts: Array.from(fabricsCount.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        colorSwatches: Array.from(colorsCount.entries()).map(([name, info]) => ({ name, hex: info.hex, count: info.count })).sort((a, b) => a.name.localeCompare(b.name)),
        occasionCounts: Array.from(occasionsCount.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name)),
        categoryCounts,
        attributeGroups: visibleAttributeGroups
          .map((group) => {
            const counts = dynamicValueCounts.get(group.id) || new Map<number, number>();
            return {
              ...group,
              values: group.values
                .filter((value) => (counts.get(value.id) || 0) > 0)
                .map((value) => ({ ...value, count: counts.get(value.id) || 0 })),
            };
          })
          .filter((group) => group.values.length > 0),
        totalPublished: allRows.length,
        priceRange: { min: minAvailablePrice, max: maxAvailablePrice },
      },
    });
  } catch (err) {
    console.error('Products list error:', err);
    return res.status(500).json({ success: false, error: 'Unable to fetch sarees.' });
  }
});

// GET /api/v1/products/:slug
router.get('/products/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const previewDraft = isAdminPreviewRequest(req);
    const slugOrId = String(req.params.slug);
    let [product] = await db
      .select()
      .from(products)
      .where(
        previewDraft
          ? eq(products.slug, slugOrId)
          : and(eq(products.slug, slugOrId), eq(products.status, 'published'))
      )
      .limit(1);
    if (!product && /^\d+$/.test(slugOrId)) {
      [product] = await db
        .select()
        .from(products)
        .where(
          previewDraft
            ? eq(products.id, Number(slugOrId))
            : and(eq(products.id, Number(slugOrId)), eq(products.status, 'published'))
        )
        .limit(1);
    }
    if (!product || product.status === 'archived') {
      return res.status(404).json({ success: false, error: 'Saree not found.' });
    }

    const [imgs, vars, revs, cat, activeCoupons, prodAttrRows, attrGrpRows] = await Promise.all([
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.sortOrder)),
      db.select().from(productVariants).where(eq(productVariants.productId, product.id)),
      db
        .select()
        .from(reviews)
        .where(eq(reviews.productId, product.id))
        .orderBy(desc(reviews.createdAt)),
      product.categoryId
        ? db.select().from(categories).where(eq(categories.id, product.categoryId)).limit(1)
        : Promise.resolve([]),
      db.select().from(coupons).where(eq(coupons.isActive, true)).orderBy(asc(coupons.minOrderAmount)),
      db.select().from(productAttributes).where(eq(productAttributes.productId, product.id)),
      db.select().from(attributeGroups),
    ]);

    const now = new Date();
    const availableOffers = activeCoupons
      .filter((c) => isCouponCurrentlyEligible(c, now))
      .map((c) => ({
        code: c.code,
        description: c.description,
        discountType: c.discountType,
        discountValue: Number(c.discountValue),
        minOrderAmount: Number(c.minOrderAmount),
        maxDiscountAmount: c.maxDiscountAmount != null ? Number(c.maxDiscountAmount) : null,
        expiresAt: c.expiresAt ? new Date(c.expiresAt).toISOString() : null,
      }));

    const approvedReviews = revs.filter((r) => r.isApproved);
    const fair = computeFairProductRating(approvedReviews);

    const groupNameById = new Map(attrGrpRows.map((g) => [g.id, { name: g.name, slug: g.slug }]));
    const seenAttrKeys = new Set<string>();
    const attributes: { groupId: number; groupName: string; groupSlug: string; valueId: number | null; valueText: string }[] = [];
    for (const pa of prodAttrRows) {
      const grp = groupNameById.get(pa.groupId);
      const groupName = grp?.name || 'Attribute';
      const val = String(pa.valueText || '').trim();
      if (!val) continue;
      const dedupKey = `${groupName.trim().toLowerCase()}::${val.toLowerCase()}`;
      if (seenAttrKeys.has(dedupKey)) continue;
      seenAttrKeys.add(dedupKey);
      attributes.push({
        groupId: pa.groupId,
        groupName,
        groupSlug: grp?.slug || '',
        valueId: pa.valueId,
        valueText: val,
      });
    }

    const candidates = await db
      .select()
      .from(products)
      .where(eq(products.status, 'published'))
      .orderBy(desc(products.isFeatured), desc(products.createdAt));

    const scored = candidates
      .filter((p) => p.id !== product.id)
      .map((p) => {
        let score = 0;
        if (product.categoryId && p.categoryId === product.categoryId) score += 4;
        if (product.fabricType && p.fabricType.toLowerCase() === product.fabricType.toLowerCase()) score += 3;
        if (product.color && p.color.toLowerCase() === product.color.toLowerCase()) score += 2;
        if (product.occasion && p.occasion.toLowerCase() === product.occasion.toLowerCase()) score += 2;
        if (product.weaveType && p.weaveType.toLowerCase() === product.weaveType.toLowerCase()) score += 1;
        if (p.stockQuantity > 0) score += 5;
        return { p, score };
      })
      .sort((a, b) => b.score - a.score);

    const relatedLimit = Math.min(12, Math.max(4, Number(req.query.relatedLimit) || 4));
    const relatedCandidates = scored.slice(0, relatedLimit).map((x) => x.p);
    const hasMoreRelated = scored.length > relatedLimit;
    const relIds = relatedCandidates.map((r) => r.id);
    const [relImgs, relVars, detailStatsMap] = await Promise.all([
      relIds.length > 0
        ? db
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, relIds))
            .orderBy(asc(productImages.sortOrder))
        : Promise.resolve([]),
      relIds.length > 0
        ? db.select().from(productVariants).where(inArray(productVariants.productId, relIds))
        : Promise.resolve([]),
      getProductStatsMap([product.id, ...relIds]),
    ]);
    const relImgMap = new Map<number, string>();
    for (const ri of relImgs) {
      if (!relImgMap.has(ri.productId)) relImgMap.set(ri.productId, ri.imageUrl);
    }
    const relVarMap = new Map<number, (typeof productVariants.$inferSelect)[]>();
    for (const rv of relVars) {
      const arr = relVarMap.get(rv.productId) || [];
      arr.push(rv);
      relVarMap.set(rv.productId, arr);
    }
    const selfStats = detailStatsMap.get(product.id);

    return res.json({
      success: true,
      product: {
        ...product,
        regularPrice: Number(product.regularPrice),
        sellingPrice: Number(product.sellingPrice),
        taxRate: Number(product.taxRate),
        categoryName: cat[0]?.name || null,
        categorySlug: cat[0]?.slug || null,
        images: imgs,
        primaryImage: imgs[0]?.imageUrl || null,
        variants: vars.map((v) => ({ ...v, priceDelta: Number(v.priceDelta) })),
        attributes,
        reviews: approvedReviews.slice(0, 5),
        averageRating: fair.averageRating,
        reviewCount: fair.totalApproved,
        totalApprovedReviews: fair.totalApproved,
        totalPurchasingCustomers: selfStats?.totalPurchasingCustomers ?? 0,
        ratingSummary: fair,
        availableOffers,
      },
      related: relatedCandidates.map((r) => {
        const rs = detailStatsMap.get(r.id);
        return {
          ...r,
          regularPrice: Number(r.regularPrice),
          sellingPrice: Number(r.sellingPrice),
          primaryImage: relImgMap.get(r.id) || null,
          variants: (relVarMap.get(r.id) || []).map((v) => ({ ...v, priceDelta: Number(v.priceDelta) })),
          averageRating: rs?.averageRating ?? 0,
          reviewCount: rs?.totalApprovedReviews ?? 0,
          totalApprovedReviews: rs?.totalApprovedReviews ?? 0,
          totalPurchasingCustomers: rs?.totalPurchasingCustomers ?? 0,
        };
      }),
      hasMoreRelated,
      relatedExploreUrl: cat[0]?.slug ? `/category/${cat[0].slug}` : '/sarees',
    });
  } catch (err) {
    console.error('Product detail error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load product details.' });
  }
});

// GET /api/v1/products/:slug/reviews - Paginated, sortable, filterable approved reviews + my submission quota
router.get('/products/:slug/reviews', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const slugOrId = String(req.params.slug);
    let [product] = await db.select().from(products).where(eq(products.slug, slugOrId)).limit(1);
    if (!product && /^\d+$/.test(slugOrId)) {
      [product] = await db.select().from(products).where(eq(products.id, Number(slugOrId))).limit(1);
    }
    if (!product || product.status !== 'published') {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const sort = String(req.query.sort || 'recent');
    const ratingFilter = req.query.rating ? Number(req.query.rating) : 0;
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 5)));

    const allForProduct = await db
      .select()
      .from(reviews)
      .where(eq(reviews.productId, product.id))
      .orderBy(desc(reviews.createdAt), desc(reviews.id));

    const approvedAll = allForProduct.filter((r) => r.isApproved);
    const fair = computeFairProductRating(approvedAll);

    let filtered = approvedAll;
    if (ratingFilter >= 1 && ratingFilter <= 5) {
      filtered = approvedAll.filter((r) => r.rating === ratingFilter);
    }

    if (sort === 'highest') {
      filtered = [...filtered].sort((a, b) => b.rating - a.rating || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sort === 'lowest') {
      filtered = [...filtered].sort((a, b) => a.rating - b.rating || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pageItems = filtered.slice((page - 1) * limit, page * limit);

    let myReviewUsage: {
      count: number;
      limit: number;
      remaining: number;
      myReviews: typeof allForProduct;
    } | null = null;
    if (req.authUser) {
      const mine = allForProduct.filter((r) => r.userId === req.authUser!.id);
      myReviewUsage = {
        count: mine.length,
        limit: 3,
        remaining: Math.max(0, 3 - mine.length),
        myReviews: mine,
      };
    }

    return res.json({
      success: true,
      reviews: pageItems,
      ratingSummary: fair,
      pagination: { page, limit, total, totalPages },
      myReviewUsage,
    });
  } catch (err) {
    console.error('Get product reviews error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load reviews.' });
  }
});

// POST /api/v1/products/:id/reviews/upload - Customer review photo upload (images only)
router.post('/products/:id/reviews/upload', requireAuth, (req: AuthRequest, res) => {
  mediaUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ success: false, error: err?.message || 'Upload one image (max 10 MB).' });
    try {
      if (!req.file) return res.status(400).json({ success: false, error: 'Choose an image file.' });
      const saved = saveMedia(req.file);
      if (saved.mediaType !== 'image') {
        return res.status(400).json({ success: false, error: 'Only photo uploads (JPG, PNG, WebP) are supported for reviews.' });
      }
      return res.status(201).json({ success: true, imageUrl: saved.imageUrl });
    } catch (error: any) {
      return res.status(400).json({ success: false, error: error?.message || 'Image upload failed.' });
    }
  });
});

// POST /api/v1/products/:id/reviews - Transactional atomic max 3 reviews per customer per product
router.post('/products/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const rating = Number(req.body?.rating);
    const title = String(req.body?.title || '').trim();
    const comment = String(req.body?.comment || '').trim();
    const imageUrls = sanitizeReviewImageUrls(req.body?.imageUrls);

    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ success: false, error: 'Invalid product identifier.' });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5.' });
    }
    if (title.length > 150) {
      return res.status(400).json({ success: false, error: 'Review headline must be 150 characters or fewer.' });
    }
    if (comment.length < 5 || comment.length > 3000) {
      return res.status(400).json({ success: false, error: 'Review description must be between 5 and 3000 characters.' });
    }

    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, productId), eq(products.status, 'published')))
      .limit(1);
    if (!product) return res.status(404).json({ success: false, error: 'Product not found.' });

    const userId = req.authUser!.id;
    const txResult = await db.transaction(async (tx) => {
      // Lock the authenticated user row inside transaction to serialize concurrent submissions by this customer
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');

      const existing = await tx
        .select()
        .from(reviews)
        .where(and(eq(reviews.productId, productId), eq(reviews.userId, userId)))
        .orderBy(desc(reviews.createdAt));

      if (existing.length >= 3) {
        return { ok: false as const, error: 'You have reached the maximum limit of 3 reviews for this product.', status: 400 as const };
      }

      const duplicateSameComment = existing.some(
        (r) =>
          r.comment.trim().toLowerCase() === comment.toLowerCase() &&
          (r.title || '').trim().toLowerCase() === title.toLowerCase()
      );
      if (duplicateSameComment) {
        return { ok: false as const, error: 'You have already submitted an identical review for this saree.', status: 409 as const };
      }

      const purchases = await tx
        .select({ id: orders.id })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(and(eq(orderItems.productId, productId), eq(orders.userId, userId), eq(orders.orderStatus, 'Delivered')))
        .limit(1);

      const [created] = await tx
        .insert(reviews)
        .values({
          productId,
          userId,
          authorName: req.authUser!.fullName,
          rating,
          title: title || null,
          comment,
          imageUrls,
          isVerifiedPurchase: purchases.length > 0,
          isApproved: false,
          moderationStatus: 'pending',
          isEdited: false,
          updatedAt: new Date(),
        })
        .returning();

      return { ok: true as const, created, totalCount: existing.length + 1 };
    });

    if (!txResult.ok) {
      return res.status(txResult.status).json({ success: false, error: txResult.error });
    }

    const appUrl = process.env.APP_URL || 'http://localhost:5000';
    await notifyCustomer({
      userId,
      eventType: 'review_submitted',
      category: 'reviews',
      title: `Review Received for ${product.name}`,
      message: `Thank you for reviewing ${product.name}! Your rating (${rating}/5) is queued for moderation.`,
      entityType: 'review',
      entityId: txResult.created.id,
      destinationUrl: `/product/${product.slug}`,
      dedupKey: `review-sub:${txResult.created.id}`,
      bypassPreference: true,
    }).catch(() => {});

    await notifyAdmin({
      eventType: 'new_review_pending',
      category: 'reviews',
      title: `New Product Review (${rating}/5)`,
      message: `${req.authUser!.fullName} submitted a review for ${product.name}.`,
      entityType: 'review',
      entityId: txResult.created.id,
      destinationUrl: '/admin',
      dedupKey: `admin-review:${txResult.created.id}`,
    }).catch(() => {});

    if (req.authUser!.email) {
      await queueTemplateEmail({
        recipient: req.authUser!.email,
        userId,
        templateKey: 'order_status_shipping',
        category: 'transactional',
        eventKey: `review-submitted-email-${txResult.created.id}`,
        vars: {
          customerName: req.authUser!.fullName,
          orderNumber: `Review (${product.name})`,
          orderStatus: 'Pending Moderation',
          carrier: 'Keerthana Customer Care',
          trackingNumber: `REV-${txResult.created.id}`,
          estimatedLocation: product.name,
          statusNote: 'Your review has been received and will appear on the storefront once approved.',
          trackingUrl: `${appUrl}/product/${product.slug}`,
        },
        fallbackSubject: `Thank you for reviewing ${product.name}`,
        fallbackText: `We received your ${rating}-star review for ${product.name}.`,
      }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      review: txResult.created,
      submissionCount: txResult.totalCount,
      remaining: Math.max(0, 3 - txResult.totalCount),
      message: 'Your review is awaiting admin approval.',
    });
  } catch (err) {
    console.error('Create review error:', err);
    return res.status(500).json({ success: false, error: 'Unable to submit review.' });
  }
});

// PUT /api/v1/products/:id/reviews/:reviewId - Edit own review without increasing 3-review quota
router.put('/products/:id/reviews/:reviewId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const reviewId = Number(req.params.reviewId);
    const rating = Number(req.body?.rating);
    const title = String(req.body?.title || '').trim();
    const comment = String(req.body?.comment || '').trim();
    const imageUrls = req.body?.imageUrls !== undefined ? sanitizeReviewImageUrls(req.body.imageUrls) : undefined;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5.' });
    }
    if (title.length > 150 || comment.length < 5 || comment.length > 3000) {
      return res.status(400).json({ success: false, error: 'Review description must be between 5 and 3000 characters.' });
    }

    const [existing] = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.id, reviewId), eq(reviews.productId, productId), eq(reviews.userId, req.authUser!.id)))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Review not found or access denied.' });
    }

    const [updated] = await db
      .update(reviews)
      .set({
        rating,
        title: title || null,
        comment,
        ...(imageUrls !== undefined ? { imageUrls } : {}),
        isEdited: true,
        isApproved: false,
        moderationStatus: 'pending',
        updatedAt: new Date(),
      })
      .where(eq(reviews.id, reviewId))
      .returning();

    return res.json({
      success: true,
      review: updated,
      message: 'Your edited review has been submitted for re-approval.',
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to update review.' });
  }
});

// DELETE /api/v1/products/:id/reviews/:reviewId - Customer deletes own review
router.delete('/products/:id/reviews/:reviewId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    const reviewId = Number(req.params.reviewId);
    const [existing] = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.id, reviewId), eq(reviews.productId, productId), eq(reviews.userId, req.authUser!.id)))
      .limit(1);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Review not found or access denied.' });
    }
    await db.delete(reviews).where(eq(reviews.id, reviewId));
    return res.json({ success: true, deleted: true });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to delete review.' });
  }
});

// GET /api/v1/attributes - Public active attribute groups + values for Catalog filters
router.get('/attributes', async (_req, res) => {
  try {
    const groups = await getDynamicAttributeGroupsWithValues(false);
    return res.json({ success: true, groups });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to fetch attributes.' });
  }
});

function formatStorefrontCategories(
  rawCatRows: (typeof categories.$inferSelect)[],
  prodRows: { categoryId: number | null }[],
  previewDraft: boolean
) {
  const effectiveCats = rawCatRows
    .map((c) => {
      if (!previewDraft) return c;
      const dMeta = (c.draftConfig as any)?.categoryMeta;
      return dMeta
        ? {
            ...c,
            name: dMeta.name ?? c.name,
            slug: dMeta.slug ?? c.slug,
            parentId: dMeta.parentId !== undefined ? (dMeta.parentId ? Number(dMeta.parentId) : null) : c.parentId,
            description: dMeta.description ?? c.description,
            imageUrl: dMeta.imageUrl !== undefined ? dMeta.imageUrl : c.imageUrl,
            bannerUrl: dMeta.bannerUrl !== undefined ? dMeta.bannerUrl : c.bannerUrl,
            iconName: dMeta.iconName ?? c.iconName,
            displayOrder: dMeta.displayOrder !== undefined ? Number(dMeta.displayOrder) : c.displayOrder,
            showOnHomepage: dMeta.showOnHomepage !== undefined ? Boolean(dMeta.showOnHomepage) : c.showOnHomepage,
            showInNavigation: dMeta.showInNavigation !== undefined ? Boolean(dMeta.showInNavigation) : c.showInNavigation,
            isActive: dMeta.isActive !== undefined ? Boolean(dMeta.isActive) : c.isActive,
          }
        : c;
    })
    .filter((c) => c.isActive && !c.isArchived && (previewDraft || c.isPublished));

  return effectiveCats
    .map((c) => {
      const descIds = getCategoryDescendantIds([c.id], effectiveCats);
      const count = prodRows.filter((p) => p.categoryId && descIds.has(p.categoryId)).length;
      const chain = getCategoryAncestorChain(c.id, effectiveCats, previewDraft);
      return {
        ...c,
        productCount: count,
        breadcrumb: chain.map((x) => ({ id: x.id, name: x.name, slug: x.slug })),
        depth: Math.max(0, chain.length - 1),
      };
    })
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
}

// GET /api/v1/categories
router.get('/categories', optionalAuth, async (req: AuthRequest, res) => {
  const previewDraft = isAdminPreviewRequest(req);
  const [rows, prodRows] = await Promise.all([
    db.select().from(categories).where(eq(categories.isArchived, false)).orderBy(asc(categories.displayOrder), asc(categories.id)),
    previewDraft
      ? db.select({ categoryId: products.categoryId, status: products.status }).from(products)
      : db.select({ categoryId: products.categoryId }).from(products).where(eq(products.status, 'published')),
  ]);
  const validProds = previewDraft ? (prodRows as any[]).filter((p) => p.status !== 'archived') : prodRows;
  return res.json({
    success: true,
    categories: formatStorefrontCategories(rows, validProds, previewDraft),
  });
});

// GET /api/v1/content/storefront
router.get('/content/storefront', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const previewDraft = isAdminPreviewRequest(req);
    const [settingRows, bannerRows, catRows, testRows, prodRows, announcementsPayload, shipSettings] = await Promise.all([
      db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1),
      db.select().from(banners).orderBy(asc(banners.sortOrder)),
      db.select().from(categories).where(eq(categories.isArchived, false)).orderBy(asc(categories.displayOrder), asc(categories.id)),
      db.select().from(testimonials).where(eq(testimonials.isActive, true)).orderBy(desc(testimonials.createdAt)),
      previewDraft
        ? db.select({ categoryId: products.categoryId, status: products.status }).from(products)
        : db.select({ categoryId: products.categoryId }).from(products).where(eq(products.status, 'published')),
      getDynamicAnnouncementsPayload(),
      ensureDefaultShippingSettings(),
    ]);

    const validProds = previewDraft ? (prodRows as any[]).filter((p) => p.status !== 'archived') : prodRows;

    const razorpayConfig = await getRazorpayConfig();
    const onlinePaymentEnabled = Boolean(razorpayConfig.enabled && razorpayConfig.keyId && razorpayConfig.keySecret);

    const mergedSettings = {
      ...DEFAULT_SITE_SETTINGS,
      ...((settingRows[0]?.settingValue as Record<string, unknown>) || {}),
      freeShippingThreshold: Number(shipSettings.freeShippingThreshold),
      freeShippingEnabled: Boolean(shipSettings.freeShippingEnabled),
      standardShippingFee: Number(shipSettings.standardShippingCharge),
      expressShippingFee: Number(shipSettings.expressShippingCharge),
      sameDayShippingFee: Number(shipSettings.sameDayShippingCharge),
      returnsEnabled: Boolean(shipSettings.returnsEnabled),
      returnPeriodDays: Number(shipSettings.returnPeriodDays),
      announcementEnabled: announcementsPayload.displaySettings.enabled,
      announcementText: announcementsPayload.combinedText,
      announcementConfig: announcementsPayload.displaySettings,
      announcementMessages: announcementsPayload.messages,
    };

    return res.json({
      success: true,
      settings: mergedSettings,
      shippingConfig: {
        freeShippingEnabled: Boolean(shipSettings.freeShippingEnabled),
        freeShippingThreshold: Number(shipSettings.freeShippingThreshold),
        standardShippingCharge: Number(shipSettings.standardShippingCharge),
        expressShippingCharge: Number(shipSettings.expressShippingCharge),
        sameDayShippingCharge: Number(shipSettings.sameDayShippingCharge),
        returnsEnabled: Boolean(shipSettings.returnsEnabled),
        returnPeriodDays: Number(shipSettings.returnPeriodDays),
        estimatedDeliveryText: shipSettings.estimatedDeliveryText,
      },
      paymentConfig: {
        codEnabled: false,
        onlinePaymentEnabled,
        gatewayName: onlinePaymentEnabled ? 'Razorpay' : null,
        isTestMode: razorpayConfig.mode !== 'live',
      },
      banners: bannerRows,
      categories: formatStorefrontCategories(catRows, validProds, previewDraft),
      testimonials: testRows,
    });
  } catch (err) {
    console.error('Storefront content error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load storefront content.' });
  }
});

// GET /api/v1/content/pages/:slug
router.get('/content/pages/:slug', async (req, res) => {
  const slug = String(req.params.slug);
  const [page] = await db.select().from(contentPages).where(eq(contentPages.slug, slug)).limit(1);
  if (!page) return res.status(404).json({ success: false, error: 'Page not found.' });
  return res.json({ success: true, page });
});

// GET /api/v1/shipping/pincode/:pincode
router.get('/shipping/pincode/:pincode', async (req, res) => {
  const pin = String(req.params.pincode || '').trim();
  if (!/^[1-9]\d{5}$/.test(pin)) {
    return res.status(400).json({ success: false, error: 'Please enter a valid 6-digit Indian pincode.' });
  }
  const suggestedState = getIndianStateFromPincode(pin);
  if (!suggestedState) {
    return res.status(400).json({
      success: false,
      serviceable: false,
      error: 'We could not recognize this Indian PIN code. Please verify and try again.',
    });
  }

  const [shipCfg, zones] = await Promise.all([
    ensureDefaultShippingSettings(),
    getActiveShippingZones(),
  ]);

  const queryLower = `${pin} ${suggestedState}`.toLowerCase();
  const matchedZone =
    zones.find((z) => {
      const tokens = String(z.statesOrPrefixes || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      return tokens.some((tok) => pin.startsWith(tok) || suggestedState.toLowerCase() === tok || queryLower.includes(tok));
    }) || null;

  const codAvailable = process.env.PAYMENTS_TEST_ALLOW_COD === 'true';
  const suggestedCity = getSuggestedCityFromPincode(pin);
  const estimatedDays =
    matchedZone?.estimatedDays ||
    shipCfg.estimatedDeliveryText ||
    null;

  return res.json({
    success: true,
    serviceable: true,
    pincode: pin,
    codAvailable,
    onlinePaymentAvailable: true,
    estimatedDeliveryText: estimatedDays,
    standardDays: matchedZone?.estimatedDays || shipCfg.estimatedDeliveryText || null,
    expressDays: Number(shipCfg.expressShippingCharge) > 0 ? '2–3 business days' : null,
    freeShippingEnabled: shipCfg.freeShippingEnabled,
    freeShippingThreshold: Number(shipCfg.freeShippingThreshold),
    standardShippingCharge:
      matchedZone?.chargeOverride != null
        ? Number(matchedZone.chargeOverride)
        : Number(shipCfg.standardShippingCharge),
    returnsEnabled: shipCfg.returnsEnabled,
    returnPeriodDays: shipCfg.returnPeriodDays,
    matchedZoneName: matchedZone?.name || null,
    suggestedCity,
    suggestedState,
  });
});

// Public Published News & Articles
router.get('/articles', async (_req, res) => {
  const list = await db
    .select()
    .from(articles)
    .where(eq(articles.status, 'published'))
    .orderBy(desc(articles.publishedAt), desc(articles.createdAt))
    .limit(30);
  return res.json({ success: true, articles: list });
});

router.get('/articles/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const [article] = await db
    .select()
    .from(articles)
    .where(and(eq(articles.slug, slug), eq(articles.status, 'published')))
    .limit(1);
  if (!article) return res.status(404).json({ success: false, error: 'Article not found.' });
  return res.json({ success: true, article });
});

// POST /api/v1/newsletter
router.post('/newsletter', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email.includes('@')) {
    return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
  }
  return res.json({
    success: true,
    message: 'Welcome to the Keerthana Loom Circle! Watch your inbox for festive previews.',
  });
});

// OpenAPI Documentation JSON & HTML
router.get('/docs.json', (_req, res) => {
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Keerthana Collections E-Commerce REST API',
      version: '1.0.0',
      description: 'Full-stack saree storefront, checkout, Razorpay verification, and protected admin operations API.',
    },
    paths: {
      '/api/v1/products': { get: { summary: 'List & filter published sarees' } },
      '/api/v1/products/{slug}': { get: { summary: 'Get saree details, variants, and reviews' } },
      '/api/v1/cart': { get: { summary: 'Fetch SQL-persisted shopping cart' } },
      '/api/v1/checkout/place-order': { post: { summary: 'Transactional order placement with stock lock' } },
      '/api/v1/payments/verify': { post: { summary: 'Server-side HMAC-SHA256 Razorpay verification' } },
      '/api/v1/admin/dashboard': { get: { summary: 'Protected real-database analytics & KPIs' } },
    },
  });
});

router.get('/docs', (_req, res) => {
  res.type('html').send(`<!doctype html><html><head><title>Keerthana Collections API Docs</title></head><body style="font-family:system-ui;max-width:860px;margin:40px auto;padding:0 20px;color:#2D181E;background:#FFF9F6"><h1 style="color:#7A0E2E">Keerthana Collections REST API v1</h1><p>OpenAPI specification available at <a href="/api/v1/docs.json">/api/v1/docs.json</a>.</p><ul><li><strong>Auth:</strong> /api/v1/auth/{register,login,google,otp/request,otp/verify,refresh,logout,admin-bootstrap}</li><li><strong>Catalog:</strong> /api/v1/products, /api/v1/categories, /api/v1/content/storefront</li><li><strong>Commerce:</strong> /api/v1/cart, /api/v1/wishlist, /api/v1/checkout/place-order, /api/v1/payments/verify, /api/v1/orders</li><li><strong>Admin (Protected):</strong> /api/v1/admin/{dashboard,seed-dev,products,orders,categories,carts,addresses,coupons,banners,cms,customers,messages,returns,notifications,reviews,audit-logs}</li></ul></body></html>`);
});

export default router;
