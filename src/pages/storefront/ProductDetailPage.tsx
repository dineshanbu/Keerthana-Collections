import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Info,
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
import type { AvailableOffer, Product, ProductVariant } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, ProductBadge, WhatsAppIcon, getWhatsAppHref } from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductReviewsSection } from '../../components/products/ProductReviewsSection';
import { recordAnalyticsEvent } from '../../services/analytics';
import { formatTemplate } from '../../i18n/translations';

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
  freeShippingEnabled?: boolean;
  freeShippingThreshold?: number;
  standardShippingCharge?: number;
  matchedZoneName?: string | null;
  suggestedCity?: string | null;
  suggestedState?: string | null;
  error?: string;
}

const SPEC_KEY_CANONICAL: Record<string, string> = {
  fabric: 'Fabric',
  fabrictype: 'Fabric',
  fabrics: 'Fabric',
  weave: 'Weave',
  weavetype: 'Weave',
  weavingtype: 'Weave',
  border: 'Border',
  bordertype: 'Border',
  pallu: 'Pallu',
  pallutype: 'Pallu',
  color: 'Color',
  colour: 'Color',
  occasion: 'Occasion',
  occasions: 'Occasion',
  length: 'Length',
  sareelength: 'Length',
  blouse: 'Blouse Piece',
  blousepiece: 'Blouse Piece',
  sku: 'SKU',
};

const SAVED_PINCODE_KEY = 'kc_saved_pincode';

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
  addEntry('Color', product.color);
  addEntry('Border', product.borderType);

  // Add Pallu or remaining attributes cleanly without duplication
  for (const attr of product.attributes || []) {
    addEntry(attr.groupName, attr.valueText);
  }

  addEntry('Occasion', product.occasion);
  addEntry('Weave', product.weaveType);
  addEntry('SKU', product.sku);

  return Array.from(ordered.entries());
}

function getMediaPartLabel(
  altText: string | null | undefined,
  productName: string,
  pdpCopy: { labelFullSaree: string; labelBorder: string; labelPallu: string; labelBlousePiece: string }
): string | null {
  const raw = String(altText || '').trim();
  if (!raw || raw.toLowerCase() === productName.trim().toLowerCase()) return null;
  const low = raw.toLowerCase();
  if (low.includes('full saree') || low === 'full') return pdpCopy.labelFullSaree;
  if (low.includes('border')) return pdpCopy.labelBorder;
  if (low.includes('pallu')) return pdpCopy.labelPallu;
  if (low.includes('blouse')) return pdpCopy.labelBlousePiece;
  if (raw.length <= 24) return raw;
  return null;
}

function formatFinishingCard(
  v: ProductVariant,
  pdpCopy: {
    standardSaree: string;
    withoutFallPico: string;
    noAdditionalCharge: string;
    withFallPico: string;
    fallPicoIncludedDesc: string;
    additionalCharge: string;
  }
) {
  const combined = `${v.sareeLength} ${v.blouseOption}`.toLowerCase();
  const isFallPico = /fall|pico|ready finishing|edge finishing/i.test(combined);
  const delta = Number(v.priceDelta || 0);

  if (delta <= 0 && !isFallPico) {
    return {
      title: pdpCopy.standardSaree,
      subtitle: pdpCopy.withoutFallPico,
      chargeText: pdpCopy.noAdditionalCharge,
      isExtra: false,
    };
  }

  if (isFallPico) {
    return {
      title: pdpCopy.withFallPico,
      subtitle: pdpCopy.fallPicoIncludedDesc,
      chargeText: delta > 0 ? `${pdpCopy.additionalCharge} ${formatINR(delta)}` : pdpCopy.noAdditionalCharge,
      isExtra: delta > 0,
    };
  }

  return {
    title: v.blouseOption || v.sareeLength,
    subtitle: v.blouseOption && v.sareeLength ? v.sareeLength : '',
    chargeText: delta > 0 ? `${pdpCopy.additionalCharge} ${formatINR(delta)}` : pdpCopy.noAdditionalCharge,
    isExtra: delta > 0,
  };
}

