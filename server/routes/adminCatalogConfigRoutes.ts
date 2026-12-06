import { Router } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  announcementMessages,
  attributeGroups,
  attributeValues,
  categories,
  categoryAttributes,
  orderItems,
  productAttributes,
  productImages,
  products,
  reviews,
  shippingSettings,
  shippingZones,
  siteSettings,
} from '../../src/db/schema.ts';
import { AuthRequest, logAdminAudit, requireAdmin } from '../middleware/auth.ts';
import {
  ensureDefaultAnnouncements,
  ensureDefaultAttributes,
  ensureDefaultCategoryAttributeConnectionsAndBackfill,
  findUnmatchedLegacyProductAttributes,
  getCategoryAncestorChain,
  getCategoryDescendantIds,
  getDynamicAnnouncementsPayload,
  getDynamicAttributeGroupsWithValues,
  migrateStorefrontCatalogIdempotently,
  resolveEffectiveCategoryAttributes,
  wouldCreateCategoryCycle,
} from '../services/catalogConfigService.ts';
import {
  ensureDefaultShippingSettings,
  getActiveShippingZones,
} from '../services/shippingService.ts';

const router = Router();
router.use(requireAdmin);
const SEEDED_ATTRIBUTE_GROUP_SLUGS = new Set([
  'fabric', 'occasion', 'colour', 'weave-type', 'zari-type', 'saree-type', 'pattern',
]);

function slugify(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// ==================== 1. CATALOG MIGRATION & PRODUCT LIFECYCLE HELPERS ====================

router.post('/catalog/migrate', async (req: AuthRequest, res) => {
  try {
    const result = await migrateStorefrontCatalogIdempotently();
    await logAdminAudit(req.authUser!.email, 'MIGRATE_STOREFRONT_CATALOG', 'catalog', 'sql', result);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Catalog migration failed.' });
  }
});

// ==================== 2. DYNAMIC ATTRIBUTES MANAGEMENT ====================

router.get('/attributes', async (_req, res) => {
  try {
    const [groups, catAttrs] = await Promise.all([
      getDynamicAttributeGroupsWithValues(true),
      db.select().from(categoryAttributes),
    ]);
    return res.json({ success: true, groups, categoryAttributes: catAttrs });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load product attributes.' });
  }
});

router.post('/attributes/groups', async (req: AuthRequest, res) => {
  try {
    await ensureDefaultAttributes();
    const name = String(req.body?.name || '').trim();
    if (name.length < 2) return res.status(400).json({ success: false, error: 'Attribute group name is required.' });
    const slug = slugify(req.body?.slug || name);
    const existing = await db.select().from(attributeGroups).where(eq(attributeGroups.slug, slug)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'An attribute group with this slug already exists.' });
    }
    const [created] = await db
      .insert(attributeGroups)
      .values({
        name,
        slug,
        description: req.body?.description ? String(req.body.description).trim() : null,
        iconName: req.body?.iconName ? String(req.body.iconName).trim() : 'sparkles',
        selectionType: req.body?.selectionType === 'multi' ? 'multi' : 'single',
        inputType: ['dropdown', 'checkbox', 'chips', 'swatch'].includes(req.body?.inputType)
          ? req.body.inputType
          : 'chips',
        displayOrder: Number(req.body?.displayOrder || 0),
        isActive: req.body?.isActive !== false,
      })
      .returning();
    await logAdminAudit(req.authUser!.email, 'CREATE_ATTRIBUTE_GROUP', 'attribute_group', created.id);
    return res.status(201).json({ success: true, group: { ...created, values: [] } });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create attribute group.' });
  }
});

router.put('/attributes/groups/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(attributeGroups).where(eq(attributeGroups.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Attribute group not found.' });
  const b = req.body || {};
  const [updated] = await db
    .update(attributeGroups)
    .set({
      name: b.name !== undefined ? String(b.name).trim() : existing.name,
      description: b.description !== undefined ? String(b.description || '') : existing.description,
      iconName: b.iconName !== undefined ? String(b.iconName || 'sparkles') : existing.iconName,
      selectionType:
        b.selectionType !== undefined
          ? b.selectionType === 'multi'
            ? 'multi'
            : 'single'
          : existing.selectionType,
      inputType:
        b.inputType !== undefined && ['dropdown', 'checkbox', 'chips', 'swatch'].includes(b.inputType)
          ? b.inputType
          : existing.inputType,
      displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : existing.displayOrder,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
    })
    .where(eq(attributeGroups.id, id))
    .returning();
  return res.json({ success: true, group: updated });
});

