import { asc, count, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  announcementMessages,
  attributeGroups,
  attributeValues,
  categories,
  categoryAttributes,
  productAttributes,
  products,
  siteSettings,
} from '../../src/db/schema.ts';
import { seedDevelopmentCatalog } from './seedService.ts';
import { ensureDefaultShippingSettings } from './shippingService.ts';

function slugify(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const DEFAULT_ANNOUNCEMENTS = [
  {
    templateKey: 'free_shipping_threshold',
    message: 'Free Shipping on Orders of ₹{{free_shipping_threshold}} or More',
    iconKey: 'truck',
    linkUrl: '/sarees',
    linkLabel: 'Shop Now',
    sortOrder: 1,
    isActive: true,
    isDefault: true,
  },
  {
    templateKey: 'easy_returns',
    message: 'Easy Returns Within {{return_days}} Days',
    iconKey: 'rotate',
    linkUrl: '/return-refund-policy',
    linkLabel: 'Return Policy',
    sortOrder: 2,
    isActive: true,
    isDefault: true,
  },
  {
    templateKey: 'authenticity',
    message: '100% Authentic & Handpicked Sarees',
    iconKey: 'sparkles',
    linkUrl: '/about-us',
    linkLabel: 'Our Craft',
    sortOrder: 3,
    isActive: true,
    isDefault: true,
  },
];

let announcementsSeeded = false;
export async function ensureDefaultAnnouncements() {
  if (announcementsSeeded) return;
  try {
    const existingCountRes = await db.select({ value: count() }).from(announcementMessages);
    if (Number(existingCountRes[0]?.value || 0) === 0) {
      for (const item of DEFAULT_ANNOUNCEMENTS) {
        await db
          .insert(announcementMessages)
          .values(item)
          .onConflictDoNothing({ target: announcementMessages.templateKey });
      }
    }
    announcementsSeeded = true;
  } catch (err) {
    console.error('Seed announcement templates error:', err);
  }
}

export async function getDynamicAnnouncementsPayload() {
  await ensureDefaultAnnouncements();
  const [rows, ship, genRes] = await Promise.all([
    db.select().from(announcementMessages).orderBy(asc(announcementMessages.sortOrder), asc(announcementMessages.id)),
    ensureDefaultShippingSettings(),
    db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1),
  ]);

  const genVal = (genRes[0]?.settingValue as Record<string, any>) || {};
  const enabled = genVal.announcementEnabled !== false;
  const displaySettings = {
    enabled,
    scrollSpeed: Number(genVal.announcementScrollSpeed || 28),
    direction: genVal.announcementDirection === 'right' ? 'right' : 'left',
    desktopMode: genVal.announcementDesktopMode === 'ticker' ? 'ticker' : 'static',
    mobileMode: genVal.announcementMobileMode === 'static' ? 'static' : 'marquee',
    showSocialIcons: genVal.announcementShowSocial !== false,
  };

  const now = new Date();
  const thresholdFormatted = Math.round(Number(ship.freeShippingThreshold || 2500)).toLocaleString('en-IN');
  const vars: Record<string, string> = {
    free_shipping_threshold: thresholdFormatted,
    return_days: String(ship.returnPeriodDays ?? 7),
    store_name: String(genVal.brandName || 'Keerthana Collections'),
    offer_percentage: String(genVal.promoOfferPercentage || '30'),
    offer_end_date: String(genVal.promoEndDate || 'Limited Time'),
  };

  const activeItems = rows
    .filter((r) => {
      if (!r.isActive) return false;
      if (r.startAt && new Date(r.startAt) > now) return false;
      if (r.endAt && new Date(r.endAt) < now) return false;
      // Dynamically hide conflicting threshold/return announcements when disabled
      if ((r.templateKey === 'free_shipping_threshold' || r.message.includes('{{free_shipping_threshold}}')) && !ship.freeShippingEnabled) {
        return false;
      }
      if ((r.templateKey === 'easy_returns' || r.message.includes('{{return_days}}')) && !ship.returnsEnabled) {
        return false;
      }
      return true;
    })
    .map((r) => ({
      id: r.id,
      templateKey: r.templateKey,
      message: String(r.message || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? ''),
      rawMessage: r.message,
      iconKey: r.iconKey || 'sparkles',
      linkUrl: r.linkUrl,
      linkLabel: r.linkLabel,
      sortOrder: r.sortOrder,
    }));

  const combinedText = activeItems.map((i) => i.message).join('  |  ');

  return {
    displaySettings,
    messages: activeItems,
    allAdminMessages: rows,
    combinedText,
  };
}

