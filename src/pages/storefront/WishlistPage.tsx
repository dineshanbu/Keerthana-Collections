import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api, formatINR } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, ProductBadge, SAREE_ASSETS, SareeImage } from '../../components/common/BrandElements';

export const WishlistPage: React.FC = () => {
  const { user, authReady, wishlistIds, toggleWishlist, addToCart, refreshWishlist, showToast } = useApp();
  const [items, setItems] = useState<{ id: number; productId: number; product: Product }[]>([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);

  const loadWishlist = useCallback(() => {
    if (!authReady) return;
    setLoading(true);
    api
      .get('/wishlist')
      .then(({ data }) => {
        if (data?.success) setItems(data.items || []);
      })
      .catch(() => {
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [authReady]);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist, user?.id, wishlistIds.size]);

  const handleMoveToBag = async (product: Product) => {
    const ok = await addToCart(product.id, 1, undefined, true);
    if (ok) {
      await toggleWishlist(product.id);
      loadWishlist();
    }
  };

  const handleClearWishlist = async () => {
    setClearing(true);
    try {
      await api.delete('/wishlist');
      setItems([]);
      await refreshWishlist();
      showToast('Wishlist cleared.', 'info');
    } catch {
      showToast('Unable to clear wishlist.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <StoreLayout fullFooter>
      <PageBanner
        eyebrow="SAVED TREASURES"
        title="My Wishlist"
        subtitle="Keep track of your favorite heirloom silk weaves — synced live across your session"
        imageUrl={SAREE_ASSETS.chanderiBlush}
      />

      <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-10">
        {!loading && items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="text-sm text-[#5B4048]">
              <strong className="text-[#7A0E2E]">{items.length}</strong> saved saree{items.length === 1 ? '' : 's'}
              {!user && (
                <span className="ml-2 text-xs text-[#8C6D75]">
                  • <Link to="/login?redirect=/wishlist" className="underline text-[#7A0E2E]">Sign in</Link> to sync across all devices
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={clearing}
              onClick={handleClearWishlist}
              className="text-xs font-semibold text-[#B3263A] hover:underline disabled:opacity-50"
            >
              {clearing ? 'Clearing...' : 'Clear Wishlist'}
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aarini-card h-72 aarini-skeleton" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="aarini-card p-10 text-center space-y-3 max-w-lg mx-auto">
            <LotusMark className="w-9 h-6 mx-auto" />
            <Heart className="w-7 h-7 text-[#C94461] mx-auto" />
            <h2 className="font-serif text-2xl font-semibold text-[#7A0E2E]">No Saved Sarees Yet</h2>
            <p className="text-sm text-[#6B535A]">
              Tap the heart icon on any saree to save it dynamically to your wishlist.
            </p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-sm font-semibold">
              Explore Sarees
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {items.map(({ id, product }) => (
              <div key={id} className="aarini-card overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] bg-[#F6ECE7]">
                  <Link to={`/product/${product.slug}`} className="block w-full h-full">
                    <SareeImage src={product.primaryImage} alt={product.name} />
                  </Link>
                  <div className="absolute top-2.5 left-2.5 flex flex-col gap-1">
                    <ProductBadge badge={product.badge} />
                    {product.discountPercent > 0 && (
                      <span className="inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#7A0E2E] text-white tabular-nums">
                        {product.discountPercent}% OFF
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col space-y-2">
                  <Link
                    to={`/product/${product.slug}`}
                    className="font-serif text-base font-semibold text-[#2D181E] hover:text-[#7A0E2E] line-clamp-2"
                  >
                    {product.name}
                  </Link>
                  <div className="text-xs text-[#6B535A]">
                    {product.fabricType} • {product.color}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-bold text-base text-[#7A0E2E] tabular-nums">
                      {formatINR(product.sellingPrice)}
                    </span>
                    {product.regularPrice > product.sellingPrice && (
                      <span className="text-xs text-[#9C848B] line-through tabular-nums">
                        {formatINR(product.regularPrice)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium">
                    {product.stockQuantity > 0 ? (
                      <span className="text-[#1F6E3D]">In stock ({product.stockQuantity} available)</span>
                    ) : (
                      <span className="text-[#B3263A]">Currently sold out</span>
                    )}
                  </div>
                  <div className="mt-auto pt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={product.stockQuantity <= 0}
                      onClick={() => handleMoveToBag(product)}
                      className="flex-1 aarini-btn-primary py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Move to Bag
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleWishlist(product.id);
                        loadWishlist();
                      }}
                      className="px-2.5 rounded-lg border border-[#E9D5D8] text-[#B3263A] hover:bg-[#FFE4E4]"
                      aria-label="Remove from wishlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </StoreLayout>
  );
};