router.delete('/attributes/groups/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const confirm = req.query.confirm === 'true';
  const [existing] = await db.select().from(attributeGroups).where(eq(attributeGroups.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Attribute group not found.' });

  const [catRefs, prodRefs] = await Promise.all([
    db.select({ id: categoryAttributes.id }).from(categoryAttributes).where(eq(categoryAttributes.groupId, id)),
    db.select({ id: productAttributes.id }).from(productAttributes).where(eq(productAttributes.groupId, id)),
  ]);
  if (!confirm && (catRefs.length > 0 || prodRefs.length > 0)) {
    return res.status(409).json({
      success: false,
      needsConfirm: true,
      categoryCount: catRefs.length,
      inUseCount: prodRefs.length,
      error: `This attribute is connected to ${catRefs.length} category(s) and ${prodRefs.length} product record(s). Confirm to continue without deleting existing product data.`,
    });
  }

  if (SEEDED_ATTRIBUTE_GROUP_SLUGS.has(existing.slug)) {
    await db.update(attributeGroups).set({ isActive: false }).where(eq(attributeGroups.id, id));
    await logAdminAudit(req.authUser!.email, 'DISABLE_ATTRIBUTE_GROUP', 'attribute_group', id, { name: existing.name });
    return res.json({ success: true, archived: true });
  }
  await db.delete(attributeGroups).where(eq(attributeGroups.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_ATTRIBUTE_GROUP', 'attribute_group', id, { name: existing.name });
  return res.json({ success: true });
});

router.put('/attributes/values/reorder', async (req: AuthRequest, res) => {
  const orderedIds: number[] = Array.isArray(req.body?.orderedValueIds)
    ? req.body.orderedValueIds.map(Number).filter(Boolean)
    : [];
  for (let i = 0; i < orderedIds.length; i++) {
    await db
      .update(attributeValues)
      .set({ displayOrder: i + 1 })
      .where(eq(attributeValues.id, orderedIds[i]));
  }
  return res.json({ success: true });
});

router.post('/attributes/values', async (req: AuthRequest, res) => {
  try {
    await ensureDefaultAttributes();
    let groupId = Number(req.body?.groupId || 0);
    const groupSlug = String(req.body?.groupSlug || '').trim();
    if (!groupId && groupSlug) {
      const [grp] = await db.select().from(attributeGroups).where(eq(attributeGroups.slug, groupSlug)).limit(1);
      if (grp) groupId = grp.id;
    }
    if (!groupId) return res.status(400).json({ success: false, error: 'Select a valid attribute group.' });

    const value = String(req.body?.value || '').trim();
    if (!value) return res.status(400).json({ success: false, error: 'Attribute value is required.' });
    const slug = slugify(value);

    const existing = await db
      .select()
      .from(attributeValues)
      .where(eq(attributeValues.groupId, groupId));
    const dup = existing.find((v) => v.slug === slug || v.value.toLowerCase() === value.toLowerCase());
    if (dup) {
      return res.json({ success: true, value: dup, duplicate: true });
    }

    const [created] = await db
      .insert(attributeValues)
      .values({
        groupId,
        value,
        slug,
        colorHex: req.body?.colorHex ? String(req.body.colorHex).trim() : null,
        displayOrder: Number(req.body?.displayOrder || existing.length + 1),
        isActive: req.body?.isActive !== false,
      })
      .returning();

    await logAdminAudit(req.authUser!.email, 'CREATE_ATTRIBUTE_VALUE', 'attribute_value', created.id, {
      groupId,
      value: created.value,
    });
    return res.status(201).json({ success: true, value: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to add attribute value.' });
  }
});

router.put('/attributes/values/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(attributeValues).where(eq(attributeValues.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Attribute value not found.' });
  const b = req.body || {};
  const nextVal = b.value !== undefined ? String(b.value).trim() : existing.value;
  const [updated] = await db
    .update(attributeValues)
    .set({
      value: nextVal,
      slug: slugify(nextVal),
      colorHex: b.colorHex !== undefined ? (b.colorHex ? String(b.colorHex) : null) : existing.colorHex,
      displayOrder: b.displayOrder !== undefined ? Number(b.displayOrder) : existing.displayOrder,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
    })
    .where(eq(attributeValues.id, id))
    .returning();
  return res.json({ success: true, value: updated });
});

router.delete('/attributes/values/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const confirm = req.query.confirm === 'true';
  const prodRefs = await db.select({ id: productAttributes.id }).from(productAttributes).where(eq(productAttributes.valueId, id));
  if (!confirm && prodRefs.length > 0) {
    return res.status(409).json({
      success: false,
      needsConfirm: true,
      inUseCount: prodRefs.length,
      error: `Used by ${prodRefs.length} product(s). Confirm removal? Existing product text attributes stay intact.`,
    });
  }
  await db.delete(attributeValues).where(eq(attributeValues.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_ATTRIBUTE_VALUE', 'attribute_value', id);
  return res.json({ success: true });
});

router.put('/categories/:id/attributes', async (req: AuthRequest, res) => {
  const categoryId = Number(req.params.id);
  const rawConnections: any[] = Array.isArray(req.body?.connections)
    ? req.body.connections
    : Array.isArray(req.body?.groupIds)
    ? req.body.groupIds.map((gid: number) => ({ groupId: gid }))
    : [];

  const seen = new Set<number>();
  const normalized: {
    groupId: number;
    isRequired: boolean;
    showInProduct: boolean;
    showInFilters: boolean;
    isOverride: boolean;
    isInheritedDisabled: boolean;
    allowedValueIds: number[] | null;
    displayOrder: number;
  }[] = [];

  for (let i = 0; i < rawConnections.length; i++) {
    const c = rawConnections[i];
    const gid = Number(c?.groupId || 0);
    if (!gid) continue;
    if (seen.has(gid)) {
      return res.status(400).json({ success: false, error: 'Duplicate attribute connection is not allowed in the same category.' });
    }
    seen.add(gid);
    normalized.push({
      groupId: gid,
      isRequired: Boolean(c.isRequired),
      showInProduct: c.showInProduct !== false,
      showInFilters: c.showInFilters !== false,
      isOverride: Boolean(c.isOverride),
      isInheritedDisabled: Boolean(c.isInheritedDisabled),
      allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number).filter(Boolean) : null,
      displayOrder: i + 1,
    });
  }

  await db.delete(categoryAttributes).where(eq(categoryAttributes.categoryId, categoryId));
  for (const conn of normalized) {
    await db.insert(categoryAttributes).values({
      categoryId,
      ...conn,
    });
  }
  return res.json({ success: true });
});

// ==================== 2B. VISUAL CATEGORY BUILDER & LIVE PREVIEW ====================

function extractProductAttrMatches(
  p: typeof products.$inferSelect,
  prodAttrs: (typeof productAttributes.$inferSelect)[],
  group: { id: number; slug: string; values: { id: number; value: string; slug: string; colorHex?: string | null }[] }
): Set<number> {
  const matched = new Set<number>();
  for (const row of prodAttrs) {
    if (row.groupId !== group.id) continue;
    const hit = row.valueId
      ? group.values.find((v) => v.id === row.valueId)
      : group.values.find((v) => slugify(v.value) === slugify(row.valueText));
    if (hit) matched.add(hit.id);
  }
  if (matched.size === 0) {
    const legacy: Record<string, string> = {
      fabric: p.fabricType,
      occasion: p.occasion,
      colour: p.color,
      color: p.color,
      'weave-type': p.weaveType,
      weave: p.weaveType,
      'zari-type': p.borderType,
      border: p.borderType,
    };
    const raw = legacy[String(group.slug).toLowerCase()];
    if (raw) {
      const hit = group.values.find((v) => slugify(v.value) === slugify(raw));
      if (hit) matched.add(hit.id);
    }
  }
  return matched;
}

router.get('/categories/:id/builder', async (req, res) => {
  try {
    await ensureDefaultCategoryAttributeConnectionsAndBackfill();
    const categoryId = Number(req.params.id);
    const [cat] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
    if (!cat) return res.status(404).json({ success: false, error: 'Category not found.' });

    const [groups, publishedConns, catProducts, allPubProducts, allProdAttrs] = await Promise.all([
      getDynamicAttributeGroupsWithValues(true),
      db
        .select()
        .from(categoryAttributes)
        .where(eq(categoryAttributes.categoryId, categoryId))
        .orderBy(asc(categoryAttributes.displayOrder), asc(categoryAttributes.id)),
      db.select().from(products).where(eq(products.categoryId, categoryId)).orderBy(desc(products.createdAt)),
      db.select().from(products).where(eq(products.status, 'published')),
      db.select().from(productAttributes),
    ]);

    const catImgs =
      catProducts.length > 0
        ? await db
            .select()
            .from(productImages)
            .where(inArray(productImages.productId, catProducts.map((p) => p.id)))
            .orderBy(asc(productImages.sortOrder))
        : [];
    const imgByPid = new Map<number, string>();
    for (const im of catImgs) if (!imgByPid.has(im.productId)) imgByPid.set(im.productId, im.imageUrl);

    const prodAttrsByPid = new Map<number, (typeof allProdAttrs)[number][]>();
    for (const pa of allProdAttrs) {
      const arr = prodAttrsByPid.get(pa.productId) || [];
      arr.push(pa);
      prodAttrsByPid.set(pa.productId, arr);
    }

    // Real SQL counts per group and per value (both category-scoped and storewide)
    const groupsWithCounts = groups.map((g) => {
      const catValCounts = new Map<number, number>();
      const globalValCounts = new Map<number, number>();
      let catGroupProdCount = 0;
      let globalGroupProdCount = 0;

      for (const p of allPubProducts) {
        const matches = extractProductAttrMatches(p, prodAttrsByPid.get(p.id) || [], g);
        if (matches.size > 0) {
          globalGroupProdCount += 1;
          for (const vid of matches) globalValCounts.set(vid, (globalValCounts.get(vid) || 0) + 1);
          if (p.categoryId === categoryId) {
            catGroupProdCount += 1;
            for (const vid of matches) catValCounts.set(vid, (catValCounts.get(vid) || 0) + 1);
          }
        }
      }

      return {
        ...g,
        categoryProductCount: catGroupProdCount,
        globalProductCount: globalGroupProdCount,
        values: g.values.map((v) => ({
          ...v,
          categoryProductCount: catValCounts.get(v.id) || 0,
          globalProductCount: globalValCounts.get(v.id) || 0,
        })),
      };
    });

    const draft = (cat.draftConfig as any) || null;
    const effectiveConnections = Array.isArray(draft?.connections)
      ? draft.connections
      : publishedConns.map((c) => ({
          groupId: c.groupId,
          isRequired: c.isRequired,
          showInProduct: c.showInProduct !== false,
          showInFilters: c.showInFilters !== false,
          allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds : null,
          displayOrder: c.displayOrder,
        }));

    return res.json({
      success: true,
      category: cat,
      hasDraft: Boolean(draft),
      publishedConnections: publishedConns,
      effectiveConfig: {
        categoryMeta: draft?.categoryMeta || {
          name: cat.name,
          slug: cat.slug,
          description: cat.description || '',
          imageUrl: cat.imageUrl || '',
          iconName: cat.iconName || 'sparkles',
          displayOrder: cat.displayOrder,
          showOnHomepage: cat.showOnHomepage,
          showInNavigation: cat.showInNavigation,
          isActive: cat.isActive,
          seoTitle: cat.seoTitle || '',
          seoDescription: cat.seoDescription || '',
        },
        connections: effectiveConnections,
      },
      groups: groupsWithCounts,
      categoryProducts: catProducts.map((p) => ({
        ...p,
        regularPrice: Number(p.regularPrice),
        sellingPrice: Number(p.sellingPrice),
        primaryImage: imgByPid.get(p.id) || null,
      })),
    });
  } catch (err) {
    console.error('Load category builder error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load category builder data.' });
  }
});

router.put('/categories/:id/builder-draft', async (req: AuthRequest, res) => {
  try {
    const categoryId = Number(req.params.id);
    const [cat] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
    if (!cat) return res.status(404).json({ success: false, error: 'Category not found.' });

    const connections = Array.isArray(req.body?.connections) ? req.body.connections : [];
    const seen = new Set<number>();
    const cleanConns = [];
    for (let i = 0; i < connections.length; i++) {
      const c = connections[i];
      const gid = Number(c?.groupId || 0);
      if (!gid) continue;
      if (seen.has(gid)) {
        return res.status(400).json({ success: false, error: 'Duplicate attribute connections are not allowed.' });
      }
      seen.add(gid);
      cleanConns.push({
        groupId: gid,
        isRequired: Boolean(c.isRequired),
        showInProduct: c.showInProduct !== false,
        showInFilters: c.showInFilters !== false,
        allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number).filter(Boolean) : null,
        displayOrder: i + 1,
      });
    }

    const draftPayload = {
      categoryMeta: req.body?.categoryMeta || {},
      connections: cleanConns,
      savedAt: new Date().toISOString(),
    };

    const [updated] = await db
      .update(categories)
      .set({ draftConfig: draftPayload, updatedAt: new Date() })
      .where(eq(categories.id, categoryId))
      .returning();

    await logAdminAudit(req.authUser!.email, 'SAVE_CATEGORY_DRAFT', 'category', categoryId, {
      connectionsCount: cleanConns.length,
    });
    return res.json({ success: true, category: updated, hasDraft: true });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save category draft.' });
  }
});