const DEFAULT_ATTR_GROUPS: {
  slug: string;
  name: string;
  description: string;
  values: { value: string; colorHex?: string }[];
}[] = [
  {
    slug: 'fabric',
    name: 'Fabric',
    description: 'Primary handloom weave textile',
    values: [
      { value: 'Banarasi Katan Silk' },
      { value: 'Pure Mulberry Kanchipuram Silk' },
      { value: 'Pure Yeola Paithani Silk' },
      { value: 'Chanderi Silk Cotton' },
      { value: 'Pure Ghicha Tussar Silk' },
      { value: 'Pure Katan Silk' },
      { value: 'Kora Silk Organza' },
      { value: 'Pure Linen' },
    ],
  },
  {
    slug: 'occasion',
    name: 'Occasion',
    description: 'Ideal celebration and styling context',
    values: [
      { value: 'Bridal' },
      { value: 'Wedding' },
      { value: 'Festive' },
      { value: 'Party' },
      { value: 'Daily & Workwear' },
    ],
  },
  {
    slug: 'colour',
    name: 'Colour',
    description: 'Dominant saree body colour and swatch',
    values: [
      { value: 'Maroon', colorHex: '#7A0E2E' },
      { value: 'Crimson Red', colorHex: '#B31D34' },
      { value: 'Magenta Rose', colorHex: '#9E195B' },
      { value: 'Blush Rose', colorHex: '#D8969C' },
      { value: 'Champagne Gold', colorHex: '#C8A776' },
      { value: 'Deep Maroon', colorHex: '#650D25' },
      { value: 'Ivory Champagne', colorHex: '#E6CFA8' },
      { value: 'Emerald Green', colorHex: '#1F6E4A' },
    ],
  },
  {
    slug: 'weave-type',
    name: 'Weave Type',
    description: 'Regional loom technique',
    values: [
      { value: 'Handloom Kadwa Brocade' },
      { value: '3-Ply Korvai Handloom' },
      { value: 'Tapestry Handloom' },
      { value: 'Fine Chanderi Handloom' },
      { value: 'Artisanal Slub Handloom' },
      { value: 'Handloom' },
    ],
  },
  {
    slug: 'zari-type',
    name: 'Border / Zari Type',
    description: 'Border craftsmanship and zari finish',
    values: [
      { value: 'Antique Gold Kadwa Zari' },
      { value: 'Heavy Korvai Temple Zari' },
      { value: 'Muniya Parrot Zari Border' },
      { value: 'Delicate Meenakari Zari' },
      { value: 'Scalloped Gold Zari' },
      { value: 'Zari Woven' },
    ],
  },
  {
    slug: 'saree-type',
    name: 'Saree Type',
    description: 'Regional weave heritage classification',
    values: [
      { value: 'Banarasi' },
      { value: 'Kanchipuram' },
      { value: 'Paithani' },
      { value: 'Chanderi' },
      { value: 'Tussar' },
      { value: 'Organza' },
    ],
  },
  {
    slug: 'pattern',
    name: 'Pattern',
    description: 'Motif and drape artwork',
    values: [
      { value: 'Floral Jaal' },
      { value: 'Temple Border' },
      { value: 'Peacock Pallu' },
      { value: 'Zari Butis' },
      { value: 'Handloom Checks' },
    ],
  },
  {
    slug: 'saree-length',
    name: 'Saree Length',
    description: 'Standard and specialty saree lengths',
    values: [
      { value: '5.5 meters (Standard)' },
      { value: '6.3 meters (With Blouse)' },
      { value: '9 Yards (Madisar / Nauvari)' },
    ],
  },
  {
    slug: 'blouse-type',
    name: 'Blouse Type',
    description: 'Running or contrast unstitched blouse piece',
    values: [
      { value: 'Running Silk Blouse (0.8m)' },
      { value: 'Contrast Zari Blouse (0.9m)' },
      { value: 'Brocade Unstitched Blouse' },
      { value: 'No Blouse Piece' },
    ],
  },
];

