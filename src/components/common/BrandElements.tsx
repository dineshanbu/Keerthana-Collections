import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Headphones,
  Home,
  Hourglass,
  Image as ImageIcon,
  Leaf,
  Package,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
} from 'lucide-react';

export const SAREE_ASSETS = {
  heroBridal: '/src/assets/images/hero_aarini_bridal_1796243104267.jpg',
  heroCloseup: '/src/assets/images/hero_aarini_closeup.jpg',
  banarasiMaroon: '/src/assets/images/saree_banarasi_maroon_1796243106560.jpg',
  kanchipuramZari: '/src/assets/images/saree_kanchipuram_zari_1796243182832.jpg',
  paithaniPeacock: '/src/assets/images/saree_paithani_peacock_1796243183463.jpg',
  chanderiBlush: '/src/assets/images/saree_chanderi_blush_1796243184738.jpg',
  tussarGold: '/src/assets/images/saree_tussar_gold_1796243186007.jpg',
  catChanderi: '/src/assets/images/cat_chanderi_portrait.jpg',
  catTussar: '/src/assets/images/cat_tussar_portrait.jpg',
  festiveStacked: '/src/assets/images/festive_stacked_silks.jpg',
  newArrivalsLifestyle: '/src/assets/images/new_arrivals_lifestyle.jpg',
  newArrivalsCloseup: '/src/assets/images/new_arrivals_closeup.jpg',
};

/**
 * Returns optimal object-position for known saree photography so models and weaves
 * are framed cleanly without cropping faces or cutting off subjects at card edges.
 */
export function getSareeImagePosition(src?: string | null): string {
  if (!src) return '50% 25%';
  if (src.includes('hero_aarini_closeup')) return '78% 12%';
  if (src.includes('hero_aarini_bridal')) return '76% 12%';
  if (src.includes('cat_chanderi_portrait') || src.includes('cat_tussar_portrait')) return '50% 8%';
  if (src.includes('saree_kanchipuram_zari')) return '50% 8%';
  if (src.includes('saree_paithani_peacock')) return '50% 8%';
  if (src.includes('new_arrivals_closeup')) return '58% 14%';
  if (src.includes('new_arrivals_lifestyle')) return '76% 14%';
  return '50% 45%';
}

export const LotusMark: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-9 h-7',
  color = '#D4A15A',
}) => (
  <svg viewBox="0 0 64 42" fill="none" className={className} aria-hidden="true">
    <path
      d="M32 5C28 13 26 22 32 33C38 22 36 13 32 5Z"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 33C23 26 17 18 19 10C25 14 29 22 32 33Z"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 33C41 26 47 18 45 10C39 14 35 22 32 33Z"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 34C20 33 10 28 7 19C16 20 24 25 32 34Z"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M32 34C44 33 54 28 57 19C48 20 40 25 32 34Z"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M18 37C25 39 39 39 46 37" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const DualLotusIcon: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 48 40" fill="none" className={className} aria-hidden="true">
    <path d="M24 5C20 13 19 21 24 30C29 21 28 13 24 5Z" stroke="#800E30" strokeWidth="1.75" strokeLinejoin="round" />
    <path d="M24 30C16 24 11 17 13 10C18 13 21 20 24 30Z" stroke="#800E30" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M24 30C32 24 37 17 35 10C30 13 27 20 24 30Z" stroke="#800E30" strokeWidth="1.7" strokeLinejoin="round" />
    <path d="M24 31C14 30 7 25 4 17C11 18 18 23 24 31Z" stroke="#D4A15A" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M24 31C34 30 41 25 44 17C37 18 30 23 24 31Z" stroke="#D4A15A" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M13 35C19 37 29 37 35 35" stroke="#D4A15A" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const DiamondGemIcon: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <path d="M12 10H32L39 18L22 36L5 18L12 10Z" stroke="#800E30" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M5 18H39" stroke="#D4A15A" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M12 10L16 18L22 36L28 18L32 10" stroke="#D4A15A" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M22 4V7M9 6L11 8M35 6L33 8" stroke="#D4A15A" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const HandloomWeaveIcon: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-10 h-10',
  color = '#800E30',
}) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <rect x="7" y="8" width="30" height="28" rx="3.5" stroke={color} strokeWidth="1.75" />
    <path d="M13 8V36M19 8V36M25 8V36M31 8V36" stroke={color} strokeWidth="1.45" strokeLinecap="round" />
    <path d="M7 15H37M7 22H37M7 29H37" stroke="#D4A15A" strokeWidth="1.65" strokeLinecap="round" />
    <path d="M3.5 22C5.5 20 7.5 20 9.5 22M34.5 22C36.5 20 38.5 20 40.5 22" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const GiftRibbonIcon: React.FC<{ className?: string }> = ({ className = 'w-11 h-11' }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <rect x="7" y="16" width="30" height="6" rx="1.5" stroke="#800E30" strokeWidth="1.75" />
    <path d="M10 22V36C10 37.1 10.9 38 12 38H32C33.1 38 34 37.1 34 36V22" stroke="#800E30" strokeWidth="1.75" strokeLinejoin="round" />
    <path d="M22 16V38" stroke="#D4A15A" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M22 16C18 16 14 14 14 10.5C14 8.5 15.8 7 18 7C20.5 7 22 10.5 22 16Z" stroke="#D4A15A" strokeWidth="1.65" strokeLinejoin="round" />
    <path d="M22 16C26 16 30 14 30 10.5C30 8.5 28.2 7 26 7C23.5 7 22 10.5 22 16Z" stroke="#D4A15A" strokeWidth="1.65" strokeLinejoin="round" />
  </svg>
);