function summarizeOffer(offer: AvailableOffer): string {
  if (offer.description?.trim()) return offer.description.trim();
  if (offer.discountType === 'fixed') {
    return `Flat ${formatINR(offer.discountValue)} off`;
  }
  return `${offer.discountValue}% off${offer.maxDiscountAmount ? ` (up to ${formatINR(offer.maxDiscountAmount)})` : ''}`;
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
    language,
    setLanguage,
    t,
  } = useApp();

  const [product, setProduct] = useState<ExtendedProductResponse | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [hasMoreRelated, setHasMoreRelated] = useState(false);
  const [relatedExpanded, setRelatedExpanded] = useState(false);
  const [loadingMoreRelated, setLoadingMoreRelated] = useState(false);
  const [relatedExploreUrl, setRelatedExploreUrl] = useState('/sarees');
  const [loading, setLoading] = useState(true);
  const [imageIdx, setImageIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [fallInfoOpen, setFallInfoOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [openOfferCode, setOpenOfferCode] = useState<string | null>(null);
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    description: true,
    specs: false,
    care: false,
    shipping: false,
    reviews: false,
  });

  const touchStartXRef = useRef<number | null>(null);
  const pinchDistRef = useRef<number | null>(null);

  // Delivery Pincode check with persisted validated value
  const [pincode, setPincode] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SAVED_PINCODE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [pincodeBusy, setPincodeBusy] = useState(false);
  const [pincodeInfo, setPincodeInfo] = useState<PincodeResponse | null>(null);
  const [pincodeError, setPincodeError] = useState<string | null>(null);
  const [stockAlertSubscribed, setStockAlertSubscribed] = useState(false);

  const runPincodeLookup = async (rawPin: string, persistOnSuccess: boolean) => {
    const cleaned = rawPin.trim();
    if (!/^[1-9]\d{5}$/.test(cleaned)) {
      setPincodeInfo(null);
      setPincodeError(t.pdp.invalidPincode);
      return;
    }
    setPincodeBusy(true);
    setPincodeError(null);
    try {
      const { data } = await api.get(`/shipping/pincode/${cleaned}`);
      if (data?.success) {
        setPincodeInfo(data);
        if (persistOnSuccess) {
          try {
            window.localStorage.setItem(SAVED_PINCODE_KEY, cleaned);
          } catch {
            // ignore storage errors
          }
        }
      } else {
        setPincodeInfo(null);
        setPincodeError(data?.error || t.pdp.pincodeFailed);
      }
    } catch (err: any) {
      setPincodeInfo(null);
      setPincodeError(err?.response?.data?.error || t.pdp.pincodeFailed);
    } finally {
      setPincodeBusy(false);
    }
  };

  const loadProduct = () => {
    if (!slug) return;
    setLoading(true);
    setRelatedExpanded(false);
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
          setSelectedVariant(firstVar ? `${firstVar.sareeLength} • ${firstVar.blouseOption}` : '');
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
    if (/^[1-9]\d{5}$/.test(pincode.trim()) && !pincodeInfo && !pincodeBusy) {
      void runPincodeLookup(pincode, false);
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
    await runPincodeLookup(pincode, true);
  };

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLoadMoreRelated = async () => {
    if (!slug || loadingMoreRelated) return;
    if (relatedExpanded) {
      navigate(relatedExploreUrl);
      return;
    }
    setLoadingMoreRelated(true);
    try {
      const { data } = await api.get(`/products/${slug}`, { params: { relatedLimit: 8 } });
      if (data?.success && Array.isArray(data.related)) {
        setRelated(data.related);
        setHasMoreRelated(Boolean(data.hasMoreRelated));
        setRelatedExpanded(true);
      }
    } catch {
      navigate(relatedExploreUrl);
    } finally {
      setLoadingMoreRelated(false);
    }
  };

  if (loading) {
    return (
      <StoreLayout fullFooter compactFooter hideMobileBottomNav headerVariant="product">
        <div className="max-w-[1240px] mx-auto px-3 sm:px-6 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
          <div className="lg:col-span-6 aspect-[4/5] max-h-[430px] rounded-[10px] aarini-skeleton" />
          <div className="lg:col-span-6 space-y-3">
            <div className="h-4 w-1/3 rounded aarini-skeleton" />
            <div className="h-7 w-5/6 rounded aarini-skeleton" />
            <div className="h-8 w-1/3 rounded aarini-skeleton" />
            <div className="h-20 w-full rounded-[10px] aarini-skeleton" />
            <div className="h-24 w-full rounded-[10px] aarini-skeleton" />
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (!product) {
    return (
      <StoreLayout fullFooter compactFooter hideMobileBottomNav headerVariant="product">
        <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
          <LotusMark className="w-10 h-7 mx-auto" />
          <h1 className="text-[20px] font-semibold text-[#800E30]">{t.pdp.notFound}</h1>
          <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
            {t.pdp.browseAllSarees}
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
  const activeMediaLabel = getMediaPartLabel(activeMedia?.altText, product.name, t.pdp);
  const activeVariantObj = hasVariants
    ? product.variants!.find((v) => `${v.sareeLength} • ${v.blouseOption}` === selectedVariant) ||
      product.variants![0]
    : null;
  const effectivePrice = Number(product.sellingPrice) + Number(activeVariantObj?.priceDelta || 0);
  const effectiveRegularPrice = Number(product.regularPrice) + Number(activeVariantObj?.priceDelta || 0);
  const savingsAmount = Math.max(0, effectiveRegularPrice - effectivePrice);
  const discountPct =
    effectiveRegularPrice > effectivePrice
      ? Math.round((savingsAmount / effectiveRegularPrice) * 100)
      : Number(product.discountPercent || 0);
  const totalSelectedPrice = effectivePrice * quantity;

  const isLowStock =
    product.stockQuantity > 0 &&
    product.stockQuantity <= Math.max(3, Number(product.lowStockThreshold || 3));

  const sareeLengthText = String(product.sareeLength || '5.5 metres').trim();
  const blouseLengthText = String(product.blouseLength || '0.8 metres').trim();

  const availableOffers = product.availableOffers || [];
  const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
  const whatsappMessage = formatTemplate(t.pdp.whatsappPrefill, {
    name: product.name,
    sku: product.sku,
    url: pageUrl,
  });
  const productWhatsappUrl =
    settings.whatsappEnabled !== false
      ? getWhatsAppHref(settings.whatsappNumber, settings.contactPhone, whatsappMessage)
      : null;

  const freeShippingThreshold = Number(
    pincodeInfo?.freeShippingThreshold ?? settings.freeShippingThreshold ?? 2500
  );
  const freeShippingEnabled = pincodeInfo?.freeShippingEnabled ?? settings.freeShippingEnabled !== false;
  const applicableShippingCharge =
    freeShippingEnabled && totalSelectedPrice >= freeShippingThreshold
      ? 0
      : Number(pincodeInfo?.standardShippingCharge ?? settings.standardShippingFee ?? 149);

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.name,
          text: `${product.name} — ${settings.brandName}`,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.pdp.linkCopied, 'success');
    } catch {
      showToast(t.pdp.linkCopied, 'info');
    }
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`${code} — ${t.pdp.copied}`, 'success');
      window.setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 2000);
    } catch {
      showToast(code, 'info');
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

  const variantLabelOrNull = selectedVariant || undefined;

  return (
    <StoreLayout fullFooter compactFooter hideMobileBottomNav headerVariant="product">
      {/* Desktop Breadcrumb */}
      <div className="hidden lg:block border-b border-[#EFE6DF] bg-white/80">
        <div className="max-w-[1240px] mx-auto px-6 py-2.5 flex items-center gap-1.5 text-[12px] text-[#6B535A]">
          <Link to="/" className="hover:text-[#800E30]">
            {t.common.home}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          <Link to="/sarees" className="hover:text-[#800E30]">
            {t.common.sarees}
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
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 pt-2 pb-5 lg:py-7">
        {/* Mobile clean category + single-tap Language Switcher bar */}
        <div className="lg:hidden flex items-center justify-between gap-2 pb-2">
          <div className="text-[12px] font-medium text-[#75645E] truncate">
            <span>{product.categoryName || product.fabricType}</span>
          </div>
          <div
            role="group"
            aria-label={t.common.languageLabel}
            className="inline-flex items-center rounded-md border border-[#DEC9C3] bg-white p-0.5 text-[11px] font-semibold shrink-0"
          >
            <button
              type="button"
              data-mobile-lang-switch="en"
              onClick={() => setLanguage('en')}
              className={`px-2 py-0.5 rounded transition-colors ${
                language === 'en' ? 'bg-[#800E30] text-white' : 'text-[#5B4048]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              data-mobile-lang-switch="ta"
              onClick={() => setLanguage('ta')}
              className={`px-2 py-0.5 rounded transition-colors ${
                language === 'ta' ? 'bg-[#800E30] text-white' : 'text-[#5B4048]'
              }`}
            >
              தமிழ்
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start">
          {/* LEFT: Adaptive Saree Image Gallery */}
          <div className="lg:col-span-6 space-y-2 lg:sticky lg:top-24">
            <div
              data-pdp-gallery="true"
              className="relative rounded-[10px] overflow-hidden border border-[#ECE1DA] bg-[#FCF9F6] flex items-center justify-center"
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
                  className="w-full max-h-[430px] sm:max-h-[540px] lg:max-h-[580px] object-contain bg-[#FCF9F6]"
                />
              ) : activeMedia?.imageUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setZoomScale(1);
                    setZoomOpen(true);
                  }}
                  aria-label={t.pdp.zoomImage}
                  className="w-full flex items-center justify-center cursor-zoom-in focus:outline-none"
                >
                  <img
                    src={activeMedia.imageUrl}
                    alt={product.name}
                    className="w-full h-auto max-h-[430px] sm:max-h-[540px] lg:max-h-[580px] object-contain mx-auto block"
                    loading="eager"
                    decoding="async"
                  />
                </button>
              ) : (
                <div className="w-full py-24 flex items-center justify-center text-xs text-[#8C6D75]">
                  {t.pdp.imageUnavailable}
                </div>
              )}

              {/* Top-left subtle badge */}
              {product.badge && (
                <div className="absolute top-2 left-2 pointer-events-none">
                  <ProductBadge badge={product.badge} />
                </div>
              )}

              {/* Compact Top-Right Overlay: Smaller Wishlist + Share */}
              <div className="absolute top-2 right-2 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product.id)}
                  aria-label={wishlisted ? t.pdp.wishlistRemove : t.pdp.wishlistAdd}
                  className={`w-8 h-8 rounded-full shadow-2xs border border-[#ECE1DA]/90 flex items-center justify-center transition-colors ${
                    wishlisted
                      ? 'bg-[#800E30] text-white border-[#800E30]'
                      : 'bg-white/95 text-[#292020] hover:text-[#800E30]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label={t.pdp.shareSaree}
                  className="w-8 h-8 rounded-full bg-white/95 text-[#292020] border border-[#ECE1DA]/90 shadow-2xs flex items-center justify-center hover:text-[#800E30]"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>

              {/* Bottom bar inside image: genuine part caption + dot indicators + compact zoom icon */}
              <div className="absolute bottom-2 inset-x-2 flex items-center justify-between pointer-events-none gap-2">
                {activeMediaLabel ? (
                  <span className="px-2 py-0.5 rounded-md bg-black/55 text-white text-[11px] font-medium">
                    {activeMediaLabel}
                  </span>
                ) : (
                  <span />
                )}

                {galleryItems.length > 1 && (
                  <div className="pointer-events-auto flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/35">
                    {galleryItems.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setImageIdx(idx)}
                        aria-label={`Photo ${idx + 1}`}
                        className={`rounded-full transition-all ${
                          idx === imageIdx ? 'w-3.5 h-1.5 bg-white' : 'w-1.5 h-1.5 bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                )}

                {activeMedia?.mediaType !== 'video' && activeMedia?.imageUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      setZoomScale(1);
                      setZoomOpen(true);
                    }}
                    aria-label={t.pdp.zoomImage}
                    className="pointer-events-auto w-8 h-8 rounded-full bg-white/92 border border-[#ECE1DA] text-[#292020] flex items-center justify-center shadow-2xs"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                ) : (
                  <span />
                )}
              </div>

              {/* Subtle desktop left/right arrows */}
              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setImageIdx((prev) => (prev - 1 + galleryItems.length) % galleryItems.length)
                    }
                    aria-label="Previous image"
                    className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 border border-[#ECE1DA] text-[#800E30] items-center justify-center shadow-2xs"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageIdx((prev) => (prev + 1) % galleryItems.length)}
                    aria-label="Next image"
                    className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 border border-[#ECE1DA] text-[#800E30] items-center justify-center shadow-2xs"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Compact Thumbnail Strip */}
            {galleryItems.length > 1 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {galleryItems.map((img, index) => {
                  const partLabel = getMediaPartLabel(img.altText, product.name, t.pdp);
                  return (
                    <button
                      key={img.id || index}
                      type="button"
                      onClick={() => setImageIdx(index)}
                      aria-label={partLabel || `Photo ${index + 1}`}
                      className={`relative w-14 h-16 rounded-[8px] overflow-hidden border-2 bg-[#FCF9F6] shrink-0 transition-colors ${
                        imageIdx === index ? 'border-[#800E30]' : 'border-[#E9E1DB]'
                      }`}
                    >
                      {img.mediaType === 'video' ? (
                        <span className="flex items-center justify-center h-full text-[#800E30] text-[10px] font-semibold">
                          ▶ Video
                        </span>
                      ) : (
                        <img
                          src={img.imageUrl}
                          alt={img.altText || product.name}
                          className="w-full h-full object-contain"
                        />
                      )}
                      {partLabel && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[9px] font-medium px-1 py-0.5 truncate">
                          {partLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Clean Customer-Friendly Product Information */}
          <div className="lg:col-span-6 space-y-3">
            {/* 1. Category or Fabric */}
            <div className="hidden lg:block text-[12px] font-medium text-[#75645E]">
              <span>{product.categoryName || product.fabricType}</span>
              {product.categoryName && product.fabricType && product.categoryName !== product.fabricType && (
                <span> • {product.fabricType}</span>
              )}
            </div>

            {/* 2. Product Name */}
            <h1 className="font-sans text-[18px] sm:text-[22px] font-semibold text-[#292020] leading-snug">
              {product.name}
            </h1>

            {/* 3. Rating & Review Count (when approved reviews exist, clickable to #reviews) */}
            {Number(product.reviewCount || 0) > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setOpenAccordions((prev) => ({ ...prev, reviews: true }));
                    window.setTimeout(() => {
                      reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 120);
                  }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1F6E3D] text-white tabular-nums">
                    <span>{Number(product.averageRating || 0).toFixed(1)}</span>
                    <Star className="w-3 h-3 fill-current text-white" />
                  </span>
                  <span className="text-[#4B3138] font-medium underline underline-offset-2">
                    {formatTemplate(t.reviews.approvedCount, { count: Number(product.reviewCount || 0) })}
                  </span>
                </button>
              </div>
            )}

            {/* 4. Selling Price, Original Price, Discount %, Actual Savings & Stock */}
            <div className="space-y-1.5 pb-3 border-b border-[#EFE3DC]">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-[22px] sm:text-[26px] font-bold text-[#800E30] tabular-nums leading-none">
                  {formatINR(effectivePrice)}
                </span>
                {effectiveRegularPrice > effectivePrice && (
                  <span className="text-[13px] text-[#8C777C] line-through tabular-nums">
                    {formatINR(effectiveRegularPrice)}
                  </span>
                )}
                {discountPct > 0 && effectiveRegularPrice > effectivePrice && (
                  <span className="px-2 py-0.5 rounded-md bg-[#DDF1E2] text-[#1F6E3D] text-[11px] font-semibold">
                    {discountPct}% {t.common.off}
                  </span>
                )}
              </div>

              {savingsAmount > 0 && (
                <div className="text-[13px] font-semibold text-[#1F6E3D] tabular-nums">
                  {t.pdp.youSave} {formatINR(savingsAmount)}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[#6B535A]">{t.common.inclusiveTaxes}</span>
                {product.stockQuantity > 0 ? (
                  <span className={`font-semibold ${isLowStock ? 'text-[#B8561A]' : 'text-[#1F6E3D]'}`}>
                    {isLowStock
                      ? formatTemplate(t.pdp.onlyLeft, { count: product.stockQuantity })
                      : t.common.inStock}
                  </span>
                ) : (
                  <span className="font-semibold text-[#B3263A]">{t.common.outOfStock}</span>
                )}
              </div>
            </div>

            {/* 5. What's Included Section (from actual product data) */}
            <div
              data-whats-included="true"
              className="rounded-[10px] bg-[#FCF7F2] border border-[#E9DCD3] p-2.5 sm:p-3 space-y-1.5"
            >
              <div className="text-[14px] font-semibold text-[#292020]">{t.pdp.whatsIncluded}</div>
              <ul className="space-y-1 text-[13px] text-[#3B232A]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#1F6E3D] shrink-0" />
                  <span>
                    {sareeLengthText} {t.pdp.sareeIncludedSuffix}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  {product.blouseAvailable ? (
                    <>
                      <Check className="w-4 h-4 text-[#1F6E3D] shrink-0" />
                      <span>
                        {blouseLengthText} {t.pdp.blouseIncludedSuffix}
                      </span>
                    </>
                  ) : (
                    <>
                      <Info className="w-4 h-4 text-[#8C777C] shrink-0" />
                      <span className="text-[#6B535A]">{t.pdp.blouseNotIncluded}</span>
                    </>
                  )}
                </li>
              </ul>
            </div>

            {/* 6. Choose Saree Finishing (simple radio selection cards when backend variants exist) */}
            {hasVariants && (
              <div className="space-y-2 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px] font-semibold text-[#292020]">{t.pdp.chooseFinishing}</span>
                  <button
                    type="button"
                    onClick={() => setFallInfoOpen((v) => !v)}
                    aria-label={t.pdp.fallPicoHelpAria}
                    className="w-5 h-5 rounded-full text-[#75645E] hover:text-[#800E30] hover:bg-[#FAEEE7] inline-flex items-center justify-center"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>

                {fallInfoOpen && (
                  <div className="rounded-[8px] bg-[#FFF8F4] border border-[#E5D1BA] px-2.5 py-2 text-[12px] text-[#4B3138] leading-snug">
                    {t.pdp.fallPicoExplanation}
                  </div>
                )}

                <div role="radiogroup" aria-label={t.pdp.chooseFinishing} className="grid grid-cols-1 gap-2">
                  {product.variants!.map((v) => {
                    const backendLabel = `${v.sareeLength} • ${v.blouseOption}`;
                    const selected = selectedVariant === backendLabel;
                    const card = formatFinishingCard(v, t.pdp);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        data-finishing-option={v.id}
                        onClick={() => setSelectedVariant(backendLabel)}
                        className={`w-full flex items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-[10px] border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#FAEEE7] border-[#800E30] ring-1 ring-[#800E30]/20'
                            : 'bg-white border-[#DED2CA] hover:border-[#800E30]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              selected ? 'border-[#800E30]' : 'border-[#B6A59E]'
                            }`}
                          >
                            {selected && <span className="w-2 h-2 rounded-full bg-[#800E30]" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-[#292020] leading-snug">
                              {card.title}
                            </div>
                            {card.subtitle && (
                              <div className="text-[12px] text-[#6B535A] leading-snug">{card.subtitle}</div>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[12px] font-semibold shrink-0 tabular-nums ${
                            card.isExtra ? 'text-[#800E30]' : 'text-[#1F6E3D]'
                          }`}
                        >
                          {card.chargeText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 7. Quantity Selection + Desktop Action Buttons */}
            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-[14px] font-semibold text-[#292020]">{t.pdp.quantity}</span>
                  <div className="inline-flex items-center border border-[#DED2CA] rounded-[8px] bg-white h-11">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1 || product.stockQuantity <= 0}
                      className="w-11 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-l-[8px]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span
                      data-pdp-qty-value="true"
                      className="w-10 text-center text-[14px] font-semibold tabular-nums"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQuantity((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))
                      }
                      disabled={product.stockQuantity <= 0 || quantity >= product.stockQuantity}
                      className="w-11 h-full flex items-center justify-center text-[#800E30] hover:bg-[#FAEEE7] disabled:opacity-40 rounded-r-[8px]"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {quantity > 1 && (
                  <span className="text-[13px] font-semibold text-[#4B3138] tabular-nums">
                    {t.pdp.total}: {formatINR(totalSelectedPrice)}
                  </span>
                )}

                {/* Desktop Action Buttons */}
                <div className="hidden lg:flex flex-1 items-center gap-2.5">
                  <button
                    type="button"
                    disabled={product.stockQuantity <= 0 || isAdding}
                    onClick={() => void addToCart(product.id, quantity, variantLabelOrNull, true)}
                    className="flex-1 h-12 rounded-[10px] border-2 border-[#800E30] bg-white hover:bg-[#FAEEE7] text-[#800E30] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
                    <span>
                      {product.stockQuantity > 0 ? (isAdding ? t.pdp.adding : t.pdp.addToCart) : t.common.outOfStock}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={product.stockQuantity <= 0}
                    onClick={handleBuyNow}
                    className="flex-1 h-12 rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                  >
                    <span>{t.pdp.buyNow}</span>
                  </button>
                </div>
              </div>

              {product.stockQuantity > 0 && quantity >= product.stockQuantity && (
                <p className="text-[12px] text-[#B8561A] font-medium">
                  {formatTemplate(t.pdp.maxStockReached, { count: product.stockQuantity })}
                </p>
              )}
            </div>

            {product.stockQuantity <= 0 && (
              <div className="rounded-[10px] bg-[#FAEEE7] border border-[#E5D1BA] p-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[#4B3138] font-medium">{t.pdp.notifyRestock}</span>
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
                      showToast(t.pdp.subscribed, 'success');
                    }
                  }}
                  className="h-9 px-3 rounded-lg border border-[#800E30] text-[#800E30] text-[12px] font-semibold inline-flex items-center gap-1.5 bg-white disabled:opacity-65"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{stockAlertSubscribed ? t.pdp.subscribed : t.pdp.notifyMe}</span>
                </button>
              </div>
            )}

            {/* 8. Compact Offers & Savings Section (active eligible backend coupons) */}
            {availableOffers.length > 0 && (
              <div
                data-offers-savings="true"
                className="rounded-[10px] bg-[#FCF7F2] border border-[#E9DCD3] p-2.5 sm:p-3 space-y-2"
              >
                <div className="text-[14px] font-semibold text-[#292020] inline-flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-[#800E30]" />
                  <span>{t.pdp.offersAndSavings}</span>
                </div>
                <div className="space-y-2">
                  {availableOffers.slice(0, 2).map((offer) => {
                    const isDetailsOpen = openOfferCode === offer.code;
                    const isCopied = copiedCode === offer.code;
                    return (
                      <div
                        key={offer.code}
                        className="rounded-[8px] bg-white border border-[#EAE0D8] px-2.5 py-2 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-[#FAEEE7] border border-[#E2C9BF] text-[#800E30] text-[12px] font-bold tracking-wide">
                                {offer.code}
                              </span>
                              <span className="text-[12px] font-medium text-[#292020]">
                                {summarizeOffer(offer)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyCoupon(offer.code)}
                            className="h-8 px-2.5 rounded-md border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{isCopied ? t.pdp.copied : t.pdp.copyCode}</span>
                          </button>
                        </div>

                        {(offer.minOrderAmount > 0 || offer.maxDiscountAmount || offer.expiresAt) && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setOpenOfferCode(isDetailsOpen ? null : offer.code)}
                              className="text-[11.5px] font-medium text-[#800E30] hover:underline"
                            >
                              {isDetailsOpen ? t.pdp.hideTerms : t.pdp.termsApply}
                            </button>
                            {isDetailsOpen && (
                              <ul className="mt-1 space-y-0.5 text-[11.5px] text-[#6B535A] list-disc pl-4">
                                {offer.minOrderAmount > 0 && (
                                  <li>
                                    {formatTemplate(t.pdp.minOrderCondition, {
                                      amount: formatINR(offer.minOrderAmount),
                                    })}
                                  </li>
                                )}
                                {offer.maxDiscountAmount && (
                                  <li>
                                    {formatTemplate(t.pdp.maxDiscountCondition, {
                                      amount: formatINR(offer.maxDiscountAmount),
                                    })}
                                  </li>
                                )}
                                {offer.expiresAt && (
                                  <li>
                                    {formatTemplate(t.pdp.validUntilCondition, {
                                      date: new Date(offer.expiresAt).toLocaleDateString('en-IN', {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                      }),
                                    })}
                                  </li>
                                )}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 9. Check Delivery Date */}
            <div className="pt-2 border-t border-[#EFE3DC] space-y-2.5">
              <form onSubmit={handleCheckPincode} className="space-y-2">
                <label className="text-[14px] font-semibold text-[#292020] inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#800E30]" />
                  <span>{t.pdp.checkDeliveryDate}</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPincode(next);
                      if (pincodeError) setPincodeError(null);
                    }}
                    placeholder={t.pdp.pincodePlaceholder}
                    className="flex-1 h-11 px-3 rounded-[8px] border border-[#DED2CA] bg-white text-[16px] sm:text-[14px] text-[#292020] focus:outline-none focus:border-[#800E30]"
                  />
                  <button
                    type="submit"
                    disabled={pincodeBusy}
                    className="h-11 px-4 rounded-[8px] border border-[#800E30] text-[#800E30] hover:bg-[#FAEEE7] text-[14px] font-semibold shrink-0 disabled:opacity-60 cursor-pointer"
                  >
                    {pincodeBusy ? t.pdp.checking : t.pdp.check}
                  </button>
                </div>
                {pincodeError && <p className="text-[12px] font-medium text-[#B3263A]">{pincodeError}</p>}
                {pincodeInfo && pincodeInfo.serviceable && (
                  <div className="rounded-[8px] bg-[#EEF8F1] border border-[#CBE7D3] px-3 py-2 text-[12px] text-[#1F6E3D] space-y-0.5">
                    <div className="font-semibold">
                      {formatTemplate(t.pdp.deliveryAvailableTo, { pincode: pincodeInfo.pincode })}
                      {pincodeInfo.suggestedCity || pincodeInfo.suggestedState
                        ? ` (${[pincodeInfo.suggestedCity, pincodeInfo.suggestedState].filter(Boolean).join(', ')})`
                        : ''}
                    </div>
                    {pincodeInfo.estimatedDeliveryText && (
                      <div>
                        {t.pdp.estimatedDelivery}: <strong>{pincodeInfo.estimatedDeliveryText}</strong>
                      </div>
                    )}
                    <div>
                      {applicableShippingCharge === 0
                        ? t.pdp.shippingFree
                        : `${t.pdp.shippingCharge}: ${formatINR(applicableShippingCharge)}`}
                    </div>
                    <div>{pincodeInfo.codAvailable ? t.pdp.codAndOnline : t.pdp.onlinePaymentsOnly}</div>
                  </div>
                )}
              </form>

              {/* 10. Single Compact Benefits Row */}
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#EFE3DC]/70 text-center">
                <div className="py-1.5 px-1 flex flex-col items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[12px] font-medium text-[#3B232A] leading-tight">
                    {t.pdp.authenticHandloom}
                  </span>
                </div>
                <div className="py-1.5 px-1 flex flex-col items-center gap-1">
                  <Truck className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[12px] font-medium text-[#3B232A] leading-tight">
                    {t.pdp.secureShipping}
                  </span>
                </div>
                <div className="py-1.5 px-1 flex flex-col items-center gap-1">
                  <RotateCcw className="w-4 h-4 text-[#800E30]" />
                  <span className="text-[12px] font-medium text-[#3B232A] leading-tight">
                    {t.pdp.easyReturns}
                  </span>
                </div>
              </div>

              {/* 11. Product-Specific Customer Support (WhatsApp with product name, SKU & URL) */}
              {productWhatsappUrl && (
                <div
                  data-pdp-whatsapp-support="true"
                  className="rounded-[10px] bg-white border border-[#EAE0D8] p-2.5 sm:p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="text-[13px] font-medium text-[#292020]">{t.pdp.needHelpChoosing}</div>
                  <a
                    href={productWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-[8px] bg-[#1E9E52] hover:bg-[#178443] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0" />
                    <span>{t.pdp.chatWhatsapp}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 12. Customer-Friendly Accordion Sections */}
        <div className="mt-5 lg:mt-8 border-y border-[#EFE3DC] divide-y divide-[#EFE3DC] bg-white rounded-[10px] border-x px-3 sm:px-5">
          {/* 1. About This Saree (Open by default) */}
          <div>
            <button
              type="button"
              aria-expanded={openAccordions.description}
              onClick={() => toggleAccordion('description')}
              className="w-full min-h-[46px] py-2.5 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[15px] sm:text-[16px] font-semibold text-[#292020]">
                {t.pdp.aboutThisSaree}
              </span>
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
                  <div className="pb-3.5 text-[13px] sm:text-[14px] text-[#3B232A] leading-relaxed whitespace-pre-line">
                    {product.fullDescription || product.shortDescription || ''}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 2. Saree Details (Attributes + SKU inside) */}
          {specsList.length > 0 && (
            <div>
              <button
                type="button"
                aria-expanded={openAccordions.specs}
                onClick={() => toggleAccordion('specs')}
                className="w-full min-h-[46px] py-2.5 flex items-center justify-between text-left cursor-pointer"
              >
                <span className="text-[15px] sm:text-[16px] font-semibold text-[#292020]">
                  {t.pdp.sareeDetails}
                </span>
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
                    <dl className="pb-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-[13px]">
                      {specsList.map(([label, val]) => (
                        <div
                          key={label}
                          className="flex items-baseline justify-between gap-3 py-1.5 border-b border-[#F5ECE7]"
                        >
                          <dt className="text-[#75645E] shrink-0">
                            {t.pdp.specLabels[label] || label}
                          </dt>
                          <dd className="font-medium text-[#292020] text-right">{val}</dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* 3. Wash & Care Instructions */}
          <div>
            <button
              type="button"
              aria-expanded={openAccordions.care}
              onClick={() => toggleAccordion('care')}
              className="w-full min-h-[46px] py-2.5 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[15px] sm:text-[16px] font-semibold text-[#292020]">
                {t.pdp.washCareInstructions}
              </span>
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
                  <div className="pb-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px] sm:text-[14px] text-[#3B232A]">
                    <div className="space-y-1">
                      <div className="font-semibold text-[#800E30] inline-flex items-center gap-1.5 text-[13px]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A15A]" /> {t.pdp.careLabel}
                      </div>
                      <p className="leading-relaxed">
                        {product.careInstructions || t.pdp.defaultCareText}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="font-semibold text-[#800E30] inline-flex items-center gap-1.5 text-[13px]">
                        <Sparkles className="w-3.5 h-3.5 text-[#D4A15A]" /> {t.pdp.stylistNotes}
                      </div>
                      <p className="leading-relaxed">
                        {product.styleNotes || t.pdp.defaultStylistText}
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
              className="w-full min-h-[46px] py-2.5 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[15px] sm:text-[16px] font-semibold text-[#292020]">
                {t.pdp.shippingReturns}
              </span>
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
                  <div className="pb-3.5 space-y-1.5 text-[13px] text-[#3B232A] leading-relaxed">
                    <p>
                      {formatTemplate(t.pdp.shippingFeeLine, {
                        fee: formatINR(settings.standardShippingFee || 149),
                        threshold: formatINR(freeShippingThreshold),
                      })}
                    </p>
                    <p>
                      {settings.returnsEnabled !== false
                        ? formatTemplate(t.pdp.returnsLine, {
                            days: Number(settings.returnPeriodDays || 7),
                          })
                        : t.pdp.noReturnLine}{' '}
                      <Link to="/return-refund-policy" className="text-[#800E30] font-semibold underline">
                        {t.pdp.readReturnPolicy}
                      </Link>
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 5. Ratings & Reviews */}
          <div id="reviews" ref={reviewsSectionRef}>
            <button
              type="button"
              aria-expanded={openAccordions.reviews}
              onClick={() => toggleAccordion('reviews')}
              className="w-full min-h-[46px] py-2.5 flex items-center justify-between text-left cursor-pointer"
            >
              <span className="text-[15px] sm:text-[16px] font-semibold text-[#292020]">
                {t.pdp.ratingsReviews} ({product.reviewCount || 0})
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
                  className="overflow-hidden pb-3.5"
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
          <section className="mt-6 lg:mt-9">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="font-sans text-[16px] sm:text-[18px] font-semibold text-[#292020]">
                {t.pdp.similarProducts}
              </h2>
              {(hasMoreRelated || relatedExpanded) && (
                <button
                  type="button"
                  disabled={loadingMoreRelated}
                  onClick={() => void handleLoadMoreRelated()}
                  className="text-[13px] font-semibold text-[#800E30] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{relatedExpanded ? t.common.exploreAll : t.common.viewMore}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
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

      {/* Permanent Sticky Mobile Bottom Bar */}
      <div
        data-mobile-pdp-bar="true"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EBD9CF] shadow-[0_-4px_16px_rgba(41,32,32,0.08)] px-3 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))] flex items-center gap-2.5 no-print"
      >
        <button
          type="button"
          disabled={product.stockQuantity <= 0 || isAdding}
          onClick={() => void addToCart(product.id, quantity, variantLabelOrNull, false)}
          className="flex-1 min-h-[48px] rounded-[10px] border-2 border-[#800E30] bg-white text-[#800E30] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}
          <span>{product.stockQuantity > 0 ? (isAdding ? t.pdp.adding : t.pdp.addToCart) : t.common.outOfStock}</span>
        </button>
        <button
          type="button"
          disabled={product.stockQuantity <= 0 || isAdding}
          onClick={handleBuyNow}
          className="flex-1 min-h-[48px] rounded-[10px] bg-[#800E30] hover:bg-[#650B26] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          <span>{t.pdp.buyNow}</span>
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
              aria-label={t.common.close}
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