let attrsSeeded = false;
export async function ensureDefaultAttributes() {
  if (attrsSeeded) return;
  try {
    const groupIcons: Record<string, string> = {
      fabric: 'layers',
      occasion: 'calendar',
      colour: 'palette',
      'weave-type': 'grid',
      'zari-type': 'sparkles',
      'saree-type': 'tag',
      pattern: 'grid',
      'saree-length': 'tag',
      'blouse-type': 'sparkles',
    };
    const groupSelections: Record<string, string> = {
      fabric: 'single',
      occasion: 'multi',
      colour: 'multi',
      'weave-type': 'single',
      'zari-type': 'single',
      'saree-type': 'single',
      pattern: 'multi',
      'saree-length': 'single',
      'blouse-type': 'single',
    };
    const groupInputs: Record<string, string> = {
      fabric: 'dropdown',
      occasion: 'checkbox',
      colour: 'swatch',
      'weave-type': 'dropdown',
      'zari-type': 'chips',
      'saree-type': 'chips',
      pattern: 'chips',
      'saree-length': 'dropdown',
      'blouse-type': 'chips',
    };

    for (let gi = 0; gi < DEFAULT_ATTR_GROUPS.length; gi++) {
      const def = DEFAULT_ATTR_GROUPS[gi];
      await db
        .insert(attributeGroups)
        .values({
          name: def.name,
          slug: def.slug,
          description: def.description,
          iconName: groupIcons[def.slug] || 'sparkles',
          selectionType: groupSelections[def.slug] || 'single',
          inputType: groupInputs[def.slug] || 'chips',
          displayOrder: gi + 1,
          isActive: true,
        })
        .onConflictDoNothing({ target: attributeGroups.slug });

      const [grp] = await db.select().from(attributeGroups).where(eq(attributeGroups.slug, def.slug)).limit(1);
      if (!grp) continue;

      const existingVals = await db.select().from(attributeValues).where(eq(attributeValues.groupId, grp.id));
      if (existingVals.length === 0) {
        for (let vi = 0; vi < def.values.length; vi++) {
          const v = def.values[vi];
          await db.insert(attributeValues).values({
            groupId: grp.id,
            value: v.value,
            slug: slugify(v.value),
            colorHex: v.colorHex || null,
            displayOrder: vi + 1,
            isActive: true,
          });
        }
      }
    }
    attrsSeeded = true;
  } catch (err) {
    console.error('Seed attribute groups error:', err);
  }
}

export async function ensureDefaultCategoryAttributeConnectionsAndBackfill() {
  await ensureDefaultAttributes();
  const [allCats, allGroups, allVals, allCatAttrs, allProds, existingProdAttrs] = await Promise.all([
    db.select().from(categories),
    db.select().from(attributeGroups),
    db.select().from(attributeValues),
    db.select().from(categoryAttributes),
    db.select().from(products),
    db.select({ productId: productAttributes.productId }).from(productAttributes),
  ]);

  const defaultSlugs = ['fabric', 'colour', 'occasion', 'zari-type'];
  const groupBySlug = new Map(allGroups.map((g) => [g.slug, g]));
  const catsWithAttrs = new Set(allCatAttrs.map((ca) => ca.categoryId));

  // Connect default saree attribute groups to any category that has 0 connected groups yet
  for (const cat of allCats) {
    if (cat.isArchived || catsWithAttrs.has(cat.id)) continue;
    for (let i = 0; i < defaultSlugs.length; i++) {
      const grp = groupBySlug.get(defaultSlugs[i]);
      if (!grp) continue;
      await db.insert(categoryAttributes).values({
        categoryId: cat.id,
        groupId: grp.id,
        isRequired: i < 3,
        showInProduct: true,
        showInFilters: true,
        allowedValueIds: null,
        displayOrder: i + 1,
      });
    }
  }

  // Idempotent backfill of product_attributes from legacy text columns for products missing entries
  const prodsWithAttrs = new Set(existingProdAttrs.map((pa) => pa.productId));
  const valMapByGroup = new Map<number, Map<string, typeof allVals[number]>>();
  for (const v of allVals) {
    const m = valMapByGroup.get(v.groupId) || new Map();
    m.set(v.value.trim().toLowerCase(), v);
    m.set(v.slug.trim().toLowerCase(), v);
    valMapByGroup.set(v.groupId, m);
  }

  const fieldMappings: { slug: string; extract: (p: typeof allProds[number]) => string }[] = [
    { slug: 'fabric', extract: (p) => p.fabricType },
    { slug: 'colour', extract: (p) => p.color },
    { slug: 'occasion', extract: (p) => p.occasion },
    { slug: 'zari-type', extract: (p) => p.borderType },
    { slug: 'weave-type', extract: (p) => p.weaveType },
  ];

  for (const p of allProds) {
    if (prodsWithAttrs.has(p.id)) continue;
    for (const fm of fieldMappings) {
      const grp = groupBySlug.get(fm.slug);
      const rawVal = String(fm.extract(p) || '').trim();
      if (!grp || !rawVal) continue;

      let grpValMap = valMapByGroup.get(grp.id);
      if (!grpValMap) {
        grpValMap = new Map();
        valMapByGroup.set(grp.id, grpValMap);
      }
      let valRow = grpValMap.get(rawVal.toLowerCase()) || grpValMap.get(slugify(rawVal));
      if (!valRow) {
        const [insertedVal] = await db
          .insert(attributeValues)
          .values({
            groupId: grp.id,
            value: rawVal,
            slug: slugify(rawVal),
            colorHex: fm.slug === 'colour' ? p.colorHex || '#7A0E2E' : null,
            displayOrder: grpValMap.size + 1,
            isActive: true,
          })
          .returning();
        valRow = insertedVal;
        grpValMap.set(rawVal.toLowerCase(), valRow);
        grpValMap.set(valRow.slug.toLowerCase(), valRow);
      }

      await db.insert(productAttributes).values({
        productId: p.id,
        groupId: grp.id,
        valueId: valRow.id,
        valueText: valRow.value,
      });
    }
  }
}

