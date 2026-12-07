import React from 'react';
import { Link } from 'react-router-dom';
import type { Product } from '../../types';
import { LotusMark } from '../common/BrandElements';
import { ProductCard } from './ProductCard';

export const ProductGrid: React.FC<{
  products: Product[];
  onQuickView?: (product: Product) => void;
  className?: string;
}> = ({ products, onQuickView, className = '' }) => (
  <div className={`grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-5 ${className}`}>
    {products.map((product) => (
      <ProductCard key={product.id} product={product} onQuickView={onQuickView} layout="grid" />
    ))}
  </div>
);

export const ProductGridSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 8,
  className = '',
}) => (
  <div className={`grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-5 ${className}`}>
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-[7px] sm:rounded-[10px] bg-white border border-[#E9DCD4] overflow-hidden"
      >
        <div className="aspect-[4/5] aarini-skeleton" />
        <div className="p-2 sm:p-3 space-y-1.5">
          <div className="h-3 w-1/2 rounded aarini-skeleton" />
          <div className="h-3.5 w-5/6 rounded aarini-skeleton" />
          <div className="flex items-center justify-between pt-1">
            <div className="h-4 w-16 rounded aarini-skeleton" />
            <div className="h-8 w-8 rounded-[7px] aarini-skeleton" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const EmptyStateCard: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, actionTo, onAction }) => (
  <div className="rounded-xl bg-white border border-[#E5D1BA] p-6 sm:p-10 text-center space-y-3">
    <LotusMark className="w-8 h-5 mx-auto" />
    <h3 className="text-[18px] sm:font-serif sm:text-2xl font-semibold text-[#800E30]">{title}</h3>
    <p className="text-[13px] sm:text-sm text-[#6B535A] max-w-md mx-auto">{description}</p>
    {actionLabel && (
      <div className="pt-1">
        {onAction ? (
          <button type="button" onClick={onAction} className="aarini-btn-primary px-5 py-2.5 text-[14px] font-semibold">
            {actionLabel}
          </button>
        ) : actionTo ? (
          <Link to={actionTo} className="aarini-btn-primary inline-flex px-5 py-2.5 text-[14px] font-semibold">
            {actionLabel}
          </Link>
        ) : null}
      </div>
    )}
  </div>
);
