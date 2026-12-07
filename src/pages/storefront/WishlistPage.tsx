import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import { LotusMark, PageBanner, SAREE_ASSETS } from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductGridSkeleton } from '../../components/products/ProductGrid';

export const WishlistPage: React.FC = () => {
  const { user, authReady, wishlistIds, refreshWishlist, showToast } = useApp();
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
      <div className="hidden md:block">
        <PageBanner
          eyebrow="SAVED TREASURES"
          title="My Wishlist"
          subtitle="Keep track of your favorite heirloom silk weaves — synced live across your session"
          imageUrl={SAREE_ASSETS.chanderiBlush}
        />
      </div>

      <div className="md:hidden px-3 pt-3 pb-2 bg-[#FCF7F2] border-b border-[#EFE3DB] flex items-center justify-between gap-2">
        <h1 className="text-[20px] font-semibold text-[#292020]">
          My Wishlist {items.length > 0 ? `(${items.length})` : ''}
        </h1>
        {!loading && items.length > 0 && (
          <button
            type="button"
            disabled={clearing}
            onClick={handleClearWishlist}
            className="text-xs font-semibold text-[#B3263A]"
          >
            {clearing ? 'Clearing...' : 'Clear All'}
          </button>
        )}
      </div>

      <div className="max-w-[1260px] mx-auto px-3 sm:px-6 py-4 sm:py-10">
        {!loading && items.length > 0 && (
          <div className="hidden md:flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="text-sm text-[#5B4048]">
              <strong className="text-[#7A0E2E]">{items.length}</strong> saved saree{items.length === 1 ? '' : 's'}
              {!user && (
                <span className="ml-2 text-xs text-[#8C6D75]">
                  •{' '}
                  <Link to="/login?redirect=/wishlist" className="underline text-[#7A0E2E]">
                    Sign in
                  </Link>{' '}
                  to sync across all devices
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
          <ProductGridSkeleton count={4} />
        ) : items.length === 0 ? (
          <div className="aarini-card p-8 sm:p-10 text-center space-y-3 max-w-lg mx-auto">
            <LotusMark className="w-9 h-6 mx-auto" />
            <Heart className="w-7 h-7 text-[#C94461] mx-auto" />
            <h2 className="text-[18px] sm:font-serif sm:text-2xl font-semibold text-[#800E30]">
              No Saved Sarees Yet
            </h2>
            <p className="text-[13px] sm:text-sm text-[#6B535A]">
              Tap the heart icon on any saree to save it dynamically to your wishlist.
            </p>
            <Link to="/sarees" className="aarini-btn-primary inline-flex px-6 py-2.5 text-[14px] font-semibold">
              Explore Sarees
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-5">
            {items.map(({ id, product }) => (
              <ProductCard key={id} product={product} layout="grid" />
            ))}
          </div>
        )}
      </div>
    </StoreLayout>
  );
};
