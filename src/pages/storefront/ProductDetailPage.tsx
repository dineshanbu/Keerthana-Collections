import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  ChevronRight,
  Heart,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, ProductBadge, SareeImage, SectionHeading } from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductReviewsSection } from '../../components/products/ProductReviewsSection';
import { recordAnalyticsEvent } from '../../services/analytics';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, addToCart, toggleWishlist, wishlistIds, showToast } = useApp();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<'details' | 'care' | 'reviews'>('details');

  // Pincode check
  const [pincode, setPincode] = useState('');
  const [pincodeResult, setPincodeResult] = useState<string | null>(null);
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
          setSelectedImage(data.product.images?.[0]?.imageUrl || data.product.primaryImage || null);
          const firstVar = data.product.variants?.[0];
          setSelectedVariant(
            firstVar
              ? `${firstVar.sareeLength} • ${firstVar.blouseOption}`
              : `${data.product.sareeLength} • ${data.product.blouseAvailable ? 'With Blouse' : 'No Blouse'}`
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
    loadProduct();
    window.scrollTo(0, 0);
  }, [slug]);

  useEffect(() => {
    if (!product) return;
    const startedAt = Date.now();
    recordAnalyticsEvent({ eventType: 'view', entityType: 'product', entityId: product.id, path: window.location.pathname });
    return () => {
      recordAnalyticsEvent({
        eventType: 'engagement', entityType: 'product', entityId: product.id,
        durationSeconds: Math.min(3600, Math.round((Date.now() - startedAt) / 1000)), path: window.location.pathname,
      });
    };
  }, [product?.id]);

  const checkPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.get(`/shipping/pincode/${pincode.trim()}`);
      if (data?.success) {
        setPincodeResult(
          `Serviceable to ${data.pincode}: Standard (${data.standardDays}) • Express (${data.expressDays}) • Online payment only`
        );
      }
    } catch (err: any) {
      setPincodeResult(err?.response?.data?.error || 'Invalid pincode.');
    }
  };

  if (loading) {
    return (
      <StoreLayout>
        <div className="max-w-[1280px] mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 aspect-[4/3] rounded-2xl aarini-skeleton" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-5 w-1/3 rounded aarini-skeleton" />
            <div className="h-9 w-5/6 rounded aarini-skeleton" />
            <div className="h-7 w-1/4 rounded aarini-skeleton" />
            <div className="h-24 w-full rounded aarini-skeleton" />
          </div>
        </div>
      </StoreLayout>
    );
  }

  if (!product) {
    return (
      <StoreLayout>
        <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
          <LotusMark className="w-10 h-7 mx-auto" />
          <h1 className="font-serif text-3xl font-semibold text-[#7A0E2E]">Saree Not Found</h1>
          <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
            Browse All Sarees
          </Link>
        </div>
      </StoreLayout>
    );
  }

  const wishlisted = wishlistIds.has(product.id);

  return (
    <StoreLayout fullFooter>
      {/* Breadcrumb */}
      <div className="border-b border-[#EFE6DF] bg-white/70">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex items-center gap-2 text-xs text-[#6B535A]">
          <Link to="/" className="hover:text-[#7A0E2E]">Home</Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <Link to="/sarees" className="hover:text-[#7A0E2E]">Sarees</Link>
          {product.categoryName && (
            <>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link to={`/category/${product.categorySlug}`} className="hover:text-[#7A0E2E]">
                {product.categoryName}
              </Link>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-[#7A0E2E] font-semibold truncate">{product.name}</span>
        </div>
      </div>

      {/* Main Product Section matching Reference Image 4 */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-[#E9E1DB] bg-[#F6ECE7]">
            {product.images?.find(i => i.imageUrl === selectedImage)?.mediaType === 'video'
              ? <video key={selectedImage} src={selectedImage || undefined} controls playsInline preload="metadata" className="w-full h-full object-contain" />
              : <SareeImage src={selectedImage || product.primaryImage} alt={product.name} />}
            <div className="absolute top-3 left-3">
              <ProductBadge badge={product.badge} />
            </div>
          </div>
          {product.images && product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, index) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.imageUrl)}
                  aria-label={`${img.mediaType === 'video' ? 'Video' : 'Photo'} ${index + 1}`}
                  className={`w-22 h-18 rounded-xl overflow-hidden border-2 shrink-0 ${
                    selectedImage === img.imageUrl ? 'border-[#7A0E2E]' : 'border-[#E9E1DB]'
                  }`}
                >
                  {img.mediaType === 'video' ? <span className="flex items-center justify-center h-full text-[#7A0E2E] text-xs">▶ Video</span> : <SareeImage src={img.imageUrl} alt={img.altText || product.name} />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8C6D75]">
              <span>
                {product.fabricType} • SKU <strong className="text-[#5B4048]">{product.sku}</strong>
              </span>
              {product.reviewCount ? (
                <span className="inline-flex items-center gap-1 text-[#B68030] font-semibold">
                  <Star className="w-3.5 h-3.5 fill-current" /> {product.averageRating} ({product.reviewCount} reviews)
                </span>
              ) : null}
            </div>
            <h1 className="font-serif text-3xl sm:text-[34px] font-semibold text-[#7A0E2E] leading-tight">
              {product.name}
            </h1>
            <div className="flex items-baseline gap-3 pt-1">
              <span className="font-bold text-2xl sm:text-3xl text-[#7A0E2E] tabular-nums">
                {formatINR(product.sellingPrice)}
              </span>
              {product.regularPrice > product.sellingPrice && (
                <span className="text-base text-[#9C848B] line-through tabular-nums">
                  {formatINR(product.regularPrice)}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DDF1E2] text-[#1F6E3D]">
                  Save {product.discountPercent}%
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#6B535A]">Inclusive of 5% GST • Free insured delivery above ₹2,500</p>
          </div>

          <p className="text-sm text-[#4B3138] leading-relaxed">{product.shortDescription}</p>

          {/* Variant Options */}
          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#5B4048]">Drape & Finishing</div>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const label = `${v.sareeLength} • ${v.blouseOption}`;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariant(label)}
                      className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                        selectedVariant === label
                          ? 'bg-[#F8E7E3] border-[#7A0E2E] text-[#7A0E2E] font-semibold'
                          : 'bg-white border-[#E2D5CE] text-[#4B3138] hover:border-[#7A0E2E]'
                      }`}
                    >
                      {v.sareeLength} {v.priceDelta > 0 ? `(+${formatINR(v.priceDelta)})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & CTA Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3 py-2.5 text-[#7A0E2E] hover:bg-[#F8E7E3]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(product.stockQuantity || 1, q + 1))}
                className="px-3 py-2.5 text-[#7A0E2E] hover:bg-[#F8E7E3]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={product.stockQuantity <= 0}
              onClick={() => addToCart(product.id, quantity, selectedVariant, true)}
              className="flex-1 aarini-btn-primary py-3 px-5 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              {product.stockQuantity > 0 ? 'Add to Saree Bag' : 'Out of Stock'}
            </button>

            <button
              type="button"
              disabled={product.stockQuantity <= 0}
              onClick={async () => {
                const ok = await addToCart(product.id, quantity, selectedVariant, false);
                if (ok) navigate('/checkout');
              }}
              className="aarini-btn-soft py-3 px-5 text-sm font-semibold"
            >
              Buy Now
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              className={`p-3 rounded-lg border ${
                wishlisted
                  ? 'bg-[#7A0E2E] text-white border-[#7A0E2E]'
                  : 'bg-white text-[#7A0E2E] border-[#D9B7BE] hover:bg-[#F8E7E3]'
              }`}
              aria-label="Wishlist"
            >
              <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          {product.stockQuantity <= 0 && (
            <div className="rounded-xl bg-[#FAEEE7] border border-[#E5D1BA] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#4B3138] font-medium">
                This handcrafted saree is currently out of stock.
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
                    showToast('We will notify you when back in stock!', 'success');
                  }
                }}
                className="aarini-btn-outline px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-70"
              >
                <Bell className="w-3.5 h-3.5 text-[#800E30]" />
                <span>{stockAlertSubscribed ? 'Alert Subscribed ✓' : 'Notify Me When Available'}</span>
              </button>
            </div>
          )}

          {/* Pincode Checker */}
          <form onSubmit={checkPincode} className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-4 space-y-2">
            <div className="text-xs font-semibold text-[#7A0E2E] inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Check Delivery & COD Availability
            </div>
            <div className="flex gap-2">
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="Enter 6-digit Indian pincode (e.g. 560076)"
                className="aarini-input py-2 text-xs"
              />
              <button type="submit" className="aarini-btn-outline px-4 py-2 text-xs font-semibold shrink-0">
                Check
              </button>
            </div>
            {pincodeResult && <p className="text-xs text-[#1F6E3D] font-medium">{pincodeResult}</p>}
          </form>

          {/* Trust Row */}
          <div className="grid grid-cols-3 gap-2.5 text-center text-[11px] text-[#5B4048]">
            <div className="rounded-xl bg-white border border-[#EFE6DF] p-3">
              <ShieldCheck className="w-4 h-4 text-[#D4A353] mx-auto mb-1" />
              Authentic Handloom
            </div>
            <div className="rounded-xl bg-white border border-[#EFE6DF] p-3">
              <Truck className="w-4 h-4 text-[#D4A353] mx-auto mb-1" />
              Insured Courier
            </div>
            <div className="rounded-xl bg-white border border-[#EFE6DF] p-3">
              <RotateCcw className="w-4 h-4 text-[#D4A353] mx-auto mb-1" />
              7-Day Return Policy
            </div>
          </div>
        </div>
      </div>

      {/* Tabs: Craft Details, Care Instructions, Reviews */}
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6">
        <div className="aarini-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap gap-2 border-b border-[#EFE6DF] pb-3">
            {[
              { key: 'details', label: 'Weave & Specifications' },
              { key: 'care', label: 'Styling & Silk Care' },
              { key: 'reviews', label: `Customer Reviews (${product.reviewCount || 0})` },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key as any)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                  activeTab === t.key
                    ? 'bg-[#7A0E2E] text-white'
                    : 'text-[#5B4048] hover:bg-[#F8E7E3] hover:text-[#7A0E2E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'details' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 text-sm text-[#3B232A]">
              <div className="md:col-span-7 space-y-3 leading-relaxed">
                <h3 className="font-serif text-xl font-semibold text-[#7A0E2E]">Artisan Story & Description</h3>
                <p className="whitespace-pre-line">{product.fullDescription || product.shortDescription}</p>
              </div>
              <div className="md:col-span-5 grid grid-cols-2 gap-3 text-xs">
                {[
                  ['Fabric', product.fabricType],
                  ['Weave', product.weaveType],
                  ['Border', product.borderType],
                  ['Color', product.color],
                  ['Occasion', product.occasion],
                  ['Length', product.sareeLength],
                  ['Blouse Piece', product.blouseAvailable ? `Included (${product.blouseLength})` : 'Not Included'],
                  ['Stock', `${product.stockQuantity} Available`],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-lg bg-[#FDF4EF] border border-[#EFE3DC] p-3">
                    <div className="text-[10px] uppercase text-[#8C6D75] font-semibold">{label}</div>
                    <div className="font-semibold text-[#2D181E] mt-0.5">{val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'care' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-[#4B3138]">
              <div className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-5 space-y-2">
                <h4 className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#D4A353]" /> Stylist Notes
                </h4>
                <p>{product.styleNotes || 'Pair with heirloom gold or kundan accents and a fitted elbow-sleeve silk blouse.'}</p>
              </div>
              <div className="rounded-xl bg-[#FDF4EF] border border-[#EFE3DC] p-5 space-y-2">
                <h4 className="font-serif text-lg font-semibold text-[#7A0E2E] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#D4A353]" /> Care Instructions
                </h4>
                <p>{product.careInstructions || 'Dry clean only. Store folded inside an unbleached muslin bag away from direct sunlight.'}</p>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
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
          )}
        </div>
      </div>

      {/* Related Sarees */}
      {related.length > 0 && (
        <section className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
          <SectionHeading title="You May Also Adore" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </StoreLayout>
  );
};
