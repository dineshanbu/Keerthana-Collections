import { count, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  banners,
  categories,
  contentPages,
  coupons,
  notificationTemplates,
  productImages,
  products,
  productVariants,
  siteSettings,
  testimonials,
} from '../../src/db/schema.ts';

export const GENERATED_SAREE_IMAGES = {
  heroBridal: '/src/assets/images/hero_aarini_bridal_1796243104267.jpg',
  banarasiMaroon: '/src/assets/images/saree_banarasi_maroon_1796243106560.jpg',
  kanchipuramZari: '/src/assets/images/saree_kanchipuram_zari_1796243182832.jpg',
  paithaniPeacock: '/src/assets/images/saree_paithani_peacock_1796243183463.jpg',
  chanderiBlush: '/src/assets/images/saree_chanderi_blush_1796243184738.jpg',
  tussarGold: '/src/assets/images/saree_tussar_gold_1796243186007.jpg',
};

export const DEFAULT_SITE_SETTINGS = {
  brandName: 'Keerthana Collections',
  tagline: 'Timeless Drapes for the Modern Woman',
  heroSubtitle: 'Elegant Sarees for Every Occasion',
  storyTitle: 'The Keerthana Collections Story',
  storyBody:
    'Keerthana Collections brings together the richness of Indian textiles, timeless craftsmanship, and contemporary style. We curate elegant, high-quality sarees that celebrate tradition, womanhood, and every special moment in your life.',
  storyImageUrl: GENERATED_SAREE_IMAGES.banarasiMaroon,
  contactPhone: '+91 98765 43210',
  whatsappNumber: '',
  whatsappEnabled: true,
  contactEmail: 'care@keerthanacollections.com',
  contactAddress: 'A-102, Lotus Enclave, Bannerghatta Road, Bengaluru, Karnataka – 560076',
  supportHours: 'Mon – Sat, 10:00 AM – 7:00 PM (IST)',
  freeShippingThreshold: 2500,
  standardShippingFee: 149,
  expressShippingFee: 99,
  sameDayShippingFee: 199,
  gstin: '29AAACA1234B1Z5',
  socialInstagram: 'https://instagram.com/keerthanacollections',
  socialFacebook: 'https://facebook.com/keerthanacollections',
  socialYoutube: 'https://youtube.com/@keerthanacollections',
  socialPinterest: 'https://pinterest.com/keerthanacollections',
  promoTitle: 'Festive Season Special',
  promoSubtitle: 'Up to 30% Off on Select Handwoven Silks',
  promoCode: 'KEERTHANA10',
  promoCtaLabel: 'Shop Festive Sarees',
  promoCtaLink: '/sarees?occasion=Festive',
  promoImageUrl: '/src/assets/images/festive_stacked_silks.jpg',
  announcementEnabled: true,
  announcementText:
    'Free Shipping on Orders Above ₹2,500  |  Easy Returns Within 7 Days  |  100% Authentic & Handpicked Sarees',
  newsletterTitle: 'Join the Keerthana Loom Circle',
  newsletterSubtitle:
    'Receive private invitations to new arrivals, festive offers, and handloom care previews.',
  newArrivalsBannerTitle: 'New Arrivals',
  newArrivalsBannerSubtitle:
    'Fresh handloom designs, timeless silk weaves, and everyday elegance straight from master looms.',
  brandBenefits: [
    { title: 'Handpicked Collections', desc: 'Curated directly with care for graceful drapes' },
    { title: 'Premium Quality', desc: 'Finely inspected silk & cotton weaves' },
    { title: 'Traditional Craftsmanship', desc: 'Celebrating regional handloom weaving traditions' },
    { title: 'Dedicated Customer Care', desc: 'Attentive styling, packaging & delivery support' },
  ],
  aboutHeroEyebrow: 'THE KEERTHANA HERITAGE',
  aboutHeroTitle: 'About Keerthana Collections',
  aboutHeroSubtitle:
    'Celebrating the timeless beauty of Indian weaves with elegance, thoughtful curation, and enduring grace.',
  aboutHeroImageUrl: GENERATED_SAREE_IMAGES.chanderiBlush,
  aboutStoryLabel: 'OUR BRAND STORY',
  aboutMissionTitle: 'Our Mission',
  aboutMissionBody:
    'To bring thoughtfully curated, authentic Indian sarees to modern wardrobes while honoring the weavers, artistry, and cultural nuances behind every handpicked drape.',
  aboutVisionTitle: 'Our Vision',
  aboutVisionBody:
    'To be a trusted destination where traditional textiles meet contemporary refinement — creating heirloom pieces designed to be cherished across occasions and generations.',
  aboutCraftEyebrow: 'HERITAGE WEAVES & ARTISTRY',
  aboutCraftTitle: 'Traditional Weaves and Craftsmanship',
  aboutCraftBody:
    'From richly brocaded Banarasi silk and temple-bordered Kanchipuram drapes to airy Chanderi, Paithani, and luminous Tussar weaves, each saree is chosen for balanced drape, fine zari detailing, and tactile comfort.',
  aboutCraftImageUrl: GENERATED_SAREE_IMAGES.kanchipuramZari,
  aboutPromiseTitle: 'Our Promise',
  aboutPromiseBody:
    'Every order is carefully quality-checked, folded with care, and dispatched with clear communication from boutique desk to doorstep.',
  aboutCtaTitle: 'Explore Our Handpicked Saree Collections',
  aboutCtaSubtitle:
    'Discover festive silks, wedding heirlooms, and graceful everyday weaves curated for your special moments.',
  aboutCtaPrimaryLabel: 'Explore Collections',
  aboutCtaPrimaryLink: '/sarees',
  aboutCtaSecondaryLabel: 'Contact Us',
  aboutCtaSecondaryLink: '/contact-us',
  aboutShowMissionVision: true,
  aboutShowBenefits: true,
  aboutShowCraft: true,
  aboutShowPromise: true,
  googleClientId: '',
};

