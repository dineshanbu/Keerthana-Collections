import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Compass, ShieldCheck, Sparkles } from 'lucide-react';
import { StoreLayout } from '../../components/layout/StoreLayout';
import {
  CornerLotusArt,
  DiamondGemIcon,
  DualLotusIcon,
  GiftRibbonIcon,
  HandloomWeaveIcon,
  LotusMark,
  SAREE_ASSETS,
  SectionHeading,
  WhatsAppIcon,
  getWhatsAppHref,
} from '../../components/common/BrandElements';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';

interface CmsPageContent {
  slug: string;
  title: string;
  content: string;
}

export const AboutUsPage: React.FC = () => {
  const { settings } = useApp();
  const [cmsPage, setCmsPage] = useState<CmsPageContent | null>(null);

  useEffect(() => {
    let active = true;
    api
      .get('/content/pages/about-us')
      .then(({ data }) => {
        if (active && data?.success && data.page) setCmsPage(data.page);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroTitle = settings.aboutHeroTitle || cmsPage?.title || 'About Keerthana Collections';
  const heroSubtitle =
    settings.aboutHeroSubtitle ||
    'Celebrating the timeless beauty of Indian weaves with elegance, thoughtful curation, and enduring grace.';
  const heroImageUrl = settings.aboutHeroImageUrl || SAREE_ASSETS.chanderiBlush;
  const storyParagraphs = (cmsPage?.content || '').split(/\n\n+/).filter(Boolean);

  const benefits =
    settings.brandBenefits && settings.brandBenefits.length > 0
      ? settings.brandBenefits
      : [
          { title: 'Handpicked Collections', desc: 'Curated directly with care for graceful drapes' },
          { title: 'Premium Quality', desc: 'Finely inspected silk & cotton weaves' },
          { title: 'Traditional Craftsmanship', desc: 'Celebrating regional handloom weaving traditions' },
          { title: 'Dedicated Customer Care', desc: 'Attentive styling, packaging & delivery support' },
        ];

  const benefitIcons = [
    <DualLotusIcon className="w-10 h-10 sm:w-11 sm:h-11" />,
    <DiamondGemIcon className="w-10 h-10 sm:w-11 sm:h-11" />,
    <HandloomWeaveIcon className="w-10 h-10 sm:w-11 sm:h-11" color="#800E30" />,
    <GiftRibbonIcon className="w-10 h-10 sm:w-11 sm:h-11" />,
  ];

  const whatsappHref =
    settings.whatsappEnabled !== false
      ? getWhatsAppHref(
          settings.whatsappNumber,
          settings.contactPhone,
          'Hello Keerthana Collections, I would like assistance choosing a saree.'
        )
      : null;

  return (
    <StoreLayout fullFooter>
      {/* 1. Full-Width Boutique Hero Banner */}
      <section className="relative overflow-hidden border-b border-[#EBD9CF] bg-gradient-to-r from-[#FAEEE7] via-[#FCF7F2] to-[#F4E2D6]">
        <div
          className="hidden md:block absolute right-0 top-0 bottom-0 w-[44%] lg:w-[46%] overflow-hidden pointer-events-none"
          style={{ clipPath: 'polygon(14% 0, 100% 0, 100% 100%, 0% 100%)' }}
        >
          <img
            src={heroImageUrl}
            alt="Handwoven Keerthana Collections craftsmanship"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-92"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#FCF7F2] via-[#FCF7F2]/45 to-transparent" />
        </div>

        <div className="hidden lg:block absolute -left-8 -bottom-10 opacity-40 pointer-events-none">
          <CornerLotusArt className="w-44 h-44" color="#D4A15A" />
        </div>

        <div className="relative z-10 max-w-[1360px] mx-auto px-4 sm:px-8 py-10 sm:py-14 lg:py-16">
          <div className="md:w-[58%] lg:w-[54%] space-y-3.5 sm:space-y-4">
            <div className="inline-flex items-center gap-2.5 text-[11px] sm:text-xs font-semibold tracking-[0.22em] text-[#9E6B24] uppercase">
              <span className="h-px w-7 bg-[#D4A15A]" />
              <span>{settings.aboutHeroEyebrow || 'THE KEERTHANA HERITAGE'}</span>
            </div>

            <h1 className="font-serif text-[32px] sm:text-[46px] lg:text-[52px] font-bold text-[#800E30] leading-[1.08] tracking-tight">
              {heroTitle}
            </h1>

            <p className="text-[14.5px] sm:text-[17px] text-[#4B3138] leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>

            <div className="flex items-center gap-2.5 pt-1">
              <LotusMark className="w-6 h-4" color="#D4A15A" />
              <span className="h-px w-16 bg-gradient-to-r from-[#D4A15A] to-transparent" />
            </div>
          </div>
        </div>

        {/* Mobile Hero Visual */}
        <div className="md:hidden h-48 w-full relative overflow-hidden">
          <img
            src={heroImageUrl}
            alt="Keerthana Collections showcase"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#FCF7F2] to-transparent" />
        </div>
      </section>

      {/* 2. Two-Column Editorial Brand Story */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-8 py-10 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden shadow-[0_14px_34px_rgba(85,35,25,0.14)] ring-1 ring-[#D4A15A]/30 aspect-[4/3] sm:aspect-[5/4]">
              <img
                src={settings.storyImageUrl || SAREE_ASSETS.banarasiMaroon}
                alt="Handwoven silk zari detailing at Keerthana Collections"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4 sm:space-y-5">
            <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#9E6B24]">
              <LotusMark className="w-6 h-4" color="#D4A15A" />
              <span>{settings.aboutStoryLabel || 'OUR BRAND STORY'}</span>
            </div>

            <h2 className="font-serif text-[28px] sm:text-[38px] font-bold text-[#800E30] leading-tight">
              {settings.storyTitle || 'The Keerthana Collections Story'}
            </h2>

            <p className="text-[15px] sm:text-[16.5px] text-[#3B232A] leading-[1.78]">
              {settings.storyBody}
            </p>

            {storyParagraphs.length > 0 && (
              <div className="space-y-3 text-[14.5px] sm:text-[15.5px] text-[#5B4048] leading-[1.75] pt-1">
                {storyParagraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            )}

            <div className="pt-2">
              <div className="h-[2px] w-24 bg-gradient-to-r from-[#D4A15A] to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Our Mission & Our Vision */}
      {settings.aboutShowMissionVision !== false && (
        <section className="max-w-[1320px] mx-auto px-4 sm:px-8 pb-10 sm:pb-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
            <div className="rounded-2xl bg-[#FFFBF6] border border-[#E5D1BA] shadow-[0_6px_22px_rgba(90,45,25,0.07)] p-6 sm:p-8 flex flex-col gap-3.5 relative overflow-hidden">
              <div className="w-12 h-12 rounded-xl bg-[#FAEEE7] border border-[#E5C9BE] text-[#800E30] flex items-center justify-center shrink-0">
                <Compass className="w-6 h-6 text-[#800E30]" strokeWidth={1.75} />
              </div>
              <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#800E30]">
                {settings.aboutMissionTitle || 'Our Mission'}
              </h2>
              <p className="text-[14.5px] sm:text-[15.5px] text-[#4B3138] leading-relaxed">
                {settings.aboutMissionBody}
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#FAEEE7]/85 via-[#FCF7F2] to-[#FFFDFB] border border-[#E5D1BA] shadow-[0_6px_22px_rgba(90,45,25,0.07)] p-6 sm:p-8 flex flex-col gap-3.5 relative overflow-hidden">
              <div className="w-12 h-12 rounded-xl bg-white border border-[#E5C9BE] text-[#800E30] flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-[#B68030]" strokeWidth={1.75} />
              </div>
              <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#800E30]">
                {settings.aboutVisionTitle || 'Our Vision'}
              </h2>
              <p className="text-[14.5px] sm:text-[15.5px] text-[#4B3138] leading-relaxed">
                {settings.aboutVisionBody}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 4. Why Choose Keerthana Collections */}
      {settings.aboutShowBenefits !== false && (
        <section className="relative bg-[#FAEEE7] border-y border-[#EBD9CF] py-10 sm:py-14 overflow-hidden">
          <div className="hidden lg:block absolute -left-8 -bottom-8 opacity-35 pointer-events-none">
            <CornerLotusArt className="w-48 h-48" color="#D4A15A" />
          </div>
          <div className="hidden lg:block absolute -right-8 -top-8 opacity-35 pointer-events-none rotate-180">
            <CornerLotusArt className="w-48 h-48" color="#D4A15A" />
          </div>

          <div className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-8 space-y-6 sm:space-y-8">
            <SectionHeading title="Why Choose Keerthana Collections" />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
              {benefits.slice(0, 4).map((b, idx) => (
                <div
                  key={b.title}
                  className="rounded-2xl bg-[#FFFDFB] border border-[#E5D1BA] shadow-[0_6px_18px_rgba(90,45,25,0.07)] p-4 sm:p-6 flex flex-col items-center text-center space-y-2.5 sm:space-y-3"
                >
                  <div className="w-14 h-14 rounded-2xl bg-[#FAEEE7] border border-[#EBD2C7] flex items-center justify-center">
                    {benefitIcons[idx % benefitIcons.length]}
                  </div>
                  <h3 className="font-serif text-base sm:text-lg font-bold text-[#800E30] leading-snug">
                    {b.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5B4048] leading-relaxed">{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 5. Traditional Weaves and Craftsmanship (Alternating Editorial Section) */}
      {settings.aboutShowCraft !== false && (
        <section className="max-w-[1320px] mx-auto px-4 sm:px-8 py-10 sm:py-16">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
          >
            <div className="lg:col-span-6 order-2 lg:order-1 space-y-4 sm:space-y-5">
              <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#9E6B24]">
                <span className="h-px w-7 bg-[#D4A15A]" />
                <span>{settings.aboutCraftEyebrow || 'HERITAGE WEAVES & ARTISTRY'}</span>
              </div>

              <h2 className="font-serif text-[28px] sm:text-[38px] font-bold text-[#800E30] leading-tight">
                {settings.aboutCraftTitle || 'Traditional Weaves and Craftsmanship'}
              </h2>

              <p className="text-[15px] sm:text-[16.5px] text-[#3B232A] leading-[1.78]">
                {settings.aboutCraftBody}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1 text-xs font-semibold text-[#800E30]">
                {['Banarasi Zari', 'Kanchipuram Silk', 'Chanderi Weave', 'Tussar & Paithani'].map((tag) => (
                  <span
                    key={tag}
                    className="px-3.5 py-1.5 rounded-full bg-[#FAEEE7] border border-[#E5D1BA]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 order-1 lg:order-2">
              <div className="rounded-2xl overflow-hidden shadow-[0_14px_34px_rgba(85,35,25,0.14)] ring-1 ring-[#D4A15A]/30 aspect-[4/3]">
                <img
                  src={settings.aboutCraftImageUrl || SAREE_ASSETS.kanchipuramZari}
                  alt="Traditional Indian silk and zari craftsmanship"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </motion.div>
        </section>
      )}

      {/* 6. Our Promise + Luxury Maroon Gradient CTA Banner */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-8 pb-12 sm:pb-16 space-y-8 sm:space-y-10">
        {settings.aboutShowPromise !== false && (
          <div className="max-w-3xl mx-auto text-center space-y-3 py-2">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#FAEEE7] border border-[#E5D1BA] text-[#800E30] mx-auto">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-serif text-2xl sm:text-[32px] font-bold text-[#800E30]">
              {settings.aboutPromiseTitle || 'Our Promise'}
            </h2>
            <p className="text-[14.5px] sm:text-[16px] text-[#4B3138] leading-relaxed">
              {settings.aboutPromiseBody}
            </p>
          </div>
        )}

        <div className="relative rounded-[22px] overflow-hidden bg-gradient-to-r from-[#800E30] via-[#680926] to-[#4A0619] text-[#FCF7F2] px-6 py-10 sm:px-12 sm:py-14 shadow-[0_14px_34px_rgba(90,18,38,0.28)] border border-[#D4A15A]/35">
          <div className="hidden sm:block absolute -left-8 -bottom-8 opacity-20 pointer-events-none">
            <CornerLotusArt className="w-48 h-48" color="#F6E1B7" />
          </div>
          <div className="hidden sm:block absolute -right-8 -top-8 opacity-20 pointer-events-none rotate-180">
            <CornerLotusArt className="w-48 h-48" color="#F6E1B7" />
          </div>

          <div className="relative z-10 max-w-2xl mx-auto text-center space-y-4">
            <LotusMark className="w-9 h-6 mx-auto" color="#F6E1B7" />
            <h2 className="font-serif text-[26px] sm:text-[36px] font-bold text-white leading-tight">
              {settings.aboutCtaTitle || 'Explore Our Handpicked Saree Collections'}
            </h2>
            <p className="text-sm sm:text-base text-[#F8E7E3]/90 leading-relaxed">
              {settings.aboutCtaSubtitle ||
                'Discover festive silks, wedding heirlooms, and graceful everyday weaves curated for your special moments.'}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                to={settings.aboutCtaPrimaryLink || '/sarees'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#F6E1B7] hover:bg-[#FCF7F2] text-[#650B26] font-bold text-sm shadow-md transition-colors"
              >
                <span>{settings.aboutCtaPrimaryLabel || 'Explore Collections'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                to={settings.aboutCtaSecondaryLink || '/contact-us'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-[#F6E1B7]/55 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors"
              >
                <span>{settings.aboutCtaSecondaryLabel || 'Contact Us'}</span>
              </Link>

              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#1E9E52] hover:bg-[#178443] text-white font-semibold text-sm shadow-sm transition-colors"
                >
                  <WhatsAppIcon className="w-4.5 h-4.5" />
                  <span>WhatsApp Assistance</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    </StoreLayout>
  );
};
