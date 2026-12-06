import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import {
  LotusMark,
  PageBanner,
  SAREE_ASSETS,
  TrustIndicatorsBar,
} from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { QuickViewModal } from '../../components/products/QuickViewModal';
import { recordAnalyticsEvent } from '../../services/analytics';

interface FacetsData {
  fabrics: string[];
  colors: string[];
  occasions: string[];
  borders: string[];
  fabricCounts?: { name: string; count: number }[];
  colorSwatches?: { name: string; hex: string; count: number }[];
  occasionCounts?: { name: string; count: number }[];
  categoryCounts?: Record<string, number>;
  attributeGroups?: {
    id: number;
    name: string;
    slug: string;
    values: { id: number; value: string; slug: string; colorHex?: string | null; isActive?: boolean; count?: number }[];
  }[];
  totalPublished?: number;
  priceRange?: { min: number; max: number };
}

export const CatalogPage: React.FC<{ mode?: 'catalog' | 'search' | 'new-arrivals' }> = ({
  mode = 'catalog',
}) => {
  const { slug: routeCategorySlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, settings, setMobileSheetOpen } = useApp();
  const isNewArrivalsMode = mode === 'new-arrivals';

  useEffect(() => {
    if (!routeCategorySlug) return;
    const categoryMatch = categories.find((c) => c.slug === routeCategorySlug);
    if (categoryMatch) {
      recordAnalyticsEvent({ eventType: 'view', entityType: 'category', entityId: categoryMatch.id, path: window.location.pathname });
    }
  }, [routeCategorySlug, categories]);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [facets, setFacets] = useState<FacetsData>({
    fabrics: [],
    colors: [],
    occasions: [],
    borders: [],
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSortOpen, setMobileSortOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [previewRevision, setPreviewRevision] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const isPreview =
      new URLSearchParams(window.location.search).get('previewDraft') === '1' ||
      window.name === 'aarini_preview_frame';
    if (!isPreview) return;
    const ch = new BroadcastChannel('aarini_catalog_preview');
    ch.onmessage = () => setPreviewRevision((r) => r + 1);
    return () => ch.close();
  }, []);

  // Accordion open state
  const [openAcc, setOpenAcc] = useState({
    categories: true,
    occasion: true,
    fabric: false,
    color: false,
    price: true,
    availability: true,
  });

  const q = searchParams.get('q') || '';
  const category = routeCategorySlug || searchParams.get('category') || '';
  const selectedCategories = category
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const selectedFabrics = (searchParams.get('fabric') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const selectedColors = (searchParams.get('color') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const selectedOccasions = (searchParams.get('occasion') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const selectedAttrs = (searchParams.get('attr') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const inStock = searchParams.get('inStock') === 'true';
  const newArrival = isNewArrivalsMode || searchParams.get('newArrival') === 'true';
  const bestseller = searchParams.get('bestseller') === 'true';
  const sort = searchParams.get('sort') || (isNewArrivalsMode ? 'newest' : 'featured');
  const page = Number(searchParams.get('page') || 1);

  const [localSearch, setLocalSearch] = useState(q);
  const [draftMinPrice, setDraftMinPrice] = useState(minPrice);
  const [draftMaxPrice, setDraftMaxPrice] = useState(maxPrice);
  const searchTimerRef = useRef<number | null>(null);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;

  const clearSearchDebounce = () => {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
  };

  useEffect(() => {
    clearSearchDebounce();
    setLocalSearch(q);
  }, [q, mode, routeCategorySlug]);

  useEffect(() => () => clearSearchDebounce(), []);

  useEffect(() => {
    setDraftMinPrice(minPrice);
    setDraftMaxPrice(maxPrice);
  }, [minPrice, maxPrice]);

  useEffect(() => {
    const anyOpen = mobileFilterOpen || mobileSortOpen;
    setMobileSheetOpen(anyOpen);
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
      setMobileSheetOpen(false);
    };
  }, [mobileFilterOpen, mobileSortOpen, setMobileSheetOpen]);

  const handleSearchInputChange = (value: string) => {
    setLocalSearch(value);
    clearSearchDebounce();
    const trimmed = value.trim();
    if (trimmed === q) return;
    searchTimerRef.current = window.setTimeout(() => {
      const next = new URLSearchParams(searchParamsRef.current);
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      next.delete('page');
      setSearchParams(next);
    }, 320);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get('/products', {
        params: {
          q: q || undefined,
          category: category || undefined,
          fabric: selectedFabrics.length ? selectedFabrics.join(',') : undefined,
          color: selectedColors.length ? selectedColors.join(',') : undefined,
          occasion: selectedOccasions.length ? selectedOccasions.join(',') : undefined,
          attr: selectedAttrs.length ? selectedAttrs.join(',') : undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
          inStock: inStock ? 'true' : undefined,
          newArrival: newArrival ? 'true' : undefined,
          bestseller: bestseller ? 'true' : undefined,
          sort,
          page,
          limit: 12,
        },
      })
      .then(({ data }) => {
        if (!active) return;
        setProducts(data?.products || []);
        setFacets(data?.facets || { fabrics: [], colors: [], occasions: [], borders: [] });
        setPagination(data?.pagination || { page: 1, limit: 12, total: 0, totalPages: 1 });
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    q,
    category,
    searchParams.get('fabric'),
    searchParams.get('color'),
    searchParams.get('occasion'),
    searchParams.get('attr'),
    minPrice,
    maxPrice,
    inStock,
    newArrival,
    bestseller,
    sort,
    page,
    previewRevision,
  ]);

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    next.delete('page');
    setSearchParams(next);
  };

  const toggleMultiParam = (key: string, value: string, currentList: string[]) => {
    const exists = currentList.some((v) => v.toLowerCase() === value.toLowerCase());
    const nextList = exists
      ? currentList.filter((v) => v.toLowerCase() !== value.toLowerCase())
      : [...currentList, value];
    if (key === 'category' && routeCategorySlug) {
      const next = new URLSearchParams(searchParams);
      if (nextList.length > 0) next.set('category', nextList.join(','));
      else next.delete('category');
      next.delete('page');
      navigate(`/sarees${next.toString() ? `?${next.toString()}` : ''}`);
      return;
    }
    updateParam(key, nextList.join(','));
  };

  const applyPriceFilter = () => {
    const next = new URLSearchParams(searchParams);
    if (draftMinPrice) next.set('minPrice', draftMinPrice);
    else next.delete('minPrice');
    if (draftMaxPrice) next.set('maxPrice', draftMaxPrice);
    else next.delete('maxPrice');
    next.delete('page');
    setSearchParams(next);
    setMobileFilterOpen(false);
  };

  const clearFilters = () => {
    clearSearchDebounce();
    setLocalSearch('');
    setDraftMinPrice('');
    setDraftMaxPrice('');
    if (isNewArrivalsMode) {
      navigate('/new-arrivals');
    } else if (routeCategorySlug) {
      navigate('/sarees');
    } else {
      setSearchParams({});
    }
    setMobileFilterOpen(false);
  };

  const activeCategory = categories.find((c) => c.slug === category);
  const bannerTitle =
    mode === 'search'
      ? q
        ? `Search Results for “${q}”`
        : 'Search Sarees'
      : isNewArrivalsMode
      ? activeCategory
        ? `New Arrivals — ${activeCategory.name}`
        : 'New Arrivals'
      : activeCategory?.name ||
        (newArrival
          ? 'New Arrivals'
          : bestseller
          ? 'Bestselling Sarees'
          : selectedOccasions.length === 1
          ? `${selectedOccasions[0]} Sarees`
          : 'Explore Our Saree Catalog');

  const bannerSubtitle =
    activeCategory?.description ||
    'Handpicked Banarasi, Kanchipuram, Paithani, Chanderi & Tussar silk weaves for every occasion';

  const maxAvailable = Math.max(50000, facets.priceRange?.max || 50000);
  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * (pagination.limit || 12) + 1;
  const endItem = Math.min(pagination.total, pagination.page * (pagination.limit || 12));

  const activeChips: { label: string; onRemove: () => void }[] = [
    ...(q ? [{ label: `Search: "${q}"`, onRemove: () => updateParam('q', '') }] : []),
    ...selectedCategories.map((slug) => ({
      label: `Category: ${categories.find((c) => c.slug === slug)?.name || slug}`,
      onRemove: () => toggleMultiParam('category', slug, selectedCategories),
    })),
    ...selectedOccasions.map((occ) => ({
      label: `Occasion: ${occ}`,
      onRemove: () => toggleMultiParam('occasion', occ, selectedOccasions),
    })),
    ...selectedFabrics.map((fab) => ({
      label: `Fabric: ${fab}`,
      onRemove: () => toggleMultiParam('fabric', fab, selectedFabrics),
    })),
    ...selectedColors.map((col) => ({
      label: `Color: ${col}`,
      onRemove: () => toggleMultiParam('color', col, selectedColors),
    })),
    ...selectedAttrs.map((pair) => {
      const [gSlug, vSlug] = pair.split(':', 2);
      const grp = facets.attributeGroups?.find((g) => g.slug === gSlug);
      const val = grp?.values.find((v) => v.slug === vSlug);
      return {
        label: `${grp?.name || gSlug}: ${val?.value || vSlug}`,
        onRemove: () => toggleMultiParam('attr', pair, selectedAttrs),
      };
    }),
    ...(minPrice ? [{ label: `Min ${formatINR(minPrice)}`, onRemove: () => updateParam('minPrice', '') }] : []),
    ...(maxPrice ? [{ label: `Max ${formatINR(maxPrice)}`, onRemove: () => updateParam('maxPrice', '') }] : []),
    ...(inStock ? [{ label: 'In Stock Only', onRemove: () => updateParam('inStock', '') }] : []),
    ...(!isNewArrivalsMode && newArrival ? [{ label: 'New Arrivals', onRemove: () => updateParam('newArrival', '') }] : []),
    ...(bestseller ? [{ label: 'Bestsellers', onRemove: () => updateParam('bestseller', '') }] : []),
  ];

  const attributeFilterGroups = (facets.attributeGroups || []).filter((group) => group.values?.length > 0);

  const FilterAccordionHeader: React.FC<{
    title: string;
    open: boolean;
    onToggle: () => void;
  }> = ({ title, open, onToggle }) => (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center justify-between py-2 text-xs font-bold uppercase tracking-wider text-[#4B3138] hover:text-[#7A0E2E]"
    >
      <span>{title}</span>
      <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
  );

  const SORT_OPTIONS = [
    { value: 'featured', label: 'Sort By: Featured', short: 'Featured' },
    { value: 'newest', label: 'Newest Arrivals', short: 'Newest' },
    { value: 'price_asc', label: 'Price: Low to High', short: 'Price: Low' },
    { value: 'price_desc', label: 'Price: High to Low', short: 'Price: High' },
    { value: 'bestseller', label: 'Best Selling', short: 'Bestsellers' },
    { value: 'rating', label: 'Highest Rated', short: 'Top Rated' },
    { value: 'discount', label: 'Highest Discount', short: 'Discount' },
  ];
  const currentSortShort = SORT_OPTIONS.find((o) => o.value === sort)?.short || 'Featured';

  const renderFilterSections = (includeApplyButton: boolean) => (
    <>

      {/* Categories Accordion */}
      {categories.length > 0 && (
        <div className="border-b border-[#F2E9E3] pb-3">
          <FilterAccordionHeader
            title="Categories"
            open={openAcc.categories}
            onToggle={() => setOpenAcc((a) => ({ ...a, categories: !a.categories }))}
          />
          {openAcc.categories && (
            <div className="space-y-1.5 pt-1">
              {isNewArrivalsMode || newArrival ? (
                <button
                  type="button"
                  onClick={() => updateParam('category', '')}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    selectedCategories.length === 0
                      ? 'bg-[#7A0E2E] text-white font-semibold'
                      : 'text-[#4B3138] hover:bg-[#FDF4EF]'
                  }`}
                >
                  <span>All New Arrivals</span>
                  {facets.totalPublished !== undefined && (
                    <span className="tabular-nums opacity-80">
                      ({Object.values(facets.categoryCounts || {}).reduce((s, n) => s + n, 0) || pagination.total})
                    </span>
                  )}
                </button>
              ) : (
                <Link
                  to="/sarees"
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    selectedCategories.length === 0
                      ? 'bg-[#7A0E2E] text-white font-semibold'
                      : 'text-[#4B3138] hover:bg-[#FDF4EF]'
                  }`}
                >
                  <span>All Sarees</span>
                  {facets.totalPublished !== undefined && (
                    <span className="tabular-nums opacity-80">({facets.totalPublished})</span>
                  )}
                </Link>
              )}
              {categories.map((cat: any) => {
                const checked = selectedCategories.includes(cat.slug);
                const cnt = facets.categoryCounts?.[cat.slug] ?? cat.productCount;
                const depthPad = cat.depth ? Math.min(2, Number(cat.depth)) * 12 : 0;
                return (
                  <label
                    key={cat.id}
                    style={{ paddingLeft: `${10 + depthPad}px` }}
                    className={`flex items-center justify-between pr-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-[#F8E7E3] text-[#7A0E2E] font-semibold' : 'text-[#4B3138] hover:bg-[#FDF4EF]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMultiParam('category', cat.slug, selectedCategories)}
                        className="accent-[#7A0E2E] rounded"
                      />
                      {depthPad > 0 && <span className="text-[#9C848B]">↳</span>}
                      <span className="truncate">{cat.name}</span>
                    </span>
                    {cnt !== undefined && <span className="tabular-nums text-[11px] opacity-75">({cnt})</span>}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Category-mapped dynamic attribute filters */}
      {attributeFilterGroups.map((grp) => {
        const isColorGroup = ['colour', 'color'].includes(String(grp.slug).toLowerCase());
        return (
        <div key={grp.id} className="border-b border-[#F2E9E3] pb-3">
          <div className="py-1.5 text-xs font-bold uppercase tracking-wider text-[#4B3138]">
            {grp.name}
          </div>
          <div className={`pt-1 ${isColorGroup ? 'flex flex-wrap gap-2' : 'space-y-1 max-h-40 overflow-y-auto'}`}>
            {grp.values.map((val) => {
              const pair = `${grp.slug}:${val.slug}`;
              const checked = selectedAttrs.some((x) => x.toLowerCase() === pair.toLowerCase());
              if (isColorGroup) return (
                <button key={val.id} type="button" onClick={() => toggleMultiParam('attr', pair, selectedAttrs)} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${checked ? 'border-[#7A0E2E] bg-[#7A0E2E] text-white font-semibold' : 'border-[#DFD2CA] bg-white text-[#4B3138]'}`}>
                  <span className="w-3 h-3 rounded-full border border-black/10" style={{ backgroundColor: val.colorHex || '#ffffff' }} />
                  {val.value}<span className="opacity-70">({val.count || 0})</span>
                </button>
              );
              return (
                <label
                  key={val.id}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs text-[#4B3138] hover:bg-[#FDF4EF] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <input type="checkbox" checked={checked} onChange={() => toggleMultiParam('attr', pair, selectedAttrs)} className="accent-[#7A0E2E]" />
                    {val.colorHex && <span className="w-3 h-3 rounded-full border border-[#DFD2CA] shrink-0" style={{ backgroundColor: val.colorHex }} />}
                    <span className="truncate">{val.value}</span>
                  </span>
                  <span className="text-[11px] text-[#8C6D75] tabular-nums">({val.count || 0})</span>
                </label>
              );
            })}
          </div>
        </div>
        );
      })}

      {/* Price Range Accordion */}
      <div className="border-b border-[#F2E9E3] pb-3 space-y-2.5">
        <FilterAccordionHeader
          title="Price Range"
          open={openAcc.price}
          onToggle={() => setOpenAcc((a) => ({ ...a, price: !a.price }))}
        />
        {openAcc.price && (
          <div className="space-y-3 pt-1">
            <input
              type="range"
              min={0}
              max={maxAvailable}
              step={500}
              value={Number(draftMaxPrice || maxAvailable)}
              onChange={(e) => setDraftMaxPrice(e.target.value)}
              className="w-full accent-[#7A0E2E] cursor-pointer"
              aria-label="Maximum price slider"
            />
            <div className="flex items-center justify-between text-[11px] text-[#6B535A] tabular-nums">
              <span>₹0</span>
              <span>Up to {formatINR(draftMaxPrice || maxAvailable)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                placeholder="Min ₹"
                value={draftMinPrice}
                onChange={(e) => setDraftMinPrice(e.target.value)}
                className="aarini-input text-xs py-1.5"
              />
              <input
                type="number"
                min={0}
                placeholder="Max ₹"
                value={draftMaxPrice}
                onChange={(e) => setDraftMaxPrice(e.target.value)}
                className="aarini-input text-xs py-1.5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Availability */}
      <div className="pb-1">
        <FilterAccordionHeader
          title="Availability"
          open={openAcc.availability}
          onToggle={() => setOpenAcc((a) => ({ ...a, availability: !a.availability }))}
        />
        {openAcc.availability && (
          <label className="flex items-center gap-2 text-xs text-[#3B232A] cursor-pointer pt-1 px-1">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
              className="accent-[#7A0E2E]"
            />
            <span>In Stock Only</span>
          </label>
        )}
      </div>

      {includeApplyButton && (
        <button
          type="button"
          onClick={applyPriceFilter}
          className="w-full aarini-btn-primary py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
        >
          <Filter className="w-3.5 h-3.5" /> Apply Filters
        </button>
      )}
    </>
  );

  const FilterSidebar = (
    <div className="aarini-card p-5 space-y-3 bg-[#FFFDFB]">
      <div className="flex items-center justify-between pb-3 border-b border-[#EFE6DF]">
        <div className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#D4A353]" /> Filter By
        </div>
        <button
          type="button"
          onClick={clearFilters}
          className="text-xs font-semibold text-[#C94461] hover:underline"
        >
          Clear All
        </button>
      </div>
      {renderFilterSections(true)}
    </div>
  );

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow={isNewArrivalsMode ? 'JUST LANDED' : 'HANDWOVEN HERITAGE'}
        title={bannerTitle}
        subtitle={bannerSubtitle}
        imageUrl={activeCategory?.imageUrl || SAREE_ASSETS.banarasiMaroon}
      />

      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 pt-3 pb-6 sm:py-8 space-y-3.5 sm:space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sticky Desktop Filter Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24">{FilterSidebar}</aside>

          {/* Main Product Area */}
          <div className="lg:col-span-9 space-y-3.5 sm:space-y-5">
            {/* Compact Sticky Mobile Glassmorphism Search + Filter/Sort/View Toolbar */}
            <div
              data-mobile-catalog-toolbar="true"
              className="lg:hidden sticky z-30 -mx-3 px-3 py-2.5 border-b border-[#E6CFC2]/80 shadow-[0_6px_18px_rgba(90,35,25,0.08)]"
              style={{
                top: 'var(--mobile-announcement-offset, 0px)',
                background:
                  'linear-gradient(105deg, rgba(255,252,248,0.90) 0%, rgba(252,244,235,0.88) 52%, rgba(250,238,231,0.92) 100%)',
                backdropFilter: 'blur(16px) saturate(150%)',
                WebkitBackdropFilter: 'blur(16px) saturate(150%)',
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  clearSearchDebounce();
                  updateParam('q', localSearch.trim());
                }}
                className="relative"
              >
                <Search className="w-4 h-4 text-[#800E30]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={localSearch}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder="Search sarees by name, fabric, color or SKU..."
                  className="w-full h-10 rounded-xl bg-white border border-[#E5D1BA] pl-9 pr-9 text-xs text-[#292020] placeholder:text-[#8C6D75] focus:outline-none focus:border-[#800E30]"
                />
                {localSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      clearSearchDebounce();
                      setLocalSearch('');
                      updateParam('q', '');
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#75645E] hover:text-[#800E30] hover:bg-[#FAEEE7]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bg-white border border-[#E5D1BA] text-[#292020] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#800E30] shrink-0" />
                  <span>Filters</span>
                  {activeChips.length > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#800E30] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {activeChips.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMobileSortOpen(true)}
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-xl bg-white border border-[#E5D1BA] text-[#292020] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#800E30] shrink-0" />
                  <span className="truncate">{currentSortShort}</span>
                </button>

                <div className="shrink-0 inline-flex rounded-xl border border-[#E5D1BA] bg-white p-0.5 h-9 items-center">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'grid' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:bg-[#FAEEE7]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`p-1.5 rounded-lg transition-colors ${
                      viewMode === 'list' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:bg-[#FAEEE7]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Product Result Count + Conditional Clear Filters */}
            <div className="lg:hidden flex items-center justify-between gap-2 text-xs text-[#6B535A] px-0.5">
              <span className="tabular-nums font-medium">
                Showing {startItem} – {endItem} of {pagination.total} saree{pagination.total === 1 ? '' : 's'}
              </span>
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-[#800E30] underline shrink-0"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* Compact Single-Row Desktop Search, Result Count, Sort By & Grid/List Toolbar */}
            <div
              data-desktop-catalog-toolbar="true"
              className="hidden lg:flex items-center justify-between gap-3 rounded-2xl bg-[#FFFDFB] border border-[#E6CFC2] shadow-[0_4px_16px_rgba(85,35,25,0.06)] px-3.5 py-2.5"
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  clearSearchDebounce();
                  updateParam('q', localSearch.trim());
                }}
                className="relative flex-1 min-w-[220px] max-w-[440px]"
              >
                <Search className="w-4 h-4 text-[#800E30]/75 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  data-desktop-catalog-search="true"
                  value={localSearch}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder="Search sarees by name, fabric, color or SKU..."
                  className="w-full h-10 rounded-xl bg-white border border-[#E2CEC3] pl-10 pr-9 text-[13px] text-[#292020] placeholder:text-[#8C6D75] focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/12 transition-all"
                />
                {localSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      clearSearchDebounce();
                      setLocalSearch('');
                      updateParam('q', '');
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#75645E] hover:text-[#800E30] hover:bg-[#FAEEE7]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <div className="flex items-center gap-2.5 xl:gap-3 shrink-0">
                <span
                  data-desktop-result-count="true"
                  className="text-xs font-medium text-[#6B535A] whitespace-nowrap tabular-nums"
                >
                  Showing {startItem} – {endItem} of {pagination.total} saree{pagination.total === 1 ? '' : 's'}
                </span>

                <select
                  value={sort}
                  onChange={(e) => updateParam('sort', e.target.value)}
                  className="h-10 rounded-xl bg-white border border-[#E2CEC3] px-3 text-xs font-medium text-[#292020] focus:outline-none focus:border-[#800E30] focus:ring-2 focus:ring-[#800E30]/12 transition-all cursor-pointer"
                  aria-label="Sort sarees"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {/* Grid / List View Toggle */}
                <div className="h-10 inline-flex items-center rounded-xl border border-[#E2CEC3] bg-white p-1 gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                      viewMode === 'grid' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:bg-[#FAEEE7]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                      viewMode === 'list' ? 'bg-[#800E30] text-white' : 'text-[#5B4048] hover:bg-[#FAEEE7]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Selected Filter Chips */}
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {activeChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full bg-[#F8E7E3] border border-[#ECCDC6] text-[11px] sm:text-xs font-medium text-[#7A0E2E] hover:bg-[#F1D5CE]"
                  >
                    <span>{chip.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="hidden lg:inline text-xs font-semibold text-[#6B535A] hover:text-[#7A0E2E] underline ml-1"
                >
                  Clear All
                </button>
              </div>
            )}

            {/* Product Grid / List */}
            {loading ? (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-[13px] sm:rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] overflow-hidden">
                    <div className="aspect-[4/5] sm:aspect-[5/4] aarini-skeleton" />
                    <div className="p-3 sm:p-4 space-y-2.5">
                      <div className="h-4 w-5/6 rounded aarini-skeleton" />
                      <div className="h-5 w-1/2 rounded aarini-skeleton" />
                      <div className="h-9 w-full rounded aarini-skeleton" />
                    </div>
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="aarini-card p-10 sm:p-12 text-center space-y-3">
                <LotusMark className="w-9 h-6 mx-auto" />
                <h3 className="font-serif text-2xl font-semibold text-[#7A0E2E]">No Matching Sarees Found</h3>
                <p className="text-sm text-[#6B535A] max-w-md mx-auto">
                  We couldn’t find any sarees matching your current filters. Try adjusting or clearing your selection.
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button type="button" onClick={clearFilters} className="aarini-btn-primary px-5 py-2 text-xs font-semibold">
                    Clear All Filters
                  </button>
                  <Link to="/sarees" className="aarini-btn-outline px-5 py-2 text-xs font-semibold">
                    Browse All Sarees
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {viewMode === 'list' ? (
                  <div className="space-y-3.5 sm:space-y-4">
                    {products.map((product) => (
                      <ProductCard key={product.id} product={product} onQuickView={setQuickView} layout="list" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5">
                    {products.map((product) => (
                      <ProductCard key={product.id} product={product} onQuickView={setQuickView} layout="grid" />
                    ))}
                  </div>
                )}

                {/* Pagination Controls */}
                {pagination.totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
                    <button
                      type="button"
                      disabled={pagination.page <= 1}
                      onClick={() => updateParam('page', String(pagination.page - 1))}
                      className="w-9 h-9 rounded-lg border border-[#E9E1DB] bg-white text-[#5B4048] hover:bg-[#F8E7E3] disabled:opacity-40 flex items-center justify-center"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    {Array.from({ length: pagination.totalPages }).map((_, idx) => {
                      const pNum = idx + 1;
                      return (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => updateParam('page', String(pNum))}
                          className={`w-9 h-9 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                            pNum === pagination.page
                              ? 'bg-[#7A0E2E] text-white shadow-xs'
                              : 'bg-white border border-[#E9E1DB] text-[#5B4048] hover:bg-[#F8E7E3]'
                          }`}
                        >
                          {pNum}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => updateParam('page', String(pagination.page + 1))}
                      className="w-9 h-9 rounded-lg border border-[#E9E1DB] bg-white text-[#5B4048] hover:bg-[#F8E7E3] disabled:opacity-40 flex items-center justify-center"
                      aria-label="Next page"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Bottom Trust Strip above footer */}
        <div className="pt-2 sm:pt-4">
          <TrustIndicatorsBar freeShippingThreshold={settings.freeShippingThreshold} variant="cards" />
        </div>
      </div>

      {/* Mobile Filter Bottom Sheet */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
              onClick={() => setMobileFilterOpen(false)}
            />
            <motion.div
              data-mobile-filter-sheet="true"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-full max-h-[85vh] bg-[#FFFDFB] rounded-t-[24px] shadow-2xl border-t border-[#E5D1BA] z-10 flex flex-col"
            >
              <div className="w-11 h-1.5 rounded-full bg-[#D9C2B6] mx-auto mt-2.5 shrink-0" />
              <div className="px-4 py-3 border-b border-[#EFE3D9] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="font-serif text-lg font-bold text-[#800E30]">Filter Sarees</span>
                  {activeChips.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FAEEE7] border border-[#E5D1BA] text-[11px] font-bold text-[#800E30] tabular-nums">
                      {activeChips.length} active
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="p-2 rounded-full text-[#7A0E2E] hover:bg-[#FAEEE7]"
                  aria-label="Close filters"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
                {renderFilterSections(false)}
              </div>

              <div className="px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] bg-white border-t border-[#EFE3D9] grid grid-cols-2 gap-3 shrink-0">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="aarini-btn-outline h-11 text-sm font-semibold"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyPriceFilter}
                  className="aarini-btn-primary h-11 text-sm font-semibold"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Sort By Bottom Sheet */}
      <AnimatePresence>
        {mobileSortOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
              onClick={() => setMobileSortOpen(false)}
            />
            <motion.div
              data-mobile-sort-sheet="true"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-full max-h-[75vh] bg-[#FFFDFB] rounded-t-[24px] shadow-2xl border-t border-[#E5D1BA] z-10 flex flex-col"
            >
              <div className="w-11 h-1.5 rounded-full bg-[#D9C2B6] mx-auto mt-2.5 shrink-0" />
              <div className="px-4 py-3 border-b border-[#EFE3D9] flex items-center justify-between shrink-0">
                <span className="font-serif text-lg font-bold text-[#800E30]">Sort Sarees By</span>
                <button
                  type="button"
                  onClick={() => setMobileSortOpen(false)}
                  className="p-2 rounded-full text-[#7A0E2E] hover:bg-[#FAEEE7]"
                  aria-label="Close sort options"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-1.5">
                {SORT_OPTIONS.map((opt) => {
                  const selected = sort === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        updateParam('sort', opt.value);
                        setMobileSortOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm transition-colors ${
                        selected
                          ? 'bg-[#FAEEE7] border border-[#E5D1BA] text-[#800E30] font-bold'
                          : 'text-[#292020] hover:bg-[#FCF7F2]'
                      }`}
                    >
                      <span>{opt.label.replace('Sort By: ', '')}</span>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          selected ? 'border-[#800E30]' : 'border-[#C9B3A9]'
                        }`}
                      >
                        {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#800E30]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <QuickViewModal product={quickView} onClose={() => setQuickView(null)} />
    </StoreLayout>
  );
};