router.delete('/categories/:id/builder-draft', async (req: AuthRequest, res) => {
  const categoryId = Number(req.params.id);
  const [updated] = await db
    .update(categories)
    .set({ draftConfig: null, updatedAt: new Date() })
    .where(eq(categories.id, categoryId))
    .returning();
  if (!updated) return res.status(404).json({ success: false, error: 'Category not found.' });
  return res.json({ success: true, category: updated });
});

router.post('/categories/:id/publish', async (req: AuthRequest, res) => {
  try {
    const categoryId = Number(req.params.id);
    const [existing] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
    if (!existing) return res.status(404).json({ success: false, error: 'Category not found.' });

    const draft = (existing.draftConfig as any) || {};
    const meta = req.body?.categoryMeta || draft.categoryMeta || {};
    const rawConns = Array.isArray(req.body?.connections)
      ? req.body.connections
      : Array.isArray(draft.connections)
      ? draft.connections
      : null;

    const nextName = meta.name !== undefined ? String(meta.name).trim() : existing.name;
    if (!nextName) return res.status(400).json({ success: false, error: 'Category name is required.' });
    const nextSlug = slugify(meta.slug || nextName) || existing.slug;

    if (nextSlug !== existing.slug) {
      const [slugClash] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, nextSlug)).limit(1);
      if (slugClash && slugClash.id !== categoryId) {
        return res.status(409).json({ success: false, error: `Category slug "${nextSlug}" is already in use.` });
      }
    }

    if (rawConns) {
      const seen = new Set<number>();
      for (const c of rawConns) {
        const gid = Number(c?.groupId || 0);
        if (!gid) continue;
        if (seen.has(gid)) {
          return res.status(400).json({ success: false, error: 'Duplicate attribute connection detected.' });
        }
        seen.add(gid);
      }
    }

    const publishedAt = new Date();
    const updated = await db.transaction(async (tx) => {
      const [catRow] = await tx
        .update(categories)
        .set({
          name: nextName,
          slug: nextSlug,
          description: meta.description !== undefined ? String(meta.description || '') : existing.description,
          imageUrl: meta.imageUrl !== undefined ? (meta.imageUrl ? String(meta.imageUrl) : null) : existing.imageUrl,
          iconName: meta.iconName !== undefined ? String(meta.iconName || 'sparkles') : existing.iconName,
          displayOrder: meta.displayOrder !== undefined ? Number(meta.displayOrder) : existing.displayOrder,
          showOnHomepage: meta.showOnHomepage !== undefined ? Boolean(meta.showOnHomepage) : existing.showOnHomepage,
          showInNavigation: meta.showInNavigation !== undefined ? Boolean(meta.showInNavigation) : existing.showInNavigation,
          isActive: meta.isActive !== undefined ? Boolean(meta.isActive) : existing.isActive,
          seoTitle: meta.seoTitle !== undefined ? String(meta.seoTitle || '') : existing.seoTitle,
          seoDescription: meta.seoDescription !== undefined ? String(meta.seoDescription || '') : existing.seoDescription,
          draftConfig: null,
          lastPublishedAt: publishedAt,
          updatedAt: publishedAt,
        })
        .where(eq(categories.id, categoryId))
        .returning();

      if (rawConns) {
        await tx.delete(categoryAttributes).where(eq(categoryAttributes.categoryId, categoryId));
        for (let i = 0; i < rawConns.length; i++) {
          const c = rawConns[i];
          const gid = Number(c?.groupId || 0);
          if (!gid) continue;
          await tx.insert(categoryAttributes).values({
            categoryId,
            groupId: gid,
            isRequired: Boolean(c.isRequired),
            showInProduct: c.showInProduct !== false,
            showInFilters: c.showInFilters !== false,
            allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number).filter(Boolean) : null,
            displayOrder: i + 1,
          });
        }
      }
      return catRow;
    });

    await logAdminAudit(req.authUser!.email, 'PUBLISH_CATEGORY_BUILDER', 'category', categoryId, {
      name: updated.name,
      connectionsCount: rawConns?.length,
    });
    return res.json({ success: true, category: updated, publishedAt });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to publish category.' });
  }
});

router.post('/categories/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [src] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
    if (!src) return res.status(404).json({ success: false, error: 'Category not found.' });
    const srcConns = await db
      .select()
      .from(categoryAttributes)
      .where(eq(categoryAttributes.categoryId, id))
      .orderBy(asc(categoryAttributes.displayOrder));

    const suffix = Date.now().toString().slice(-4);
    const copy = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(categories)
        .values({
          name: `${src.name} (Copy)`,
          slug: `${src.slug}-copy-${suffix}`,
          parentId: src.parentId,
          description: src.description,
          imageUrl: src.imageUrl,
          iconName: src.iconName,
          displayOrder: src.displayOrder + 1,
          showOnHomepage: false,
          showInNavigation: false,
          isActive: false,
          isArchived: false,
          seoTitle: src.seoTitle,
          seoDescription: src.seoDescription,
        })
        .returning();

      for (const conn of srcConns) {
        await tx.insert(categoryAttributes).values({
          categoryId: created.id,
          groupId: conn.groupId,
          isRequired: conn.isRequired,
          showInProduct: conn.showInProduct,
          showInFilters: conn.showInFilters,
          allowedValueIds: conn.allowedValueIds,
          displayOrder: conn.displayOrder,
        });
      }
      return created;
    });

    await logAdminAudit(req.authUser!.email, 'DUPLICATE_CATEGORY', 'category', copy.id, { fromId: id });
    return res.status(201).json({ success: true, category: copy });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to duplicate category.' });
  }
});

