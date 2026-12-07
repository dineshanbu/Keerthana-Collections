import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, ProductBadge } from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductReviewsSection } from '../../components/products/ProductReviewsSection';
import { recordAnalyticsEvent } from '../../services/analytics';

interface ExtendedProductResponse extends Product {
  hasMoreRelated?: boolean;
  relatedExploreUrl?: string;
}

interface PincodeResponse {
  serviceable: boolean;
  pincode: string;
  codAvailable: boolean;
  onlinePaymentAvailable?: boolean;
  estimatedDeliveryText?: string | null;
  standardDays?: string | null;
  expressDays?: string | null;
  matchedZoneName?: string | null;
  error?: string;
}

const SPEC_KEY_CANONICAL: Record<string, string> = {
  fabric: 'Fabric',
  fabrictype: 'Fabric',
  fabrics: 'Fabric',
  weave: 'Weave',
  weavetype: 'Weave',
  border: 'Border',
  bordertype: 'Border',
  color: 'Color',
  colour: 'Color',
  occasion: 'Occasion',
  occasions: 'Occasion',
  length: 'Length',
  sareelength: 'Length',
  blouse: 'Blouse Piece',
  blousepiece: 'Blouse Piece',
};

function buildDeduplicatedSpecs(product: Product): [string, string][] {
  const ordered = new Map<string, string>();
  const addEntry = (rawLabel?: string | null, rawVal?: string | null) => {
    const label = String(rawLabel || '').trim();
    const val = String(rawVal || '').trim();
    if (!label || !val) return;
    const normKey = label.toLowerCase().replace(/[^a-z0-9]/g, '');
    const canonical = SPEC_KEY_CANONICAL[normKey] || label;
    if (!ordered.has(canonical)) {
      ordered.set(canonical, val);
    }
  };

  addEntry('Fabric', product.fabricType);
  addEntry('Weave', product.weaveType);
  addEntry('Border', product.borderType);
  addEntry('Color', product.color);
  addEntry('Occasion', product.occasion);
  addEntry('Length', product.sareeLength);
  if (product.blouseAvailable !== undefined) {
    addEntry(
      'Blouse Piece',
      product.blouseAvailable
        ? product.blouseLength
          ? `Included (${product.blouseLength})`
          : 'Included'
        : 'Not Included'
    );
  }

  for (const attr of product.attributes || []) {
    addEntry(attr.groupName, attr.valueText);
  }

  return Array.from(ordered.entries());
}

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const reviewsSectionRef = useRef<HTMLDivElement | null>(null);
  const {
    user,
    settings,
    addToCart,
    addingToCartIds,
    toggleWishlist,
    wishlistIds,
    recordRecentlyViewed,
    showToast,
    setMobileSheetOpen,
  } = useApp();

  const [product, setProduct] = useState<ExtendedProductResponse | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [hasMoreRelated, setHasMoreRelated] = useState(false);
  const [relatedExploreUrl, setRelatedExploreUrl] = useState('/sarees');
  const [loading, setLoading] = useState(true);
  const [imageIdx, setImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    description: true,
    specs: false,
    care: false,
    shipping: false,
    reviews: false,
  });

  const touchStartXRef = useRef<number | null>(null);
  const pinchDistRef = useRef<number | null>(null);

  // Delivery Pincode check
  const [pincode, setPincode] = useState('');
  const [pincodeBusy, setPincodeBusy] = useState(false);
  const [pincodeInfo, setPincodeInfo] = useState<PincodeResponse | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [stockAlertSubscribed, setStockAlertSubscribed] = useState(false);

  const loadProduct = () => {
    if (!slug) return;
    setLoading(true);
    api
      .get(`/products/${slug}`)
      .then(({ data }) => {
        if (data?.success && data.product) {
          setProduct(data.product);
          setRelated(data.related || []);
          setHasMoreRelated(Boolean(data.hasMoreRelated));
          setRelatedExploreUrl(data.relatedExploreUrl || '/sarees');
          setImageIdx(0);
          setQuantity(1);
          recordRecentlyViewed(data.product.id);
          const firstVar = data.product.variants?.[0];
          setSelectedVariant(
            firstVar ? `${firstVar.sareeLength} • ${firstVar.blouseOption}` : ''
          );
          if (user && data.product.stockQuantity <= 0) {
            api
              .get(`/products/${data.product.id}/stock-alert`)
              .then((r) => setStockAlertSubscribed(Boolean(r.data?.subscribed)))
              .catch(() => {});
          }
        }
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setMobileSheetOpen(zoomOpen);
    return () => setMobileSheetOpen(false);
  }, [zoomOpen, setMobileSheetOpen]);

  useEffect(() => {
    loadProduct();
    if (location.hash !== '#reviews') {
      window.scrollTo(0, 0);
    }
  }, [slug]);

  useEffect(() => {
    if (!loading && product && location.hash === '#reviews') {
      setOpenAccordions((prev) => ({ ...prev, reviews: true }));
      const timer = window.setTimeout(() => {
        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [loading, product?.id, location.hash]);

  useEffect(() => {
    if (!product) return;
    const startedAt = Date.now();
    recordAnalyticsEvent({
      eventType: 'view',
      entityType: 'product',
      entityId: product.id,
      path: window.location.pathname,
    });
    return () => {
      recordAnalyticsEvent({
        eventType: 'engagement',
        entityType: 'product',
        entityId: product.id,
        durationSeconds: Math.min(3600, Math.round((Date.now() - startedAt) / 1000)),
        path: window.location.pathname,
      });
    };
  }, [product?.id]);

  const specsList = useMemo(() => (product ? buildDeduplicatedSpecs(product) : []), [product]);

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9]\d{5}$/.test(cleaned)) {
      setPincodeInfo(null);
      setPincodeError('Enter a valid 6-digit Indian PIN code.');
      return;
    }
    setPincodeBusy(true);
    setPincodeError(null);
    try {
      const { data } = await api.get(`/shipping/pincode/${cleaned}`);
      if (data?.success) {
        setPincodeInfo(data);
      } else {
        setPincodeInfo(null);
        setPincodeError(data?.error || 'Could not verify delivery for this PIN code.');
      }
    } catch (err: any) {
      setPincodeInfo(null);
      setPincodeError(err?.response?.data?.error || 'Delivery check failed for this PIN code.');
    } finally {
      setPincodeBusy(false);
    }
  };

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <StoreLayout fullFooter hideMobileBottomNav headerVariant="product">
        <div className="max-w-[1240px] mx-auto px-3 sm:px-6 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
          <div className="lg:col-span-6 aspect-[4/5] rounded-xl aarini-skeleton" />
          <div className="lg:col-span-6 space-y-3">
            <div className="h-4 w-1/3 rounded aarini-skeleton" />
            <div className="h-7 w-5/6 rounded aarini-skeleton" />
            <div className="h-8 w-1/3 rounded aarini-skeleton" />
            <div className="h-20 w-full rounded-xl aarini-skeleton" />
            <div className="h-24 w-full rounded-xl aarini-skeleton" />
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (!product) {
    return (
      <StoreLayout fullFooter hideMobileBottomNav headerVariant="product">
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <LotusMark className="w-10 h-7 mx-auto" />
          <h1 className="text-[20px] font-semibold text-[#800E30]">Saree Not Found</h1>
          <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
            Browse All Sarees
          </Link>
        </div>
      </StoreLayout>
    );
  }

  const wishlisted = wishlistIds.has(product.id);
  const isAdding = addingToCartIds.includes(product.id);
  const hasVariants = Boolean(product.variants && product.variants.length > 0);
  const galleryItems =
    product.images && product.images.length > 0
      ? product.images
      : product.primaryImage
      ? [
          {
            id: 0,
            productId: product.id,
            imageUrl: product.primaryImage,
            mediaType: 'image' as const,
            sortOrder: 0,
            isPrimary: true,
          },
        ]
      : [];
  const activeMedia = galleryItems[imageIdx] || galleryItems[0] || null;
  const activeVariantObj = hasVariants
    ? product.variants!.find((v) => `${v.sareeLength} • ${v.blouseOption}` === selectedVariant) ||
      product.variants![0]
    : null;
  const effectivePrice = Number(product.sellingPrice) + Number(activeVariantObj?.priceDelta || 0);
  const effectiveRegularPrice = Number(product.regularPrice) + Number(activeVariantObj?.priceDelta || 0);
  const discountPct =
    effectiveRegularPrice > effectivePrice
      ? Math.round(((effectiveRegularPrice - effectivePrice) / effectiveRegularPrice) * 100)
      : Number(product.discountPercent || 0);

  const isLowStock =
    product.stockQuantity > 0 &&
    product.stockQuantity <= Math.max(3, Number(product.lowStockThreshold || 3));

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: `${product.name} — Keerthana Collections`,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Product link copied', 'success');
    } catch {
      showToast('Share link ready in browser bar', 'info');
    }
  };

  const handleBuyNow = () => {
    if (product.stockQuantity <= 0) return;
    const params = new URLSearchParams({
      buyNow: '1',
      productId: String(product.id),
      qty: String(quantity),
    });
    if (selectedVariant) {
      params.set('variant', selectedVariant);
    }
    const checkoutUrl = `/checkout?${params.toString()}`;
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(checkoutUrl)}`);
      return;
    }
    navigate(checkoutUrl);
  };

  const freeShippingThreshold = Number(settings.freeShippingThreshold || 2500);
  const variantLabelOrNull = selectedVariant || undefined;

  return (
    <StoreLayout fullFooter hideMobileBottomNav headerVariant="product">
      {/* Desktop Breadcrumb (hidden on mobile per spec) */}
      <div className="hidden lg:block border-b border-[#EFE6DF] bg-white/80">
        <div className="max-w-[1240px] mx-auto px-6 py-2.5 flex items-center gap-1.5 text-[12px] text-[#6B535A]">
          <Link to="/" className="hover:text-[#800E30]">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link to="/sarees" className="hover:text-[#800E30]">
            Sarees
          </Link>
          {product.categoryName && (
            <>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <Link to={`/category/${product.categorySlug}`} className="hover:text-[#800E30]">
                {product.categoryName}
              </Link>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[#800E30] font-semibold truncate">{product.name}</span>
        </div>
      </div>

      {/* Main Product Grid */}
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 pt-2.5 pb-6 lg:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-9 items-start">
          {/* LEFT: Gallery */}
          <div className="lg:col-span-6 space-y-2.5 lg:sticky lg:top-24">
            <div
              className="relative aspect-[4/5] rounded-xl overflow-hidden border border-[#ECE1DA] bg-[#F7F1EB]"
              onTouchStart={(e) => {
                if (galleryItems.length <= 1) return;
                touchStartXRef.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => {
                if (touchStartXRef.current === null || galleryItems.length <= 1) return;
                const delta = e.changedTouches[0].clientX - touchStartXRef.current;
                touchStartXRef.current = null;
                if (Math.abs(delta) > 32) {
                  if (delta < 0) setImageIdx((prev) => (prev + 1) % galleryItems.length);
                  else setImageIdx((prev) => (prev - 1 + galleryItems.length) % galleryItems.length);
                }
              }}
            >
              {activeMedia?.mediaType === 'video' ? (
                <video
                  key={activeMedia.imageUrl}
                  src={activeMedia.imageUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-[#F7F1EB]"
                />
              ) : activeMedia?.imageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setZoomScale(1);
                    setZoomOpen(true);
                  }}
                  aria-label="Open full-screen product image"
                  className="w-full h-full flex items-center justify-center cursor-zoom-in focus:outline-none"
                >
                  <img
                    src={activeMedia.imageUrl}
                    alt={product.name}
                    className="w-full h-full object-contain object-center"
                    loading="eager"
                    decoding="async"
                  />
                </button>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-[#8C6D75]">
                  Image unavailable
                </div>
              )}

              {/* Top-left subtle badge */}
              {product.badge && (
                <div className="absolute top-2.5 left-2.5 pointer-events-none">
                  <ProductBadge badge={product.badge} />
                </div>
              )}

              {/* Compact Top-Right Overlay: Wishlist + Share */}
              <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  className={`w-10 h-10 rounded-full shadow-sm border border-[#ECE1DA]/90 flex items-center justify-center transition-colors ${
                    wishlisted
                      ? 'bg-[#800E30] text-white border-[#800E30]'
                      : 'bg-white/95 text-[#292020] hover:text-[#800E30]'
                  }`}
                >
                  <Heart className={`w-[18px] h-[18px] ${wishlisted ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share saree"
                  className="w-10 h-10 rounded-full bg-white/95 text-[#292020] border border-[#ECE1DA]/90 shadow-sm flex items-center justify-center hover:text-[#800E30]"
                >
                  <Share2 className="w-[18px] h-[18px]" />
                </button>
              </div>

              {/* Image count + Zoom cue */}
              <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between pointer-events-none">
                {galleryItems.length > 1 ? (
                  <span className="px-2 py-0.5 rounded-full bg-black/55 text-white text-[11px] font-medium tabular-nums">
                    {imageIdx + 1}/{galleryItems.length}
                  </span>
                ) : (
                  <span />
                )}
                {activeMedia?.mediaType !== 'video' && activeMedia?.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setZoomScale(1);
                      setZoomOpen(true);
                    }}
                    aria-label="Zoom image"
                    className="pointer-events-auto w-8 h-8 rounded-full bg-white/90 border border-[#ECE1DA] text-[#292020] flex items-center justify-center shadow-xs"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Dots + Desktop arrows */}
              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setImageIdx((prev) => (prev - 1 + galleryItems.length) % galleryItems.length)
                    }
                    aria-label="Previous image"
                    className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[#ECE1DA] text-[#800E30] items-center justify-center shadow-xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageIdx((prev) => (prev + 1) % galleryItems.length)}
                    aria-label="Next image"
                    className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[#ECE1DA] text-[#800E30] items-center justify-center shadow-xs"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/35">
                    {galleryItems.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setImageIdx(idx)}
                        aria-label={`View image ${idx + 1}`}
                        className={`rounded-full transition-all ${
                          idx === imageIdx ? 'w-4 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Thumbnail Strip (hidden when <= 1 media) */}
            {galleryItems.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {galleryItems.map((img, index) => (
                  <button
                    key={img.id || index}
                    type="button"
                    onClick={() => setImageIdx(index)}
                    aria-label={`${img.mediaType === 'video' ? 'Video' : 'Photo'} ${index + 1}`}
                    className={`w-16 h-20 rounded-lg overflow-hidden border-2 bg-[#F7F1EB] shrink-0 ${
                      imageIdx === index ? 'border-[#800E30]' : 'border-[#E9E1DB]'
                    }`}
                  >
                    {img.mediaType === 'video' ? (
                      <span className="flex items-center justify-center h-full text-[#800E30] text-[11px] font-semibold">
                        ▶ Video
                      </span>
                    ) : (
                      <img
                        src={img.imageUrl}
                        alt={img.altText || product.name}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Structured Product Information & Purchase Controls */}
          <div className="lg:col-span-6 space-y-3.5">
            {/* 1. Fabric / Category Label & SKU */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-medium text-[#75645E]">
                <span>{product.categoryName || product.fabricType}</span>
                {product.categoryName && product.fabricType && product.categoryName !== product.fabricType && (
                  <span> • {product.fabricType}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {Number(product.reviewCount || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenAccordions((prev) => ({ ...prev, reviews: true }));
                      window.setTimeout(() => {
                        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 120);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                  >
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1F6E3D] text-white tabular-nums">
                      <span>{Number(product.averageRating || 0).toFixed(1)}</span>
                      <Star className="w-2.5 h-2.5 fill-current text-white" />
                    </span>
                    <span className="text-[#5B4048] font-medium">({product.reviewCount})</span>
                  </button>
                )}
                <span className="text-[11px] text-[#8C777C] tabular-nums">SKU: {product.sku}</span>
              </div>
            </div>

            {/* 2. Product Name */}
            <h1 className="font-sans text-[18px] sm:text-[24px] font-semibold text-[#292020] leading-snug">
              {product.name}
            </h1>

            {/* 3. Selling Price, Original Price & Discount */}
            <div className="space-y-1 pb-3 border-b border-[#EFE3DC]">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-[22px] sm:text-[26px] font-bold text-[#800E30] tabular-nums leading-none">
                  {formatINR(effectivePrice)}
                </span>
                {effectiveRegularPrice > effectivePrice && (
                  <span className="text-[14px] text-[#8C777C] line-through tabular-nums">
                    {formatINR(effectiveRegularPrice)}
                  </span>
                )}
                {discountPct > 0 && effectiveRegularPrice > effectivePrice && (
                  <span className="px-2 py-0.5 rounded-md bg-[#DDF1E2] text-[#1F6E3D] text-[11px] font-semibold">
                    {discountPct}% OFF
                  </span>
                )}
              </div>

              {/* 4. Tax & Shipping Info + 5. Real Stock Availability */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px]">
                <span className="text-[#6B535A]">
                  Inclusive of all taxes •{' '}
                  {freeShippingThreshold > 0
                    ? `Free shipping above ${formatINR(freeShippingThreshold)}`
                    : 'Insured pan-India shipping'}
                </span>
                {product.stockQuantity > 0 ? (
                  <span className={`font-semibold ${isLowStock ? 'text-[#B8561A]' : 'text-[#1F6E3D]'}`}>
                    {isLowStock ? `Only ${product.stockQuantity} left in stock` : 'In Stock'}
                  </span>
                ) : (
                  <span className="font-semibold text-[#B3263A]">Out of Stock</span>
                )}
              </div>
            </div>

            {/* 6. Available Offers */}
            <div className="rounded-[10px] bg-[#FCF7F2] border border-[#E9DCD3] px-3 py-2.5 space-y-1 text-[12px]">
              <div className="font-semibold text-[#800E30] inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#D4A15A]" />
                <span>Available Offers</span>
              </div>
              <ul className="text-[#4B3138] space-y-0.5 pl-5 list-disc">
                {settings.promoCode && (
                  <li>
                    Apply <strong className="text-[#800E30]">{settings.promoCode}</strong> at checkout for savings.
                  </li>
                )}
                <li>Includes complimentary breathable muslin storage cover with silk sarees.</li>
              </ul>
            </div>

            {/* 7. Variant / Finishing Selection (only when backend variants exist) */}
            {hasVariants && (
              <div className="space-y-2 pt-1">
                <div className="text-[12px] font-semibold text-[#4B3138]">Drape &amp; Finishing</div>
                <div className="flex flex-wrap gap-2">
                  {product.variants!.map((v) => {
                    const label = `${v.sareeLength} • ${v.blouseOption}`;
                    const selected = selectedVariant === label;
                    const chipLabel =
                      v.blouseOption && v.blouseOption !== 'Standard'
                        ? `${v.sareeLength} • ${v.blouseOption}`
                        : v.sareeLength;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(label)}
                        className={`min-h-[40px] px-3 py-1.5 rounded-[8px] border text-[12px] font-semibold transition-colors ${
                          selected
                            ? 'bg-[#FAEEE7] border-[#800E30] text-[#800E30] ring-1 ring-[#800E30]/20'
                            : 'bg-white border-[#DED2CA] text-[#3B232A] hover:border-[#800E30]'
                        }`}
                      >
                        <span>{chipLabel}</span>
                        {v.priceDelta > 0 && (
                          <span className="ml-1 text-[11px] opacity-85">
                            (+{formatINR(v.priceDelta)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 8. Quantity Selection + Desktop Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="text-[12px] font-semibold text-[#4B3138]">Qty</span>
                <div className="inline-flex items-center border border-[#DED2CA] rounded-[8px] bg-white h-11">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="w-11 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-l-[8px]"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center text-[14px] font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))
                    }
                    disabled={quantity >= product.stockQuantity}
                    className="w-11 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-r-[8px]"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Desktop Action Buttons */}
              <div className="hidden lg:flex flex-1 items-center gap-2.5">
                <button
                  type="button"
                  disabled={product.stockQuantity <= 0 || isAdding}
                  onClick={() => void addToCart(product.id, quantity, variantLabelOrNull, true)}
                  className="flex-1 h-12 rounded-[10px] border-2 border-[#800E30] bg-white hover:bg-[#FAEEE7] text-[#800E30] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
                >
                  {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                  <span>{product.stockQuantity > 0 ? (isAdding ? 'Adding...' : 'Add to Cart') : 'Out of Stock'}</span>
                </button>
                <button
                  type="button"
                  disabled={product.stockQuantity <= 0}
                  onClick={handleBuyNow}
                  className="flex-1 h-12 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45"
                >
                  <span>Buy Now</span>
                </button>
              </div>
            </div>

            {product.stockQuantity <= 0 && (
              <div className="rounded-[10px] bg-[#FAEEE7] border border-[#E5D1BA] p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[#4B3138] font-medium">
                  Currently sold out. Get notified when restocked.
                </span>
                <button
                  type="button"
                  disabled={stockAlertSubscribed}
                  onClick={async () => {
                    if (!user) {
                      navigate('/login');
                      return;
                    }
                    const { data } = await api.post(`/products/${product.id}/stock-alert`);
                    if (data?.success) {
                      setStockAlertSubscribed(true);
                      showToast('Stock alert subscribed', 'success');
                    }
                  }}
                  className="h-9 px-3 rounded-lg border border-[#800E30] text-[#800E30] text-[12px] font-semibold inline-flex items-center gap-1.5 bg-white disabled:opacity-65"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{stockAlertSubscribed ? 'Subscribed' : 'Notify Me'}</span>
                </button>
              </div>
            )}

            {/* 9. Delivery Availability + Compact 3-Benefit Row */}
            <div className="pt-2 border-t border-[#EFE3DC] space-y-2.5">
              <form onSubmit={handleCheckPincode} className="space-y-2">
                <label className="text-[12px] font-semibold text-[#4B3138] inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#800E30]" />
                  <span>Delivery Availability</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (pincodeError) setPincodeError(null);
                    }}
                    placeholder="Enter 6-digit PIN code"
                    className="flex-1 h-11 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[13px] text-[#292020] focus:outline-none focus:border-[#800E30]"
                  />
                  <button
                    type="submit"
                    disabled={pincodeBusy}
                    className="h-11 px-4 rounded-[8px] border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-[14px] font-semibold shrink-0 disabled:opacity-60"
                  >
                    {pincodeBusy ? 'Checking...' : 'Check'}
                  </button>
                </div>
                {pincodeError && (
                  <p className="text-[12px] font-medium text-[#B3263A]">{pincodeError}</p>
                )}
                {pincodeInfo && pincodeInfo.serviceable && (
                  <div className="rounded-[8px] bg-[#EEF8F1] border border-[#CBE7D3] px-3 py-2 text-[12px] text-[#1F6E3D] space-y-0.5">
                    <div className="font-semibold">
                      Serviceable for {pincodeInfo.pincode}
                      {pincodeInfo.matchedZoneName ? ` (${pincodeInfo.matchedZoneName})` : ''}
                    </div>
                    {pincodeInfo.estimatedDeliveryText && (
                      <div>Estimated delivery: {pincodeInfo.estimatedDeliveryText}</div>
                    )}
                    <div>
                      Payment: {pincodeInfo.codAvailable ? 'COD & Online Payment available' : 'Online Payment (UPI, Card, Netbanking)'}
                    </div>
                  </div>
                )}
              </form>

              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#EFE3DC]/70 text-center">
                <div className="py-2 px-1 flex flex-col items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[11px] font-medium text-[#4B3138] leading-tight">
                    Authentic Handloom
                  </span>
                </div>
                <div className="py-2 px-1 flex flex-col items-center gap-1">
                  <Truck className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[11px] font-medium text-[#4B3138] leading-tight">
                    Secure Shipping
                  </span>
                </div>
                <div className="py-2 px-1 flex flex-col items-center gap-1">
                  <RotateCcw className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[11px] font-medium text-[#4B3138] leading-tight">
                    Easy Returns
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Accordion Sections (Below Hero Info on Mobile & Desktop) */}
        <div className="mt-6 lg:mt-10 border-y border-[#EFE3DC] divide-y divide-[#EFE3DC] bg-white rounded-xl border-x px-3.5 sm:px-6">
          {/* 1. Product Description */}
          <div>
            <button
              type="button"
              aria-expanded={openAccordions.description}
              onClick={() => toggleAccordion('description')}
              className="w-full min-h-[48px] py-3 flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-semibold text-[#292020]">Product Description</span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#75645E] transition-transform duration-200 ${
                  openAccordions.description ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openAccordions.description && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="pb-4 text-[13.5px] sm:text-[14px] text-[#3B232A] leading-relaxed whitespace-pre-line">
                    {product.fullDescription || product.shortDescription || 'Handcrafted heirloom saree from Keerthana Collections.'}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 2. Fabric & Specifications */}
          {specsList.length > 0 && (
            <div>
              <button
                type="button"
                aria-expanded={openAccordions.specs}
                onClick={() => toggleAccordion('specs')}
                className="w-full min-h-[48px] py-3 flex items-center justify-between text-left"
              >
                <span className="text-[16px] font-semibold text-[#292020]">Fabric &amp; Specifications</span>
                <ChevronDown
                  className={`w-4.5 h-4.5 text-[#75645E] transition-transform duration-200 ${
                    openAccordions.specs ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <AnimatePresence initial={false}>
                {openAccordions.specs && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <dl className="pb-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-[13px]">
                      {specsList.map(([label, val]) => (
                        <div
                          key={label}
                          className="flex items-baseline justify-between gap-3 py-1.5 border-b border-[#F5ECE7]"
                        >
                          <dt className="text-[#75645E] shrink-0">{label}</dt>
                          <dd className="font-medium text-[#292020] text-right">{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* 3. Styling & Silk Care */}
          <div>
            <button
              type="button"
              aria-expanded={openAccordions.care}
              onClick={() => toggleAccordion('care')}
              className="w-full min-h-[48px] py-3 flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-semibold text-[#292020]">Styling &amp; Silk Care</span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#75645E] transition-transform duration-200 ${
                  openAccordions.care ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openAccordions.care && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="pb-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px] text-[#3B232A]">
                    <div className="space-y-1">
                      <div className="font-semibold text-[#800E30] inline-flex items-center gap-1.5 text-[13px]">
                        <Sparkles className="w-3.5 h-3.5 text-[#D4A15A]" /> Stylist Notes
                      </div>
                      <p className="leading-relaxed">
                        {product.styleNotes || 'Pair with classic gold jewellery and a tailored silk blouse.'}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="font-semibold text-[#800E30] inline-flex items-center gap-1.5 text-[13px]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A15A]" /> Care Instructions
                      </div>
                      <p className="leading-relaxed">
                        {product.careInstructions || 'Dry clean only. Store folded inside an unbleached cotton or muslin wrap away from direct sunlight.'}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 4. Shipping & Returns */}
          <div>
            <button
              type="button"
              aria-expanded={openAccordions.shipping}
              onClick={() => toggleAccordion('shipping')}
              className="w-full min-h-[48px] py-3 flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-semibold text-[#292020]">Shipping &amp; Returns</span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#75645E] transition-transform duration-200 ${
                  openAccordions.shipping ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openAccordions.shipping && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <div className="pb-4 space-y-1.5 text-[13px] text-[#3B232A] leading-relaxed">
                    <p>
                      Standard shipping fee:{' '}
                      <strong>{formatINR(settings.standardShippingFee || 149)}</strong> (free on orders above{' '}
                      <strong>{formatINR(freeShippingThreshold)}</strong>).
                    </p>
                    <p>
                      Eligible for easy returns or exchanges within 7 days of delivery for unworn sarees with original tags intact.{' '}
                      <Link to="/return-refund-policy" className="text-[#800E30] font-semibold underline">
                        Read Return Policy
                      </Link>
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 5. Customer Reviews */}
          <div id="reviews" ref={reviewsSectionRef}>
            <button
              type="button"
              aria-expanded={openAccordions.reviews}
              onClick={() => toggleAccordion('reviews')}
              className="w-full min-h-[48px] py-3 flex items-center justify-between text-left"
            >
              <span className="text-[16px] font-semibold text-[#292020]">
                Customer Reviews ({product.reviewCount || 0})
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#75645E] transition-transform duration-200 ${
                  openAccordions.reviews ? 'rotate-180' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {openAccordions.reviews && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden pb-4"
                >
                  <ProductReviewsSection
                    productId={product.id}
                    productSlug={product.slug}
                    initialSummary={product.ratingSummary}
                    onReviewStatsUpdated={(s) =>
                      setProduct((prev) =>
                        prev
                          ? {
                              ...prev,
                              averageRating: s.averageRating,
                              reviewCount: s.totalApproved,
                              ratingSummary: s,
                            }
                          : prev
                      )
                    }
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Similar Products */}
        {related.length > 0 && (
          <section className="mt-7 lg:mt-10">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-sans text-[17px] sm:text-[18px] font-semibold text-[#292020]">
                Similar Products
              </h2>
              {hasMoreRelated && (
                <Link
                  to={relatedExploreUrl}
                  className="text-[13px] font-semibold text-[#800E30] hover:underline inline-flex items-center gap-0.5"
                >
                  <span>View More</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Dedicated Sticky Mobile Bottom Bar (Add to Cart + Buy Now) */}
      <div
        data-mobile-pdp-bar="true"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EBD9CF] shadow-[0_-4px_16px_rgba(41,32,32,0.08)] px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 no-print"
      >
        <button
          type="button"
          disabled={product.stockQuantity <= 0 || isAdding}
          onClick={() => void addToCart(product.id, quantity, variantLabelOrNull, false)}
          className="flex-1 h-[46px] rounded-[10px] border-2 border-[#800E30] bg-white text-[#800E30] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
          <span>{product.stockQuantity > 0 ? (isAdding ? 'Adding...' : 'Add to Cart') : 'Out of Stock'}</span>
        </button>
        <button
          type="button"
          disabled={product.stockQuantity <= 0 || isAdding}
          onClick={handleBuyNow}
          className="flex-1 h-[46px] rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          <span>Buy Now</span>
        </button>
      </div>

      {/* Full-Screen Zoom & Pinch-to-Zoom Lightbox */}
      {zoomOpen && activeMedia && activeMedia.mediaType !== 'video' && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-3"
          onClick={() => setZoomOpen(false)}
          onTouchMove={(e) => {
            if (e.touches.length === 2) {
              const dx = e.touches[0].clientX - e.touches[1].clientX;
              const dy = e.touches[0].clientY - e.touches[1].clientY;
              const dist = Math.hypot(dx, dy);
              if (pinchDistRef.current) {
                const ratio = dist / pinchDistRef.current;
                setZoomScale((s) => Math.max(1, Math.min(3, Number((s * ratio).toFixed(2)))));
              }
              pinchDistRef.current = dist;
            }
          }}
          onTouchEnd={() => {
            pinchDistRef.current = null;
          }}
        >
          <div
            className="absolute top-3 inset-x-3 flex items-center justify-between z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(1))))}
                aria-label="Zoom out"
                className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(3, Number((s + 0.5).toFixed(1))))}
                aria-label="Zoom in"
                className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close full-screen image"
              className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="max-w-full max-h-[85vh] overflow-auto flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeMedia.imageUrl}
              alt={product.name}
              style={{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }}
              className="max-w-full max-h-[82vh] object-contain transition-transform duration-150"
            />
          </div>
        </div>
      )}
    </StoreLayout>
  );
};
