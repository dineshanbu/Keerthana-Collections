import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  Image as ImageIcon,
  Layers,
  Plus,
  Rocket,
  Save,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, formatINR } from '../../../services/api';
import { SareeImage, SAREE_ASSETS } from '../../../components/common/BrandElements';
import { ProductCard } from '../../../components/products/ProductCard';
import type { Product } from '../../../types';
import { RealStorefrontPreview, broadcastCatalogPreviewRefresh } from './RealStorefrontPreview';

interface EffectiveAttrInfo {
  group: {
    id: number;
    name: string;
    slug: string;
    selectionType: 'single' | 'multi';
    inputType: 'dropdown' | 'checkbox' | 'chips' | 'swatch';
    values: { id: number; value: string; slug: string; colorHex?: string | null; isActive: boolean }[];
  };
  isRequired: boolean;
  inheritedFromName?: string | null;
}

interface VariantDraft {
  sku: string;
  sareeLength: string;
  blouseOption: string;
  priceDelta: string;
  stockQuantity: string;
}

interface MediaSlot {
  imageUrl: string;
  mediaType: 'image' | 'video';
}

interface CatalogProductsPageProps {
  initialCreateForCategoryId?: number;
  initialCreateTrigger?: { nonce: number; categoryId?: number };
  onClearInitialCreate?: () => void;
  embeddedBuilderOnly?: boolean;
  onBackToWorkflow?: () => void;
  onProductSaved?: (savedSlug?: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRefreshStorefront: () => Promise<void> | void;
}

const STEPS = [
  { num: 1, title: 'Basic Information' },
  { num: 2, title: 'Product Attributes' },
  { num: 3, title: 'Pricing & Inventory' },
  { num: 4, title: 'Images & Publish' },
] as const;

export const CatalogProductsPage: React.FC<CatalogProductsPageProps> = ({
  initialCreateForCategoryId,
  initialCreateTrigger,
  onClearInitialCreate,
  embeddedBuilderOnly = false,
  onBackToWorkflow,
  onProductSaved,
  showToast,
  onRefreshStorefront,
}) => {
  const [mode, setMode] = useState<'list' | 'editor'>(embeddedBuilderOnly ? 'editor' : 'list');
  const [editingProd, setEditingProd] = useState<any | null>(null);

  // Catalog data
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Table Filters, Sorting, Pagination, Bulk Selection
  const [search, setSearch] = useState('');
  const [filterCatId, setFilterCatId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name_asc' | 'price_asc' | 'price_desc' | 'stock_asc'>('newest');
  const [page, setPage] = useState(1);
  const perPage = 12;
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkCatId, setBulkCatId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Real storefront preview modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTargetProdSlug, setPreviewTargetProdSlug] = useState<string | undefined>(undefined);
  const [previewRev, setPreviewRev] = useState(0);

  // ---- 4-STEP EDITOR STATE (Preserved smoothly across step switches!) ----
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('');
  const [rootCatId, setRootCatId] = useState<string>('');
  const [subCatId, setSubCatId] = useState<string>('');
  const [nestedCatId, setNestedCatId] = useState<string>('');
  const [collectionName, setCollectionName] = useState<string>('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [sku, setSku] = useState('');

  // Step 2 dynamic effective + inherited attributes
  const [effectiveAttrs, setEffectiveAttrs] = useState<EffectiveAttrInfo[]>([]);
  const [loadingAttrs, setLoadingAttrs] = useState(false);
  const [selectedAttrValues, setSelectedAttrValues] = useState<Record<number, number[]>>({});
  const [inlineValGroup, setInlineValGroup] = useState<number | null>(null);
  const [inlineValText, setInlineValText] = useState('');
  const [inlineValHex, setInlineValHex] = useState('#7A0E2E');

  // Step 3 Pricing, Inventory & Variants
  const [regularPrice, setRegularPrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [showVariantsPanel, setShowVariantsPanel] = useState(false);

  // Step 4 Images (drag & drop upload + progress + reorder) & Publish
  const [mediaItems, setMediaItems] = useState<MediaSlot[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragImgIdx, setDragImgIdx] = useState<number | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [visibilityStatus, setVisibilityStatus] = useState<'published' | 'draft' | 'archived'>('published');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isBestseller, setIsBestseller] = useState(false);
  const [badge, setBadge] = useState('');
  const [savingProd, setSavingProd] = useState(false);
  const [editorError, setEditorError] = useState('');

  const loadCatalogData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([api.get('/admin/products'), api.get('/admin/catalog/workspace')]);
      if (pRes.data?.success) setProducts(pRes.data.products || []);
      if (cRes.data?.success) setCategories(cRes.data.nodes || []);
    } catch {
      showToast('Unable to load products catalog.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadCatalogData();
  }, [loadCatalogData]);

  // Cascading hierarchy helpers
  const rootCategories = useMemo(() => categories.filter((c) => !c.parentId), [categories]);
  const subCategories = useMemo(
    () => (rootCatId ? categories.filter((c) => String(c.parentId) === rootCatId) : []),
    [categories, rootCatId]
  );
  const nestedCategories = useMemo(
    () => (subCatId ? categories.filter((c) => String(c.parentId) === subCatId) : []),
    [categories, subCatId]
  );
  const deepestCategoryId = nestedCatId || subCatId || rootCatId || '';
  const deepestCategoryObj = categories.find((c) => String(c.id) === deepestCategoryId);

  const loadEffectiveAttributes = useCallback(
    async (targetCatId: number, existingProd?: any) => {
      if (!targetCatId) {
        setEffectiveAttrs([]);
        return;
      }
      setLoadingAttrs(true);
      try {
        const { data } = await api.get(`/admin/categories/${targetCatId}/effective-attributes`, {
          params: { draft: 'true' },
        });
        if (data?.success) {
          const list: EffectiveAttrInfo[] = data.attributes || [];
          setEffectiveAttrs(list);

          if (existingProd) {
            setSelectedAttrValues((prev) => {
              const next: Record<number, number[]> = { ...prev };
              for (const info of list) {
                if (next[info.group.id]?.length) continue;
                const matchedIds: number[] = [];
                if (Array.isArray(existingProd.attributes)) {
                  for (const pa of existingProd.attributes) {
                    if (
                      Number(pa.groupId) === info.group.id &&
                      pa.valueId &&
                      info.group.values.some((v) => v.id === Number(pa.valueId))
                    ) {
                      matchedIds.push(Number(pa.valueId));
                    }
                  }
                }
                if (matchedIds.length === 0) {
                  const slug = info.group.slug.toLowerCase();
                  const legacyRaw =
                    slug === 'fabric'
                      ? existingProd.fabricType
                      : slug === 'colour' || slug === 'color'
                      ? existingProd.color
                      : slug === 'occasion'
                      ? existingProd.occasion
                      : slug === 'zari-type' || slug === 'border-zari'
                      ? existingProd.borderType
                      : slug === 'weave-type'
                      ? existingProd.weaveType
                      : '';
                  if (legacyRaw) {
                    const hit = info.group.values.find(
                      (v) => v.value.toLowerCase() === String(legacyRaw).toLowerCase()
                    );
                    if (hit) matchedIds.push(hit.id);
                  }
                }
                if (matchedIds.length > 0) next[info.group.id] = matchedIds;
              }
              return next;
            });
          }
        }
      } catch {
        showToast('Could not load category attributes.', 'error');
      } finally {
        setLoadingAttrs(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (mode === 'editor' && deepestCategoryId) {
      void loadEffectiveAttributes(Number(deepestCategoryId), editingProd);
    }
  }, [mode, deepestCategoryId, editingProd, loadEffectiveAttributes]);

  const initEditorForProduct = useCallback(
    (prod: any | null, presetCatId?: number) => {
      setEditingProd(prod);
      setStep(1);
      setEditorError('');
      setName(prod?.name || '');
      setCollectionName(prod?.subcategoryName || '');
      setShortDescription(prod?.shortDescription || '');
      setFullDescription(prod?.fullDescription || prod?.shortDescription || '');
      setSku(prod?.sku || `AS-${Math.floor(1000 + Math.random() * 9000)}`);
      setRegularPrice(prod?.regularPrice ? String(prod.regularPrice) : '');
      setSellingPrice(prod?.sellingPrice ? String(prod.sellingPrice) : '');
      setStockQuantity(prod?.stockQuantity !== undefined ? String(prod.stockQuantity) : '10');
      setVisibilityStatus(prod?.status || 'published');
      setIsFeatured(Boolean(prod?.isFeatured));
      setIsNewArrival(prod ? Boolean(prod.isNewArrival) : true);
      setIsBestseller(Boolean(prod?.isBestseller));
      setBadge(prod?.badge || '');
      setSelectedAttrValues({});
      setVariants(
        Array.isArray(prod?.variants)
          ? prod.variants.map((v: any) => ({
              sku: v.sku || '',
              sareeLength: v.sareeLength || '5.5 meters (Standard)',
              blouseOption: v.blouseOption || 'With Unstitched Blouse',
              priceDelta: String(v.priceDelta || '0'),
              stockQuantity: String(v.stockQuantity ?? 0),
            }))
          : []
      );
      setMediaItems(
        prod?.images?.length
          ? prod.images.map((i: any) => ({ imageUrl: i.imageUrl, mediaType: i.mediaType || 'image' }))
          : prod?.primaryImage
          ? [{ imageUrl: prod.primaryImage, mediaType: 'image' }]
          : []
      );

      // Resolve root -> sub -> nested category cascade
      const targetCatId = prod?.categoryId || presetCatId || categories[0]?.id;
      if (targetCatId && categories.length > 0) {
        const byId = new Map(categories.map((c) => [c.id, c]));
        const chain: any[] = [];
        let cur: any = byId.get(Number(targetCatId));
        const seen = new Set<number>();
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          chain.unshift(cur);
          cur = cur.parentId ? byId.get(cur.parentId) : null;
        }
        setRootCatId(chain[0]?.id ? String(chain[0].id) : '');
        setSubCatId(chain[1]?.id ? String(chain[1].id) : '');
        setNestedCatId(chain[2]?.id ? String(chain[2].id) : '');
      } else {
        setRootCatId('');
        setSubCatId('');
        setNestedCatId('');
      }
      setMode('editor');
    },
    [categories]
  );

  useEffect(() => {
    if (initialCreateTrigger?.nonce) {
      void loadCatalogData();
    }
  }, [initialCreateTrigger?.nonce, loadCatalogData]);

  useEffect(() => {
    if (initialCreateTrigger && categories.length > 0) {
      initEditorForProduct(null, initialCreateTrigger.categoryId);
      onClearInitialCreate?.();
    } else if (initialCreateForCategoryId && categories.length > 0) {
      initEditorForProduct(null, initialCreateForCategoryId);
      onClearInitialCreate?.();
    }
  }, [initialCreateTrigger, initialCreateForCategoryId, categories.length, initEditorForProduct, onClearInitialCreate]);

  const regNum = Number(regularPrice || 0);
  const sellNum = Number(sellingPrice || 0);
  const discountPct =
    regNum > 0 && sellNum > 0 && regNum > sellNum ? Math.round(((regNum - sellNum) / regNum) * 100) : 0;

  const toggleAttrValue = (groupId: number, valueId: number, selType: 'single' | 'multi') => {
    setSelectedAttrValues((prev) => {
      const cur = prev[groupId] || [];
      if (selType === 'multi') {
        return {
          ...prev,
          [groupId]: cur.includes(valueId) ? cur.filter((id) => id !== valueId) : [...cur, valueId],
        };
      }
      return { ...prev, [groupId]: cur[0] === valueId ? [] : [valueId] };
    });
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files);
    if (mediaItems.length + fileArr.length > 10) {
      showToast('Maximum 10 images allowed per product.', 'error');
      return;
    }
    setUploadProgress(5);
    try {
      const uploaded: MediaSlot[] = [];
      for (let i = 0; i < fileArr.length; i++) {
        const fd = new FormData();
        fd.append('file', fileArr[i]);
        const { data } = await api.post('/admin/media', fd, {
          onUploadProgress: (evt) => {
            if (evt.total) {
              const overall = Math.round(((i + evt.loaded / evt.total) / fileArr.length) * 100);
              setUploadProgress(overall);
            }
          },
        });
        const url = data?.media?.imageUrl || data?.url;
        if (url) uploaded.push({ imageUrl: url, mediaType: data?.media?.mediaType || 'image' });
      }
      if (uploaded.length > 0) {
        setMediaItems((prev) => [...prev, ...uploaded].slice(0, 10));
        showToast(`Uploaded ${uploaded.length} image(s).`, 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Image upload failed.', 'error');
    } finally {
      setUploadProgress(null);
    }
  };

  const handleReplaceMediaSlot = async (idx: number, file: File) => {
    setUploadProgress(25);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { data } = await api.post('/admin/media', fd);
      const url = data?.media?.imageUrl || data?.url;
      if (url) {
        setMediaItems((prev) =>
          prev.map((item, i) => (i === idx ? { imageUrl: url, mediaType: data?.media?.mediaType || 'image' } : item))
        );
        showToast('Image replaced successfully.', 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Could not replace image.', 'error');
    } finally {
      setUploadProgress(null);
    }
  };

  const handleSaveProduct = async (targetStatus: 'draft' | 'published') => {
    const failStep = (stepNum: 1 | 2 | 3 | 4, msg: string) => {
      setEditorError(msg);
      showToast(msg, 'error');
      setStep(stepNum);
      if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    setEditorError('');
    if (name.trim().length < 3) {
      return failStep(1, 'Product name must be at least 3 characters.');
    }
    if (!deepestCategoryId) {
      return failStep(1, 'Select a Category / Subcategory in Step 1.');
    }
    if (targetStatus === 'published') {
      for (const info of effectiveAttrs) {
        if (info.isRequired && !(selectedAttrValues[info.group.id]?.length > 0)) {
          return failStep(2, `"${info.group.name}" is marked Required for ${deepestCategoryObj?.name}. Select an option below.`);
        }
      }
    }
    const effectiveSell = sellNum > 0 ? sellNum : regNum;
    if (!Number.isFinite(effectiveSell) || effectiveSell <= 0) {
      return failStep(3, 'Enter a valid Selling Price (or Regular Price) greater than ₹0.');
    }
    if (regNum > 0 && effectiveSell > regNum) {
      return failStep(3, 'Selling price cannot exceed Regular price.');
    }
    if (mediaItems.length === 0) {
      return failStep(4, 'Upload or add at least 1 product image.');
    }

    let fabricType = editingProd?.fabricType || 'Pure Silk';
    let color = editingProd?.color || 'Maroon';
    let colorHex = editingProd?.colorHex || '#7A0E2E';
    let occasion = editingProd?.occasion || 'Wedding';
    let borderType = editingProd?.borderType || 'Zari Woven';
    let weaveType = editingProd?.weaveType || 'Handloom';

    const attrsPayload: { groupId: number; valueId: number; valueText: string }[] = [];
    for (const info of effectiveAttrs) {
      const ids = selectedAttrValues[info.group.id] || [];
      const chosen = info.group.values.filter((v) => ids.includes(v.id));
      for (const v of chosen) {
        attrsPayload.push({ groupId: info.group.id, valueId: v.id, valueText: v.value });
      }
      if (chosen.length > 0) {
        const slug = info.group.slug.toLowerCase();
        if (slug === 'fabric') fabricType = chosen[0].value;
        else if (slug === 'colour' || slug === 'color') {
          color = chosen[0].value;
          if (chosen[0].colorHex) colorHex = chosen[0].colorHex;
        } else if (slug === 'occasion') occasion = chosen.map((c) => c.value).join(', ');
        else if (slug === 'zari-type' || slug === 'border-zari') borderType = chosen[0].value;
        else if (slug === 'weave-type') weaveType = chosen[0].value;
      }
    }

    setSavingProd(true);
    try {
      const payload = {
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        categoryId: Number(deepestCategoryId),
        subcategoryName: collectionName.trim() || null,
        shortDescription: shortDescription.trim(),
        fullDescription: fullDescription.trim() || shortDescription.trim(),
        fabricType,
        color,
        colorHex,
        occasion,
        borderType,
        weaveType,
        regularPrice: regNum > 0 ? regNum : effectiveSell,
        sellingPrice: effectiveSell,
        stockQuantity: Math.max(0, Number(stockQuantity || 0)),
        status: targetStatus,
        badge: badge.trim() || (isNewArrival ? 'New Arrival' : isBestseller ? 'Bestseller' : null),
        isFeatured,
        isNewArrival,
        isBestseller,
        media: mediaItems,
        attributes: attrsPayload,
        variants: variants.length > 0 ? variants : undefined,
      };

      let savedSlug: string | undefined = editingProd?.slug;
      if (editingProd) {
        const res = await api.put(`/admin/products/${editingProd.id}`, payload);
        savedSlug = res.data?.product?.slug || savedSlug;
        showToast(`Product updated (${targetStatus}).`, 'success');
      } else {
        const res = await api.post('/admin/products', payload);
        savedSlug = res.data?.product?.slug;
        showToast(
          targetStatus === 'published' ? 'New product published to storefront!' : 'Product saved as draft.',
          'success'
        );
      }

      if (!embeddedBuilderOnly) {
        setMode('list');
      }
      setEditingProd(null);
      await Promise.all([loadCatalogData(), onRefreshStorefront()]);
      setPreviewRev((r) => r + 1);
      broadcastCatalogPreviewRefresh();
      onProductSaved?.(savedSlug);
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Could not save product.';
      setEditorError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingProd(false);
    }
  };

  // Filtered & sorted Product Listing Table data
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (q && !`${p.name} ${p.sku} ${p.fabricType} ${p.color}`.toLowerCase().includes(q)) return false;
      if (filterCatId && String(p.categoryId || '') !== filterCatId) return false;
      if (filterStatus && p.status !== filterStatus) return false;
      return true;
    });
    if (sortBy === 'name_asc') list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    else if (sortBy === 'price_asc') list.sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
    else if (sortBy === 'price_desc') list.sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
    else if (sortBy === 'stock_asc') list.sort((a, b) => Number(a.stockQuantity) - Number(b.stockQuantity));
    else list.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    return list;
  }, [products, search, filterCatId, filterStatus, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / perPage));
  const pagedProducts = filteredProducts.slice((page - 1) * perPage, page * perPage);

  const handleBulkAction = async (action: 'publish' | 'unpublish' | 'archive' | 'assign_category') => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (action === 'assign_category' && !bulkCatId) {
      showToast('Select a target category for bulk assignment.', 'error');
      return;
    }
    if (action === 'archive' && !window.confirm(`Archive ${ids.length} selected product(s)?`)) return;
    setBulkBusy(true);
    try {
      await api.post('/admin/products/bulk', {
        productIds: ids,
        action,
        categoryId: bulkCatId ? Number(bulkCatId) : undefined,
      });
      setSelectedIds(new Set());
      await Promise.all([loadCatalogData(), onRefreshStorefront()]);
      broadcastCatalogPreviewRefresh();
      showToast(`Bulk action applied to ${ids.length} product(s).`, 'success');
    } catch (err: any) {
      showToast(err?.response?.data?.error || 'Bulk action failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  // Real <ProductCard /> live preview object constructed cleanly from form state!
  const chosenAttrValue = (slug: string, fallback: string) => {
    const g = effectiveAttrs.find((a) => a.group.slug === slug);
    const id = g ? selectedAttrValues[g.group.id]?.[0] : undefined;
    return g?.group.values.find((v) => v.id === id)?.value || fallback;
  };
  const chosenColorObj = (() => {
    const g = effectiveAttrs.find((a) => a.group.slug === 'colour' || a.group.slug === 'color');
    const id = g ? selectedAttrValues[g.group.id]?.[0] : undefined;
    return g?.group.values.find((v) => v.id === id);
  })();

  const liveProductForCard: Product = {
    id: editingProd?.id || 0,
    sku: sku || 'AS-NEW',
    name: name || 'Your Saree Title',
    slug: editingProd?.slug || 'preview-saree',
    categoryId: deepestCategoryId ? Number(deepestCategoryId) : null,
    categoryName: deepestCategoryObj?.name || 'Saree Collection',
    shortDescription: shortDescription || '',
    fullDescription: fullDescription || '',
    fabricType: chosenAttrValue('fabric', 'Pure Silk'),
    color: chosenColorObj?.value || 'Maroon',
    colorHex: chosenColorObj?.colorHex || '#7A0E2E',
    borderType: chosenAttrValue('zari-type', 'Zari Woven'),
    weaveType: chosenAttrValue('weave-type', 'Handloom'),
    occasion: chosenAttrValue('occasion', 'Festive'),
    sareeLength: '5.5 meters',
    blouseAvailable: true,
    blouseLength: '0.8 m',
    regularPrice: regNum || sellNum || 18500,
    sellingPrice: sellNum || regNum || 14990,
    discountPercent: discountPct,
    taxRate: 5,
    stockQuantity: Number(stockQuantity || 0),
    lowStockThreshold: 5,
    status: visibilityStatus,
    badge: badge || (isNewArrival ? 'New Arrival' : isBestseller ? 'Bestseller' : null),
    isFeatured,
    isNewArrival,
    isBestseller,
    primaryImage: mediaItems[0]?.imageUrl || SAREE_ASSETS.banarasiMaroon,
    averageRating: editingProd?.averageRating || 4.9,
    reviewCount: editingProd?.reviewCount || 0,
  };

  // ================= DEDICATED 4-STEP PRODUCT BUILDER VIEW =================
  if (mode === 'editor') {
    return (
      <div className="space-y-5">
        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-30 aarini-card p-4 bg-[#FFFBF6]/95 backdrop-blur-md border-[#E5D1BA] flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => {
                if (onBackToWorkflow) onBackToWorkflow();
                else setMode('list');
              }}
              className="text-xs font-semibold text-[#7A0E2E] hover:underline inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {onBackToWorkflow ? 'Back to Category Tree' : 'Back to Products'}
            </button>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#7A0E2E]">
              {editingProd ? `Edit: ${editingProd.name}` : 'Create New Product'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setPreviewTargetProdSlug(editingProd?.slug);
                setPreviewOpen(true);
              }}
              className="aarini-btn-outline px-3 py-2 font-semibold inline-flex items-center gap-1.5 bg-white"
            >
              <Eye className="w-3.5 h-3.5" /> Preview Storefront
            </button>
            <button
              type="button"
              disabled={savingProd}
              onClick={() => void handleSaveProduct('draft')}
              className="aarini-btn-outline px-4 py-2 font-semibold inline-flex items-center gap-1.5 bg-white"
            >
              <Save className="w-3.5 h-3.5" /> Save as Draft
            </button>
            <button
              type="button"
              disabled={savingProd}
              onClick={() => void handleSaveProduct('published')}
              className="aarini-btn-primary px-5 py-2 font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Rocket className="w-3.5 h-3.5" /> {savingProd ? 'Saving…' : 'Publish Product'}
            </button>
          </div>
        </div>

        {/* 4-Step Progress Bar */}
        <div className="aarini-card p-2 bg-[#FFFBF6] border-[#E5D1BA] grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((st) => {
            const active = step === st.num;
            const done = step > st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => setStep(st.num)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-left transition-all ${
                  active
                    ? 'bg-[#7A0E2E] text-white shadow-sm'
                    : done
                    ? 'bg-[#FAEEE7] text-[#7A0E2E] border border-[#E5C9BE]'
                    : 'bg-white text-[#5B4048] border border-[#EFE6DF]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    active ? 'bg-white text-[#7A0E2E]' : 'bg-[#FDF4EF] text-[#7A0E2E]'
                  }`}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : st.num}
                </span>
                <span className="truncate">{st.title}</span>
              </button>
            );
          })}
        </div>

        {editorError && (
          <div className="rounded-xl bg-[#FFE4E4] border border-[#F5B7BD] text-[#9E1C28] px-4 py-3 text-xs font-semibold">
            {editorError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT 8 COLS: Step Form */}
          <div className="lg:col-span-8 aarini-card p-5 sm:p-6 bg-[#FFFBF6] border-[#E5D1BA] space-y-5 text-xs">
            {/* STEP 1 */}
            {step === 1 && (
              <div className="space-y-4">
                <h3 className="font-serif text-lg font-bold text-[#7A0E2E] border-b border-[#EFE6DF] pb-2">
                  Step 1 — Basic Information &amp; Category Hierarchy
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Product Name *</label>
                    <input
                      required
                      placeholder="e.g. Royal Kanchipuram Silk Saree"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="aarini-input bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">SKU (Auto-generated / Editable)</label>
                    <input value={sku} onChange={(e) => setSku(e.target.value)} className="aarini-input bg-white font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Collection</label>
                    <input
                      list="aarini-collection-presets"
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.target.value)}
                      placeholder="e.g. Royal Bridal Trousseau"
                      className="aarini-input bg-white"
                    />
                    <datalist id="aarini-collection-presets">
                      <option value="Royal Bridal Trousseau" />
                      <option value="Temple Heritage Edit" />
                      <option value="Yeola Loom Treasures" />
                      <option value="Festive Handloom" />
                      <option value="Pastel Daytime Soiree" />
                      <option value="Everyday Handloom Grace" />
                    </datalist>
                  </div>
                </div>

                {/* Cascading Category -> Subcategory -> Nested Subcategory */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Main Category *</label>
                    <select
                      value={rootCatId}
                      onChange={(e) => {
                        setRootCatId(e.target.value);
                        setSubCatId('');
                        setNestedCatId('');
                        setSelectedAttrValues({});
                      }}
                      className="aarini-input bg-white"
                    >
                      <option value="">Select Category</option>
                      {rootCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Subcategory</label>
                    <select
                      disabled={subCategories.length === 0}
                      value={subCatId}
                      onChange={(e) => {
                        setSubCatId(e.target.value);
                        setNestedCatId('');
                        setSelectedAttrValues({});
                      }}
                      className="aarini-input bg-white disabled:opacity-50"
                    >
                      <option value="">{subCategories.length ? 'Optional subcategory' : 'None'}</option>
                      {subCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Nested Subcategory</label>
                    <select
                      disabled={nestedCategories.length === 0}
                      value={nestedCatId}
                      onChange={(e) => {
                        setNestedCatId(e.target.value);
                        setSelectedAttrValues({});
                      }}
                      className="aarini-input bg-white disabled:opacity-50"
                    >
                      <option value="">{nestedCategories.length ? 'Optional nested level' : 'None'}</option>
                      {nestedCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] px-3.5 py-2.5 text-[11px] text-[#5B4048]">
                  <strong className="text-[#7A0E2E]">Attribute Scope:</strong>{' '}
                  {loadingAttrs
                    ? 'Loading attributes…'
                    : effectiveAttrs.length > 0
                    ? `Step 2 loads ${effectiveAttrs.length} effective attribute(s) (including inherited parent attributes) for ${deepestCategoryObj?.name}.`
                    : 'No attributes connected yet to this category.'}
                </div>

                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Short Description</label>
                  <textarea
                    rows={2}
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    className="aarini-input bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#5B4048] mb-1">Full Description</label>
                  <textarea
                    rows={4}
                    value={fullDescription}
                    onChange={(e) => setFullDescription(e.target.value)}
                    className="aarini-input bg-white"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="aarini-btn-primary px-5 py-2 font-semibold inline-flex items-center gap-1.5"
                  >
                    Next: Product Attributes <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="border-b border-[#EFE6DF] pb-2">
                  <h3 className="font-serif text-lg font-bold text-[#7A0E2E]">
                    Step 2 — Product Attributes ({deepestCategoryObj?.name || 'Select Category'})
                  </h3>
                  <p className="text-[11px] text-[#6B535A]">
                    Includes inherited attributes from parent categories + permitted category values only.
                  </p>
                </div>

                {loadingAttrs ? (
                  <div className="h-44 rounded-xl aarini-skeleton" />
                ) : effectiveAttrs.length === 0 ? (
                  <div className="rounded-xl bg-[#FDF4EF] border border-[#EEDAD0] p-6 text-center text-[#6B535A]">
                    No attributes connected to this category/subcategory yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {effectiveAttrs.map((info) => {
                      const g = info.group;
                      const chosenIds = selectedAttrValues[g.id] || [];
                      const isSwatch = g.inputType === 'swatch' || g.slug === 'colour';
                      const isDropdown = g.inputType === 'dropdown';
                      const isCheckbox = g.inputType === 'checkbox';

                      return (
                        <div key={g.id} className="rounded-xl bg-white border border-[#EFE6DF] p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-[#2D181E] flex flex-wrap items-center gap-1.5">
                              <span>
                                {g.name} {info.isRequired && <span className="text-[#B3263A]">*</span>}
                              </span>
                              {info.inheritedFromName && (
                                <span className="px-2 py-0.5 rounded bg-[#FEF4E6] text-[#9A4D00] text-[10px] font-semibold">
                                  Inherited from {info.inheritedFromName}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setInlineValGroup(inlineValGroup === g.id ? null : g.id)}
                              className="text-[11px] font-semibold text-[#7A0E2E] hover:underline"
                            >
                              + Add Missing Value
                            </button>
                          </div>

                          {isSwatch ? (
                            <div className="flex flex-wrap gap-2">
                              {g.values.map((v) => {
                                const active = chosenIds.includes(v.id);
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => toggleAttrValue(g.id, v.id, g.selectionType)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] ${
                                      active
                                        ? 'bg-[#7A0E2E] text-white border-[#7A0E2E] font-semibold'
                                        : 'bg-[#FFFDFB] text-[#3B232A] border-[#E5D1BA]'
                                    }`}
                                  >
                                    <span
                                      className="w-3.5 h-3.5 rounded-full border border-white/60"
                                      style={{ backgroundColor: v.colorHex || '#7A0E2E' }}
                                    />
                                    <span>{v.value}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : isDropdown && g.selectionType !== 'multi' ? (
                            <select
                              value={chosenIds[0] || ''}
                              onChange={(e) => {
                                const vid = Number(e.target.value);
                                setSelectedAttrValues((prev) => ({ ...prev, [g.id]: vid ? [vid] : [] }));
                              }}
                              className="aarini-input bg-[#FFFDFB]"
                            >
                              <option value="">Select {g.name}</option>
                              {g.values.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.value}
                                </option>
                              ))}
                            </select>
                          ) : isCheckbox ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {g.values.map((v) => {
                                const checked = chosenIds.includes(v.id);
                                return (
                                  <label
                                    key={v.id}
                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#EFE6DF] bg-[#FFFDFB] cursor-pointer"
                                  >
                                    <input
                                      type={g.selectionType === 'multi' ? 'checkbox' : 'radio'}
                                      checked={checked}
                                      onChange={() => toggleAttrValue(g.id, v.id, g.selectionType)}
                                      className="accent-[#7A0E2E]"
                                    />
                                    <span className="truncate">{v.value}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {g.values.map((v) => {
                                const active = chosenIds.includes(v.id);
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => toggleAttrValue(g.id, v.id, g.selectionType)}
                                    className={`px-3 py-1.5 rounded-full border text-[11px] inline-flex items-center gap-1 ${
                                      active
                                        ? 'bg-[#7A0E2E] text-white border-[#7A0E2E] font-semibold'
                                        : 'bg-[#FFFDFB] text-[#3B232A] border-[#E5D1BA]'
                                    }`}
                                  >
                                    {active && <Check className="w-3 h-3" />}
                                    <span>{v.value}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {inlineValGroup === g.id && (
                            <div className="flex gap-2 pt-1">
                              {isSwatch && (
                                <input
                                  type="color"
                                  value={inlineValHex}
                                  onChange={(e) => setInlineValHex(e.target.value)}
                                  className="w-8 h-8 rounded border border-[#E5D1BA]"
                                />
                              )}
                              <input
                                placeholder={`Create missing ${g.name.toLowerCase()} option`}
                                value={inlineValText}
                                onChange={(e) => setInlineValText(e.target.value)}
                                className="aarini-input bg-[#FFFDFB] flex-1 py-1.5"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!inlineValText.trim()) return;
                                  const { data } = await api.post('/admin/attributes/values', {
                                    groupId: g.id,
                                    value: inlineValText.trim(),
                                    colorHex: isSwatch ? inlineValHex : undefined,
                                  });
                                  if (data?.success && data.value) {
                                    setInlineValText('');
                                    setInlineValGroup(null);
                                    await loadEffectiveAttributes(Number(deepestCategoryId), editingProd);
                                    toggleAttrValue(g.id, data.value.id, g.selectionType);
                                    showToast(`Added "${data.value.value}" directly!`, 'success');
                                  }
                                }}
                                className="aarini-btn-primary px-3 py-1.5 font-semibold"
                              >
                                Add &amp; Select
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex justify-between pt-2">
                  <button type="button" onClick={() => setStep(1)} className="aarini-btn-outline px-4 py-2 bg-white">
                    ← Previous
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="aarini-btn-primary px-5 py-2 font-semibold inline-flex items-center gap-1.5">
                    Next: Pricing &amp; Inventory <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 3 && (
              <div className="space-y-4">
                <h3 className="font-serif text-lg font-bold text-[#7A0E2E] border-b border-[#EFE6DF] pb-2">
                  Step 3 — Pricing, Stock &amp; Variants
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Regular Price (MRP ₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={regularPrice}
                      onChange={(e) => setRegularPrice(e.target.value)}
                      className="aarini-input bg-white"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <label className="font-semibold text-[#5B4048]">Selling Price (₹) *</label>
                      {discountPct > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#800E30] text-white text-[10px] font-bold">
                          {discountPct}% OFF
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min={1}
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      className="aarini-input bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Stock Quantity *</label>
                    <input
                      type="number"
                      min={0}
                      value={stockQuantity}
                      onChange={(e) => setStockQuantity(e.target.value)}
                      className="aarini-input bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Availability</label>
                    <select
                      value={
                        Number(stockQuantity || 0) <= 0
                          ? 'out_of_stock'
                          : Number(stockQuantity) <= 5
                          ? 'low_stock'
                          : 'in_stock'
                      }
                      onChange={(e) => {
                        const modeVal = e.target.value;
                        if (modeVal === 'out_of_stock') setStockQuantity('0');
                        else if (modeVal === 'low_stock') setStockQuantity('3');
                        else if (Number(stockQuantity || 0) <= 5) setStockQuantity('12');
                      }}
                      className="aarini-input bg-white font-semibold text-[#7A0E2E]"
                    >
                      <option value="in_stock">In Stock</option>
                      <option value="low_stock">Low Stock Alert (&le; 5)</option>
                      <option value="out_of_stock">Out of Stock (0)</option>
                    </select>
                  </div>
                </div>

                {/* Collapsible Variants Manager */}
                <div className="rounded-xl border border-[#EFE6DF] bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#7A0E2E]">Optional Product Variants ({variants.length})</span>
                    <button
                      type="button"
                      onClick={() => setShowVariantsPanel((s) => !s)}
                      className="text-[11px] font-semibold text-[#7A0E2E] hover:underline"
                    >
                      {showVariantsPanel ? 'Hide Variants' : 'Configure Variants'}
                    </button>
                  </div>
                  {showVariantsPanel && (
                    <div className="space-y-2.5">
                      {variants.map((v, idx) => (
                        <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center bg-[#FFFDFB] p-2 rounded-lg border border-[#EFE6DF]">
                          <input
                            placeholder="Length"
                            value={v.sareeLength}
                            onChange={(e) =>
                              setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, sareeLength: e.target.value } : x)))
                            }
                            className="aarini-input py-1 bg-white"
                          />
                          <input
                            placeholder="Blouse Option"
                            value={v.blouseOption}
                            onChange={(e) =>
                              setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, blouseOption: e.target.value } : x)))
                            }
                            className="aarini-input py-1 bg-white"
                          />
                          <input
                            type="number"
                            placeholder="± ₹"
                            value={v.priceDelta}
                            onChange={(e) =>
                              setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, priceDelta: e.target.value } : x)))
                            }
                            className="aarini-input py-1 bg-white"
                          />
                          <input
                            type="number"
                            placeholder="Stock"
                            value={v.stockQuantity}
                            onChange={(e) =>
                              setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, stockQuantity: e.target.value } : x)))
                            }
                            className="aarini-input py-1 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#B3263A] text-xs font-semibold"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setVariants((prev) => [
                            ...prev,
                            {
                              sku: `${sku}-V${prev.length + 1}`,
                              sareeLength: '6.3 meters (With Blouse)',
                              blouseOption: 'Running Silk Blouse',
                              priceDelta: '0',
                              stockQuantity: stockQuantity || '5',
                            },
                          ])
                        }
                        className="aarini-btn-outline px-3 py-1.5 text-[11px] font-semibold bg-white"
                      >
                        + Add Saree Variant
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex justify-between pt-2">
                  <button type="button" onClick={() => setStep(2)} className="aarini-btn-outline px-4 py-2 bg-white">
                    ← Previous
                  </button>
                  <button type="button" onClick={() => setStep(4)} className="aarini-btn-primary px-5 py-2 font-semibold inline-flex items-center gap-1.5">
                    Next: Images &amp; Publish <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4 */}
            {step === 4 && (
              <div className="space-y-4">
                <h3 className="font-serif text-lg font-bold text-[#7A0E2E] border-b border-[#EFE6DF] pb-2">
                  Step 4 — Images (Drag &amp; Drop, Up to 10) &amp; Publish Settings
                </h3>

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.length) void handleUploadFiles(e.dataTransfer.files);
                  }}
                  className="rounded-2xl border-2 border-dashed border-[#DFCBBF] bg-white p-6 text-center space-y-2"
                >
                  <Upload className="w-6 h-6 text-[#7A0E2E] mx-auto" />
                  <div className="font-semibold text-[#2D181E]">
                    Drag &amp; drop multiple images here (Max 10), or click Choose Files
                  </div>
                  {uploadProgress !== null && (
                    <div className="max-w-xs mx-auto space-y-1">
                      <div className="h-2 rounded-full bg-[#F2E9E3] overflow-hidden">
                        <div className="h-full bg-[#7A0E2E] transition-all" style={{ width: `${uploadProgress}%` }} />
                      </div>
                      <div className="text-[10.5px] font-semibold text-[#7A0E2E]">Uploading {uploadProgress}%</div>
                    </div>
                  )}
                  <label className="aarini-btn-outline inline-flex items-center gap-1.5 px-4 py-1.5 font-semibold cursor-pointer">
                    Choose Images
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) void handleUploadFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    placeholder="Or paste image URL (/uploads/... or https://...)"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    className="aarini-input bg-white flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!imageUrlInput.trim() || mediaItems.length >= 10) return;
                      setMediaItems((prev) => [...prev, { imageUrl: imageUrlInput.trim(), mediaType: 'image' }]);
                      setImageUrlInput('');
                    }}
                    className="aarini-btn-outline px-3 py-1.5 font-semibold bg-white"
                  >
                    + Add URL
                  </button>
                </div>

                {mediaItems.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {mediaItems.map((m, idx) => (
                      <div
                        key={`${m.imageUrl}-${idx}`}
                        draggable
                        onDragStart={() => setDragImgIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragImgIdx === null || dragImgIdx === idx) return;
                          const next = [...mediaItems];
                          const [moved] = next.splice(dragImgIdx, 1);
                          next.splice(idx, 0, moved);
                          setMediaItems(next);
                          setDragImgIdx(null);
                        }}
                        className="rounded-xl border border-[#E5D1BA] bg-white overflow-hidden relative cursor-move"
                      >
                        <div className="aspect-square bg-[#F4E9DF]">
                          <SareeImage src={m.imageUrl} alt="" className="w-full h-full object-cover" />
                        </div>
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#7A0E2E] text-white text-[9px] font-bold">
                            Primary
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setMediaItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-white text-[#B3263A] flex items-center justify-center shadow"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="p-1.5 flex items-center justify-between gap-1 border-t border-[#EFE6DF] text-[10px]">
                          {idx > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...mediaItems];
                                [next[0], next[idx]] = [next[idx], next[0]];
                                setMediaItems(next);
                              }}
                              className="font-semibold text-[#7A0E2E] hover:underline"
                            >
                              Set Primary
                            </button>
                          ) : (
                            <span className="text-[#1F6E3D] font-bold">Cover</span>
                          )}
                          <label className="font-semibold text-[#5B4048] hover:text-[#7A0E2E] cursor-pointer">
                            Replace
                            <input
                              type="file"
                              accept="image/*,video/mp4,video/webm"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleReplaceMediaSlot(idx, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFE6DF]">
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Visibility</label>
                    <select
                      value={visibilityStatus}
                      onChange={(e) => setVisibilityStatus(e.target.value as any)}
                      className="aarini-input bg-white"
                    >
                      <option value="published">Published (Live)</option>
                      <option value="draft">Draft (Hidden)</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#5B4048] mb-1">Optional Badge</label>
                    <input value={badge} onChange={(e) => setBadge(e.target.value)} className="aarini-input bg-white" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { label: 'Featured Product', val: isFeatured, set: setIsFeatured },
                    { label: 'New Arrival', val: isNewArrival, set: setIsNewArrival },
                    { label: 'Best Seller', val: isBestseller, set: setIsBestseller },
                  ].map((opt) => (
                    <label
                      key={opt.label}
                      className="flex items-center justify-between p-3 rounded-xl border border-[#E5D1BA] bg-white cursor-pointer"
                    >
                      <span className="font-semibold">{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={opt.val}
                        onChange={(e) => opt.set(e.target.checked)}
                        className="accent-[#7A0E2E]"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFE6DF]">
                  <button type="button" onClick={() => setStep(3)} className="aarini-btn-outline px-4 py-2 bg-white">
                    ← Previous
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={savingProd}
                      onClick={() => void handleSaveProduct('draft')}
                      className="aarini-btn-outline px-4 py-2 font-semibold bg-white"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={savingProd}
                      onClick={() => void handleSaveProduct('published')}
                      className="aarini-btn-primary px-5 py-2 font-semibold"
                    >
                      Publish Product
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT 4 COLS: Real Storefront <ProductCard /> Live Preview */}
          <div className="lg:col-span-4 space-y-4">
            <div className="aarini-card p-4 bg-[#FFFBF6] border-[#E5D1BA] space-y-3">
              <div className="font-serif text-base font-bold text-[#7A0E2E] flex items-center justify-between border-b border-[#EFE6DF] pb-2">
                <span>Live Storefront Card Preview</span>
                <Sparkles className="w-4 h-4 text-[#D4A353]" />
              </div>
              <div className="pointer-events-none">
                <ProductCard product={liveProductForCard} />
              </div>
            </div>
          </div>
        </div>

        <RealStorefrontPreview
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
          defaultTarget={editingProd ? 'product' : 'category'}
          categorySlug={deepestCategoryObj?.slug}
          productSlug={previewTargetProdSlug}
          categories={categories}
          products={products}
          revisionKey={previewRev}
        />
      </div>
    );
  }

  // ================= MODERN BULK PRODUCT LISTING TABLE =================
  return (
    <div className="space-y-4">
      <div className="aarini-card p-5 bg-[#FFFBF6] border-[#E5D1BA] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#7A0E2E]">Products ({filteredProducts.length})</h2>
          <p className="text-xs text-[#6B535A]">Manage sarees, categories, stock, bulk publishing, and storefront previews.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              setPreviewTargetProdSlug(undefined);
              setPreviewOpen(true);
            }}
            className="aarini-btn-outline px-3.5 py-2 font-semibold inline-flex items-center gap-1.5 bg-white"
          >
            <Eye className="w-3.5 h-3.5" /> Preview Storefront
          </button>
          <button
            type="button"
            onClick={() => initEditorForProduct(null)}
            className="aarini-btn-primary px-4 py-2 font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      {/* Filters & Bulk Toolbar */}
      <div className="aarini-card p-4 bg-[#FFFBF6] border-[#E5D1BA] space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[#8C6D75] absolute left-3 top-2.5" />
            <input
              placeholder="Search name, SKU, fabric, colour..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="aarini-input pl-8 bg-white"
            />
          </div>
          <select
            value={filterCatId}
            onChange={(e) => {
              setFilterCatId(e.target.value);
              setPage(1);
            }}
            className="aarini-input w-auto bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.breadcrumb ? c.breadcrumb.join(' › ') : c.name}
              </option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(1);
            }}
            className="aarini-input w-auto bg-white"
          >
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="aarini-input w-auto bg-white">
            <option value="newest">Sort: Last Updated</option>
            <option value="name_asc">Name: A–Z</option>
            <option value="price_asc">Price: Low–High</option>
            <option value="price_desc">Price: High–Low</option>
            <option value="stock_asc">Stock: Low–High</option>
          </select>
        </div>

        {/* Sticky Bulk Selection Bar */}
        {selectedIds.size > 0 && (
          <div className="rounded-xl bg-[#FAEEE7] border border-[#E5C9BE] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#7A0E2E]">{selectedIds.size} product(s) selected</span>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkCatId}
                onChange={(e) => setBulkCatId(e.target.value)}
                className="aarini-input py-1 w-auto bg-white"
              >
                <option value="">Assign category…</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.breadcrumb ? c.breadcrumb.join(' › ') : c.name}
                  </option>
                ))}
              </select>
              {bulkCatId && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleBulkAction('assign_category')}
                  className="aarini-btn-outline px-3 py-1 font-semibold bg-white"
                >
                  Apply Category
                </button>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('publish')}
                className="aarini-btn-primary px-3 py-1 font-semibold"
              >
                Bulk Publish
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('unpublish')}
                className="aarini-btn-outline px-3 py-1 font-semibold bg-white"
              >
                Bulk Unpublish
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction('archive')}
                className="aarini-btn-outline px-3 py-1 font-semibold text-[#B3263A] bg-white"
              >
                Archive
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Product Table */}
      <div className="aarini-card bg-[#FFFBF6] border-[#E5D1BA] overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-14 rounded-xl aarini-skeleton" />
            <div className="h-14 rounded-xl aarini-skeleton" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FDF4EF] text-[#5B4048] border-b border-[#EFE6DF]">
                <tr className="text-left">
                  <th className="py-3 px-3 w-8">
                    <input
                      type="checkbox"
                      checked={pagedProducts.length > 0 && pagedProducts.every((p) => selectedIds.has(p.id))}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(new Set(pagedProducts.map((p) => p.id)));
                        else setSelectedIds(new Set());
                      }}
                      className="accent-[#7A0E2E]"
                    />
                  </th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3">SKU</th>
                  <th className="py-3 px-3">Category &amp; Subcategory</th>
                  <th className="py-3 px-3">Price</th>
                  <th className="py-3 px-3">Stock</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Updated</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E9E3] bg-white">
                {pagedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FFF9F6]">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                        className="accent-[#7A0E2E]"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-11 h-11 rounded-lg overflow-hidden border border-[#E5D1BA] shrink-0 bg-[#F4E9DF]">
                          <SareeImage src={p.primaryImage} alt={p.name} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#2D181E] truncate max-w-[220px]">{p.name}</div>
                          <div className="text-[10.5px] text-[#8C6D75]">{p.fabricType} • {p.color}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{p.sku}</td>
                    <td className="py-2.5 px-3 text-[11px] text-[#5B4048]">
                      {p.categoryBreadcrumb?.length
                        ? p.categoryBreadcrumb.map((b: any) => b.name).join(' › ')
                        : 'Uncategorized'}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <div className="font-bold text-[#7A0E2E]">{formatINR(p.sellingPrice)}</div>
                      {p.regularPrice > p.sellingPrice && (
                        <div className="text-[10px] text-[#9C848B] line-through">{formatINR(p.regularPrice)}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          p.stockQuantity <= 0
                            ? 'bg-[#FFE4E4] text-[#9E1C28]'
                            : p.stockQuantity <= 5
                            ? 'bg-[#FEF4E6] text-[#9A4D00]'
                            : 'bg-[#DDF1E2] text-[#1F6E3D]'
                        }`}
                      >
                        {p.stockQuantity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold capitalize ${
                          p.status === 'published'
                            ? 'bg-[#DDF1E2] text-[#1F6E3D]'
                            : p.status === 'archived'
                            ? 'bg-[#FFE4E4] text-[#9E1C28]'
                            : 'bg-[#F6E1B7] text-[#7A5413]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#8C6D75] whitespace-nowrap">
                      {new Date(p.updatedAt || p.createdAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => initEditorForProduct(p)}
                          className="text-[#7A0E2E] font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = p.status === 'published' ? 'draft' : 'published';
                            await api.patch(`/admin/products/${p.id}/status`, { status: nextStatus });
                            await Promise.all([loadCatalogData(), onRefreshStorefront()]);
                            broadcastCatalogPreviewRefresh();
                            showToast(nextStatus === 'published' ? 'Published to storefront.' : 'Moved to draft.', 'info');
                          }}
                          className="text-[#1F6E3D] font-semibold hover:underline text-[11px]"
                        >
                          {p.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTargetProdSlug(p.slug);
                            setPreviewOpen(true);
                          }}
                          className="text-[#5B4048] hover:text-[#7A0E2E]"
                          title="Preview"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.post(`/admin/products/${p.id}/duplicate`);
                            await loadCatalogData();
                            showToast(`Duplicated "${p.name}".`, 'success');
                          }}
                          className="text-[#5B4048] hover:text-[#7A0E2E]"
                          title="Duplicate"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Archive / delete "${p.name}"?`)) return;
                            const { data } = await api.delete(`/admin/products/${p.id}`);
                            await Promise.all([loadCatalogData(), onRefreshStorefront()]);
                            broadcastCatalogPreviewRefresh();
                            showToast(data?.message || 'Product removed/archived.', 'info');
                          }}
                          className="text-[#B3263A]"
                          title="Archive / Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-4 py-3 bg-[#FDF4EF] border-t border-[#EFE6DF] flex items-center justify-between text-xs">
            <span className="text-[#6B535A]">
              Page {page} of {totalPages} ({filteredProducts.length} products)
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="aarini-btn-outline px-3 py-1 bg-white disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="aarini-btn-outline px-3 py-1 bg-white disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <RealStorefrontPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        defaultTarget={previewTargetProdSlug ? 'product' : 'catalog'}
        productSlug={previewTargetProdSlug}
        categories={categories}
        products={products}
        revisionKey={previewRev}
      />
    </div>
  );
};
