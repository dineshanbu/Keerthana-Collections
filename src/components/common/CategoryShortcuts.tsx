import React from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getSareeImagePosition, SAREE_ASSETS, SareeImage } from './BrandElements';

const SEEDED_ASSETS = new Set(Object.values(SAREE_ASSETS));

export function resolveShortcutImage(cat: { slug: string; imageUrl?: string | null }): string {
  if (cat.imageUrl && !SEEDED_ASSETS.has(cat.imageUrl)) return cat.imageUrl;
  const s = cat.slug.toLowerCase();
  if (s.includes('banarasi')) return SAREE_ASSETS.banarasiMaroon;
  if (s.includes('kanchipuram')) return SAREE_ASSETS.kanchipuramZari;
  if (s.includes('paithani')) return SAREE_ASSETS.paithaniPeacock;
  if (s.includes('chanderi')) return SAREE_ASSETS.catChanderi;
  if (s.includes('tussar')) return SAREE_ASSETS.catTussar;
  return cat.imageUrl || SAREE_ASSETS.heroBridal;
}

export const CategoryShortcuts: React.FC<{
  activeSlug?: string;
  onSelectCategory?: (slug: string) => void;
  onViewAllCategories?: () => void;
  className?: string;
}> = ({ activeSlug = '', onSelectCategory, onViewAllCategories, className = '' }) => {
  const { categories } = useApp();
  const activeCategories = categories.filter((c) => c.isActive !== false && !c.isArchived);

  const renderTile = (
    key: string,
    label: string,
    slug: string,
    imageUrl: string,
    selected: boolean
  ) => {
    const inner = (
      <div className="flex flex-col items-center gap-1.5 w-[66px] shrink-0 select-none">
        <div
          className={`w-14 h-14 rounded-full overflow-hidden border transition-all bg-[#F6ECE7] ${
            selected
              ? 'border-[#800E30] ring-2 ring-[#800E30] ring-offset-1 ring-offset-[#FFF9F6]'
              : 'border-[#E5D1BA]'
          }`}
        >
          <SareeImage
            src={imageUrl}
            alt={label}
            priority
            style={{ objectPosition: getSareeImagePosition(imageUrl) }}
            className="w-full h-full object-cover"
          />
        </div>
        <span
          className={`text-[12px] leading-[1.2] text-center line-clamp-2 ${
            selected ? 'font-semibold text-[#800E30]' : 'font-medium text-[#292020]'
          }`}
        >
          {label}
        </span>
      </div>
    );

    if (onSelectCategory) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onSelectCategory(slug)}
          className="shrink-0 focus:outline-none"
        >
          {inner}
        </button>
      );
    }

    return (
      <Link key={key} to={slug ? `/category/${slug}` : '/sarees'} className="shrink-0">
        {inner}
      </Link>
    );
  };

  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar px-3 py-1 snap-x">
        {renderTile('all', 'All Sarees', '', SAREE_ASSETS.festiveStacked, activeSlug === '')}

        {activeCategories.map((cat) =>
          renderTile(
            String(cat.id),
            cat.name,
            cat.slug,
            resolveShortcutImage(cat),
            activeSlug.toLowerCase() === cat.slug.toLowerCase()
          )
        )}

        {onViewAllCategories ? (
          <button
            type="button"
            onClick={onViewAllCategories}
            className="flex flex-col items-center gap-1.5 w-[66px] shrink-0 select-none"
          >
            <div className="w-14 h-14 rounded-full border border-[#E5D1BA] bg-[#FAEEE7] text-[#800E30] flex items-center justify-center">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <span className="text-[12px] leading-[1.2] text-center font-medium text-[#800E30]">
              View All
            </span>
          </button>
        ) : (
          <Link
            to="/sarees"
            className="flex flex-col items-center gap-1.5 w-[66px] shrink-0 select-none"
          >
            <div className="w-14 h-14 rounded-full border border-[#E5D1BA] bg-[#FAEEE7] text-[#800E30] flex items-center justify-center">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <span className="text-[12px] leading-[1.2] text-center font-medium text-[#800E30]">
              View All
            </span>
          </Link>
        )}
      </div>
    </div>
  );
};