export const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.39 1.3-1.93 1.38-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.59.84 2.04.91 2.19.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.17-.31.38-.45.51-.15.15-.31.31-.13.61.18.3.8 1.32 1.72 2.14 1.18 1.05 2.17 1.38 2.47 1.53.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.73.81 2.03.96.3.15.5.22.57.34.07.12.07.7-.17 1.38z" />
  </svg>
);

const DUMMY_PHONES = new Set(['9876543210', '919876543210', '1234567890', '911234567890', '0123456789']);

export function getWhatsAppHref(
  rawNumber?: string | null,
  fallbackNumber?: string | null,
  message = 'Hi Keerthana Collections, I would like to know more about your saree collections.'
): string | null {
  const candidates = [rawNumber, fallbackNumber];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const digits = String(candidate).replace(/[^\d]/g, '');
    if (digits.length < 10 || digits.length > 15) continue;
    if (/^(\d)\1+$/.test(digits) || DUMMY_PHONES.has(digits)) continue;
    const normalized = digits.length === 10 && /^[6-9]/.test(digits) ? `91${digits}` : digits;
    if (DUMMY_PHONES.has(normalized)) continue;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
  }
  return null;
}

export function getInstagramHref(rawUrl?: string | null): string | null {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return null;
  return /^https:\/\/(www\.)?instagram\.com\/[a-zA-Z0-9._-]+/i.test(cleaned) ? cleaned : null;
}

