export interface User {
  id: number;
  email: string;
  fullName: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  avatarUrl?: string | null;
  role: 'customer' | 'admin' | 'super_admin' | 'manager' | string;
  loyaltyTier: string;
  rewardPoints: number;
  isEmailVerified?: boolean;
  createdAt?: string;
}

export interface Address {
  id: number;
  label: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  iconName?: string | null;
  displayOrder: number;
  showOnHomepage?: boolean;
  showInNavigation?: boolean;
  isActive: boolean;
  isArchived?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  productCount?: number;
}

export interface ProductImage {
  id: number;
  productId: number;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  altText?: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductVariant {
  id: number;
  productId: number;
  sku: string;
  sareeLength: string;
  blouseOption: string;
  colorVariant: string;
  priceDelta: number;
  stockQuantity: number;
}

export interface AvailableOffer {
  code: string;
  description?: string | null;
  discountType: 'percentage' | 'fixed' | string;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number | null;
  expiresAt?: string | null;
}

export interface ProductReview {
  id: number;
  productId: number;
  userId?: number | null;
  authorName: string;
  rating: number;
  title?: string | null;
  comment: string;
  imageUrls?: string[];
  isVerifiedPurchase: boolean;
  isApproved?: boolean;
  moderationStatus?: string;
  isEdited?: boolean;
  updatedAt?: string;
  createdAt: string;
}

export interface ProductRatingSummary {
  averageRating: number;
  totalApproved: number;
  contributingCustomers?: number;
  distribution: Record<number, number>;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  slug: string;
  categoryId?: number | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  shortDescription?: string | null;
  fullDescription?: string | null;
  fabricType: string;
  color: string;
  colorHex: string;
  borderType: string;
  weaveType: string;
  occasion: string;
  sareeLength: string;
  blouseAvailable: boolean;
  blouseLength: string;
  styleNotes?: string | null;
  careInstructions?: string | null;
  regularPrice: number;
  sellingPrice: number;
  discountPercent: number;
  taxRate?: number;
  stockQuantity: number;
  lowStockThreshold: number;
  status: string;
  badge?: string | null;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestseller: boolean;
  primaryImage?: string | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
  reviews?: ProductReview[];
  averageRating?: number;
  reviewCount?: number;
  totalApprovedReviews?: number;
  totalPurchasingCustomers?: number;
  ratingSummary?: ProductRatingSummary;
  availableOffers?: AvailableOffer[];
  attributes?: { groupId: number; groupName: string; groupSlug: string; valueId?: number | null; valueText: string }[];
}

export interface CartAvailableCoupon extends AvailableOffer {
  isEligible: boolean;
  amountNeeded: number;
}

export interface CartItem {
  id: number;
  productId: number;
  slug: string;
  sku: string;
  name: string;
  fabricType: string;
  color: string;
  sareeLength?: string;
  blouseAvailable?: boolean;
  blouseLength?: string;
  productStatus?: string;
  variantLabel?: string | null;
  availableVariants?: ProductVariant[];
  quantity: number;
  savedForLater: boolean;
  stockQuantity: number;
  unitPrice: number;
  regularPrice: number;
  lineTotal: number;
  unavailableReason?: string | null;
  primaryImage?: string | null;
}

export interface CartSummary {
  id: number;
  items: CartItem[];
  savedItems: CartItem[];
  itemCount: number;
  originalSubtotal?: number;
  productDiscountAmount?: number;
  subtotal: number;
  discountAmount: number;
  totalSavings?: number;
  eligibleShippingSubtotal?: number;
  shippingFee: number;
  taxAmount: number;
  totalAmount: number;
  freeShippingThreshold: number;
  freeShippingEnabled?: boolean;
  freeShippingAvailable?: boolean;
  freeShippingQualified?: boolean;
  remainingForFreeShipping?: number;
  progressPercent?: number;
  shippingMessage?: string;
  matchedZoneName?: string | null;
  couponCode?: string | null;
  couponDescription?: string | null;
  couponNotice?: string | null;
  availableCoupons?: CartAvailableCoupon[];
  hasInvalidItems?: boolean;
  giftNote: string;
}

export interface OrderItem {
  id: number;
  productId?: number | null;
  skuSnapshot: string;
  productNameSnapshot: string;
  imageSnapshot?: string | null;
  fabricSnapshot?: string | null;
  colorSnapshot?: string | null;
  variantSnapshot?: string | null;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderHistoryEvent {
  id: number;
  status: string;
  note?: string | null;
  location?: string | null;
  changedBy?: string | null;
  createdAt: string;
}

export interface OrderDetail {
  id: number;
  orderNumber: string;
  customerName: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  orderStatus: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  refundStatus: string;
  paymentMethod: string;
  deliveryMethod: string;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  taxAmount: number;
  totalAmount: number;
  couponCode?: string | null;
  giftNote?: string | null;
  orderNote?: string | null;
  documentUrl?: string | null;
  documentName?: string | null;
  estimatedDelivery?: string | null;
  shippingAddressJson: Record<string, string>;
  billingAddressJson: Record<string, string>;
  createdAt: string;
  itemCount?: number;
  items: OrderItem[];
  history?: OrderHistoryEvent[];
  shipment?: {
    carrier: string;
    trackingNumber: string;
    trackingUrl?: string | null;
    currentLocation: string;
    status: string;
    shippedAt?: string | null;
    deliveredAt?: string | null;
  } | null;
  invoice?: {
    invoiceNumber: string;
    gstin: string;
    subtotal: string;
    taxAmount: string;
    totalAmount: string;
    issuedAt: string;
  } | null;
  payment?: {
    id?: number;
    method?: string;
    gateway?: string;
    status: string;
    amount?: number;
    currency?: string;
    createdAt?: string;
  } | null;
  returnsEligible?: boolean;
  returnPeriodDays?: number;
}

export type OrderRecord = OrderDetail;

export interface Banner {
  id: number;
  title: string;
  subtitle?: string | null;
  eyebrow?: string | null;
  ctaLabel: string;
  ctaLink: string;
  placement: string;
  imageUrl?: string | null;
  dimensionsLabel: string;
  status: string;
  sortOrder: number;
}

export interface Testimonial {
  id: number;
  customerName: string;
  city?: string | null;
  quote: string;
  rating: number;
}

export interface BrandBenefitItem {
  title: string;
  desc: string;
}

export interface AppNotification {
  id: number;
  userId?: number | null;
  campaignId?: number | null;
  audience: string;
  eventType: string;
  category: string;
  priority: string;
  title: string;
  message: string;
  detailedContent?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  destinationUrl?: string | null;
  imageUrl?: string | null;
  iconKey?: string | null;
  ctaLabel?: string | null;
  isRead: boolean;
  readAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface NotificationPopupCampaign {
  id: number;
  title: string;
  shortMessage: string;
  detailedContent?: string | null;
  category: string;
  priority: string;
  imageUrl?: string | null;
  ctaLabel?: string | null;
  destinationUrl?: string | null;
  expiresAt?: string | null;
}

export interface ArticleRecord {
  id: number;
  slug: string;
  title: string;
  excerpt?: string | null;
  content: string;
  featuredImageUrl?: string | null;
  category: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  status: string;
  publishedAt?: string | null;
  authorName?: string | null;
  createdAt: string;
}

export interface PaymentConfig {
  codEnabled: boolean;
  onlinePaymentEnabled: boolean;
  gatewayName?: string | null;
  isTestMode?: boolean;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  heroSubtitle: string;
  storyTitle: string;
  storyBody: string;
  storyImageUrl?: string;
  contactPhone: string;
  whatsappNumber?: string;
  whatsappEnabled?: boolean;
  contactEmail: string;
  contactAddress: string;
  supportHours: string;
  freeShippingThreshold: number;
  standardShippingFee: number;
  expressShippingFee: number;
  sameDayShippingFee: number;
  gstin: string;
  socialInstagram: string;
  socialFacebook: string;
  socialYoutube: string;
  socialPinterest: string;
  promoTitle: string;
  promoSubtitle: string;
  promoCode: string;
  promoCtaLabel?: string;
  promoCtaLink?: string;
  promoImageUrl?: string;
  announcementEnabled?: boolean;
  announcementText?: string;
  announcementConfig?: {
    enabled: boolean;
    scrollSpeed: number;
    direction: 'left' | 'right';
    desktopMode: 'static' | 'ticker';
    mobileMode: 'marquee' | 'static';
    showSocialIcons: boolean;
  };
  announcementMessages?: {
    id: number;
    templateKey?: string | null;
    message: string;
    iconKey?: string;
    linkUrl?: string | null;
    linkLabel?: string | null;
    sortOrder: number;
  }[];
  freeShippingEnabled?: boolean;
  returnsEnabled?: boolean;
  returnPeriodDays?: number;
  newsletterTitle?: string;
  newsletterSubtitle?: string;
  newArrivalsBannerTitle?: string;
  newArrivalsBannerSubtitle?: string;
  brandBenefits?: BrandBenefitItem[];
  aboutHeroEyebrow?: string;
  aboutHeroTitle?: string;
  aboutHeroSubtitle?: string;
  aboutHeroImageUrl?: string;
  aboutStoryLabel?: string;
  aboutMissionTitle?: string;
  aboutMissionBody?: string;
  aboutVisionTitle?: string;
  aboutVisionBody?: string;
  aboutCraftEyebrow?: string;
  aboutCraftTitle?: string;
  aboutCraftBody?: string;
  aboutCraftImageUrl?: string;
  aboutPromiseTitle?: string;
  aboutPromiseBody?: string;
  aboutCtaTitle?: string;
  aboutCtaSubtitle?: string;
  aboutCtaPrimaryLabel?: string;
  aboutCtaPrimaryLink?: string;
  aboutCtaSecondaryLabel?: string;
  aboutCtaSecondaryLink?: string;
  aboutShowMissionVision?: boolean;
  aboutShowBenefits?: boolean;
  aboutShowCraft?: boolean;
  aboutShowPromise?: boolean;
  googleClientId?: string;
}