router.post('/catalog/preview', async (req, res) => {
  try {
    const categoryId = req.body?.categoryId ? Number(req.body.categoryId) : 0;
    const draftConns: any[] | null = Array.isArray(req.body?.connections) ? req.body.connections : null;
    const filters: Record<string, string[]> = req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {};
    const q = String(req.body?.q || '').trim().toLowerCase();
    const sort = String(req.body?.sort || 'featured');

    const [allGroups, pubProducts, catRows, allProdAttrs, allRevs] = await Promise.all([
      getDynamicAttributeGroupsWithValues(true),
      db.select().from(products).where(eq(products.status, 'published')).orderBy(desc(products.createdAt)),
      db.select().from(categories),
      db.select().from(productAttributes),
      db.select().from(reviews).where(eq(reviews.isApproved, true)),
    ]);

    const catById = new Map(catRows.map((c) => [c.id, c]));
    const prodAttrsByPid = new Map<number, (typeof allProdAttrs)[number][]>();
    for (const pa of allProdAttrs) {
      const list = prodAttrsByPid.get(pa.productId) || [];
      list.push(pa);
      prodAttrsByPid.set(pa.productId, list);
    }

    const baseProducts = categoryId ? pubProducts.filter((p) => p.categoryId === categoryId) : pubProducts;
    const activeGroups = allGroups.filter((g) => g.isActive);
    const groupById = new Map(activeGroups.map((g) => [g.id, g]));

    // Build filter sections directly from working connections (so unsaved reorder/toggle changes reflect immediately!)
    let orderedConnections: { groupId: number; showInFilters: boolean; allowedValueIds: number[] | null }[] = [];
    if (draftConns) {
      orderedConnections = draftConns.map((c) => ({
        groupId: Number(c.groupId),
        showInFilters: c.showInFilters !== false,
        allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number) : null,
      }));
    } else if (categoryId) {
      const dbConns = await db
        .select()
        .from(categoryAttributes)
        .where(eq(categoryAttributes.categoryId, categoryId))
        .orderBy(asc(categoryAttributes.displayOrder));
      orderedConnections = dbConns.map((c) => ({
        groupId: c.groupId,
        showInFilters: c.showInFilters !== false,
        allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds : null,
      }));
    } else {
      orderedConnections = activeGroups.map((g) => ({
        groupId: g.id,
        showInFilters: true,
        allowedValueIds: null,
      }));
    }

    const filterSections = orderedConnections
      .filter((c) => c.showInFilters && groupById.has(c.groupId))
      .map((conn) => {
        const g = groupById.get(conn.groupId)!;
        const allowedSet = conn.allowedValueIds ? new Set(conn.allowedValueIds) : null;
        const vals = (g.values || []).filter((v) => v.isActive && (!allowedSet || allowedSet.has(v.id)));
        const valCounts = new Map<number, number>();
        for (const p of baseProducts) {
          const matches = extractProductAttrMatches(p, prodAttrsByPid.get(p.id) || [], { ...g, values: vals });
          for (const vid of matches) valCounts.set(vid, (valCounts.get(vid) || 0) + 1);
        }
        return {
          id: g.id,
          name: g.name,
          slug: g.slug,
          selectionType: g.selectionType,
          values: vals.map((v) => ({
            id: v.id,
            value: v.value,
            slug: v.slug,
            colorHex: v.colorHex,
            count: valCounts.get(v.id) || 0,
          })),
        };
      })
      .filter((sec) => sec.values.length > 0);

    // Filter baseProducts using OR within same group, AND across different groups
    const filtered = baseProducts.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.sku} ${p.fabricType} ${p.color} ${p.occasion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      for (const [grpSlug, valSlugs] of Object.entries(filters)) {
        if (!Array.isArray(valSlugs) || valSlugs.length === 0) continue;
        const grp = activeGroups.find((g) => g.slug === grpSlug);
        if (!grp) continue;
        const matches = extractProductAttrMatches(p, prodAttrsByPid.get(p.id) || [], grp);
        const targetIds = new Set(grp.values.filter((v) => valSlugs.includes(v.slug)).map((v) => v.id));
        const hit = Array.from(matches).some((id) => targetIds.has(id));
        if (!hit) return false;
      }
      return true;
    });

    if (sort === 'price_asc') filtered.sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
    else if (sort === 'price_desc') filtered.sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
    else if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    else filtered.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));

    const slice = filtered.slice(0, 12);
    const pids = slice.map((p) => p.id);
    const imgs =
      pids.length > 0
        ? await db.select().from(productImages).where(inArray(productImages.productId, pids)).orderBy(asc(productImages.sortOrder))
        : [];
    const imgMap = new Map<number, typeof imgs>();
    for (const i of imgs) {
      const arr = imgMap.get(i.productId) || [];
      arr.push(i);
      imgMap.set(i.productId, arr);
    }

    const revMap = new Map<number, { avg: number; count: number }>();
    for (const r of allRevs) {
      const cur = revMap.get(r.productId) || { avg: 0, count: 0 };
      revMap.set(r.productId, { avg: (cur.avg * cur.count + r.rating) / (cur.count + 1), count: cur.count + 1 });
    }

    return res.json({
      success: true,
      totalCategoryProducts: baseProducts.length,
      totalMatching: filtered.length,
      filterSections,
      products: slice.map((p) => {
        const pImgs = imgMap.get(p.id) || [];
        const rev = revMap.get(p.id);
        const cat = p.categoryId ? catById.get(p.categoryId) : null;
        return {
          ...p,
          regularPrice: Number(p.regularPrice),
          sellingPrice: Number(p.sellingPrice),
          taxRate: Number(p.taxRate),
          categoryName: cat?.name || null,
          categorySlug: cat?.slug || null,
          images: pImgs,
          primaryImage: pImgs[0]?.imageUrl || null,
          averageRating: rev ? Number(rev.avg.toFixed(1)) : 0,
          reviewCount: rev?.count || 0,
        };
      }),
    });
  } catch (err) {
    console.error('Catalog preview error:', err);
    return res.status(500).json({ success: false, error: 'Unable to render storefront preview.' });
  }
});

// ==================== 2C. HIERARCHICAL WORKSPACE, INHERITANCE & LEGACY RECONCILIATION ====================