export async function getDynamicAttributeGroupsWithValues(includeInactive = false) {
  await ensureDefaultAttributes();
  const [groups, vals] = await Promise.all([
    db.select().from(attributeGroups).orderBy(asc(attributeGroups.displayOrder), asc(attributeGroups.id)),
    db.select().from(attributeValues).orderBy(asc(attributeValues.displayOrder), asc(attributeValues.value)),
  ]);

  return groups
    .filter((g) => includeInactive || g.isActive)
    .map((g) => ({
      ...g,
      values: vals.filter((v) => v.groupId === g.id && (includeInactive || v.isActive)),
    }));
}

export async function migrateStorefrontCatalogIdempotently() {
  const [existingProds, existingCats] = await Promise.all([
    db.select({ value: count() }).from(products),
    db.select({ value: count() }).from(categories),
  ]);
  const beforeProducts = Number(existingProds[0]?.value || 0);
  const beforeCategories = Number(existingCats[0]?.value || 0);

  const seedResult = await seedDevelopmentCatalog();
  await ensureDefaultCategoryAttributeConnectionsAndBackfill();

  await db
    .insert(siteSettings)
    .values({
      settingKey: 'catalog_migration_state',
      settingValue: {
        migratedAt: new Date().toISOString(),
        beforeProducts,
        addedProducts: seedResult.productsAdded,
        totalProductsAfter: beforeProducts + seedResult.productsAdded,
      },
    })
    .onConflictDoUpdate({
      target: siteSettings.settingKey,
      set: {
        settingValue: {
          migratedAt: new Date().toISOString(),
          beforeProducts,
          addedProducts: seedResult.productsAdded,
          totalProductsAfter: beforeProducts + seedResult.productsAdded,
        },
        updatedAt: new Date(),
      },
    });

  return {
    existingProductsBefore: beforeProducts,
    existingCategoriesBefore: beforeCategories,
    migratedProductsCount: seedResult.productsAdded,
    totalProductsNow: beforeProducts + seedResult.productsAdded,
    categoriesCount: seedResult.categoriesCount,
  };
}

// ==================== HIERARCHY, INHERITANCE & LEGACY RECONCILIATION ====================

export type CategoryNodeLike = {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  draftConfig?: Record<string, any> | null;
};

export type CatAttrConnectionLike = {
  categoryId: number;
  groupId: number;
  isRequired: boolean;
  showInProduct: boolean;
  showInFilters: boolean;
  isOverride?: boolean;
  isInheritedDisabled?: boolean;
  allowedValueIds: number[] | null;
  displayOrder: number;
};