export async function ensureBaselineContent() {
  const existingSetting = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.settingKey, 'general'))
    .limit(1);

  if (existingSetting.length === 0) {
    await db.insert(siteSettings).values({
      settingKey: 'general',
      settingValue: DEFAULT_SITE_SETTINGS,
    });
  }

  const defaultPages = [
    {
      slug: 'about-us',
      title: 'About Keerthana Collections',
      content:
        'Founded in Bengaluru with master weaving clusters across Varanasi, Kanchipuram, Yeola, Chanderi, and Bhagalpur, Keerthana Collections celebrates the living heritage of Indian handloom.\n\nEvery saree in our boutique is personally inspected for Silk Mark purity, real zari craftsmanship, graceful fall, and enduring comfort — designed to be cherished across generations.',
    },
    {
      slug: 'faqs',
      title: 'Frequently Asked Questions',
      content:
        'Q: Are Keerthana Collections sarees handloom and Silk Mark certified?\nA: Yes. All pure silk Banarasi, Kanchipuram, Paithani, and Tussar weaves carry weaver authenticity assurance and optional Silk Mark verification.\n\nQ: Do your sarees include an unstitched blouse piece?\nA: Yes, each saree includes a coordinated 0.8m–1.0m unstitched blouse fabric unless explicitly noted otherwise.\n\nQ: Can I request fall, pico, or custom blouse stitching?\nA: You may upload blouse measurements or tailoring notes right during checkout.\n\nQ: How long does delivery take across India?\nA: Standard insured delivery arrives within 4–6 business days; Express courier arrives within 2–3 business days.',
    },
    {
      slug: 'shipping-policy',
      title: 'Shipping & Delivery Policy',
      content:
        'All orders above ₹2,500 qualify for complimentary insured Standard Delivery across India.\n\nOrders are carefully pressed, wrapped in breathable unbleached muslin cloth, and sealed in moisture-resistant Keerthana signature keepsake boxes within 24–48 business hours.\n\nYou will receive live courier tracking updates by Email, SMS, and inside your Keerthana Account Dashboard.',
    },
    {
      slug: 'return-refund-policy',
      title: 'Returns, Exchanges & Refund Policy',
      content:
        'We offer a hassle-free 7-day return or exchange window from the date of delivery for unworn, unwashed sarees with intact tags and original packaging.\n\nCustomized fall/pico or tailored blouse orders are eligible for store credit or alteration support in case of manufacturing defects.\n\nOnce returned items pass quality inspection at our Bengaluru studio, refunds are initiated within 3–5 business days to your original payment method.',
    },
    {
      slug: 'privacy-policy',
      title: 'Privacy Policy',
      content:
        'Keerthana Collections respects your privacy. Personal details including shipping addresses, contact numbers, and order records are encrypted and strictly used for order fulfillment, customer support, and requested updates.\n\nOnline payments are securely processed via Razorpay with industry-standard HMAC verification; we never store raw card numbers or CVV codes on our servers.',
    },
    {
      slug: 'terms-and-conditions',
      title: 'Terms & Conditions',
      content:
        'By accessing or purchasing from Keerthana Collections, you agree to our transparent pricing, GST invoicing, and handloom care guidelines.\n\nSubtle variations in weave slub or zari tone are hallmarks of authentic handloom artistry rather than defects.',
    },
  ];

  const existingPages = await db.select({ slug: contentPages.slug }).from(contentPages);
  const existingPageSlugs = new Set(existingPages.map((p) => p.slug));
  for (const p of defaultPages) {
    if (existingPageSlugs.has(p.slug)) continue;
    await db
      .insert(contentPages)
      .values({
        slug: p.slug,
        title: p.title,
        content: p.content,
        seoTitle: `${p.title} | Keerthana Collections`,
        seoDescription: p.content.slice(0, 155),
      })
      .onConflictDoNothing({ target: contentPages.slug });
  }

  const templates = [
    {
      eventKey: 'order_confirmed',
      name: 'Order Confirmed',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Confirmed',
      bodyTemplate: 'Thank you {{customerName}}! Your saree order #{{orderNumber}} has been confirmed and is being prepared.',
      channels: ['email', 'sms', 'in_app'],
    },
    {
      eventKey: 'order_packed',
      name: 'Order Packed',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Packed',
      bodyTemplate: 'Your saree order #{{orderNumber}} has been carefully packed and is ready for dispatch.',
      channels: ['in_app', 'email'],
    },
    {
      eventKey: 'order_shipped',
      name: 'Order Shipped',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Shipped',
      bodyTemplate: 'Your handcrafted saree order #{{orderNumber}} has been dispatched via {{carrier}}.',
      channels: ['email', 'sms', 'in_app'],
    },
    {
      eventKey: 'order_out_for_delivery',
      name: 'Out for Delivery',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Out for Delivery',
      bodyTemplate: 'Good news {{customerName}}! Your Keerthana Collections order #{{orderNumber}} is out for delivery today.',
      channels: ['in_app', 'sms'],
    },
    {
      eventKey: 'order_delivered',
      name: 'Order Delivered',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Delivered',
      bodyTemplate: 'Your saree order #{{orderNumber}} has been delivered. We hope you love the drape!',
      channels: ['email', 'in_app'],
    },
    {
      eventKey: 'order_cancelled',
      name: 'Order Cancelled',
      category: 'order_updates',
      subject: 'Order #{{orderNumber}} Cancelled',
      bodyTemplate: 'Your order #{{orderNumber}} status has been updated to Cancelled.',
      channels: ['email', 'in_app'],
    },
    {
      eventKey: 'review_approved',
      name: 'Review Approved',
      category: 'reviews',
      subject: 'Your Review for {{productName}} is Live',
      bodyTemplate: 'Thank you for sharing your thoughts on {{productName}}! Your review has been published.',
      channels: ['in_app'],
    },
    {
      eventKey: 'review_rejected',
      name: 'Review Not Published',
      category: 'reviews',
      subject: 'Update on Your Review for {{productName}}',
      bodyTemplate: 'Your submitted review for {{productName}} could not be approved under our community guidelines.',
      channels: ['in_app'],
    },
    {
      eventKey: 'return_approved',
      name: 'Return / Exchange Update',
      category: 'order_updates',
      subject: 'Return Update for Order #{{orderNumber}}',
      bodyTemplate: 'Your return request for order #{{orderNumber}} is now {{orderStatus}}.',
      channels: ['email', 'in_app'],
    },
    {
      eventKey: 'refund_updated',
      name: 'Refund Status Update',
      category: 'order_updates',
      subject: 'Refund Update for Order #{{orderNumber}}',
      bodyTemplate: 'Refund status for order #{{orderNumber}} is now {{orderStatus}}.',
      channels: ['email', 'in_app'],
    },
    {
      eventKey: 'support_replied',
      name: 'Support Response Received',
      category: 'account_updates',
      subject: 'Reply to Your Inquiry: {{subject}}',
      bodyTemplate: 'Our customer care team has replied to your inquiry "{{subject}}".',
      channels: ['email', 'in_app'],
    },
    {
      eventKey: 'stock_restocked',
      name: 'Wishlist / Back-in-Stock Alert',
      category: 'product_updates',
      subject: '{{productName}} is Back in Stock',
      bodyTemplate: '{{productName}} is now available again in limited handcrafted pieces.',
      channels: ['in_app', 'email'],
    },
    {
      eventKey: 'general_announcement',
      name: 'General Announcement',
      category: 'general',
      subject: '{{title}}',
      bodyTemplate: '{{message}}',
      channels: ['in_app'],
    },
    {
      eventKey: 'low_stock_alert',
      name: 'Low Stock Alert (Admin)',
      category: 'product_updates',
      subject: 'Low Stock Alert: {{productName}}',
      bodyTemplate: 'SKU {{sku}} ({{productName}}) has fallen to {{stock}} units.',
      channels: ['in_app', 'email'],
    },
  ];

  const existingTemplates = await db.select({ eventKey: notificationTemplates.eventKey }).from(notificationTemplates);
  const existingTemplateKeys = new Set(existingTemplates.map((t) => t.eventKey));
  for (const t of templates) {
    if (existingTemplateKeys.has(t.eventKey)) continue;
    await db
      .insert(notificationTemplates)
      .values(t)
      .onConflictDoNothing({ target: notificationTemplates.eventKey });
  }

  const [{ value: bannerCount }] = await db.select({ value: count() }).from(banners);
  if (Number(bannerCount) === 0) {
    await db.insert(banners).values([
      {
        title: 'Timeless Drapes for the Modern Woman',
        subtitle: 'Elegant Sarees for Every Occasion',
        eyebrow: 'HANDWOVEN HERITAGE',
        ctaLabel: 'Explore Sarees',
        ctaLink: '/sarees',
        placement: 'hero',
        imageUrl: GENERATED_SAREE_IMAGES.heroBridal,
        dimensionsLabel: '1200 x 600',
        status: 'Live',
        sortOrder: 1,
      },
      {
        title: 'Festive Season Special',
        subtitle: 'Up to 30% Off on Select Handwoven Silks',
        eyebrow: 'LIMITED CELEBRATION OFFER',
        ctaLabel: 'Shop Festive Sale',
        ctaLink: '/sarees?occasion=Festive',
        placement: 'promo',
        imageUrl: GENERATED_SAREE_IMAGES.kanchipuramZari,
        dimensionsLabel: '1200 x 400',
        status: 'Live',
        sortOrder: 2,
      },
    ]);
  }
}