router.get('/catalog/workspace', async (_req, res) => {
  try {
    await ensureDefaultCategoryAttributeConnectionsAndBackfill();
    const [allCats, allGroups, pubConns, allProds, allProdAttrs] = await Promise.all([
      db.select().from(categories).where(eq(categories.isArchived, false)).orderBy(asc(categories.displayOrder), asc(categories.id)),
      getDynamicAttributeGroupsWithValues(true),
      db.select().from(categoryAttributes).orderBy(asc(categoryAttributes.displayOrder), asc(categoryAttributes.id)),
      db.select().from(products),
      db.select().from(productAttributes),
    ]);

    const prodAttrsByPid = new Map<number, (typeof allProdAttrs)[number][]>();
    for (const pa of allProdAttrs) {
      const arr = prodAttrsByPid.get(pa.productId) || [];
      arr.push(pa);
      prodAttrsByPid.set(pa.productId, arr);
    }

    const groupsWithCounts = allGroups.map((g) => {
      const valCounts = new Map<number, number>();
      let prodCount = 0;
      for (const p of allProds) {
        if (p.status === 'archived') continue;
        const hits = extractProductAttrMatches(p, prodAttrsByPid.get(p.id) || [], g);
        if (hits.size > 0) {
          prodCount += 1;
          for (const vid of hits) valCounts.set(vid, (valCounts.get(vid) || 0) + 1);
        }
      }
      return {
        ...g,
        globalProductCount: prodCount,
        values: g.values.map((v) => ({
          ...v,
          globalProductCount: valCounts.get(v.id) || 0,
        })),
      };
    });

    const effectiveNodes = allCats.map((cat) => {
      const dMeta = (cat.draftConfig as any)?.categoryMeta || null;
      const directCount = allProds.filter((p) => p.status !== 'archived' && p.categoryId === cat.id).length;
      const effConns = resolveEffectiveCategoryAttributes(cat.id, allCats, pubConns, true);
      const directConns = Array.isArray((cat.draftConfig as any)?.connections)
        ? (cat.draftConfig as any).connections
        : pubConns.filter((c) => c.categoryId === cat.id);

      return {
        id: cat.id,
        name: dMeta?.name ?? cat.name,
        slug: dMeta?.slug ?? cat.slug,
        parentId: dMeta?.parentId !== undefined ? (dMeta.parentId ? Number(dMeta.parentId) : null) : cat.parentId,
        description: dMeta?.description ?? (cat.description || ''),
        imageUrl: dMeta?.imageUrl !== undefined ? dMeta.imageUrl : (cat.imageUrl || ''),
        bannerUrl: dMeta?.bannerUrl !== undefined ? dMeta.bannerUrl : (cat.bannerUrl || ''),
        iconName: dMeta?.iconName ?? (cat.iconName || 'sparkles'),
        displayOrder: dMeta?.displayOrder !== undefined ? Number(dMeta.displayOrder) : cat.displayOrder,
        canvasX: dMeta?.canvasX ?? cat.canvasX,
        canvasY: dMeta?.canvasY ?? cat.canvasY,
        showOnHomepage: dMeta?.showOnHomepage !== undefined ? Boolean(dMeta.showOnHomepage) : cat.showOnHomepage,
        showInNavigation: dMeta?.showInNavigation !== undefined ? Boolean(dMeta.showInNavigation) : cat.showInNavigation,
        isActive: dMeta?.isActive !== undefined ? Boolean(dMeta.isActive) : cat.isActive,
        seoTitle: dMeta?.seoTitle ?? (cat.seoTitle || ''),
        seoDescription: dMeta?.seoDescription ?? (cat.seoDescription || ''),
        isPublished: cat.isPublished,
        hasDraft: Boolean(cat.draftConfig) || !cat.isPublished,
        lastPublishedAt: cat.lastPublishedAt,
        updatedAt: cat.updatedAt,
        directProductCount: directCount,
        directConnections: directConns,
        effectiveConnections: effConns,
      };
    });

    // Compute subtree product counts, direct subcategory counts, & ancestor breadcrumb cleanly
    const byId = new Map(effectiveNodes.map((n) => [n.id, n]));
    const nodesWithTreeStats = effectiveNodes.map((n) => {
      const normalizedParentId = n.parentId && byId.has(n.parentId) ? n.parentId : null;
      const descIds = getCategoryDescendantIds([n.id], effectiveNodes);
      const subtreeCount = allProds.filter(
        (p) => p.status !== 'archived' && p.categoryId && descIds.has(p.categoryId)
      ).length;
      const directChildrenCount = effectiveNodes.filter((c) => c.parentId === n.id).length;
      const chain = getCategoryAncestorChain(
        n.id,
        effectiveNodes.map((x) => ({ id: x.id, name: x.name, slug: x.slug, parentId: x.parentId })),
        false
      );
      return {
        ...n,
        parentId: normalizedParentId,
        productCount: subtreeCount,
        subcategoryCount: directChildrenCount,
        depth: Math.max(0, chain.length - 1),
        breadcrumb: chain.map((c) => c.name),
        parentName: normalizedParentId ? byId.get(normalizedParentId)?.name || null : null,
      };
    });

    return res.json({
      success: true,
      hasDraft: nodesWithTreeStats.some((n) => n.hasDraft),
      nodes: nodesWithTreeStats,
      groups: groupsWithCounts,
    });
  } catch (err) {
    console.error('Load workspace error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load catalog builder workspace.' });
  }
});

router.patch('/categories/:id/hierarchy', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const allCats = await db.select().from(categories).where(eq(categories.isArchived, false));
    const current = allCats.find((c) => c.id === id);
    if (!current) return res.status(404).json({ success: false, error: 'Category not found.' });

    const nextParentId = req.body?.parentId !== undefined
      ? (req.body.parentId ? Number(req.body.parentId) : null)
      : current.parentId;
    if (wouldCreateCategoryCycle(id, nextParentId, allCats, false)) {
      return res.status(400).json({ success: false, error: 'Cannot move a category inside itself or its subcategory.' });
    }

    const siblingsOrder: { id: number; displayOrder: number }[] = Array.isArray(req.body?.siblingOrders)
      ? req.body.siblingOrders
      : [];

    await db.transaction(async (tx) => {
      await tx
        .update(categories)
        .set({
          parentId: nextParentId,
          displayOrder: req.body?.displayOrder !== undefined ? Number(req.body.displayOrder) : current.displayOrder,
          updatedAt: new Date(),
        })
        .where(eq(categories.id, id));

      for (const s of siblingsOrder) {
        if (!s?.id) continue;
        await tx
          .update(categories)
          .set({ displayOrder: Number(s.displayOrder || 0), updatedAt: new Date() })
          .where(eq(categories.id, Number(s.id)));
      }
    });

    await logAdminAudit(req.authUser!.email, 'REORDER_CATEGORY_HIERARCHY', 'category', id, { parentId: nextParentId });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to update hierarchy.' });
  }
});

router.post('/categories/draft', async (req: AuthRequest, res) => {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (name.length < 2) return res.status(400).json({ success: false, error: 'Category name is required.' });
    const baseSlug = slugify(b.slug || name) || 'category';
    const existingSlug = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, baseSlug)).limit(1);
    const slug = existingSlug.length > 0 ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const parentId = b.parentId ? Number(b.parentId) : null;
    if (parentId) {
      const [parentRow] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, parentId)).limit(1);
      if (!parentRow) return res.status(400).json({ success: false, error: 'Parent category not found.' });
    }

    const [created] = await db
      .insert(categories)
      .values({
        name,
        slug,
        parentId,
        description: String(b.description || ''),
        imageUrl: b.imageUrl ? String(b.imageUrl) : null,
        bannerUrl: b.bannerUrl ? String(b.bannerUrl) : null,
        iconName: b.iconName ? String(b.iconName) : 'sparkles',
        displayOrder: Number(b.displayOrder || 0),
        canvasX: b.canvasX !== undefined ? Number(b.canvasX) : null,
        canvasY: b.canvasY !== undefined ? Number(b.canvasY) : null,
        isPublished: false,
        showOnHomepage: b.showOnHomepage !== false,
        showInNavigation: b.showInNavigation !== false,
        isActive: b.isActive !== false,
        isArchived: false,
        seoTitle: b.seoTitle ? String(b.seoTitle) : `${name} | Keerthana Collections`,
        seoDescription: b.seoDescription ? String(b.seoDescription) : String(b.description || ''),
      })
      .returning();

    await logAdminAudit(req.authUser!.email, 'CREATE_DRAFT_CATEGORY', 'category', created.id, {
      name: created.name,
      parentId: created.parentId,
    });
    return res.status(201).json({ success: true, category: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create draft category.' });
  }
});