export type ResolvedCategoryAttr = {
  groupId: number;
  isRequired: boolean;
  showInProduct: boolean;
  showInFilters: boolean;
  allowedValueIds: number[] | null;
  displayOrder: number;
  inheritedFromCategoryId: number | null;
  inheritedFromName: string | null;
  isOverridden: boolean;
  isInheritedDisabled: boolean;
};

/** Returns true if setting candidateParentId on categoryId would create a cycle. */
export function wouldCreateCategoryCycle(
  categoryId: number,
  candidateParentId: number | null,
  allCats: { id: number; parentId: number | null }[],
  useDraftParent = false
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === categoryId) return true;
  const byId = new Map(allCats.map((c) => [c.id, c]));
  const visited = new Set<number>([categoryId]);
  let cur: number | null = candidateParentId;
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    const node: any = byId.get(cur);
    if (!node) break;
    cur = useDraftParent && node.draftConfig?.categoryMeta?.parentId !== undefined
      ? (node.draftConfig.categoryMeta.parentId ? Number(node.draftConfig.categoryMeta.parentId) : null)
      : node.parentId;
  }
  return false;
}

/** Walks ancestors from root -> parent -> self cleanly (cycle-guarded). */
export function getCategoryAncestorChain(
  categoryId: number,
  allCats: CategoryNodeLike[],
  useDraft = false
): CategoryNodeLike[] {
  const byId = new Map(allCats.map((c) => [c.id, c]));
  const chain: CategoryNodeLike[] = [];
  const seen = new Set<number>();
  let curId: number | null = categoryId;
  while (curId && !seen.has(curId)) {
    seen.add(curId);
    const node = byId.get(curId);
    if (!node) break;
    chain.unshift(node);
    const draftParent = node.draftConfig?.categoryMeta?.parentId;
    curId = useDraft && draftParent !== undefined ? (draftParent ? Number(draftParent) : null) : node.parentId;
  }
  return chain;
}

/** Returns categoryId + all descendant category IDs cleanly (cycle-guarded). */
export function getCategoryDescendantIds(
  rootCategoryIds: number[],
  allCats: { id: number; parentId: number | null; isArchived?: boolean }[]
): Set<number> {
  const result = new Set<number>(rootCategoryIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of allCats) {
      if (c.isArchived) continue;
      if (c.parentId && result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id);
        changed = true;
      }
    }
  }
  return result;
}

/**
 * Resolves effective attributes for a category or subcategory by walking Root -> Parent -> Child:
 * - Child categories automatically inherit ancestor attributes unless explicitly overridden or disabled.
 * - Direct category attributes or child overrides win cleanly without mutating the parent.
 */
export function resolveEffectiveCategoryAttributes(
  categoryId: number,
  allCats: CategoryNodeLike[],
  publishedConnections: CatAttrConnectionLike[],
  useDraft = false
): ResolvedCategoryAttr[] {
  const chain = getCategoryAncestorChain(categoryId, allCats, useDraft);
  if (chain.length === 0) return [];

  const getConnsForCat = (node: CategoryNodeLike): CatAttrConnectionLike[] => {
    if (useDraft && Array.isArray(node.draftConfig?.connections)) {
      return node.draftConfig.connections.map((c: any, idx: number) => ({
        categoryId: node.id,
        groupId: Number(c.groupId),
        isRequired: Boolean(c.isRequired),
        showInProduct: c.showInProduct !== false,
        showInFilters: c.showInFilters !== false,
        isOverride: Boolean(c.isOverride),
        isInheritedDisabled: Boolean(c.isInheritedDisabled),
        allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number) : null,
        displayOrder: Number(c.displayOrder || idx + 1),
      }));
    }
    return publishedConnections
      .filter((c) => c.categoryId === node.id)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  };

  const merged = new Map<number, ResolvedCategoryAttr>();
  for (let i = 0; i < chain.length; i++) {
    const node = chain[i];
    const isSelf = node.id === categoryId;
    const nodeConns = getConnsForCat(node);

    for (const c of nodeConns) {
      const existing = merged.get(c.groupId);
      if (isSelf && c.isInheritedDisabled) {
        if (existing) {
          merged.set(c.groupId, {
            ...existing,
            isOverridden: true,
            isInheritedDisabled: true,
            showInProduct: false,
            showInFilters: false,
          });
        }
        continue;
      }

      if (!existing) {
        merged.set(c.groupId, {
          groupId: c.groupId,
          isRequired: c.isRequired,
          showInProduct: c.showInProduct,
          showInFilters: c.showInFilters,
          allowedValueIds: c.allowedValueIds,
          displayOrder: c.displayOrder,
          inheritedFromCategoryId: isSelf ? null : node.id,
          inheritedFromName: isSelf ? null : node.name,
          isOverridden: isSelf && Boolean(c.isOverride),
          isInheritedDisabled: false,
        });
      } else {
        // Override or refine ancestor attribute cleanly
        merged.set(c.groupId, {
          groupId: c.groupId,
          isRequired: c.isRequired,
          showInProduct: c.showInProduct,
          showInFilters: c.showInFilters,
          allowedValueIds: c.allowedValueIds,
          displayOrder: isSelf ? c.displayOrder : existing.displayOrder,
          inheritedFromCategoryId: existing.inheritedFromCategoryId || (isSelf ? null : node.id),
          inheritedFromName: existing.inheritedFromName || (isSelf ? null : node.name),
          isOverridden: isSelf ? true : existing.isOverridden,
          isInheritedDisabled: Boolean(c.isInheritedDisabled),
        });
      }
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.displayOrder - b.displayOrder);
}

