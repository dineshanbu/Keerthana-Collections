import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Instagram,
  Quote,
  Sparkles,
  Star,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import type { Product } from '../../types';
import { StoreLayout } from '../../components/layout/StoreLayout';
import {
  CornerLotusArt,
  DiamondGemIcon,
  DualLotusIcon,
  GiftRibbonIcon,
  HandloomWeaveIcon,
  LotusMark,
  SAREE_ASSETS,
  SareeImage,
  SectionHeading,
  TrustIndicatorsBar,
  WhatsAppIcon,
  getInstagramHref,
  getSareeImagePosition,
  getWhatsAppHref,
} from '../../components/common/BrandElements';
import { ProductCard } from '../../components/products/ProductCard';
import { QuickViewModal } from '../../components/products/QuickViewModal';

export const HomePage: React.FC = () => {
  const { settings, banners, categories, testimonials } = useApp();
  const [featured, setFeatured] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [heroIdx, setHeroIdx] = useState(0);
  const [testStartIdx, setTestStartIdx] = useState(0);
  const [previewRevision, setPreviewRevision] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const isPreview =
      new URLSearchParams(window.location.search).get('previewDraft') === '1' ||
      window.name === 'aarini_preview_frame';
    if (!isPreview) return;
    const ch = new BroadcastChannel('aarini_catalog_preview');
    ch.onmessage = () => setPreviewRevision((r) => r + 1);
    return () => ch.close();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.get('/products', { params: { featured: 'true', limit: 8 } }),
      api.get('/products', { params: { newArrival: 'true', sort: 'newest', limit: 8 } }),
    ])
      .then(([featRes, newRes]) => {
        if (!active) return;
        const featList: Product[] = featRes.data?.products || [];
        const newList: Product[] = newRes.data?.products || [];
        setFeatured(featList.slice(0, 4));
        const featIds = new Set(featList.slice(0, 4).map((p) => p.id));
        const uniqueNew = newList.filter((p) => !featIds.has(p.id));
        setNewArrivals((uniqueNew.length >= 4 ? uniqueNew : newList).slice(0, 4));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [previewRevision]);

  const liveHeroBanners = banners.filter((b) => b.placement === 'hero' && b.status === 'Live');
  const heroSlides =
    liveHeroBanners.length > 0
      ? liveHeroBanners
      : [
          {
            id: 0,
            title: settings.tagline,
            subtitle: settings.heroSubtitle,
            eyebrow: 'TRADITION • ELEGANCE • TIMELESS',
            ctaLabel: 'Explore Sarees',
            ctaLink: '/sarees',
            imageUrl: SAREE_ASSETS.heroBridal,
          },
        ];
  const activeHero = heroSlides[heroIdx % heroSlides.length] || heroSlides[0];

  const livePromoBanner = banners.find((b) => b.placement === 'promo' && b.status === 'Live');
  const promoTitle = livePromoBanner?.title || settings.promoTitle;
  const promoSubtitle = livePromoBanner?.subtitle || settings.promoSubtitle;
  const promoEyebrow = livePromoBanner?.eyebrow || 'FESTIVE CELEBRATION OFFER';
  const promoCtaLabel = livePromoBanner?.ctaLabel || settings.promoCtaLabel || 'Shop Festive Sarees';
  const promoCtaLink = livePromoBanner?.ctaLink || settings.promoCtaLink || '/sarees?occasion=Festive';
  const promoImageUrl =
    (livePromoBanner?.imageUrl &&
    livePromoBanner.imageUrl !== SAREE_ASSETS.kanchipuramZari
      ? livePromoBanner.imageUrl
      : settings.promoImageUrl) || SAREE_ASSETS.festiveStacked;

  const benefits =
    settings.brandBenefits && settings.brandBenefits.length > 0
      ? settings.brandBenefits
      : [
          { title: 'Handpicked Weaves', desc: 'Curated directly with care' },
          { title: 'Premium Quality', desc: 'Authentic & long-lasting silk' },
          { title: 'Traditional Craft', desc: "From India's finest looms" },
          { title: 'Perfect for Gifting', desc: 'Muslin keepsake packaging' },
        ];
  const benefitIcons = [
    <DualLotusIcon className="w-11 h-11" />,
    <DiamondGemIcon className="w-11 h-11" />,
    <HandloomWeaveIcon className="w-11 h-11" color="#800E30" />,
    <GiftRibbonIcon className="w-11 h-11" />,
  ];

  const visibleTestimonials =
    testimonials.length <= 3
      ? testimonials
      : Array.from({ length: 3 }).map((_, i) => testimonials[(testStartIdx + i) % testimonials.length]);

  const whatsappHref = getWhatsAppHref(settings.whatsappNumber, settings.contactPhone);
  const instagramHref = getInstagramHref(settings.socialInstagram);

  const displayedCategories = categories
    .filter((c) => c.showOnHomepage !== false)
    .slice(0, 6);
  const categoryGridCols =
    displayedCategories.length >= 6
      ? 'lg:grid-cols-6'
      : displayedCategories.length === 5
      ? 'lg:grid-cols-5'
      : 'lg:grid-cols-4';

  const heroImageUrl =
    !activeHero.imageUrl || activeHero.imageUrl === SAREE_ASSETS.heroBridal
      ? SAREE_ASSETS.heroCloseup
      : activeHero.imageUrl;

  const seededAssetUrls = new Set(Object.values(SAREE_ASSETS));
  const resolveCategoryImage = (cat: { slug: string; imageUrl?: string | null }) => {
    if (cat.imageUrl && !seededAssetUrls.has(cat.imageUrl)) return cat.imageUrl;
    const s = cat.slug.toLowerCase();
    if (s.includes('banarasi')) return SAREE_ASSETS.heroCloseup;
    if (s.includes('kanchipuram')) return SAREE_ASSETS.kanchipuramZari;
    if (s.includes('paithani')) return SAREE_ASSETS.paithaniPeacock;
    if (s.includes('chanderi')) return SAREE_ASSETS.catChanderi;
    if (s.includes('tussar')) return SAREE_ASSETS.catTussar;
    return cat.imageUrl || SAREE_ASSETS.banarasiMaroon;
  };

  return (
    <StoreLayout fullFooter>
      {/* 1. Seamless Full-Width Hero Banner with Integrated Trust Indicators */}
      <section
        id="aarini-hero-banner"
        className="relative w-full overflow-hidden border-b border-[#EBD9CF] bg-[#FCF7F2]"
      >
        {/* Mobile Hero Lifestyle Image on Top (prevents head cropping on narrow screens) */}
        <div className="md:hidden relative h-80 sm:h-88 w-full overflow-hidden">
          <img
            src={heroImageUrl}
            alt={activeHero.title}
            className="w-full h-full object-cover object-[76%_10%]"
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#FCF7F2] to-transparent" />
        </div>

        {/* Desktop Full-Width Seamless Background Composition */}
        <div className="hidden md:block absolute inset-0 pointer-events-none">
          <img
            src={heroImageUrl}
            alt={activeHero.title}
            className="w-full h-full object-cover object-[86%_10%]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, #FCF7F2 0%, #FCF7F2 28%, rgba(252,247,242,0.88) 40%, rgba(252,247,242,0.22) 52%, rgba(252,247,242,0) 64%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#FCF7F2]/50 to-transparent" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-12 pt-5 pb-12 md:py-16 lg:py-20">
          <div className="max-w-[720px] space-y-5">
            <div className="inline-flex items-center gap-3 text-xs sm:text-[13px] font-semibold tracking-[0.22em] uppercase text-[#9E6B24]">
              <span className="h-px w-8 bg-[#D4A15A]" />
              <span>{activeHero.eyebrow || 'TRADITION • ELEGANCE • TIMELESS'}</span>
            </div>

            <h1 className="font-serif text-[40px] sm:text-[54px] lg:text-[62px] font-bold text-[#800E30] leading-[1.05] tracking-tight max-w-[620px]">
              {activeHero.title}
            </h1>

            <p className="text-[16px] sm:text-[18px] text-[#4B3138] max-w-[540px] leading-relaxed">
              {activeHero.subtitle}. Authentic handloom Banarasi, Kanchipuram, Paithani, Chanderi &
              Tussar weaves direct from master artisans.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1.5">
              <Link
                to={activeHero.ctaLink || '/sarees'}
                className="aarini-btn-primary px-8 py-4 text-[15.5px] font-bold inline-flex items-center gap-2.5"
              >
                <span>{activeHero.ctaLabel || 'Explore Sarees'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/new-arrivals"
                className="aarini-btn-outline px-7 py-4 text-[15.5px] font-bold inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[#D4A15A]" />
                <span>New Arrivals</span>
              </Link>
            </div>

            {/* Trust Indicators integrated inside the Hero content area */}
            <TrustIndicatorsBar freeShippingThreshold={settings.freeShippingThreshold} variant="hero" />
          </div>
        </div>

        {/* Circular Carousel Arrows & Bottom Pagination Dots (when multiple banners exist) */}
        {heroSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length)}
              aria-label="Previous hero banner"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 border border-[#EBD9CF] text-[#800E30] hover:bg-[#FAEEE7] items-center justify-center shadow-md transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setHeroIdx((i) => (i + 1) % heroSlides.length)}
              aria-label="Next hero banner"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 border border-[#EBD9CF] text-[#800E30] hover:bg-[#FAEEE7] items-center justify-center shadow-md transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <div className="relative md:absolute md:bottom-4 md:left-1/2 md:-translate-x-1/2 z-20 flex items-center justify-center gap-2.5 pb-4 md:pb-0">
              {heroSlides.map((slide, idx) => (
                <button
                  key={slide.id || idx}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Banner ${idx + 1}`}
                  className={`w-2.5 h-2.5 rounded-full transition-all ${
                    idx === heroIdx % heroSlides.length
                      ? 'bg-[#800E30] scale-115'
                      : 'bg-[#800E30]/30 hover:bg-[#800E30]/55'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {/* 2. Shop by Category */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-12">
        <SectionHeading
          title="Shop by Category"
          action={
            <Link
              to="/sarees"
              className="text-[14.5px] font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1"
            >
              View All Sarees <ArrowRight className="w-4 h-4" />
            </Link>
          }
        />

        {displayedCategories.length === 0 ? (
          <div className="aarini-card p-8 text-center space-y-3 bg-[#FFFDFB]">
            <LotusMark className="w-9 h-6 mx-auto" />
            <h3 className="font-serif text-2xl font-semibold text-[#800E30]">Boutique Catalog Ready to Populate</h3>
            <p className="text-sm text-[#75645E] max-w-lg mx-auto">
              Visit the Admin Studio to add sarees and categories or load the optional 12-saree showcase.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <Link to="/sarees" className="aarini-btn-primary px-6 py-2.5 text-sm font-semibold">
                Explore Sarees
              </Link>
            </div>
          </div>
        ) : (
          <div className={`flex sm:grid sm:grid-cols-3 ${categoryGridCols} gap-4 sm:gap-5 overflow-x-auto pb-2 sm:pb-0 snap-x snap-mandatory`}>
            {displayedCategories.map((cat) => {
              const catImg = resolveCategoryImage(cat);
              return (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className="min-w-[195px] sm:min-w-0 snap-start rounded-[14px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_5px_16px_rgba(90,45,25,0.08)] hover:shadow-[0_12px_26px_rgba(90,45,25,0.14)] hover:-translate-y-1 hover:border-[#D4B08C] transition-all duration-200 overflow-hidden group text-center flex flex-col"
                >
                  <div className="aspect-[1/1] bg-[#F6ECE7] overflow-hidden">
                    <SareeImage
                      src={catImg}
                      alt={cat.name}
                      style={{ objectPosition: getSareeImagePosition(catImg) }}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="py-3.5 sm:py-4 px-3 flex-1 flex items-center justify-center">
                    <span className="font-serif text-[18px] sm:text-[19.5px] font-bold tracking-tight text-[#800E30] group-hover:text-[#650B26] leading-snug">
                      {cat.name}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Festive Promotional Banner (Left Stacked Sarees -> Right Maroon Content) */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pb-10 sm:pb-12">
        <div className="relative overflow-hidden rounded-[14px] bg-[#650B26] text-white border border-[#7E1635] aarini-banner-shadow min-h-[300px] sm:min-h-[350px] flex flex-col md:flex-row items-stretch">
          {/* Mobile top image */}
          <div className="md:hidden h-52 w-full relative overflow-hidden">
            <img
              src={promoImageUrl}
              alt={promoTitle}
              className="w-full h-full object-cover object-center brightness-105"
            />
            <div className="absolute inset-x-0 bottom-0 h-18 bg-gradient-to-t from-[#650B26] to-transparent" />
          </div>

          {/* Desktop left photography with smooth gradient transition to deep maroon on right */}
          <div className="hidden md:block absolute inset-y-0 left-0 w-[64%] pointer-events-none">
            <img
              src={promoImageUrl}
              alt={promoTitle}
              className="w-full h-full object-cover object-left brightness-105 contrast-[1.03]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(101,11,38,0) 0%, rgba(101,11,38,0.03) 44%, rgba(101,11,38,0.82) 72%, #650B26 95%)',
              }}
            />
          </div>

          {/* Subtle gold floral line art on far-right edge */}
          <div className="hidden lg:block absolute -right-4 -bottom-6 opacity-40 pointer-events-none">
            <CornerLotusArt className="w-64 h-64" color="#F6E1B7" />
          </div>

          {/* Right-aligned promotional copy */}
          <div className="relative z-10 md:ml-auto md:w-[50%] px-6 sm:px-10 lg:px-14 py-9 sm:py-12 flex flex-col justify-center space-y-4">
            <div className="inline-flex items-center gap-2 text-xs sm:text-[13px] font-semibold uppercase tracking-[0.22em] text-[#F6E1B7]">
              <Sparkles className="w-4 h-4 text-[#D4A15A]" />
              <span>{promoEyebrow}</span>
            </div>
            <h2 className="font-serif text-[34px] sm:text-[42px] lg:text-[46px] font-bold text-white leading-[1.08]">
              {promoTitle}
            </h2>
            <p className="text-[15.5px] sm:text-[17px] text-[#F8E7E3]/95 max-w-md leading-relaxed">
              {promoSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to={promoCtaLink}
                className="px-8 py-4 rounded-[8px] bg-[#F6E1B7] text-[#650B26] font-bold text-[15.5px] hover:bg-[#edd29b] transition-colors inline-flex items-center gap-2 shadow-sm"
              >
                <span>{promoCtaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              {settings.promoCode && (
                <span className="px-4 py-3.5 rounded-[8px] border border-[#F6E1B7]/40 bg-white/10 text-xs sm:text-[13.5px] font-semibold text-[#F6E1B7]">
                  Code: <strong className="tracking-wider">{settings.promoCode}</strong>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Featured Sarees */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pb-10 sm:pb-12">
        <SectionHeading
          title="Featured Sarees"
          action={
            <Link
              to="/sarees"
              className="text-[14.5px] font-semibold text-[#800E30] hover:underline inline-flex items-center gap-1"
            >
              Explore All <ArrowRight className="w-4 h-4" />
            </Link>
          }
        />

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] overflow-hidden">
                <div className="aspect-[5/4] aarini-skeleton" />
                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="h-4 w-5/6 rounded aarini-skeleton" />
                  <div className="h-5 w-1/2 rounded aarini-skeleton" />
                </div>
              </div>
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
            {['Banarasi Silk', 'Kanchipuram Zari', 'Yeola Paithani', 'Chanderi Blush'].map((slot) => (
              <div key={slot} className="rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] overflow-hidden">
                <div className="aspect-[5/4]">
                  <SareeImage emptyPlaceholder alt={slot} />
                </div>
                <div className="p-4 sm:p-5 space-y-1.5">
                  <div className="text-xs text-[#9A857C]">Awaiting Catalog Entry</div>
                  <div className="font-serif text-lg font-semibold text-[#800E30]">{slot}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
            {featured.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onQuickView={setQuickView}
              />
            ))}
          </div>
        )}
      </section>

      {/* 5. Brand Benefits Strip */}
      <section className="relative bg-[#FAEEE7] border-y border-[#EBD9CF] py-9 sm:py-11 overflow-hidden">
        <div className="hidden lg:block absolute -left-8 -bottom-8 opacity-40 pointer-events-none">
          <CornerLotusArt className="w-48 h-48" color="#D4A15A" />
        </div>
        <div className="hidden lg:block absolute -right-8 -top-8 opacity-40 pointer-events-none rotate-180">
          <CornerLotusArt className="w-48 h-48" color="#D4A15A" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x divide-[#DEC3B5]">
          {benefits.slice(0, 4).map((b, idx) => (
            <div key={b.title} className="flex flex-col items-center text-center px-3 sm:px-6 space-y-2.5">
              <div className="h-12 flex items-center justify-center">
                {benefitIcons[idx % benefitIcons.length]}
              </div>
              <div className="font-sans text-[17.5px] sm:text-[19px] font-bold text-[#292020] tracking-tight">
                {b.title}
              </div>
              <p className="text-[14px] text-[#6A5751] max-w-[230px] leading-snug">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Full-Width New Arrivals Banner with Wide Flowing Gold SVG Curve */}
      <section className="relative w-full bg-[#FCF7F2] border-b border-[#EBD9CF] overflow-hidden">
        <div className="hidden lg:block absolute -left-10 -bottom-10 opacity-35 pointer-events-none">
          <CornerLotusArt className="w-52 h-52" color="#D4A15A" />
        </div>

        {/* Desktop Right Lifestyle Photo + Wide Flowing Gold Ribbon Curve */}
        <div className="hidden md:block absolute inset-y-0 right-0 w-[68%] pointer-events-none">
          <img
            src={SAREE_ASSETS.newArrivalsCloseup}
            alt="New Arrivals Lifestyle Silk Saree"
            className="w-full h-full object-cover object-[58%_14%]"
          />
          <svg
            viewBox="0 0 320 440"
            preserveAspectRatio="none"
            className="absolute inset-y-0 -left-1 h-full w-56 lg:w-76 pointer-events-none"
            aria-hidden="true"
          >
            {/* Outer warm cream sweep */}
            <path
              d="M 0 0 L 210 0 C 125 140, 260 285, 110 440 L 0 440 Z"
              fill="#FCF7F2"
            />
            {/* Wide soft gold shaded ribbon fill + metallic rim */}
            <path
              d="M 210 0 C 125 140, 260 285, 110 440 L 82 440 C 230 285, 96 140, 182 0 Z"
              fill="url(#aariniGoldRibbon)"
              opacity="0.92"
            />
            <path
              d="M 210 0 C 125 140, 260 285, 110 440"
              fill="none"
              stroke="#B88335"
              strokeWidth="2.5"
              opacity="0.55"
            />
            <defs>
              <linearGradient id="aariniGoldRibbon" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#E6C37E" />
                <stop offset="50%" stopColor="#D4A15A" />
                <stop offset="100%" stopColor="#C18D3E" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-12 py-16 sm:py-20 lg:py-24">
          <div className="md:w-[44%] space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs sm:text-[13px] font-semibold uppercase tracking-[0.22em] text-[#9E6B24]">
              <span className="h-px w-8 bg-[#D4A15A]" />
              <span>JUST LANDED</span>
            </div>
            <h2 className="font-serif text-[38px] sm:text-[50px] font-bold text-[#800E30] leading-[1.06]">
              {settings.newArrivalsBannerTitle || 'New Arrivals'}
            </h2>
            <p className="text-[16px] sm:text-[17.5px] text-[#4B3138] max-w-md leading-relaxed">
              {settings.newArrivalsBannerSubtitle ||
                'Fresh handloom designs, timeless silk weaves, and everyday elegance straight from master looms.'}
            </p>
            <div className="pt-2">
              <Link
                to="/new-arrivals"
                className="aarini-btn-primary inline-flex items-center gap-2.5 px-8 py-4 text-[15.5px] font-bold"
              >
                <span>Explore New Arrivals</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Mobile lifestyle photo + curved gold wave */}
        <div className="md:hidden relative h-72 w-full overflow-hidden">
          <svg
            viewBox="0 0 400 38"
            preserveAspectRatio="none"
            className="absolute top-0 inset-x-0 w-full h-10 z-10 pointer-events-none"
            aria-hidden="true"
          >
            <path d="M0 0 L400 0 L400 18 Q200 42 0 14 Z" fill="#FCF7F2" />
            <path d="M0 14 Q200 42 400 18" fill="none" stroke="#D4A15A" strokeWidth="5" />
          </svg>
          <img
            src={SAREE_ASSETS.newArrivalsCloseup}
            alt="New Arrivals Lifestyle Silk Saree"
            className="w-full h-full object-cover object-[58%_14%]"
          />
        </div>
      </section>

      {/* New Arrivals Product Listing (matching Classic Elegant Cards) */}
      {newArrivals.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
            {newArrivals.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onQuickView={setQuickView}
              />
            ))}
          </div>
        </section>
      )}

      {/* 7. The Aarini Story (Open Horizontal Highlight Icons, No Mini Boxes) */}
      <section className="bg-[#FAEEE7]/75 border-y border-[#EBD9CF] py-11 sm:py-13">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-[14px] overflow-hidden border border-[#E6CFC3] aarini-banner-shadow aspect-[4/3]">
              <img
                src={settings.storyImageUrl || SAREE_ASSETS.banarasiMaroon}
                alt="Close-up handloom Banarasi woven silk saree"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <LotusMark className="w-10 h-6.5" color="#D4A15A" />
            <h2 className="font-serif text-[32px] sm:text-[38px] font-bold text-[#800E30] leading-tight">
              {settings.storyTitle}
            </h2>
            <p className="text-[15.5px] sm:text-[16.5px] text-[#3F2930] leading-[1.7] max-w-2xl">
              {settings.storyBody}
            </p>

            <div className="grid grid-cols-3 gap-5 pt-1 pb-1 max-w-xl">
              {[
                {
                  icon: <Award className="w-10 h-10 text-[#800E30]" strokeWidth={1.65} />,
                  label: 'Master Weavers',
                },
                {
                  icon: <HandloomWeaveIcon className="w-10 h-10" color="#800E30" />,
                  label: 'Authentic Weaves',
                },
                {
                  icon: <Sparkles className="w-10 h-10 text-[#D4A15A]" strokeWidth={1.65} />,
                  label: 'Bespoke Craft',
                },
              ].map((item) => (
                <div key={item.label} className="flex flex-col items-center text-center gap-3">
                  {item.icon}
                  <span className="text-[13.5px] sm:text-[14.5px] font-bold text-[#292020]">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <Link
                to="/about-us"
                className="aarini-btn-outline inline-flex items-center gap-2.5 px-7 py-3.5 text-[15px] font-bold"
              >
                <span>Know More About Us</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Customer Testimonials & Let's Stay Connected */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 pt-10 sm:pt-12 space-y-10 sm:space-y-12">
        {testimonials.length > 0 && (
          <div>
            <SectionHeading
              title="Loved by Our Customers"
              action={
                testimonials.length > 3 ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setTestStartIdx((i) => (i - 1 + testimonials.length) % testimonials.length)
                      }
                      className="p-2 rounded-full border border-[#DEC9C3] bg-white text-[#800E30] hover:bg-[#FAEEE7] shadow-2xs"
                      aria-label="Previous testimonials"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestStartIdx((i) => (i + 1) % testimonials.length)}
                      className="p-2 rounded-full border border-[#DEC9C3] bg-white text-[#800E30] hover:bg-[#FAEEE7] shadow-2xs"
                      aria-label="Next testimonials"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                ) : undefined
              }
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
              {visibleTestimonials.map((t) => (
                <div
                  key={t.id}
                  className="rounded-[15px] bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_5px_16px_rgba(90,45,25,0.08)] hover:shadow-[0_10px_24px_rgba(90,45,25,0.12)] transition-all p-5 sm:p-6 h-full flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1 text-[#D4A15A]">
                        {Array.from({ length: t.rating }).map((_, idx) => (
                          <Star key={idx} className="w-5 h-5 fill-current" />
                        ))}
                      </div>
                      <Quote className="w-8 h-8 text-[#C89646]/85 shrink-0" strokeWidth={1.7} />
                    </div>
                    <p className="text-[14.5px] sm:text-[15px] text-[#352026] italic leading-[1.65]">
                      “{t.quote}”
                    </p>
                  </div>
                  <div className="text-[14px] font-bold text-[#800E30] pt-3 border-t border-[#EFE3D9]">
                    — {t.customerName}{' '}
                    {t.city ? (
                      <span className="text-[#75645E] font-medium text-[13px]">| {t.city}</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 9. Let's Stay Connected Banner */}
        <div className="rounded-[15px] overflow-hidden bg-gradient-to-r from-[#730C2B] via-[#800E30] to-[#5E0922] text-white p-6 sm:p-9 aarini-banner-shadow relative border border-[#8E1E3F]">
          <div className="hidden md:block absolute -right-8 -bottom-10 opacity-28 pointer-events-none">
            <CornerLotusArt className="w-56 h-56" color="#F6E1B7" />
          </div>
          <div className="hidden md:block absolute -left-10 -top-10 opacity-18 pointer-events-none rotate-180">
            <CornerLotusArt className="w-44 h-44" color="#F6E1B7" />
          </div>
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-center gap-5 max-w-xl">
              <LotusMark className="w-14 h-10 shrink-0 hidden sm:block" color="#F6E1B7" />
              <div className="space-y-1.5">
                <h3 className="font-serif text-[28px] sm:text-[34px] font-bold text-white leading-tight">
                  Let's Stay Connected
                </h3>
                <p className="text-[14.5px] sm:text-[16px] text-[#F8E7E3]/92 leading-relaxed">
                  Discover our latest collections and get personalised shopping assistance.
                </p>
              </div>
            </div>

            {(whatsappHref || instagramHref) && (
              <div className="flex flex-wrap items-center gap-3.5 shrink-0">
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6.5 py-3.5 rounded-[9px] bg-[#1E9E52] hover:bg-[#178443] text-white text-[14.5px] sm:text-[15px] font-bold inline-flex items-center gap-2.5 shadow-md hover:-translate-y-0.5 transition-all"
                  >
                    <WhatsAppIcon className="w-5 h-5" />
                    <span>Chat on WhatsApp</span>
                  </a>
                )}
                {instagramHref && (
                  <a
                    href={instagramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-6.5 py-3.5 rounded-[9px] border-[1.5px] border-[#F6E1B7]/90 bg-white/8 hover:bg-[#F6E1B7] text-[#F6E1B7] hover:text-[#650B26] text-[14.5px] sm:text-[15px] font-bold inline-flex items-center gap-2.5 shadow-sm hover:-translate-y-0.5 transition-all"
                  >
                    <Instagram className="w-5 h-5" strokeWidth={1.9} />
                    <span>Follow Instagram</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <QuickViewModal product={quickView} onClose={() => setQuickView(null)} />
    </StoreLayout>
  );
};
