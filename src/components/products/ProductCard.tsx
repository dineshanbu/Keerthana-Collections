import React from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, ShoppingBag, ShoppingCart, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatINR } from '../../services/api';
import type { Product } from '../../types';
import { getSareeImagePosition, SareeImage } from '../common/BrandElements';

export const ProductCard: React.FC<{
  product: Product;
  onQuickView?: (product: Product) => void;
  layout?: 'grid' | 'list';
  imagePosition?: string;
}> = ({ product, onQuickView, layout = 'grid', imagePosition }) => {
  const { wishlistIds, toggleWishlist, addToCart } = useApp();
  const isWishlisted = wishlistIds.has(product.id);
  const resolvedObjectPosition = imagePosition || getSareeImagePosition(product.primaryImage);
  const computedDiscount =
    product.regularPrice > product.sellingPrice
      ? Math.round(((product.regularPrice - product.sellingPrice) / product.regularPrice) * 100)
      : 0;

  const discountBadge =
    computedDiscount > 0 ? (
      <span className="inline-flex w-fit px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#800E30] text-white tabular-nums shadow-xs whitespace-nowrap">
        {computedDiscount}% OFF
      </span>
    ) : null;

  if (layout === 'list') {
    return (
      <div className="rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_5px_16px_rgba(90,45,25,0.08)] hover:shadow-[0_12px_26px_rgba(90,45,25,0.13)] transition-all overflow-hidden group flex flex-col sm:flex-row">
        <div className="relative w-full sm:w-64 aspect-[5/4] sm:aspect-auto sm:h-60 bg-[#F4E9DF] overflow-hidden shrink-0">
          <Link to={`/product/${product.slug}`} className="block w-full h-full">
            <SareeImage
              src={product.primaryImage}
              alt={product.name}
              style={{ objectPosition: resolvedObjectPosition }}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </Link>
          {discountBadge && <div className="absolute top-3 left-3">{discountBadge}</div>}
        </div>

        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#75645E]">
              <span>
                {product.fabricType} • {product.weaveType}
              </span>
              {product.reviewCount ? (
                <span className="inline-flex items-center gap-1 text-[#B68030] font-semibold tabular-nums">
                  <Star className="w-4 h-4 fill-current" /> {product.averageRating} ({product.reviewCount})
                </span>
              ) : null}
            </div>
            <Link
              to={`/product/${product.slug}`}
              className="font-serif text-xl font-bold text-[#292020] hover:text-[#800E30] block leading-snug"
            >
              {product.name}
            </Link>
            {product.shortDescription && (
              <p className="text-sm text-[#5B4048] line-clamp-2">{product.shortDescription}</p>
            )}
            <div className="flex items-center gap-2 text-[13px] text-[#75645E] pt-0.5">
              <span
                className="w-3 h-3 rounded-full border border-[#D4C3BD] shrink-0"
                style={{ backgroundColor: product.colorHex || '#800E30' }}
              />
              <span>
                {product.color} • {product.occasion} •{' '}
                {product.stockQuantity > 0 ? `${product.stockQuantity} in stock` : 'Sold out'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-baseline gap-2.5">
              <span className="font-bold text-xl text-[#800E30] tabular-nums">
                {formatINR(product.sellingPrice)}
              </span>
              {product.regularPrice > product.sellingPrice && (
                <span className="text-[13px] text-[#9C848B] line-through tabular-nums">
                  {formatINR(product.regularPrice)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className={`w-10 h-10 rounded-lg border flex items-center justify-center transition-colors ${
                  isWishlisted
                    ? 'bg-[#800E30] text-white border-[#800E30]'
                    : 'bg-white text-[#800E30] border-[#DFD0C7] hover:bg-[#FAEEE7]'
                }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-[18px] h-[18px] ${isWishlisted ? 'fill-current' : ''}`} />
              </button>
              {onQuickView && (
                <button
                  type="button"
                  onClick={() => onQuickView(product)}
                  className="aarini-btn-outline h-10 px-4 text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Eye className="w-4 h-4" /> Quick View
                </button>
              )}
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={() => addToCart(product.id, 1)}
                className="aarini-btn-primary h-10 px-5 text-sm font-semibold inline-flex items-center gap-2"
              >
                <ShoppingCart className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[13px] sm:rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_4px_14px_rgba(90,45,25,0.08)] sm:shadow-[0_5px_16px_rgba(90,45,25,0.08)] hover:shadow-[0_12px_26px_rgba(90,45,25,0.13)] sm:hover:-translate-y-1 hover:border-[#D4B08C] transition-all duration-200 overflow-hidden group flex flex-col h-full">
      <div className="relative aspect-[4/5] sm:aspect-[5/4] bg-[#F4E9DF] overflow-hidden">
        <Link to={`/product/${product.slug}`} className="block w-full h-full">
          <SareeImage
            src={product.primaryImage}
            alt={product.name}
            style={{ objectPosition: resolvedObjectPosition }}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </Link>

        {discountBadge && (
          <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3">{discountBadge}</div>
        )}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shadow-md transition-colors ${
            isWishlisted
              ? 'bg-[#800E30] text-white'
              : 'bg-white/95 text-[#800E30] hover:bg-[#FAEEE7]'
          }`}
          aria-label="Toggle wishlist"
        >
          <Heart className={`w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] ${isWishlisted ? 'fill-current' : ''}`} strokeWidth={1.85} />
        </button>

        {onQuickView && product.stockQuantity > 0 && (
          <button
            type="button"
            onClick={() => onQuickView(product)}
            className="hidden sm:inline-flex items-center gap-1.5 absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#292020]/82 text-white text-xs font-semibold opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity backdrop-blur-xs shadow-sm whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" /> Quick View
          </button>
        )}

        {product.stockQuantity <= 0 && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
            <span className="px-3.5 py-1 rounded-full bg-white text-[#800E30] text-xs font-bold shadow">
              Sold Out
            </span>
          </div>
        )}
      </div>

      <div className="p-2.5 sm:px-4.5 sm:pt-3.5 sm:pb-4 flex-1 flex flex-col justify-between gap-2 sm:gap-2.5">
        <div>
          <Link
            to={`/product/${product.slug}`}
            className="font-serif text-[13.5px] sm:text-[17.5px] font-bold text-[#292020] hover:text-[#800E30] line-clamp-2 leading-[1.3] min-h-[2.2rem] sm:min-h-[2.85rem]"
          >
            {product.name}
          </Link>
          <div className="sm:hidden text-[11px] font-medium text-[#75645E] truncate mt-0.5">
            {product.categoryName || product.fabricType}
          </div>
        </div>

        <div className="mt-auto pt-0.5 sm:pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-2.5">
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2 min-w-0">
            <span className="font-bold text-[16px] sm:text-[21px] text-[#800E30] tabular-nums leading-none">
              {formatINR(product.sellingPrice)}
            </span>
            {product.regularPrice > product.sellingPrice && (
              <span className="text-[11.5px] sm:text-[13.5px] text-[#9C848B] line-through tabular-nums leading-none">
                {formatINR(product.regularPrice)}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={product.stockQuantity <= 0}
            onClick={() => addToCart(product.id, 1)}
            className="w-full sm:w-auto justify-center bg-[#800E30] hover:bg-[#650B26] text-white rounded-[9px] h-9 sm:h-10.5 px-3 sm:px-4.5 text-[12.5px] sm:text-[14.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-[0_3px_9px_rgba(110,15,45,0.22)] hover:-translate-y-0.5 transition-all disabled:opacity-40"
          >
            <ShoppingBag className="w-3.5 h-3.5 sm:hidden" strokeWidth={2.1} />
            <ShoppingCart className="hidden sm:inline w-4 h-4" strokeWidth={2.1} />
            <span className="sm:hidden">Add to Cart</span>
            <span className="hidden sm:inline">Add</span>
          </button>
        </div>
      </div>
    </div>
  );
};
