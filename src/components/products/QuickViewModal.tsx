import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Heart, Minus, Plus, ShoppingBag, Star, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Product } from '../../types';
import { ProductBadge, SareeImage } from '../common/BrandElements';

export const QuickViewModal: React.FC<{
  product: Product | null;
  onClose: () => void;
}> = ({ product, onClose }) => {
  const { addToCart, toggleWishlist, wishlistIds } = useApp();
  const [detailed, setDetailed] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState('');

  useEffect(() => {
    if (!product) {
      setDetailed(null);
      return;
    }
    setDetailed(product);
    setSelectedImage(product.images?.[0]?.imageUrl || product.primaryImage || null);
    setQuantity(1);
    setSelectedVariant('');
    let active = true;
    api
      .get(`/products/${product.slug}`)
      .then(({ data }) => {
        if (!active || !data?.success || !data.product) return;
        setDetailed(data.product);
        setSelectedImage(data.product.images?.[0]?.imageUrl || data.product.primaryImage || null);
        const firstVar = data.product.variants?.[0];
        if (firstVar) {
          setSelectedVariant(`${firstVar.sareeLength} • ${firstVar.blouseOption}`);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [product]);

  if (!product) return null;
  const activeProduct = detailed || product;
  const wishlisted = wishlistIds.has(activeProduct.id);
  const images = activeProduct.images?.length
    ? activeProduct.images
    : activeProduct.primaryImage
    ? [{ id: 0, productId: activeProduct.id, imageUrl: activeProduct.primaryImage, mediaType: 'image' as const, sortOrder: 0, isPrimary: true }]
    : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-[#FFF9F6] rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-[#E9E1DB] shadow-2xl grid grid-cols-1 md:grid-cols-12"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:col-span-6 p-4 bg-[#FBF2EC] flex flex-col gap-3">
          <div className="aspect-square bg-[#F6ECE7] rounded-xl overflow-hidden relative border border-[#E9E1DB]">
            {images.find((i) => i.imageUrl === selectedImage)?.mediaType === 'video' ? (
              <video
                key={selectedImage}
                src={selectedImage || undefined}
                controls
                playsInline
                preload="metadata"
                className="w-full h-full object-contain"
              />
            ) : (
              <SareeImage
                src={selectedImage || activeProduct.primaryImage}
                alt={activeProduct.name}
                className="w-full h-full object-cover object-top"
              />
            )}
            <div className="absolute top-3 left-3">
              <ProductBadge badge={activeProduct.badge} />
            </div>
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={`${img.id}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(img.imageUrl)}
                  className={`w-16 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                    selectedImage === img.imageUrl ? 'border-[#7A0E2E]' : 'border-[#E9E1DB]'
                  }`}
                >
                  {img.mediaType === 'video' ? (
                    <span className="flex items-center justify-center h-full text-[10px] font-semibold text-[#7A0E2E] bg-white">
                      ▶ Video
                    </span>
                  ) : (
                    <SareeImage src={img.imageUrl} alt={activeProduct.name} />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="md:col-span-6 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B68030]">
                {activeProduct.fabricType} • SKU {activeProduct.sku}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-[#7A0E2E] hover:bg-[#F8E7E3]"
                aria-label="Close quick view"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="font-serif text-2xl font-semibold text-[#7A0E2E] leading-snug">
              {activeProduct.name}
            </h3>

            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-xl text-[#7A0E2E] tabular-nums">
                {formatINR(activeProduct.sellingPrice)}
              </span>
              {activeProduct.regularPrice > activeProduct.sellingPrice && (
                <span className="text-sm text-[#9C848B] line-through tabular-nums">
                  {formatINR(activeProduct.regularPrice)}
                </span>
              )}
              {activeProduct.discountPercent > 0 && (
                <span className="text-xs font-bold text-[#1F6E3D] bg-[#DDF1E2] px-2 py-0.5 rounded-full">
                  Save {activeProduct.discountPercent}%
                </span>
              )}
              {activeProduct.reviewCount ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B68030] ml-auto">
                  <Star className="w-3.5 h-3.5 fill-current" /> {activeProduct.averageRating} ({activeProduct.reviewCount})
                </span>
              ) : null}
            </div>

            <p className="text-xs text-[#5B4048] leading-relaxed">{activeProduct.shortDescription}</p>

            {activeProduct.variants && activeProduct.variants.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B4048]">Select Drape Option</div>
                <div className="flex flex-wrap gap-1.5">
                  {activeProduct.variants.map((v) => {
                    const label = `${v.sareeLength} • ${v.blouseOption}`;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(label)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                          selectedVariant === label
                            ? 'bg-[#F8E7E3] border-[#7A0E2E] text-[#7A0E2E] font-semibold'
                            : 'bg-white border-[#DFD2CA] text-[#4B3138]'
                        }`}
                      >
                        {v.sareeLength} {v.priceDelta > 0 ? `(+${formatINR(v.priceDelta)})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-[#3B232A]">
              <div className="rounded-lg bg-white border border-[#EFE6DF] px-3 py-2">
                <span className="text-[#8C6D75] block text-[10px]">Weave</span>
                <strong className="font-semibold">{activeProduct.weaveType}</strong>
              </div>
              <div className="rounded-lg bg-white border border-[#EFE6DF] px-3 py-2">
                <span className="text-[#8C6D75] block text-[10px]">Color</span>
                <strong className="font-semibold inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[#D4C3BD]"
                    style={{ backgroundColor: activeProduct.colorHex || '#7A0E2E' }}
                  />
                  {activeProduct.color}
                </strong>
              </div>
              <div className="rounded-lg bg-white border border-[#EFE6DF] px-3 py-2">
                <span className="text-[#8C6D75] block text-[10px]">Blouse</span>
                <strong className="font-semibold">
                  {activeProduct.blouseAvailable ? `Included (${activeProduct.blouseLength})` : 'Not Included'}
                </strong>
              </div>
              <div className="rounded-lg bg-white border border-[#EFE6DF] px-3 py-2">
                <span className="text-[#8C6D75] block text-[10px]">Availability</span>
                <strong className={`font-semibold inline-flex items-center gap-1 ${activeProduct.stockQuantity > 0 ? 'text-[#1F6E3D]' : 'text-[#B3263A]'}`}>
                  <CheckCircle2 className="w-3 h-3" />{' '}
                  {activeProduct.stockQuantity > 0 ? `${activeProduct.stockQuantity} in stock` : 'Sold out'}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#EFE6DF]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center border border-[#DFD2CA] rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="px-2.5 py-2 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-3 text-xs font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, activeProduct.stockQuantity), q + 1))}
                  className="px-2.5 py-2 text-[#7A0E2E] hover:bg-[#F8E7E3]"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                disabled={activeProduct.stockQuantity <= 0}
                onClick={async () => {
                  await addToCart(activeProduct.id, quantity, selectedVariant || undefined);
                  onClose();
                }}
                className="flex-1 aarini-btn-primary py-2.5 px-4 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" /> Add to Bag
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(activeProduct.id)}
                className={`p-2.5 rounded-lg border ${
                  wishlisted
                    ? 'bg-[#7A0E2E] text-white border-[#7A0E2E]'
                    : 'bg-white text-[#7A0E2E] border-[#D9B7BE] hover:bg-[#F8E7E3]'
                }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
              </button>
            </div>
            <Link
              to={`/product/${activeProduct.slug}`}
              onClick={onClose}
              className="block text-center text-xs font-semibold text-[#7A0E2E] hover:underline pt-1"
            >
              View Full Product Details & Care Instructions →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