export async function seedDevelopmentCatalog() {
  await ensureBaselineContent();

  const categoryDefs = [
    {
      name: 'Banarasi Silk',
      slug: 'banarasi-silk',
      description: 'Heirloom kadwa and brocade weaves from Varanasi',
      imageUrl: GENERATED_SAREE_IMAGES.banarasiMaroon,
      displayOrder: 1,
    },
    {
      name: 'Kanchipuram Silk',
      slug: 'kanchipuram-silk',
      description: 'Pure mulberry korvai temple weaves from Tamil Nadu',
      imageUrl: GENERATED_SAREE_IMAGES.kanchipuramZari,
      displayOrder: 2,
    },
    {
      name: 'Paithani Silk',
      slug: 'paithani-silk',
      description: 'Hand-tapestried Yeola peacock and muniya pallus',
      imageUrl: GENERATED_SAREE_IMAGES.paithaniPeacock,
      displayOrder: 3,
    },
    {
      name: 'Chanderi Silk',
      slug: 'chanderi-silk',
      description: 'Gossamer silk-cotton weaves with delicate zari butis',
      imageUrl: GENERATED_SAREE_IMAGES.chanderiBlush,
      displayOrder: 4,
    },
    {
      name: 'Tussar Silk',
      slug: 'tussar-silk',
      description: 'Rich natural gold handloom Bhagalpuri Tussar drapes',
      imageUrl: GENERATED_SAREE_IMAGES.tussarGold,
      displayOrder: 5,
    },
  ];

  const catIds = new Map<string, number>();
  for (const c of categoryDefs) {
    await db.insert(categories).values(c).onConflictDoNothing({ target: categories.slug });
    const [row] = await db.select().from(categories).where(eq(categories.slug, c.slug)).limit(1);
    if (row) catIds.set(c.slug, row.id);
  }

  const productDefs = [
    {
      sku: 'AS-BNR-101',
      name: 'Royal Maroon Banarasi Katan Silk Saree',
      slug: 'royal-maroon-banarasi-katan-silk-saree',
      cat: 'banarasi-silk',
      col: 'royal-bridal-trousseau',
      fabric: 'Banarasi Katan Silk',
      color: 'Maroon',
      hex: '#7A0E2E',
      border: 'Antique Gold Kadwa Zari',
      weave: 'Handloom Kadwa Brocade',
      occasion: 'Bridal',
      regular: 22500,
      selling: 17990,
      stock: 9,
      badge: 'Bestseller',
      featured: true,
      newArrival: false,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.banarasiMaroon, GENERATED_SAREE_IMAGES.heroBridal],
      short: 'Handwoven Varanasi pure Katan silk adorned with antique floral jaal zari motifs and a grand bridal pallu.',
    },
    {
      sku: 'AS-KNC-102',
      name: 'Crimson Temple Zari Kanchipuram Silk Saree',
      slug: 'crimson-temple-zari-kanchipuram-silk-saree',
      cat: 'kanchipuram-silk',
      col: 'temple-heritage-edit',
      fabric: 'Pure Mulberry Kanchipuram Silk',
      color: 'Crimson Red',
      hex: '#B31D34',
      border: 'Heavy Korvai Temple Zari',
      weave: '3-Ply Korvai Handloom',
      occasion: 'Wedding',
      regular: 26800,
      selling: 21490,
      stock: 6,
      badge: 'Trending',
      featured: true,
      newArrival: true,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.kanchipuramZari, GENERATED_SAREE_IMAGES.banarasiMaroon],
      short: 'Luminous crimson pure Kanchipuram silk woven with traditional temple spires and rich peacock zari medallions.',
    },
    {
      sku: 'AS-PTH-103',
      name: 'Rani Magenta & Emerald Yeola Paithani Saree',
      slug: 'rani-magenta-emerald-yeola-paithani-saree',
      cat: 'paithani-silk',
      col: 'yeola-loom-treasures',
      fabric: 'Pure Yeola Paithani Silk',
      color: 'Magenta Rose',
      hex: '#9E195B',
      border: 'Muniya Parrot Zari Border',
      weave: 'Tapestry Handloom',
      occasion: 'Wedding',
      regular: 29500,
      selling: 24990,
      stock: 4,
      badge: 'Limited Stock',
      featured: true,
      newArrival: true,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.paithaniPeacock, GENERATED_SAREE_IMAGES.kanchipuramZari],
      short: 'Authentic hand-tapestried Paithani featuring vibrant emerald muniya selvedge and twin mor peacock pallu.',
    },
    {
      sku: 'AS-CHN-104',
      name: 'Blush Rose Floral Zari Chanderi Silk Saree',
      slug: 'blush-rose-floral-zari-chanderi-silk-saree',
      cat: 'chanderi-silk',
      col: 'pastel-daytime-soiree',
      fabric: 'Chanderi Silk Cotton',
      color: 'Blush Rose',
      hex: '#D8969C',
      border: 'Delicate Meenakari Zari',
      weave: 'Fine Chanderi Handloom',
      occasion: 'Festive',
      regular: 9800,
      selling: 7490,
      stock: 14,
      badge: 'New Arrival',
      featured: true,
      newArrival: true,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.chanderiBlush, GENERATED_SAREE_IMAGES.tussarGold],
      short: 'Airy blush pink Chanderi silk-cotton dotted with woven gold floral butis for effortless daytime elegance.',
    },
    {
      sku: 'AS-TSR-105',
      name: 'Champagne Gold Checked Bhagalpuri Tussar Saree',
      slug: 'champagne-gold-checked-bhagalpuri-tussar-saree',
      cat: 'tussar-silk',
      col: 'earthy-tussar-looms',
      fabric: 'Pure Ghicha Tussar Silk',
      color: 'Champagne Gold',
      hex: '#C8A776',
      border: 'Maroon Selvedge Zari',
      weave: 'Artisanal Slub Handloom',
      occasion: 'Festive',
      regular: 12900,
      selling: 9990,
      stock: 11,
      badge: 'Bestseller',
      featured: true,
      newArrival: false,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.tussarGold, GENERATED_SAREE_IMAGES.chanderiBlush],
      short: 'Naturally luminous Tussar silk woven with fine zari checks and a deep maroon heirloom temple pallu.',
    },
    {
      sku: 'AS-BRD-106',
      name: 'Maharani Sindoori Bridal Banarasi Brocade Saree',
      slug: 'maharani-sindoori-bridal-banarasi-brocade-saree',
      cat: 'banarasi-silk',
      col: 'royal-bridal-trousseau',
      fabric: 'Pure Katan Silk',
      color: 'Deep Maroon',
      hex: '#650D25',
      border: 'Broad Bridal Zari Brocade',
      weave: 'Handloom Jangla',
      occasion: 'Bridal',
      regular: 32000,
      selling: 26990,
      stock: 3,
      badge: 'Limited Stock',
      featured: true,
      newArrival: true,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.heroBridal, GENERATED_SAREE_IMAGES.banarasiMaroon],
      short: 'Signature bridal heirloom draped in deep wine maroon with intricate golden jangla motifs from edge to pallu.',
    },
    {
      sku: 'AS-BNR-107',
      name: 'Wine Velvet Zari Buti Banarasi Organza Saree',
      slug: 'wine-velvet-zari-buti-banarasi-organza-saree',
      cat: 'banarasi-silk',
      col: 'festive-celebration-2026',
      fabric: 'Kora Silk Organza',
      color: 'Wine Maroon',
      hex: '#7A0E2E',
      border: 'Scalloped Gold Zari',
      weave: 'Handloom Kora',
      occasion: 'Party',
      regular: 15500,
      selling: 12490,
      stock: 8,
      badge: 'New Arrival',
      featured: false,
      newArrival: true,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.banarasiMaroon, GENERATED_SAREE_IMAGES.chanderiBlush],
      short: 'Crisp translucent Banarasi Kora silk organza illuminated with dainty golden floral butis.',
    },
    {
      sku: 'AS-KNC-108',
      name: 'Saffron Gold & Vermilion Kanchipuram Pattu Saree',
      slug: 'saffron-gold-vermilion-kanchipuram-pattu-saree',
      cat: 'kanchipuram-silk',
      col: 'temple-heritage-edit',
      fabric: 'Pure Kanchipuram Silk',
      color: 'Vermilion Red',
      hex: '#C42836',
      border: 'Traditional Yali & Annapakshi Zari',
      weave: 'Korvai Pure Zari',
      occasion: 'Wedding',
      regular: 24500,
      selling: 19990,
      stock: 7,
      badge: 'Bestseller',
      featured: false,
      newArrival: false,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.kanchipuramZari, GENERATED_SAREE_IMAGES.tussarGold],
      short: 'Richly lustrous Kanchipuram pattu woven with auspicious temple motifs for Muhurtham ceremonies.',
    },
    {
      sku: 'AS-PTH-109',
      name: 'Gulab Pink & Gold Asavali Paithani Silk Saree',
      slug: 'gulab-pink-gold-asavali-paithani-silk-saree',
      cat: 'paithani-silk',
      col: 'yeola-loom-treasures',
      fabric: 'Pure Mulberry Paithani',
      color: 'Gulab Pink',
      hex: '#C94461',
      border: 'Narali Coconut Zari',
      weave: 'Interlocking Tapestry',
      occasion: 'Festive',
      regular: 25900,
      selling: 21800,
      stock: 5,
      badge: 'Trending',
      featured: false,
      newArrival: true,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.paithaniPeacock, GENERATED_SAREE_IMAGES.chanderiBlush],
      short: 'Radiant rose-magenta Paithani highlighted by lotus asavali vines woven in luminous gold thread.',
    },
    {
      sku: 'AS-CHN-110',
      name: 'Ivory Champagne Tissue Zari Chanderi Saree',
      slug: 'ivory-champagne-tissue-zari-chanderi-saree',
      cat: 'chanderi-silk',
      col: 'pastel-daytime-soiree',
      fabric: 'Chanderi Tissue Silk',
      color: 'Ivory Champagne',
      hex: '#E6CFA8',
      border: 'Floral Vine Zari Border',
      weave: 'Handloom Tissue',
      occasion: 'Party',
      regular: 11400,
      selling: 8990,
      stock: 10,
      badge: 'New Arrival',
      featured: false,
      newArrival: true,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.chanderiBlush, GENERATED_SAREE_IMAGES.tussarGold],
      short: 'Subtly shimmering champagne Chanderi tissue drape with a feather-soft handfeel and refined floral border.',
    },
    {
      sku: 'AS-TSR-111',
      name: 'Heritage Beige & Maroon Zari Pallu Tussar Saree',
      slug: 'heritage-beige-maroon-zari-pallu-tussar-saree',
      cat: 'tussar-silk',
      col: 'earthy-tussar-looms',
      fabric: 'Handspun Tussar Silk',
      color: 'Warm Beige',
      hex: '#D6B792',
      border: 'Contrast Maroon Zari',
      weave: 'Handspun Loom',
      occasion: 'Casual',
      regular: 10800,
      selling: 8490,
      stock: 13,
      badge: null,
      featured: false,
      newArrival: false,
      bestseller: false,
      imgs: [GENERATED_SAREE_IMAGES.tussarGold, GENERATED_SAREE_IMAGES.banarasiMaroon],
      short: 'Understated editorial Tussar weave pairing raw golden silk texture with an opulent wine-maroon border.',
    },
    {
      sku: 'AS-BRD-112',
      name: 'Shahi Zardosi Inspired Banarasi Wedding Saree',
      slug: 'shahi-zardosi-inspired-banarasi-wedding-saree',
      cat: 'banarasi-silk',
      col: 'festive-celebration-2026',
      fabric: 'Pure Katan Silk',
      color: 'Royal Crimson',
      hex: '#8A1232',
      border: 'Grand Shikargah Zari',
      weave: 'Kadwa Handloom',
      occasion: 'Bridal',
      regular: 28500,
      selling: 23490,
      stock: 2,
      badge: 'Limited Stock',
      featured: false,
      newArrival: false,
      bestseller: true,
      imgs: [GENERATED_SAREE_IMAGES.heroBridal, GENERATED_SAREE_IMAGES.kanchipuramZari],
      short: 'A collector-grade bridal Banarasi silk saree woven over 240 artisan hours with heirloom gold zari.',
    },
  ];

  let seededCount = 0;
  for (const p of productDefs) {
    const existing = await db.select().from(products).where(eq(products.sku, p.sku)).limit(1);
    if (existing.length > 0) continue;

    const discountPercent = Math.round(((p.regular - p.selling) / p.regular) * 100);
    const [created] = await db
      .insert(products)
      .values({
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        categoryId: catIds.get(p.cat) || null,
        shortDescription: p.short,
        fullDescription: `${p.short}\n\nCrafted directly with master handloom weavers, this ${p.fabric} drape measures 5.5 meters and includes a matching 0.8 meter unstitched blouse piece finished with coordinated zari selvedge.`,
        fabricType: p.fabric,
        color: p.color,
        colorHex: p.hex,
        borderType: p.border,
        weaveType: p.weave,
        occasion: p.occasion,
        sareeLength: '5.5 meters (Standard)',
        blouseAvailable: true,
        blouseLength: '0.8 m',
        styleNotes: 'Pair with antique kundan jhumkas, a tailored elbow-sleeve silk blouse, and fresh jasmine gajra.',
        careInstructions: 'Dry clean only. Refold every 3 months and store in the complimentary Keerthana Collections unbleached muslin bag.',
        regularPrice: p.regular.toFixed(2),
        sellingPrice: p.selling.toFixed(2),
        discountPercent,
        taxRate: '5.00',
        stockQuantity: p.stock,
        lowStockThreshold: 5,
        status: 'published',
        badge: p.badge,
        isFeatured: p.featured,
        isNewArrival: p.newArrival,
        isBestseller: p.bestseller,
        seoTitle: `${p.name} | Keerthana Collections`,
        seoDescription: p.short,
      })
      .returning();

    for (let i = 0; i < p.imgs.length; i++) {
      await db.insert(productImages).values({
        productId: created.id,
        imageUrl: p.imgs[i],
        altText: p.name,
        sortOrder: i,
        isPrimary: i === 0,
      });
    }

    await db.insert(productVariants).values([
      {
        productId: created.id,
        sku: `${created.sku}-STD`,
        sareeLength: '5.5 meters (Standard)',
        blouseOption: 'With Unstitched Blouse (0.8m)',
        colorVariant: p.color,
        priceDelta: '0.00',
        stockQuantity: p.stock,
      },
      {
        productId: created.id,
        sku: `${created.sku}-FALL`,
        sareeLength: '5.5 meters + Fall & Pico',
        blouseOption: 'With Unstitched Blouse (0.8m)',
        colorVariant: p.color,
        priceDelta: '350.00',
        stockQuantity: p.stock,
      },
    ]);
    seededCount++;
  }

  const couponDefs = [
    {
      code: 'AARINI10',
      description: '10% off on festive silk orders above ₹5,000',
      discountType: 'percentage',
      discountValue: '10.00',
      minOrderAmount: '5000.00',
      maxDiscountAmount: '3000.00',
      isActive: true,
    },
    {
      code: 'BRIDAL2000',
      description: 'Flat ₹2,000 off on bridal orders above ₹15,000',
      discountType: 'fixed',
      discountValue: '2000.00',
      minOrderAmount: '15000.00',
      maxDiscountAmount: '2000.00',
      isActive: true,
    },
    {
      code: 'WELCOME500',
      description: 'Flat ₹500 welcome gift on orders above ₹4,000',
      discountType: 'fixed',
      discountValue: '500.00',
      minOrderAmount: '4000.00',
      maxDiscountAmount: '500.00',
      isActive: true,
    },
  ];
  for (const cp of couponDefs) {
    await db.insert(coupons).values(cp).onConflictDoNothing({ target: coupons.code });
  }

  const [{ value: testCount }] = await db.select({ value: count() }).from(testimonials);
  if (Number(testCount) === 0) {
    await db.insert(testimonials).values([
      {
        customerName: 'Ananya Deshmukh',
        city: 'Pune',
        quote:
          'The Royal Maroon Banarasi arrived draped in muslin inside a gorgeous keepsake box. The zari glow under wedding lights was unforgettable.',
        rating: 5,
        isActive: true,
      },
      {
        customerName: 'Meenakshi Iyer',
        city: 'Chennai',
        quote:
          'Authentic korvai craftsmanship on my Kanchipuram saree! Customer care helped me pick the exact crimson shade over video call.',
        rating: 5,
        isActive: true,
      },
      {
        customerName: 'Kavya Nair',
        city: 'Bengaluru',
        quote:
          'Featherlight Chanderi and immaculate fall & pico finishing. Keerthana Collections is now my go-to atelier for every family celebration.',
        rating: 5,
        isActive: true,
      },
    ]);
  }

  return {
    productsAdded: seededCount,
    categoriesCount: categoryDefs.length,
    couponsCount: couponDefs.length,
  };
}
