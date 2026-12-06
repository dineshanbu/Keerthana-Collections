import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Home,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Tablet,
  Tag,
  X,
} from 'lucide-react';

export type StorefrontPreviewTarget = 'landing' | 'category' | 'subcategory' | 'catalog' | 'product';
export type StorefrontPreviewDevice = 'desktop' | 'tablet' | 'mobile';

interface RealStorefrontPreviewProps {
  open: boolean;
  onClose?: () => void;
  defaultTarget?: StorefrontPreviewTarget;
  categorySlug?: string;
  subcategorySlug?: string;
  productSlug?: string;
  categories?: { id: number; name: string; slug: string; parentId?: number | null }[];
  products?: { id: number; name: string; slug: string }[];
  revisionKey?: number;
  fullScreenDefault?: boolean;
  embedded?: boolean;
}

export function broadcastCatalogPreviewRefresh() {
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('aarini_catalog_preview');
    ch.postMessage('refresh');
    ch.close();
  }
}

export const RealStorefrontPreview: React.FC<RealStorefrontPreviewProps> = ({
  open,
  onClose,
  defaultTarget = 'category',
  categorySlug,
  subcategorySlug,
  productSlug,
  categories = [],
  products = [],
  revisionKey = 0,
  fullScreenDefault = false,
  embedded = false,
}) => {
  const [target, setTarget] = useState<StorefrontPreviewTarget>(defaultTarget);
  const [device, setDevice] = useState<StorefrontPreviewDevice>('desktop');
  const [fullScreen, setFullScreen] = useState(fullScreenDefault);
  const [selectedCatSlug, setSelectedCatSlug] = useState(categorySlug || '');
  const [selectedSubSlug, setSelectedSubSlug] = useState(subcategorySlug || '');
  const [selectedProdSlug, setSelectedProdSlug] = useState(productSlug || '');
  const [frameBust, setFrameBust] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setTarget(defaultTarget);
  }, [defaultTarget]);

  useEffect(() => {
    if (categorySlug) setSelectedCatSlug(categorySlug);
  }, [categorySlug]);

  useEffect(() => {
    if (subcategorySlug) setSelectedSubSlug(subcategorySlug);
  }, [subcategorySlug]);

  useEffect(() => {
    if (productSlug) setSelectedProdSlug(productSlug);
  }, [productSlug]);

  useEffect(() => {
    if (open) broadcastCatalogPreviewRefresh();
  }, [revisionKey, open]);

  if (!open) return null;

  const rootCats = categories.filter((c) => !c.parentId);
  const subCats = categories.filter((c) => Boolean(c.parentId));
  const effectiveCatSlug = selectedCatSlug || rootCats[0]?.slug || categories[0]?.slug || 'banarasi-silk';
  const effectiveSubSlug = selectedSubSlug || subCats[0]?.slug || effectiveCatSlug;
  const effectiveProdSlug = selectedProdSlug || products[0]?.slug || '';

  const basePath =
    target === 'landing'
      ? '/'
      : target === 'category'
      ? `/category/${effectiveCatSlug}`
      : target === 'subcategory'
      ? `/category/${effectiveSubSlug}`
      : target === 'product' && effectiveProdSlug
      ? `/product/${effectiveProdSlug}`
      : '/sarees';

  const previewUrl = `${basePath}?previewDraft=1&_r=${frameBust}`;
  const liveUrl = basePath;

  const frameWidth =
    device === 'mobile'
      ? 'w-[390px] max-w-full mx-auto rounded-[28px] border-[7px] border-[#2D181E] shadow-2xl h-[700px]'
      : device === 'tablet'
      ? 'w-[768px] max-w-full mx-auto rounded-2xl border-2 border-[#C8B2A6] shadow-xl h-[700px]'
      : 'w-full rounded-xl border border-[#E5D1BA] shadow-sm h-[700px]';

  const content = (
    <div className="bg-[#FFF9F6] rounded-2xl border border-[#E5D1BA] overflow-hidden flex flex-col">
      {/* Top Preview Toolbar */}
      <div className="px-4 py-3 bg-[#FFFBF6] border-b border-[#E5D1BA] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-serif text-base font-bold text-[#7A0E2E]">
            <Eye className="w-4 h-4 text-[#D4A353]" /> Real-Time Storefront Preview
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-[#DDF1E2] text-[#1F6E3D]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1F6E3D] animate-pulse" /> Draft Overlay Active
          </span>
        </div>

        {/* View Target Pills */}
        <div className="flex flex-wrap items-center gap-1 bg-[#FDF4EF] border border-[#EEDAD0] rounded-xl p-1 text-[11px]">
          {(
            [
              { k: 'landing', label: 'Home / Landing', icon: <Home className="w-3 h-3" /> },
              { k: 'category', label: 'Category Page', icon: <Tag className="w-3 h-3" /> },
              { k: 'subcategory', label: 'Subcategory', icon: <Tag className="w-3 h-3" /> },
              { k: 'catalog', label: 'Product Listing', icon: <LayoutGrid className="w-3 h-3" /> },
              { k: 'product', label: 'Product Details', icon: <ShoppingBag className="w-3 h-3" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.k}
              type="button"
              onClick={() => setTarget(item.k)}
              className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 transition-colors ${
                target === item.k ? 'bg-[#7A0E2E] text-white' : 'text-[#5B4048] hover:text-[#7A0E2E]'
              }`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>

        {/* Target Selector & Devices */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {target === 'category' && categories.length > 0 && (
            <select
              value={effectiveCatSlug}
              onChange={(e) => setSelectedCatSlug(e.target.value)}
              className="aarini-input text-[11px] py-1 px-2 w-auto bg-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {target === 'subcategory' && subCats.length > 0 && (
            <select
              value={effectiveSubSlug}
              onChange={(e) => setSelectedSubSlug(e.target.value)}
              className="aarini-input text-[11px] py-1 px-2 w-auto bg-white"
            >
              {subCats.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {target === 'product' && products.length > 0 && (
            <select
              value={effectiveProdSlug}
              onChange={(e) => setSelectedProdSlug(e.target.value)}
              className="aarini-input text-[11px] py-1 px-2 w-auto max-w-[180px] bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <div className="inline-flex rounded-lg bg-[#FDF4EF] border border-[#EEDAD0] p-0.5">
            {(
              [
                ['desktop', Monitor, 'Desktop'],
                ['tablet', Tablet, 'Tablet'],
                ['mobile', Smartphone, 'Mobile'],
              ] as const
            ).map(([k, Icon, title]) => (
              <button
                key={k}
                type="button"
                title={title}
                onClick={() => setDevice(k)}
                className={`p-1.5 rounded-md ${
                  device === k ? 'bg-white text-[#7A0E2E] shadow-2xs' : 'text-[#6B535A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              broadcastCatalogPreviewRefresh();
              setFrameBust((x) => x + 1);
            }}
            className="aarini-btn-outline p-1.5 bg-white"
            title="Reload preview"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFullScreen((f) => !f)}
            className="aarini-btn-outline px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 bg-white"
          >
            {fullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {fullScreen ? 'Exit' : 'Full Screen'}
          </button>

          <a
            href={liveUrl}
            target="_blank"
            rel="noreferrer"
            className="aarini-btn-outline px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 bg-white"
          >
            <ExternalLink className="w-3 h-3" /> Open Live Site
          </a>

          {onClose && !embedded && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#7A0E2E] hover:bg-[#FAEEE7]"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Real E-Commerce Storefront Iframe */}
      <div className="p-3 bg-[#F6ECE6] overflow-x-auto">
        <div className={`${frameWidth} bg-white overflow-hidden transition-all duration-200`}>
          <iframe
            ref={iframeRef}
            name="aarini_preview_frame"
            title="Keerthana Collections Live Storefront Preview"
            src={previewUrl}
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );

  if (fullScreen || !embedded) {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs p-2 sm:p-5 overflow-y-auto flex items-start justify-center">
        <div className="w-full max-w-[1440px] my-auto">{content}</div>
      </div>
    );
  }

  return content;
};