/** Scans legacy product text fields & product_attributes with missing valueId for safe admin reconciliation. */
export async function findUnmatchedLegacyProductAttributes() {
  await ensureDefaultAttributes();
  const [allProds, allGroups, allVals, allProdAttrs] = await Promise.all([
    db.select().from(products),
    db.select().from(attributeGroups),
    db.select().from(attributeValues),
    db.select().from(productAttributes),
  ]);

  const groupBySlug = new Map(allGroups.map((g) => [g.slug, g]));
  const valsByGroup = new Map<number, typeof allVals>();
  for (const v of allVals) {
    const arr = valsByGroup.get(v.groupId) || [];
    arr.push(v);
    valsByGroup.set(v.groupId, arr);
  }

  const unmatched: {
    productId: number;
    productName: string;
    sku: string;
    groupId: number;
    groupName: string;
    groupSlug: string;
    legacyText: string;
    productAttrId?: number;
  }[] = [];

  const prodAttrByKey = new Map<string, (typeof allProdAttrs)[number]>();
  for (const pa of allProdAttrs) {
    prodAttrByKey.set(`${pa.productId}:${pa.groupId}`, pa);
    if (!pa.valueId && pa.valueText) {
      const grp = allGroups.find((g) => g.id === pa.groupId);
      if (grp) {
        const gVals = valsByGroup.get(grp.id) || [];
        const matched = gVals.find(
          (v) => v.value.toLowerCase() === pa.valueText.trim().toLowerCase() || v.slug === slugify(pa.valueText)
        );
        if (!matched) {
          const p = allProds.find((x) => x.id === pa.productId);
          if (p) {
            unmatched.push({
              productId: p.id,
              productName: p.name,
              sku: p.sku,
              groupId: grp.id,
              groupName: grp.name,
              groupSlug: grp.slug,
              legacyText: pa.valueText,
              productAttrId: pa.id,
            });
          }
        }
      }
    }
  }

  const legacyFields: { slug: string; extract: (p: typeof allProds[number]) => string }[] = [
    { slug: 'fabric', extract: (p) => p.fabricType },
    { slug: 'colour', extract: (p) => p.color },
    { slug: 'occasion', extract: (p) => p.occasion },
    { slug: 'zari-type', extract: (p) => p.borderType },
    { slug: 'weave-type', extract: (p) => p.weaveType },
  ];

  for (const p of allProds) {
    for (const lf of legacyFields) {
      const grp = groupBySlug.get(lf.slug);
      const raw = String(lf.extract(p) || '').trim();
      if (!grp || !raw) continue;
      const gVals = valsByGroup.get(grp.id) || [];
      const exactMatch = gVals.find((v) => v.value.toLowerCase() === raw.toLowerCase() || v.slug === slugify(raw));
      if (!exactMatch && !unmatched.some((u) => u.productId === p.id && u.groupId === grp.id)) {
        const existingPa = prodAttrByKey.get(`${p.id}:${grp.id}`);
        if (!existingPa?.valueId) {
          unmatched.push({
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            groupId: grp.id,
            groupName: grp.name,
            groupSlug: grp.slug,
            legacyText: raw,
            productAttrId: existingPa?.id,
          });
        }
      }
    }
  }

  return unmatched;
}
