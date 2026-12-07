import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, Loader2, Plus, ShoppingCart, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import { MIN_PURCHASE_COUNT_DISPLAY } from '../../config/storefront';
import type { Product } from '../../types';
import { getSareeImagePosition, SareeImage } from '../common/BrandElements';

function formatPurchaseCountLabel(count?: number, minThreshold = MIN_PURCHASE_COUNT_DISPLAY): string | null {
  const n = Number(count || 0);
  if (!Number.isFinite(n) || n < minThreshold || n <= 0) return null;
  if (n >= 500) return '500+ purchased';
  if (n >= 100) return '100+ purchased';
  return `${n} purchased`;
}

export const ProductCard: React.FC<{
  product: Product;
  onQuickView?: (product: Product) => void;
  layout?: 'grid' | 'list';
  imagePosition?: string;
  priorityImage?: boolean;
}> = ({ product, onQuickView, layout = 'grid', imagePosition, priorityImage = false }) => {
  const { wishlistIds, toggleWishlist, addToCart, addingToCartIds, openVariantSheet } = useApp();
  const isWishlisted = wishlistIds.has(product.id);
  const isAdding = addingToCartIds.includes(product.id);

  const approvedReviewsCount = Number(product.totalApprovedReviews ?? product.reviewCount ?? 0);
  const avgRating = Number(product.averageRating || 0);
  const purchaseLabel = formatPurchaseCountLabel(product.totalPurchasingCustomers);
  const hasMetaRow = approvedReviewsCount > 0 || Boolean(purchaseLabel);

  const imageList =
    product.images && product.images.length > 0
      ? product.images.filter((i) => i.mediaType !== 'video').map((i) => i.imageUrl)
      : product.primaryImage
      ? [product.primaryImage]
      : [];
  const [imgIdx, setImgIdx] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const swipedRef = useRef(false);

  const activeImage = imageList[imgIdx] || product.primaryImage;
  const resolvedObjectPosition = imagePosition || getSareeImagePosition(activeImage);
  const computedDiscount =
    product.regularPrice > product.sellingPrice
      ? Math.round(((product.regularPrice - product.sellingPrice) / product.regularPrice) * 100)
      : 0;
  const isLowStock = product.stockQuantity > 0 && product.stockQuantity <= 3;

  const handleAddClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.stockQuantity <= 0 || isAdding) return;

    const variants = product.variants || [];
    const defaultVar = variants.find((v) => Number(v.priceDelta || 0) === 0 && v.stockQuantity > 0);
    if (variants.length > 1 && !defaultVar) {
      openVariantSheet(product);
      return;
    }

    const defaultLabel = defaultVar
      ? `${defaultVar.sareeLength} • ${defaultVar.blouseOption}`
      : variants[0]
      ? `${variants[0].sareeLength} • ${variants[0].blouseOption}`
      : undefined;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    await addToCart(product.id, 1, defaultLabel, isDesktop);
  };

  const handleWishlistClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleWishlist(product.id);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (imageList.length <= 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    swipedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || imageList.length <= 1) return;
    const delta = e.changedTouches[0].clientX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 28) {
      swipedRef.current = true;
      if (delta < 0) {
        setImgIdx((prev) => (prev + 1) % imageList.length);
      } else {
        setImgIdx((prev) => (prev - 1 + imageList.length) % imageList.length);
      }
    }
  };

  const discountBadge =
    computedDiscount > 0 ? (
      <span className="inline-flex w-fit px-1.5 py-0.5 rounded-[4px] sm:rounded-full text-[10px] sm:text-[10.5px] font-semibold bg-[#800E30] text-white tabular-nums whitespace-nowrap leading-none">
        {computedDiscount}% OFF
      </span>
    ) : null;

  if (layout === 'list') {
    return (
      <div className="rounded-[7px] sm:rounded-[12px] bg-white border border-[#E9DCD4] shadow-[0_1px_4px_rgba(41,32,32,0.04)] hover:shadow-[0_6px_16px_rgba(41,32,32,0.09)] transition-shadow overflow-hidden group flex flex-row">
        <div className="relative w-28 sm:w-52 aspect-[4/5] bg-[#F7F1EB] overflow-hidden shrink-0">
          <Link to={`/product/${product.slug}`} className="block w-full h-full">
            <SareeImage
              src={activeImage}
              alt={product.name}
              priority={priorityImage}
              style={{ objectPosition: resolvedObjectPosition }}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </Link>
          {discountBadge && <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5">{discountBadge}</div>}
          {isLowStock && (
            <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[4px] bg-[#FFF7EC]/95 border border-[#E8C59A] text-[#9A4212] text-[10px] font-semibold leading-none">
              Only {product.stockQuantity} left
            </span>
          )}
        </div>

        <div className="p-2.5 sm:p-4 flex-1 min-w-0 flex flex-col justify-between gap-1.5 font-sans">
          <div className="space-y-0.5">
            <div className="text-[10.5px] sm:text-[11.5px] text-[#75645E] truncate">
              {product.categoryName || product.fabricType}
              {product.color ? ` • ${product.color}` : ''}
            </div>
            <Link
              to={`/product/${product.slug}`}
              className="text-[13px] sm:text-[15px] font-medium sm:font-semibold text-[#292020] hover:text-[#800E30] line-clamp-2 leading-snug"
            >
              {product.name}
            </Link>
            {hasMetaRow && (
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5 text-[10.5px] sm:text-[11px] leading-tight">
                {approvedReviewsCount > 0 && (
                  <Link
                    to={`/product/${product.slug}#reviews`}
                    className="inline-flex items-center gap-1 hover:underline shrink-0"
                  >
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1F6E3D] text-white text-[10.5px] sm:text-[11px] font-semibold tabular-nums leading-none">
                      <Star className="w-2.5 h-2.5 fill-current text-white" />
                      <span>{avgRating.toFixed(1)}</span>
                    </span>
                    <span className="text-[#5B4048] tabular-nums">({approvedReviewsCount})</span>
                  </Link>
                )}
                {approvedReviewsCount > 0 && purchaseLabel && (
                  <span className="text-[#9E8B8F]" aria-hidden="true">·</span>
                )}
                {purchaseLabel && (
                  <span className="text-[#6B535A] font-medium truncate">{purchaseLabel}</span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
              <span className="font-bold text-[15.5px] sm:text-[18px] text-[#800E30] tabular-nums leading-none">
                {formatINR(product.sellingPrice)}
              </span>
              {product.regularPrice > product.sellingPrice && (
                <span className="text-[10.5px] sm:text-[12px] text-[#9C848B] line-through tabular-nums leading-none">
                  {formatINR(product.regularPrice)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleWishlistClick}
                className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                  isWishlisted
                    ? 'bg-[#800E30] text-white border-[#800E30]'
                    : 'bg-white text-[#800E30] border-[#DFD0C7] hover:bg-[#FAEEE7]'
                }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
              {onQuickView && (
                <button
                  type="button"
                  onClick={() => onQuickView(product)}
                  className="hidden sm:inline-flex aarini-btn-outline h-9 px-3.5 text-xs font-semibold items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" /> Quick View
                </button>
              )}
              <button
                type="button"
                disabled={product.stockQuantity <= 0 || isAdding}
                onClick={handleAddClick}
                aria-label="Add to Cart"
                className="bg-[#800E30] hover:bg-[#650B26] text-white rounded-[7px] h-9 sm:h-10 px-3 sm:px-4 text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[7px] sm:rounded-[10px] bg-white border border-[#E9DCD4] shadow-[0_1px_4px_rgba(41,32,32,0.04)] hover:shadow-[0_6px_16px_rgba(41,32,32,0.09)] transition-shadow overflow-hidden group flex flex-col h-full">
      <div
        className="relative aspect-[4/5] bg-[#F7F1EB] overflow-hidden"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <Link
          to={`/product/${product.slug}`}
          onClick={(e) => {
            if (swipedRef.current) {
              e.preventDefault();
              swipedRef.current = false;
            }
          }}
          className="block w-full h-full"
        >
          <SareeImage
            src={activeImage}
            alt={product.name}
            priority={priorityImage}
            style={{ objectPosition: resolvedObjectPosition }}
            className="w-full h-full object-cover transition-transform duration-500 sm:group-hover:scale-105"
          />
        </Link>

        {discountBadge && (
          <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 pointer-events-none">{discountBadge}</div>
        )}

        <button
          type="button"
          onClick={handleWishlistClick}
          className="absolute top-0 right-0 sm:top-1 sm:right-1 w-11 h-11 flex items-center justify-center focus:outline-none"
          aria-label="Toggle wishlist"
        >
          <span
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-2xs transition-colors ${
              isWishlisted
                ? 'bg-[#800E30] text-white'
                : 'bg-white/95 text-[#800E30] hover:bg-[#FAEEE7]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isWishlisted ? 'fill-current' : ''}`} strokeWidth={1.9} />
          </span>
        </button>

        {isLowStock && (
          <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[4px] bg-[#FFF7EC]/95 border border-[#E8C59A] text-[#9A4212] text-[10px] font-semibold leading-none pointer-events-none">
            Only {product.stockQuantity} left
          </span>
        )}

        {imageList.length > 1 && (
          <div className="sm:hidden absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/30">
            {imageList.slice(0, 5).map((_, idx) => (
              <span
                key={idx}
                className={`rounded-full transition-all ${
                  idx === imgIdx ? 'w-2 h-1 bg-white' : 'w-1 h-1 bg-white/60'
                }`}
              />
            ))}
          </div>
        )}

        {onQuickView && product.stockQuantity > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onQuickView(product);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#292020]/82 text-white text-[11px] font-semibold opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" /> Quick View
          </button>
        )}

        {product.stockQuantity <= 0 && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center pointer-events-none">
            <span className="px-2.5 py-1 rounded-full bg-white text-[#800E30] text-[10.5px] sm:text-xs font-bold">
              Sold Out
            </span>
          </div>
        )}
      </div>

      {/* Compact Info Area (~100-120px) */}
      <div className="p-2 sm:p-3 flex-1 flex flex-col justify-between gap-1 font-sans">
        <div className="space-y-0.5">
          {/* 1. Category / Fabric name */}
          <div className="text-[10.5px] sm:text-[11px] font-normal text-[#75645E] truncate leading-tight">
            {product.categoryName || product.fabricType}
          </div>

          {/* 2. Product name (max 2 lines) */}
          <Link
            to={`/product/${product.slug}`}
            className="block text-[12.5px] sm:text-[13.5px] font-medium sm:font-semibold text-[#292020] hover:text-[#800E30] line-clamp-2 leading-[1.28]"
          >
            {product.name}
          </Link>

          {/* 3. Single combined row for Rating, Review Count & Purchase Count (omitted completely when neither exists) */}
          {hasMetaRow && (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5 text-[10.5px] sm:text-[11px] leading-tight">
              {approvedReviewsCount > 0 && (
                <Link
                  to={`/product/${product.slug}#reviews`}
                  className="inline-flex items-center gap-1 hover:underline shrink-0"
                >
                  <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#1F6E3D] text-white text-[10.5px] sm:text-[11px] font-semibold tabular-nums leading-none">
                    <Star className="w-2.5 h-2.5 fill-current text-white" />
                    <span>{avgRating.toFixed(1)}</span>
                  </span>
                  <span className="text-[#5B4048] tabular-nums">({approvedReviewsCount})</span>
                </Link>
              )}
              {approvedReviewsCount > 0 && purchaseLabel && (
                <span className="text-[#9E8B8F]" aria-hidden="true">·</span>
              )}
              {purchaseLabel && (
                <span className="text-[#6B535A] font-medium truncate">{purchaseLabel}</span>
              )}
            </div>
          )}
        </div>

        {/* 4. Price + Add to Cart aligned cleanly at bottom */}
        <div className="mt-auto pt-1 flex items-center justify-between gap-1">
          <div className="flex flex-wrap items-baseline gap-1 min-w-0">
            <span className="font-bold text-[15px] sm:text-[17px] text-[#800E30] tabular-nums leading-none">
              {formatINR(product.sellingPrice)}
            </span>
            {product.regularPrice > product.sellingPrice && (
              <span className="text-[10.5px] sm:text-[11.5px] font-normal text-[#9C848B] line-through tabular-nums leading-none">
                {formatINR(product.regularPrice)}
              </span>
            )}
          </div>

          {/* Mobile compact 34px icon button inside 44x44 accessible target */}
          <button
            type="button"
            disabled={product.stockQuantity <= 0 || isAdding}
            onClick={handleAddClick}
            aria-label={`Add ${product.name} to cart`}
            className="sm:hidden w-11 h-11 -mr-1.5 -my-1.5 flex items-center justify-center shrink-0 disabled:opacity-40 focus:outline-none"
          >
            <span className="relative w-[34px] h-[34px] rounded-[7px] bg-[#800E30] active:scale-95 text-white flex items-center justify-center transition-transform">
              {isAdding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <ShoppingCart className="w-[15px] h-[15px] -ml-0.5" strokeWidth={2} />
                  <Plus className="w-2.5 h-2.5 absolute top-1 right-1 stroke-[2.7]" />
                </>
              )}
            </span>
          </button>

          {/* Desktop compact Add button */}
          <button
            type="button"
            disabled={product.stockQuantity <= 0 || isAdding}
            onClick={handleAddClick}
            aria-label={`Add ${product.name} to cart`}
            className="hidden sm:inline-flex justify-center bg-[#800E30] hover:bg-[#650B26] text-white rounded-[7px] h-9 px-3 text-[13px] font-semibold items-center gap-1.5 shrink-0 transition-colors disabled:opacity-40"
          >
            {isAdding ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ShoppingCart className="w-3.5 h-3.5" strokeWidth={2.1} />
            )}
            <span>{isAdding ? 'Adding' : 'Add'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