export const AariniLogo: React.FC<{
  variant?: 'light' | 'dark';
  subtitle?: string;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ variant = 'light', subtitle, compact = false, size }) => {
  const isDark = variant === 'dark';
  const resolved = size || (compact ? 'md' : 'lg');
  const markBoxCls =
    resolved === 'sm'
      ? 'w-9 h-8'
      : resolved === 'md'
      ? 'w-11 h-9'
      : resolved === 'xl'
      ? 'w-11 h-9 sm:w-14 sm:h-11'
      : 'w-11 h-9 sm:w-12 sm:h-10';
  const textCls =
    resolved === 'sm'
      ? 'text-[15.5px]'
      : resolved === 'md'
      ? 'text-[18px] sm:text-[20px]'
      : resolved === 'xl'
      ? 'text-[17px] sm:text-[25px]'
      : 'text-[18px] sm:text-[22px]';
  const curveCls =
    resolved === 'sm'
      ? 'w-24 h-1.5 mt-0.5'
      : resolved === 'md'
      ? 'w-28 sm:w-36 h-1.5 mt-0.5'
      : resolved === 'xl'
      ? 'w-28 sm:w-44 h-1.5 mt-0.5'
      : 'w-28 sm:w-40 h-1.5 mt-0.5';

  return (
    <div className="inline-flex items-center gap-2 sm:gap-3 shrink-0 select-none">
      <div
        className={`relative shrink-0 rounded-xl flex items-center justify-center p-1 border transition-colors ${markBoxCls} ${
          isDark
            ? 'bg-[#3C0717]/90 border-[#D4A15A]/45 shadow-[0_4px_14px_rgba(0,0,0,0.3)]'
            : 'bg-gradient-to-br from-[#800E30] to-[#56071F] border-[#D4A15A]/55 shadow-[0_6px_16px_rgba(128,14,48,0.18)]'
        }`}
      >
        <img
          src="/assets/brand/keerthana-logo.png"
          alt="Keerthana Collections emblem"
          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
        />
      </div>
      <div className="leading-none">
        <div
          className={`brand-logo-text font-serif font-bold tracking-tight whitespace-nowrap ${textCls} ${
            isDark ? 'text-white' : 'text-[#800E30]'
          }`}
        >
          Keerthana Collections
        </div>
        <svg viewBox="0 0 120 7" className={curveCls} aria-hidden="true">
          <path
            d="M2 5C35 1 85 1 118 5"
            stroke={isDark ? '#E8BE6E' : '#D4A15A'}
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        {subtitle && (
          <div className={`text-xs mt-1.5 ${isDark ? 'text-[#F6E1B7]/90' : 'text-[#75645E]'}`}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};

export const KeerthanaLogo = AariniLogo;

export const SectionHeading: React.FC<{
  title: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, action, className = '' }) => (
  <div className={`relative flex flex-col items-center justify-center mb-6 sm:mb-7 ${className}`}>
    <LotusMark className="w-10 h-6.5 mb-1.5" color="#D4A15A" />
    <div className="w-full relative flex items-center justify-center">
      <div className="flex items-center justify-center gap-4 sm:gap-7 w-full max-w-3xl">
        <span className="flex-1 h-[1.5px] bg-gradient-to-r from-transparent via-[#D4A15A]/75 to-[#D4A15A]/95 max-w-[260px]" />
        <h2
          className="font-serif font-bold text-[#800E30] text-center tracking-tight leading-tight shrink-0"
          style={{ fontSize: 'clamp(1.75rem, 2.25vw, 2.25rem)' }}
        >
          {title}
        </h2>
        <span className="flex-1 h-[1.5px] bg-gradient-to-l from-transparent via-[#D4A15A]/75 to-[#D4A15A]/95 max-w-[260px]" />
      </div>
      {action && (
        <div className="hidden md:block absolute right-0 top-1/2 -translate-y-1/2">{action}</div>
      )}
    </div>
    {action && <div className="md:hidden mt-2">{action}</div>}
  </div>
);

export const CornerLotusArt: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-28 h-28',
  color = '#D4A15A',
}) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    className={`pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    <path
      d="M95 110C75 95 62 72 60 35C78 52 92 78 95 110Z"
      stroke={color}
      strokeWidth="1.25"
      opacity="0.45"
    />
    <path
      d="M95 110C82 82 85 52 105 28C108 58 104 88 95 110Z"
      stroke={color}
      strokeWidth="1.25"
      opacity="0.4"
    />
    <path
      d="M95 110C65 102 42 86 24 62C52 68 78 85 95 110Z"
      stroke={color}
      strokeWidth="1.25"
      opacity="0.38"
    />
    <path
      d="M95 110C60 112 34 106 14 92C44 90 72 96 95 110Z"
      stroke={color}
      strokeWidth="1.15"
      opacity="0.32"
    />
  </svg>
);

export const PaymentMethodLogos: React.FC = () => (
  <div className="flex flex-wrap items-center gap-2.5" aria-label="Supported payment methods">
    <span className="h-8 w-[54px] rounded-md bg-white border border-white/30 flex items-center justify-center shadow-xs" title="Visa">
      <svg viewBox="0 0 46 15" className="h-3.5 w-auto" aria-label="Visa">
        <text x="1" y="13" fill="#1A1F71" fontFamily="Arial, sans-serif" fontWeight="900" fontStyle="italic" fontSize="14">VISA</text>
      </svg>
    </span>
    <span className="h-8 w-[48px] rounded-md bg-white border border-white/30 flex items-center justify-center shadow-xs" title="Mastercard">
      <svg viewBox="0 0 32 20" className="h-4.5 w-auto" aria-label="Mastercard">
        <circle cx="11" cy="10" r="7.5" fill="#EB001B" />
        <circle cx="21" cy="10" r="7.5" fill="#F79E1B" fillOpacity="0.88" />
      </svg>
    </span>
    <span className="h-8 px-2.5 rounded-md bg-white border border-white/30 flex items-center justify-center shadow-xs" title="Razorpay">
      <svg viewBox="0 0 72 16" className="h-3.5 w-auto" aria-label="Razorpay">
        <path d="M5 13L9 2H13L9 13H5Z" fill="#072654" />
        <path d="M10 10L13 2H16L12 13L10 10Z" fill="#3395FF" />
        <text x="19" y="12.5" fill="#072654" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="10.5">Razorpay</text>
      </svg>
    </span>
    <span className="h-8 w-[54px] rounded-md bg-white border border-white/30 flex items-center justify-center shadow-xs" title="UPI">
      <svg viewBox="0 0 44 16" className="h-3.5 w-auto" aria-label="UPI">
        <text x="1" y="12.5" fill="#3B3B3B" fontFamily="Arial, sans-serif" fontWeight="800" fontStyle="italic" fontSize="11.5">UPI</text>
        <path d="M31 3L36 8L31 13V3Z" fill="#097939" />
        <path d="M35 3L40 8L35 13V3Z" fill="#F47920" />
      </svg>
    </span>
  </div>
);

export const PageBanner: React.FC<{
  eyebrow?: string;
  title: string;
  subtitle?: string;
  imageUrl?: string;
  breadcrumb?: { label: string; to?: string }[];
  align?: 'center' | 'left';
  compactMobile?: boolean;
}> = ({
  eyebrow,
  title,
  subtitle,
  imageUrl = SAREE_ASSETS.banarasiMaroon,
  breadcrumb,
  align = 'center',
  compactMobile = false,
}) => (
  <section className="relative overflow-hidden border-b border-[#EBD9CF] bg-gradient-to-r from-[#FAEEE7] via-[#FCF7F2] to-[#F4E2D6]">
    <div
      className="hidden md:block absolute right-0 top-0 bottom-0 w-[34%] overflow-hidden pointer-events-none"
      style={{ clipPath: 'polygon(18% 0, 100% 0, 100% 100%, 0% 100%)' }}
    >
      <img
        src={imageUrl}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover opacity-90"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#FCF7F2] via-[#FCF7F2]/35 to-transparent" />
    </div>

    <div className="hidden lg:block absolute -left-8 -bottom-8 opacity-40 pointer-events-none">
      <CornerLotusArt className="w-40 h-40" color="#D4A15A" />
    </div>

    <div
      className={`relative max-w-[1360px] mx-auto px-4 sm:px-6 ${
        compactMobile ? 'py-3 sm:py-8' : 'py-4 sm:py-8'
      } ${align === 'left' ? 'text-left' : 'text-center'}`}
    >
      {breadcrumb && breadcrumb.length > 0 && (
        <nav
          aria-label="Breadcrumb"
          className={`flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-[#75645E] ${
            compactMobile ? 'mb-1 sm:mb-1.5' : 'mb-1.5'
          } ${align === 'left' ? 'justify-start' : 'justify-center'}`}
        >
          {breadcrumb.map((item, idx) => (
            <React.Fragment key={item.label}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#B59A93]" />}
              {item.to ? (
                <Link to={item.to} className="inline-flex items-center gap-1 hover:text-[#800E30]">
                  {idx === 0 && <Home className="w-3.5 h-3.5" />}
                  <span>{item.label}</span>
                </Link>
              ) : (
                <span className="font-semibold text-[#800E30]">{item.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}
      {eyebrow && (
        <div
          className={`inline-flex items-center gap-2.5 sm:gap-3 text-[10.5px] sm:text-xs font-semibold tracking-[0.2em] text-[#75645E] uppercase mb-1 ${
            align === 'left' ? '' : 'justify-center'
          }`}
        >
          {align === 'center' && <span className="h-px w-6 sm:w-8 bg-[#D4A15A]" />}
          <span>{eyebrow}</span>
          <span className="h-px w-6 sm:w-8 bg-[#D4A15A]" />
        </div>
      )}
      <h1
        className={`font-serif font-bold text-[#800E30] leading-tight ${
          compactMobile ? 'text-[22px] sm:text-[42px]' : 'text-[25px] sm:text-[42px]'
        }`}
      >
        {title}
      </h1>
      {subtitle && (
        <p
          className={`text-[#5B4048] max-w-2xl ${align === 'left' ? '' : 'mx-auto'} ${
            compactMobile
              ? 'mt-0.5 sm:mt-1.5 text-[12px] sm:text-[15px] line-clamp-1 sm:line-clamp-none'
              : 'mt-1 sm:mt-1.5 text-[13px] sm:text-[15px] line-clamp-2 sm:line-clamp-none'
          }`}
        >
          {subtitle}
        </p>
      )}
      <div
        className={`flex items-center gap-2 ${
          compactMobile ? 'hidden sm:flex mt-2.5' : 'mt-1.5 sm:mt-2.5'
        } ${align === 'left' ? 'justify-start' : 'justify-center'}`}
      >
        {align === 'center' && <span className="h-px w-8 sm:w-10 bg-[#D4A15A]/75" />}
        <LotusMark className="w-5 h-3.5 sm:w-6 sm:h-4" color="#D4A15A" />
        <span className="h-px w-10 sm:w-12 bg-[#D4A15A]/75" />
      </div>
    </div>
  </section>
);

export const TrustIndicatorsBar: React.FC<{
  freeShippingThreshold?: number;
  variant?: 'strip' | 'cards' | 'hero' | 'compact';
}> = ({ freeShippingThreshold = 2500, variant = 'cards' }) => {
  const items = [
    {
      icon: <Truck className="w-7 h-7 sm:w-[30px] sm:h-[30px] text-[#800E30]" strokeWidth={1.65} />,
      title: 'Free Shipping',
      desc: `Above ₹${Number(freeShippingThreshold).toLocaleString('en-IN')}`,
    },
    {
      icon: <RotateCcw className="w-7 h-7 sm:w-[30px] sm:h-[30px] text-[#800E30]" strokeWidth={1.65} />,
      title: 'Easy Returns',
      desc: 'Within 7 Days',
    },
    {
      icon: <ShieldCheck className="w-7 h-7 sm:w-[30px] sm:h-[30px] text-[#800E30]" strokeWidth={1.65} />,
      title: 'Authentic Silk',
      desc: '100% Handwoven',
    },
    {
      icon: <Headphones className="w-7 h-7 sm:w-[30px] sm:h-[30px] text-[#800E30]" strokeWidth={1.65} />,
      title: 'Dedicated Care',
      desc: 'Customer Support',
    },
  ];

  if (variant === 'hero') {
    return (
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-start justify-between gap-4 sm:gap-6 pt-5 border-t border-[#E6D1C5]/85">
        {items.map((item) => (
          <div key={item.title} className="flex items-start gap-2.5 shrink-0">
            <span className="mt-0.5 shrink-0">{item.icon}</span>
            <div className="leading-snug">
              <div className="text-[13.5px] sm:text-[14.5px] font-bold text-[#292020] whitespace-nowrap">
                {item.title}
              </div>
              <div className="text-xs sm:text-[12.5px] text-[#75645E] mt-0.5 whitespace-nowrap">
                {item.desc}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'strip') {
    return (
      <div className="bg-[#FFFDFB]/95 border-t border-[#EBD9CF]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {items.map((item) => (
            <div key={item.title} className="flex items-center gap-3">
              <span className="shrink-0">{item.icon}</span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-[#292020]">{item.title}</div>
                <div className="text-[11px] sm:text-xs text-[#75645E]">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        {items.map((item) => (
          <div
            key={item.title}
            className="rounded-lg bg-[#FFFDFB] border border-[#EBD9CF] px-2.5 py-2 flex items-center gap-2"
          >
            <span className="shrink-0 w-7 h-7 rounded-full bg-[#FAEEE7] flex items-center justify-center [&>svg]:w-4 [&>svg]:h-4">
              {item.icon}
            </span>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-[#292020] leading-tight truncate">{item.title}</div>
              <div className="text-[11px] text-[#75645E] leading-tight truncate">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
      {items.map((item) => (
        <div
          key={item.title}
          className="rounded-[12px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_4px_12px_rgba(90,45,25,0.06)] p-3.5 sm:p-4 flex flex-col lg:flex-row items-center text-center lg:text-left gap-2 lg:gap-3.5 h-full"
        >
          <span className="shrink-0 w-10 h-10 rounded-full bg-[#FAEEE7] border border-[#EAD4C4] flex items-center justify-center">
            {item.icon}
          </span>
          <div className="min-w-0">
            <div className="font-serif text-[13.5px] sm:text-[15.5px] font-bold text-[#800E30] leading-tight">
              {item.title}
            </div>
            <div className="text-[11px] sm:text-xs text-[#75645E] mt-0.5 leading-snug">{item.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
};

export const SareeImage: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  emptyPlaceholder?: boolean;
  priority?: boolean;
}> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  style,
  emptyPlaceholder = false,
  priority = false,
}) => {
  const [errored, setErrored] = useState(false);

  if (emptyPlaceholder || !src || errored) {
    return (
      <div className="w-full h-full bg-[#EFE7E2] flex flex-col items-center justify-center text-[#BBA9A1] p-4 select-none">
        <ImageIcon className="w-9 h-9 opacity-65 mb-1.5" strokeWidth={1.6} />
        <span className="text-[11px] text-[#9A857C] text-center line-clamp-1">{alt || 'Saree Preview'}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
      style={style}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
};

export const ProductBadge: React.FC<{ badge?: string | null }> = ({ badge }) => {
  if (!badge) return null;
  const key = badge.toLowerCase();
  if (key.includes('best')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAEEE7] text-[#800E30] border border-[#EBD0C8] shadow-xs whitespace-nowrap">
        <Crown className="w-3 h-3" /> {badge}
      </span>
    );
  }
  if (key.includes('new')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#DDF1E2] text-[#1F6E3D] border border-[#C3E5CC] shadow-xs whitespace-nowrap">
        <Leaf className="w-3 h-3" /> {badge}
      </span>
    );
  }
  if (key.includes('trend')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FFE6DC] text-[#A83A1C] border border-[#F5CBB9] shadow-xs whitespace-nowrap">
        <Flame className="w-3 h-3" /> {badge}
      </span>
    );
  }
  if (key.includes('limit')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F6E1B7] text-[#7A5413] border border-[#E7CB91] shadow-xs whitespace-nowrap">
        <Hourglass className="w-3 h-3" /> {badge}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAEEE7] text-[#800E30] whitespace-nowrap">
      <Sparkles className="w-3 h-3" /> {badge}
    </span>
  );
};

export const OrderStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();
  if (s.includes('deliver') && !s.includes('out for')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DDF1E2] text-[#1F6E3D] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  if (s.includes('confirm') || s.includes('paid')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DDF1E2] text-[#1F6E3D] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  if (s.includes('process') || s.includes('pending')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F6E1B7] text-[#7A5413] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  if (s.includes('pack')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E9DEF8] text-[#5A3594] whitespace-nowrap">
        <Package className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  if (s.includes('ship') || s.includes('out for')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E5EEFB] text-[#225194] whitespace-nowrap">
        <Truck className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  if (s.includes('cancel') || s.includes('fail') || s.includes('return')) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFE4E4] text-[#9E1C2D] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5" /> {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAEEE7] text-[#800E30] whitespace-nowrap">
      {status}
    </span>
  );
};