router.put('/catalog/workspace/draft', async (req: AuthRequest, res) => {
  try {
    const incomingNodes: any[] = Array.isArray(req.body?.nodes) ? req.body.nodes : [];
    const allCats = await db.select().from(categories).where(eq(categories.isArchived, false));

    // Validate no circular parentId hierarchy anywhere in the workspace update!
    const draftParentList = allCats.map((c) => {
      const matched = incomingNodes.find((n) => Number(n.id) === c.id);
      return {
        id: c.id,
        parentId: matched
          ? (matched.parentId ? Number(matched.parentId) : null)
          : c.parentId,
      };
    });
    for (const node of incomingNodes) {
      const nid = Number(node.id);
      const pid = node.parentId ? Number(node.parentId) : null;
      if (wouldCreateCategoryCycle(nid, pid, draftParentList, false)) {
        return res.status(400).json({
          success: false,
          error: `Circular hierarchy detected involving "${node.name || nid}". A category cannot be moved inside its own subcategory.`,
        });
      }
      if (Array.isArray(node.connections)) {
        const seen = new Set<number>();
        for (const c of node.connections) {
          const gid = Number(c.groupId || 0);
          if (gid && seen.has(gid)) {
            return res.status(400).json({
              success: false,
              error: `Duplicate attribute connection found in "${node.name || nid}".`,
            });
          }
          if (gid) seen.add(gid);
        }
      }
    }

    await db.transaction(async (tx) => {
      for (const node of incomingNodes) {
        const nid = Number(node.id);
        const draftPayload = {
          categoryMeta: {
            name: String(node.name || '').trim(),
            slug: slugify(node.slug || node.name || '') || undefined,
            parentId: node.parentId ? Number(node.parentId) : null,
            description: String(node.description || ''),
            imageUrl: node.imageUrl || null,
            bannerUrl: node.bannerUrl || null,
            iconName: node.iconName || 'sparkles',
            displayOrder: Number(node.displayOrder || 0),
            canvasX: node.canvasX !== undefined && node.canvasX !== null ? Number(node.canvasX) : null,
            canvasY: node.canvasY !== undefined && node.canvasY !== null ? Number(node.canvasY) : null,
            showOnHomepage: node.showOnHomepage !== false,
            showInNavigation: node.showInNavigation !== false,
            isActive: node.isActive !== false,
            seoTitle: String(node.seoTitle || ''),
            seoDescription: String(node.seoDescription || ''),
          },
          connections: Array.isArray(node.connections)
            ? node.connections.map((c: any, idx: number) => ({
                groupId: Number(c.groupId),
                isRequired: Boolean(c.isRequired),
                showInProduct: c.showInProduct !== false,
                showInFilters: c.showInFilters !== false,
                isOverride: Boolean(c.isOverride),
                isInheritedDisabled: Boolean(c.isInheritedDisabled),
                allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number) : null,
                displayOrder: idx + 1,
              }))
            : [],
          savedAt: new Date().toISOString(),
        };
        await tx
          .update(categories)
          .set({ draftConfig: draftPayload, updatedAt: new Date() })
          .where(eq(categories.id, nid));
      }
    });

    await logAdminAudit(req.authUser!.email, 'SAVE_CATALOG_WORKSPACE_DRAFT', 'catalog', 'workspace', {
      nodeCount: incomingNodes.length,
    });
    return res.json({ success: true, savedNodes: incomingNodes.length });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save workspace draft.' });
  }
});

router.post('/catalog/workspace/publish', async (req: AuthRequest, res) => {
  try {
    const incomingNodes: any[] | null = Array.isArray(req.body?.nodes) ? req.body.nodes : null;
    const allCats = await db.select().from(categories).where(eq(categories.isArchived, false));
    const draftParentList = allCats.map((c) => {
      const matched = incomingNodes?.find((n) => Number(n.id) === c.id);
      const dcMeta = (c.draftConfig as any)?.categoryMeta;
      const pid = matched
        ? (matched.parentId ? Number(matched.parentId) : null)
        : dcMeta?.parentId !== undefined
        ? (dcMeta.parentId ? Number(dcMeta.parentId) : null)
        : c.parentId;
      return { id: c.id, parentId: pid };
    });

    for (const item of draftParentList) {
      if (wouldCreateCategoryCycle(item.id, item.parentId, draftParentList, false)) {
        return res.status(400).json({ success: false, error: 'Cannot publish: circular category hierarchy detected.' });
      }
    }

    const now = new Date();
    let publishedCount = 0;
    await db.transaction(async (tx) => {
      for (const cat of allCats) {
        const inc = incomingNodes?.find((n) => Number(n.id) === cat.id);
        const dc = (cat.draftConfig as any) || {};
        const meta = inc || dc.categoryMeta;
        const conns = inc?.connections ?? dc.connections;

        if (!meta && cat.isPublished && !Array.isArray(conns)) continue;

        const nextName = meta?.name ? String(meta.name).trim() : cat.name;
        const nextSlug = meta?.slug ? slugify(meta.slug) || cat.slug : cat.slug;

        await tx
          .update(categories)
          .set({
            name: nextName,
            slug: nextSlug,
            parentId:
              meta?.parentId !== undefined ? (meta.parentId ? Number(meta.parentId) : null) : cat.parentId,
            description: meta?.description !== undefined ? String(meta.description || '') : cat.description,
            imageUrl: meta?.imageUrl !== undefined ? (meta.imageUrl ? String(meta.imageUrl) : null) : cat.imageUrl,
            bannerUrl: meta?.bannerUrl !== undefined ? (meta.bannerUrl ? String(meta.bannerUrl) : null) : cat.bannerUrl,
            iconName: meta?.iconName !== undefined ? String(meta.iconName || 'sparkles') : cat.iconName,
            displayOrder: meta?.displayOrder !== undefined ? Number(meta.displayOrder) : cat.displayOrder,
            canvasX:
              meta?.canvasX !== undefined ? (meta.canvasX !== null ? Number(meta.canvasX) : null) : cat.canvasX,
            canvasY:
              meta?.canvasY !== undefined ? (meta.canvasY !== null ? Number(meta.canvasY) : null) : cat.canvasY,
            showOnHomepage:
              meta?.showOnHomepage !== undefined ? Boolean(meta.showOnHomepage) : cat.showOnHomepage,
            showInNavigation:
              meta?.showInNavigation !== undefined ? Boolean(meta.showInNavigation) : cat.showInNavigation,
            isActive: meta?.isActive !== undefined ? Boolean(meta.isActive) : cat.isActive,
            seoTitle: meta?.seoTitle !== undefined ? String(meta.seoTitle || '') : cat.seoTitle,
            seoDescription:
              meta?.seoDescription !== undefined ? String(meta.seoDescription || '') : cat.seoDescription,
            isPublished: true,
            draftConfig: null,
            lastPublishedAt: now,
            updatedAt: now,
          })
          .where(eq(categories.id, cat.id));

        if (Array.isArray(conns)) {
          await tx.delete(categoryAttributes).where(eq(categoryAttributes.categoryId, cat.id));
          const seen = new Set<number>();
          for (let i = 0; i < conns.length; i++) {
            const c = conns[i];
            const gid = Number(c?.groupId || 0);
            if (!gid || seen.has(gid)) continue;
            seen.add(gid);
            await tx.insert(categoryAttributes).values({
              categoryId: cat.id,
              groupId: gid,
              isRequired: Boolean(c.isRequired),
              showInProduct: c.showInProduct !== false,
              showInFilters: c.showInFilters !== false,
              isOverride: Boolean(c.isOverride),
              isInheritedDisabled: Boolean(c.isInheritedDisabled),
              allowedValueIds: Array.isArray(c.allowedValueIds) ? c.allowedValueIds.map(Number).filter(Boolean) : null,
              displayOrder: i + 1,
            });
          }
        }
        publishedCount += 1;
      }
    });

    await logAdminAudit(req.authUser!.email, 'PUBLISH_CATALOG_WORKSPACE', 'catalog', 'workspace', {
      publishedCount,
    });
    return res.json({ success: true, publishedCount, publishedAt: now });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to publish workspace.' });
  }
});

router.post('/catalog/workspace/discard', async (req: AuthRequest, res) => {
  await db.update(categories).set({ draftConfig: null, updatedAt: new Date() }).where(eq(categories.isArchived, false));
  await logAdminAudit(req.authUser!.email, 'DISCARD_CATALOG_WORKSPACE_DRAFT', 'catalog', 'workspace');
  return res.json({ success: true });
});

router.get('/categories/:id/effective-attributes', async (req, res) => {
  try {
    const categoryId = Number(req.params.id);
    const useDraft = req.query.draft === 'true';
    const [allCats, pubConns, groups] = await Promise.all([
      db.select().from(categories).where(eq(categories.isArchived, false)),
      db.select().from(categoryAttributes).orderBy(asc(categoryAttributes.displayOrder)),
      getDynamicAttributeGroupsWithValues(false),
    ]);
    const grpById = new Map(groups.map((g) => [g.id, g]));
    const resolved = resolveEffectiveCategoryAttributes(categoryId, allCats, pubConns, useDraft);
    const chain = getCategoryAncestorChain(categoryId, allCats, useDraft);

    const attributes = resolved
      .filter((r) => !r.isInheritedDisabled && r.showInProduct && grpById.has(r.groupId))
      .map((r) => {
        const g = grpById.get(r.groupId)!;
        const allowedSet = r.allowedValueIds ? new Set(r.allowedValueIds) : null;
        return {
          group: {
            ...g,
            values: g.values.filter((v) => !allowedSet || allowedSet.has(v.id)),
          },
          isRequired: r.isRequired,
          showInProduct: r.showInProduct,
          showInFilters: r.showInFilters,
          inheritedFromName: r.inheritedFromName,
          isOverridden: r.isOverridden,
        };
      });

    return res.json({
      success: true,
      categoryId,
      breadcrumb: chain.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
      attributes,
    });
  } catch (err) {
    console.error('Effective attributes error:', err);
    return res.status(500).json({ success: false, error: 'Unable to resolve category attributes.' });
  }
});

router.get('/catalog/reconcile', async (_req, res) => {
  try {
    const [unmatched, groups] = await Promise.all([
      findUnmatchedLegacyProductAttributes(),
      getDynamicAttributeGroupsWithValues(true),
    ]);
    return res.json({ success: true, unmatched, groups });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to check legacy attributes.' });
  }
});

router.post('/catalog/reconcile', async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.body?.productId || 0);
    const groupId = Number(req.body?.groupId || 0);
    let valueId = req.body?.valueId ? Number(req.body.valueId) : 0;
    const createValueText = String(req.body?.createValueText || '').trim();
    if (!productId || !groupId) {
      return res.status(400).json({ success: false, error: 'Product and attribute group are required.' });
    }

    if (!valueId && createValueText) {
      const s = slugify(createValueText);
      const existing = await db.select().from(attributeValues).where(eq(attributeValues.groupId, groupId));
      const match = existing.find((v) => v.slug === s);
      if (match) valueId = match.id;
      else {
        const [created] = await db
          .insert(attributeValues)
          .values({ groupId, value: createValueText, slug: s, displayOrder: existing.length + 1, isActive: true })
          .returning();
        valueId = created.id;
      }
    }

    const [valRow] = await db.select().from(attributeValues).where(eq(attributeValues.id, valueId)).limit(1);
    if (!valRow) return res.status(404).json({ success: false, error: 'Target attribute value not found.' });

    const existingRows = await db
      .select()
      .from(productAttributes)
      .where(and(eq(productAttributes.productId, productId), eq(productAttributes.groupId, groupId)));

    if (existingRows.length > 0) {
      await db
        .update(productAttributes)
        .set({ valueId: valRow.id, valueText: valRow.value })
        .where(eq(productAttributes.id, existingRows[0].id));
    } else {
      await db.insert(productAttributes).values({
        productId,
        groupId,
        valueId: valRow.id,
        valueText: valRow.value,
      });
    }

    await logAdminAudit(req.authUser!.email, 'RECONCILE_LEGACY_ATTRIBUTE', 'product', productId, {
      groupId,
      valueId: valRow.id,
      valueText: valRow.value,
    });
    return res.json({ success: true, mappedValue: valRow });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to reconcile legacy attribute.' });
  }
});

// ==================== 3. DYNAMIC ANNOUNCEMENT BAR MANAGEMENT ====================

router.get('/announcements', async (_req, res) => {
  try {
    const payload = await getDynamicAnnouncementsPayload();
    const ship = await ensureDefaultShippingSettings();
    return res.json({
      success: true,
      displaySettings: payload.displaySettings,
      messages: payload.allAdminMessages,
      previewCombinedText: payload.combinedText,
      resolvedVariables: {
        free_shipping_threshold: Math.round(Number(ship.freeShippingThreshold || 2500)).toLocaleString('en-IN'),
        return_days: ship.returnPeriodDays,
        freeShippingEnabled: ship.freeShippingEnabled,
        returnsEnabled: ship.returnsEnabled,
      },
    });
  } catch (err) {
    console.error('Load announcements error:', err);
    return res.status(500).json({ success: false, error: 'Unable to load announcement messages.' });
  }
});

router.put('/announcements/settings', async (req: AuthRequest, res) => {
  const b = req.body || {};
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1);
  const cur = (row?.settingValue as Record<string, any>) || {};
  const next = {
    ...cur,
    announcementEnabled: b.enabled !== undefined ? Boolean(b.enabled) : cur.announcementEnabled !== false,
    announcementScrollSpeed: Math.max(10, Math.min(80, Number(b.scrollSpeed || cur.announcementScrollSpeed || 28))),
    announcementDirection: b.direction === 'right' ? 'right' : 'left',
    announcementDesktopMode: b.desktopMode === 'ticker' ? 'ticker' : 'static',
    announcementMobileMode: b.mobileMode === 'static' ? 'static' : 'marquee',
    announcementShowSocial: b.showSocialIcons !== undefined ? Boolean(b.showSocialIcons) : true,
  };
  await db
    .insert(siteSettings)
    .values({ settingKey: 'general', settingValue: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: siteSettings.settingKey,
      set: { settingValue: next, updatedAt: new Date() },
    });
  await logAdminAudit(req.authUser!.email, 'UPDATE_ANNOUNCEMENT_SETTINGS', 'announcement_settings', 'general');
  return res.json({ success: true });
});

router.post('/announcements', async (req: AuthRequest, res) => {
  try {
    await ensureDefaultAnnouncements();
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ success: false, error: 'Announcement message is required.' });
    const [created] = await db
      .insert(announcementMessages)
      .values({
        message: message.slice(0, 260),
        iconKey: req.body?.iconKey ? String(req.body.iconKey) : 'sparkles',
        linkUrl: req.body?.linkUrl ? String(req.body.linkUrl).trim() : null,
        linkLabel: req.body?.linkLabel ? String(req.body.linkLabel).trim() : null,
        sortOrder: Number(req.body?.sortOrder || 10),
        isActive: req.body?.isActive !== false,
        isDefault: false,
        startAt: req.body?.startAt ? new Date(req.body.startAt) : null,
        endAt: req.body?.endAt ? new Date(req.body.endAt) : null,
      })
      .returning();
    await logAdminAudit(req.authUser!.email, 'CREATE_ANNOUNCEMENT', 'announcement_message', created.id);
    return res.status(201).json({ success: true, announcement: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create announcement.' });
  }
});

router.put('/announcements/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(announcementMessages).where(eq(announcementMessages.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Announcement not found.' });
  const b = req.body || {};
  const [updated] = await db
    .update(announcementMessages)
    .set({
      message: b.message !== undefined ? String(b.message).trim().slice(0, 260) : existing.message,
      iconKey: b.iconKey !== undefined ? String(b.iconKey || 'sparkles') : existing.iconKey,
      linkUrl: b.linkUrl !== undefined ? (b.linkUrl ? String(b.linkUrl).trim() : null) : existing.linkUrl,
      linkLabel: b.linkLabel !== undefined ? (b.linkLabel ? String(b.linkLabel).trim() : null) : existing.linkLabel,
      sortOrder: b.sortOrder !== undefined ? Number(b.sortOrder) : existing.sortOrder,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
      startAt: b.startAt !== undefined ? (b.startAt ? new Date(b.startAt) : null) : existing.startAt,
      endAt: b.endAt !== undefined ? (b.endAt ? new Date(b.endAt) : null) : existing.endAt,
      updatedAt: new Date(),
    })
    .where(eq(announcementMessages.id, id))
    .returning();
  await logAdminAudit(req.authUser!.email, 'UPDATE_ANNOUNCEMENT', 'announcement_message', id);
  return res.json({ success: true, announcement: updated });
});

router.delete('/announcements/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  await db.delete(announcementMessages).where(eq(announcementMessages.id, id));
  await logAdminAudit(req.authUser!.email, 'DELETE_ANNOUNCEMENT', 'announcement_message', id);
  return res.json({ success: true });
});

// ==================== 4. SHIPPING & RETURN POLICY MANAGEMENT ====================

router.get('/shipping/settings', async (_req, res) => {
  try {
    const [settings, zones] = await Promise.all([
      ensureDefaultShippingSettings(),
      db.select().from(shippingZones).orderBy(asc(shippingZones.sortOrder), asc(shippingZones.id)),
    ]);
    return res.json({
      success: true,
      settings: {
        ...settings,
        freeShippingThreshold: Number(settings.freeShippingThreshold),
        standardShippingCharge: Number(settings.standardShippingCharge),
        expressShippingCharge: Number(settings.expressShippingCharge),
        sameDayShippingCharge: Number(settings.sameDayShippingCharge),
      },
      zones: zones.map((z) => ({
        ...z,
        chargeOverride: z.chargeOverride !== null ? Number(z.chargeOverride) : null,
      })),
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Unable to load shipping & return settings.' });
  }
});

router.put('/shipping/settings', async (req: AuthRequest, res) => {
  try {
    const current = await ensureDefaultShippingSettings();
    const b = req.body || {};

    const threshold =
      b.freeShippingThreshold !== undefined
        ? Number(b.freeShippingThreshold)
        : Number(current.freeShippingThreshold);
    const stdCharge =
      b.standardShippingCharge !== undefined
        ? Number(b.standardShippingCharge)
        : Number(current.standardShippingCharge);
    const expCharge =
      b.expressShippingCharge !== undefined
        ? Number(b.expressShippingCharge)
        : Number(current.expressShippingCharge);
    const sameDayCharge =
      b.sameDayShippingCharge !== undefined
        ? Number(b.sameDayShippingCharge)
        : Number(current.sameDayShippingCharge);
    const returnDays =
      b.returnPeriodDays !== undefined
        ? Math.max(0, Math.min(90, Math.round(Number(b.returnPeriodDays))))
        : current.returnPeriodDays;

    if (!Number.isFinite(threshold) || threshold < 0) {
      return res.status(400).json({ success: false, error: 'Enter a valid non-negative free shipping threshold.' });
    }
    if (!Number.isFinite(stdCharge) || stdCharge < 0 || !Number.isFinite(expCharge) || expCharge < 0) {
      return res.status(400).json({ success: false, error: 'Enter valid non-negative shipping charges.' });
    }

    const [updated] = await db
      .update(shippingSettings)
      .set({
        freeShippingEnabled:
          b.freeShippingEnabled !== undefined ? Boolean(b.freeShippingEnabled) : current.freeShippingEnabled,
        freeShippingThreshold: threshold.toFixed(2),
        standardShippingCharge: stdCharge.toFixed(2),
        expressShippingCharge: expCharge.toFixed(2),
        sameDayShippingCharge: Math.max(0, sameDayCharge).toFixed(2),
        currency: b.currency ? String(b.currency).trim().toUpperCase() : current.currency,
        estimatedDeliveryText:
          b.estimatedDeliveryText !== undefined
            ? String(b.estimatedDeliveryText).trim()
            : current.estimatedDeliveryText,
        applyThresholdAfterDiscount:
          b.applyThresholdAfterDiscount !== undefined
            ? Boolean(b.applyThresholdAfterDiscount)
            : current.applyThresholdAfterDiscount,
        returnsEnabled: b.returnsEnabled !== undefined ? Boolean(b.returnsEnabled) : current.returnsEnabled,
        returnPeriodDays: returnDays,
        returnPolicySummary:
          b.returnPolicySummary !== undefined
            ? String(b.returnPolicySummary).trim()
            : current.returnPolicySummary,
        updatedByEmail: req.authUser!.email,
        updatedAt: new Date(),
      })
      .where(eq(shippingSettings.id, current.id))
      .returning();

    // Sync legacy keys in site_settings so existing readers see consistent numbers
    const [genRow] = await db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'general')).limit(1);
    if (genRow) {
      const genVal = (genRow.settingValue as Record<string, any>) || {};
      await db
        .update(siteSettings)
        .set({
          settingValue: {
            ...genVal,
            freeShippingThreshold: Number(updated.freeShippingThreshold),
            standardShippingFee: Number(updated.standardShippingCharge),
            expressShippingFee: Number(updated.expressShippingCharge),
            sameDayShippingFee: Number(updated.sameDayShippingCharge),
          },
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.id, genRow.id));
    }

    await logAdminAudit(req.authUser!.email, 'UPDATE_SHIPPING_RETURN_SETTINGS', 'shipping_settings', updated.id, {
      freeShippingEnabled: updated.freeShippingEnabled,
      freeShippingThreshold: Number(updated.freeShippingThreshold),
      standardShippingCharge: Number(updated.standardShippingCharge),
      returnsEnabled: updated.returnsEnabled,
      returnPeriodDays: updated.returnPeriodDays,
    });

    return res.json({
      success: true,
      settings: {
        ...updated,
        freeShippingThreshold: Number(updated.freeShippingThreshold),
        standardShippingCharge: Number(updated.standardShippingCharge),
        expressShippingCharge: Number(updated.expressShippingCharge),
        sameDayShippingCharge: Number(updated.sameDayShippingCharge),
      },
      message: 'Shipping & Return Policy settings updated successfully.',
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to save shipping settings.' });
  }
});

router.post('/shipping/zones', async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const statesOrPrefixes = String(req.body?.statesOrPrefixes || '').trim();
    if (!name || !statesOrPrefixes) {
      return res.status(400).json({ success: false, error: 'Zone name and state/pincode filters are required.' });
    }
    const [created] = await db
      .insert(shippingZones)
      .values({
        name,
        statesOrPrefixes,
        chargeOverride:
          req.body?.chargeOverride !== '' && req.body?.chargeOverride !== null && req.body?.chargeOverride !== undefined
            ? Number(req.body.chargeOverride).toFixed(2)
            : null,
        freeShippingAvailable: req.body?.freeShippingAvailable !== false,
        estimatedDays: String(req.body?.estimatedDays || '4–6 business days').trim(),
        isActive: req.body?.isActive !== false,
        sortOrder: Number(req.body?.sortOrder || 0),
      })
      .returning();
    return res.status(201).json({ success: true, zone: created });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Unable to create delivery zone.' });
  }
});

router.put('/shipping/zones/:id', async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const [existing] = await db.select().from(shippingZones).where(eq(shippingZones.id, id)).limit(1);
  if (!existing) return res.status(404).json({ success: false, error: 'Zone not found.' });
  const b = req.body || {};
  const [updated] = await db
    .update(shippingZones)
    .set({
      name: b.name !== undefined ? String(b.name).trim() : existing.name,
      statesOrPrefixes:
        b.statesOrPrefixes !== undefined ? String(b.statesOrPrefixes).trim() : existing.statesOrPrefixes,
      chargeOverride:
        b.chargeOverride !== undefined
          ? b.chargeOverride !== null && b.chargeOverride !== ''
            ? Number(b.chargeOverride).toFixed(2)
            : null
          : existing.chargeOverride,
      freeShippingAvailable:
        b.freeShippingAvailable !== undefined ? Boolean(b.freeShippingAvailable) : existing.freeShippingAvailable,
      estimatedDays: b.estimatedDays !== undefined ? String(b.estimatedDays).trim() : existing.estimatedDays,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : existing.isActive,
    })
    .where(eq(shippingZones.id, id))
    .returning();
  return res.json({ success: true, zone: updated });
});

router.delete('/shipping/zones/:id', async (req: AuthRequest, res) => {
  await db.delete(shippingZones).where(eq(shippingZones.id, Number(req.params.id)));
  return res.json({ success: true });
});

export default router;
